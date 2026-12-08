use crate::logger::LoggerState;
use serde::Serialize;
use serde_json::Value;
use tauri::State;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ChartPoint {
    pub ts: i64,
    pub price: f64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MarketQuote {
    pub symbol: String,
    pub name: String,
    pub currency: String,
    pub price: f64,
    pub previous_close: f64,
    pub change: f64,
    pub change_pct: f64,
    pub points: Vec<ChartPoint>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WeatherHour {
    pub time: String,
    pub weather_code: i64,
    pub temperature: f64,
    pub is_day: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WeatherData {
    pub city: String,
    pub country: String,
    pub temperature: f64,
    pub apparent_temperature: f64,
    pub humidity: f64,
    pub uv_index: f64,
    pub weather_code: i64,
    pub is_day: bool,
    pub hourly: Vec<WeatherHour>,
}

fn build_client() -> Result<reqwest::Client, String> {
    reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(10))
        .user_agent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) VelaPane/2.0")
        .build()
        .map_err(|e| format!("HTTP client error: {}", e))
}

/// Strictly validates a financial ticker symbol to prevent URL path traversal or query injection.
pub fn validate_market_symbol(raw: &str) -> Result<String, String> {
    let clean = raw.trim().to_ascii_uppercase();
    if clean.is_empty() || clean.len() > 16 {
        return Err("Símbolo de mercado inválido".to_string());
    }
    if !clean
        .chars()
        .all(|c| c.is_ascii_alphanumeric() || matches!(c, '-' | '.' | '^' | '='))
    {
        return Err("El símbolo contiene caracteres no permitidos".to_string());
    }
    if clean.contains("..") {
        return Err("Símbolo de mercado inválido".to_string());
    }
    Ok(clean)
}

/// Validates city input before sending to Open-Meteo geocoding.
pub fn validate_city_query(raw: &str) -> Result<String, String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() || trimmed.len() > 80 {
        return Err("Nombre de ciudad inválido".to_string());
    }
    if trimmed.chars().any(|c| c.is_control()) {
        return Err("La ciudad contiene caracteres no permitidos".to_string());
    }
    let primary = trimmed.split(',').next().unwrap_or(trimmed).trim();
    if primary.is_empty() {
        return Err("Nombre de ciudad vacío".to_string());
    }
    Ok(primary.to_string())
}

async fn try_fetch_binance_crypto(
    client: &reqwest::Client,
    clean_symbol: &str,
    range: &str,
) -> Option<MarketQuote> {
    let base = clean_symbol.strip_suffix("-USD")?;
    let pair = format!("{}USDT", base);
    let (interval, limit) = match range {
        "1d" => ("15m", 96),
        "5d" => ("1h", 120),
        "1mo" => ("4h", 180),
        "3mo" => ("1d", 90),
        "1y" => ("3d", 122),
        _ => ("15m", 96),
    };

    let url = format!(
        "https://api.binance.com/api/v3/klines?symbol={}&interval={}&limit={}",
        pair, interval, limit
    );
    let resp = client.get(&url).send().await.ok()?;
    if !resp.status().is_success() {
        return None;
    }
    let rows: Value = resp.json().await.ok()?;
    let arr = rows.as_array()?;
    let mut points = Vec::with_capacity(arr.len());
    for row in arr {
        let ts_ms = row.get(0).and_then(|v| v.as_i64())?;
        let close = row
            .get(4)
            .and_then(|v| v.as_str())
            .and_then(|s| s.parse::<f64>().ok())?;
        if close.is_finite() {
            points.push(ChartPoint {
                ts: ts_ms / 1000,
                price: close,
            });
        }
    }
    if points.len() < 2 {
        return None;
    }

    let first = points.first()?.price;
    let last = points.last()?.price;

    // TradingView (BINANCE:BTCUSDT) closes & opens the daily candle at 00:00 UTC
    // (= 21:00 local time in UTC-3). Fetch the exact 1d UTC candle open for 1d return.
    let base_price = if range == "1d" {
        let day_url = format!(
            "https://api.binance.com/api/v3/klines?symbol={}&interval=1d&limit=2",
            pair
        );
        let utc_open = match client.get(&day_url).send().await {
            Ok(r) if r.status().is_success() => r
                .json::<Value>()
                .await
                .ok()
                .and_then(|v| v.as_array().cloned())
                .and_then(|rows| {
                    // Latest row is the current UTC day; index 1 is its exact 00:00 UTC open price
                    rows.last()
                        .and_then(|row| row.get(1))
                        .and_then(|v| v.as_str())
                        .and_then(|s| s.parse::<f64>().ok())
                }),
            _ => None,
        };
        utc_open.unwrap_or(first)
    } else {
        first
    };

    let change = last - base_price;
    let change_pct = if base_price > 0.0 {
        (change / base_price) * 100.0
    } else {
        0.0
    };

    let display_name = match base {
        "BTC" => "Bitcoin USD".to_string(),
        "ETH" => "Ethereum USD".to_string(),
        "SOL" => "Solana USD".to_string(),
        "BNB" => "BNB USD".to_string(),
        "XRP" => "XRP USD".to_string(),
        _ => format!("{} USD", base),
    };

    Some(MarketQuote {
        symbol: clean_symbol.to_string(),
        name: display_name,
        currency: "USD".to_string(),
        price: last,
        previous_close: base_price,
        change,
        change_pct,
        points,
    })
}

async fn fetch_yahoo_raw(
    client: &reqwest::Client,
    clean_symbol: &str,
    yf_range: &str,
    yf_interval: &str,
) -> Result<MarketQuote, String> {
    let url = format!(
        "https://query1.finance.yahoo.com/v8/finance/chart/{}?range={}&interval={}",
        clean_symbol, yf_range, yf_interval
    );

    let resp = client
        .get(&url)
        .send()
        .await
        .map_err(|e| format!("Error consultando {}: {}", clean_symbol, e))?;

    let status = resp.status();
    if !status.is_success() {
        return Err(format!("Yahoo Finance HTTP {} para {}", status.as_u16(), clean_symbol));
    }

    let body: Value = resp
        .json()
        .await
        .map_err(|e| format!("JSON inválido para {}: {}", clean_symbol, e))?;

    let result = body["chart"]["result"]
        .get(0)
        .ok_or_else(|| format!("Símbolo '{}' no encontrado", clean_symbol))?;

    let meta = &result["meta"];
    let price = meta["regularMarketPrice"].as_f64().unwrap_or(0.0);
    // Match TradingView: US stocks daily % change is vs previous official 16:00 ET regular close
    let prev = meta["regularMarketPreviousClose"]
        .as_f64()
        .or_else(|| meta["chartPreviousClose"].as_f64())
        .or_else(|| meta["previousClose"].as_f64())
        .unwrap_or(price);
    let currency = meta["currency"].as_str().unwrap_or("USD").to_string();
    let name = meta["shortName"]
        .as_str()
        .or_else(|| meta["longName"].as_str())
        .unwrap_or(clean_symbol)
        .to_string();

    let timestamps = result["timestamp"].as_array();
    let closes = result["indicators"]["quote"]
        .get(0)
        .and_then(|q| q["close"].as_array());

    let mut points = Vec::new();
    if let (Some(ts_arr), Some(cl_arr)) = (timestamps, closes) {
        for (ts_v, cl_v) in ts_arr.iter().zip(cl_arr.iter()) {
            if let (Some(ts), Some(p)) = (ts_v.as_i64(), cl_v.as_f64()) {
                if p.is_finite() {
                    points.push(ChartPoint { ts, price: p });
                }
            }
        }
    }

    let base_price = if yf_range == "1d" {
        prev
    } else {
        points.first().map(|p| p.price).unwrap_or(prev)
    };
    let change = price - base_price;
    let change_pct = if base_price > 0.0 {
        (change / base_price) * 100.0
    } else {
        0.0
    };

    Ok(MarketQuote {
        symbol: clean_symbol.to_string(),
        name,
        currency,
        price,
        previous_close: base_price,
        change,
        change_pct,
        points,
    })
}

#[tauri::command]
pub async fn fetch_market_chart(
    symbol: String,
    range: String,
    logger: State<'_, LoggerState>,
) -> Result<MarketQuote, String> {
    let clean_symbol = validate_market_symbol(&symbol).map_err(|e| {
        logger.log("SECURITY", &format!("Símbolo bloqueado: {}", e));
        e
    })?;
    let client = build_client()?;

    // Use dense 24/7 Binance klines for crypto pairs (e.g. BTC-USD, ETH-USD)
    if clean_symbol.ends_with("-USD") {
        if let Some(q) = try_fetch_binance_crypto(&client, &clean_symbol, &range).await {
            return Ok(q);
        }
    }

    let (yf_range, yf_interval) = match range.as_str() {
        "1d" => ("1d", "5m"),
        "5d" => ("5d", "15m"),
        "1mo" => ("1mo", "1h"),
        "3mo" => ("3mo", "1d"),
        "1y" => ("1y", "1wk"),
        _ => ("1d", "5m"),
    };

    let quote = fetch_yahoo_raw(&client, &clean_symbol, yf_range, yf_interval)
        .await
        .map_err(|msg| {
            logger.log("MARKET", &msg);
            msg
        })?;

    // If 1d has too few points (e.g. right after midnight/session open), pull denser 5d 15m tail
    if range == "1d" && quote.points.len() < 16 {
        if let Ok(mut denser) = fetch_yahoo_raw(&client, &clean_symbol, "5d", "15m").await {
            if denser.points.len() > 72 {
                let start = denser.points.len() - 72;
                denser.points = denser.points.split_off(start);
            }
            denser.previous_close = quote.previous_close;
            denser.change = quote.change;
            denser.change_pct = quote.change_pct;
            denser.price = quote.price;
            return Ok(denser);
        }
    }

    Ok(quote)
}

#[tauri::command]
pub async fn fetch_weather(
    city: String,
    logger: State<'_, LoggerState>,
) -> Result<WeatherData, String> {
    let client = build_client()?;
    let query = validate_city_query(&city).map_err(|e| {
        logger.log("SECURITY", &format!("Ciudad bloqueada: {}", e));
        e
    })?;

    let geo_url = format!(
        "https://geocoding-api.open-meteo.com/v1/search?name={}&count=1&language=es&format=json",
        urlencoding_simple(&query)
    );
    let geo_resp = client.get(&geo_url).send().await.map_err(|e| {
        let msg = format!("Error geocoding '{}': {}", query, e);
        logger.log("WEATHER", &msg);
        msg
    })?;
    let geo_json: Value = geo_resp.json().await.map_err(|e| e.to_string())?;
    let loc = geo_json["results"]
        .get(0)
        .ok_or_else(|| format!("Ciudad '{}' no encontrada", query))?;

    let lat = loc["latitude"].as_f64().ok_or("Latitud inválida")?;
    let lon = loc["longitude"].as_f64().ok_or("Longitud inválida")?;
    let resolved_name = loc["name"].as_str().unwrap_or(&query).to_string();
    let country = loc["country"].as_str().unwrap_or("").to_string();

    let wx_url = format!(
        "https://api.open-meteo.com/v1/forecast?latitude={}&longitude={}&current=temperature_2m,relative_humidity_2m,apparent_temperature,is_day,weather_code&hourly=temperature_2m,weather_code,uv_index,is_day&timezone=auto&forecast_hours=6",
        lat, lon
    );
    let wx_resp = client.get(&wx_url).send().await.map_err(|e| {
        let msg = format!("Error clima '{}': {}", resolved_name, e);
        logger.log("WEATHER", &msg);
        msg
    })?;
    let wx: Value = wx_resp.json().await.map_err(|e| e.to_string())?;

    let current = &wx["current"];
    let uv_index = wx["hourly"]["uv_index"]
        .get(0)
        .and_then(|v| v.as_f64())
        .unwrap_or(0.0);

    let mut hourly = Vec::new();
    if let (Some(times), Some(codes), Some(temps), Some(days)) = (
        wx["hourly"]["time"].as_array(),
        wx["hourly"]["weather_code"].as_array(),
        wx["hourly"]["temperature_2m"].as_array(),
        wx["hourly"]["is_day"].as_array(),
    ) {
        // Skip index 0 (current hour) and take the next 4 upcoming hours
        for i in 1..times.len().min(5) {
            hourly.push(WeatherHour {
                time: times[i].as_str().unwrap_or("").to_string(),
                weather_code: codes.get(i).and_then(|v| v.as_i64()).unwrap_or(0),
                temperature: temps.get(i).and_then(|v| v.as_f64()).unwrap_or(0.0),
                is_day: days.get(i).and_then(|v| v.as_i64()).unwrap_or(1) == 1,
            });
        }
    }

    Ok(WeatherData {
        city: resolved_name,
        country,
        temperature: current["temperature_2m"].as_f64().unwrap_or(0.0),
        apparent_temperature: current["apparent_temperature"].as_f64().unwrap_or(0.0),
        humidity: current["relative_humidity_2m"].as_f64().unwrap_or(0.0),
        uv_index,
        weather_code: current["weather_code"].as_i64().unwrap_or(0),
        is_day: current["is_day"].as_i64().unwrap_or(1) == 1,
        hourly,
    })
}

fn urlencoding_simple(input: &str) -> String {
    let mut out = String::with_capacity(input.len());
    for b in input.bytes() {
        match b {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => {
                out.push(b as char);
            }
            b' ' => out.push_str("%20"),
            _ => out.push_str(&format!("%{:02X}", b)),
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rejects_adversarial_market_symbols() {
        let bad = [
            "",
            "BTC-USD?evil=1",
            "../../etc/passwd",
            "AAPL/../../admin",
            "SPY&range=max",
            "BTC USD",
            "BTC#fragment",
            "AAAAAAAAAAAAAAAAA",
            "BTC..USD",
        ];
        for s in bad {
            assert!(
                validate_market_symbol(s).is_err(),
                "Symbol should have been rejected: {}",
                s
            );
        }
    }

    #[test]
    fn accepts_valid_market_symbols() {
        for s in ["BTC-USD", "eth-usd", "NVDA", "^GSPC", "BRK.B", "CLP=X"] {
            assert!(validate_market_symbol(s).is_ok(), "Should accept {}", s);
        }
    }

    #[test]
    fn validates_and_normalizes_city_queries() {
        assert_eq!(validate_city_query("Macul, Chile").unwrap(), "Macul");
        assert_eq!(validate_city_query("New York").unwrap(), "New York");
        assert!(validate_city_query("").is_err());
        assert!(validate_city_query("City\nInjected").is_err());
        assert!(validate_city_query(&"a".repeat(100)).is_err());
    }
}

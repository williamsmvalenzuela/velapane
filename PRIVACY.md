# Privacy Policy

VelaPane is **local-first** and collects **zero telemetry, analytics, crash uploads, or personal accounts**.

## Local Data Stored on Your PC
All user data stays exclusively on your Windows machine:
- **Layout & Settings:** `%APPDATA%\VelaPane\config.json`
- **Diagnostic Logs:** `%APPDATA%\VelaPane\logs\app.log` (rotating at 2 MB; clearable anytime from the in-app Diagnostics modal)
- **WebView2 Cache:** `%LOCALAPPDATA%\com.velapane.app\`

## External Network Requests
VelaPane only contacts public, keyless third-party APIs when the corresponding widget is active on your dashboard:

| Widget | Endpoint | Data Sent |
| :--- | :--- | :--- |
| **Weather** | `geocoding-api.open-meteo.com`, `api.open-meteo.com` | Configured city name & resolved coordinates |
| **BTC & Stocks (Crypto)** | `api.binance.com` | Requested crypto ticker symbol (e.g. `BTCUSDT`) & interval |
| **BTC & Stocks (Equities)** | `query1.finance.yahoo.com` | Requested stock ticker symbol (e.g. `SPY`, `QQQ`) & range |
| **Custom Web Embed** | User-configured `https://` URL | Only if you manually add a Custom Web widget |

No API keys, hardware identifiers, running process lists, audio sessions, or shortcut paths ever leave your computer.

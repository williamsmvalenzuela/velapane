use serde::Serialize;
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};
use sysinfo::{Networks, System};
use tauri::State;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GpuMetrics {
    pub name: String,
    pub utilization_pct: f32,
    pub memory_used_mb: f32,
    pub memory_total_mb: f32,
    pub temperature_c: f32,
    pub power_w: f32,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct NetworkMetrics {
    pub adapter: String,
    pub download_kbps: f64,
    pub upload_kbps: f64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SystemMetrics {
    pub cpu_pct: f32,
    pub ram_used_gb: f64,
    pub ram_total_gb: f64,
    pub ram_pct: f32,
    pub gpu: Option<GpuMetrics>,
    pub network: NetworkMetrics,
}

pub struct MetricsState {
    sys: Mutex<System>,
    networks: Mutex<Networks>,
    last_net_sample: Mutex<Instant>,
    gpu_latest: Arc<Mutex<Option<GpuMetrics>>>,
}

impl MetricsState {
    pub fn new() -> Self {
        let mut sys = System::new_all();
        sys.refresh_all();
        let networks = Networks::new_with_refreshed_list();
        let gpu_latest = Arc::new(Mutex::new(query_nvidia_gpu()));

        // Poll nvidia-smi on a background thread so IPC calls never block or stutter
        let gpu_bg = Arc::clone(&gpu_latest);
        std::thread::spawn(move || loop {
            std::thread::sleep(Duration::from_millis(1200));
            let sample = query_nvidia_gpu();
            if let Ok(mut guard) = gpu_bg.lock() {
                *guard = sample;
            }
        });

        Self {
            sys: Mutex::new(sys),
            networks: Mutex::new(networks),
            last_net_sample: Mutex::new(Instant::now()),
            gpu_latest,
        }
    }
}

fn query_nvidia_gpu() -> Option<GpuMetrics> {
    let mut cmd = std::process::Command::new("nvidia-smi");
    cmd.args([
        "--query-gpu=name,utilization.gpu,memory.used,memory.total,temperature.gpu,power.draw",
        "--format=csv,noheader,nounits",
    ]);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x08000000); // CREATE_NO_WINDOW
    }

    let output = cmd.output().ok()?;
    if !output.status.success() {
        return None;
    }

    let line = String::from_utf8_lossy(&output.stdout)
        .lines()
        .next()?
        .trim()
        .to_string();
    let parts: Vec<&str> = line.split(',').map(|s| s.trim()).collect();
    if parts.len() < 6 {
        return None;
    }

    Some(GpuMetrics {
        name: parts[0].to_string(),
        utilization_pct: parts[1].parse().unwrap_or(0.0),
        memory_used_mb: parts[2].parse().unwrap_or(0.0),
        memory_total_mb: parts[3].parse().unwrap_or(0.0),
        temperature_c: parts[4].parse().unwrap_or(0.0),
        power_w: parts[5].parse().unwrap_or(0.0),
    })
}

#[tauri::command]
pub fn get_system_metrics(state: State<'_, MetricsState>) -> Result<SystemMetrics, String> {
    let (cpu_pct, ram_used_gb, ram_total_gb, ram_pct) = {
        let mut sys = state.sys.lock().map_err(|e| e.to_string())?;
        sys.refresh_cpu_usage();
        sys.refresh_memory();
        let cpu = sys.global_cpu_usage();
        let total = sys.total_memory() as f64 / (1024.0 * 1024.0 * 1024.0);
        let used = sys.used_memory() as f64 / (1024.0 * 1024.0 * 1024.0);
        let pct = if total > 0.0 {
            ((used / total) * 100.0) as f32
        } else {
            0.0
        };
        (cpu, used, total, pct)
    };

    let network = {
        let mut nets = state.networks.lock().map_err(|e| e.to_string())?;
        let mut last = state.last_net_sample.lock().map_err(|e| e.to_string())?;
        let elapsed = last.elapsed().as_secs_f64().max(0.2);
        nets.refresh(true);
        *last = Instant::now();

        let mut best_name = String::from("Wi-Fi");
        let mut best_rx: u64 = 0;
        let mut best_tx: u64 = 0;
        let mut best_score: u64 = 0;
        let mut wifi_fallback: Option<(String, u64, u64)> = None;

        for (name, data) in nets.iter() {
            let lower = name.to_lowercase();
            if lower.contains("loopback") || lower.contains("vethernet") || lower.contains("wsl") {
                continue;
            }
            let rx = data.received();
            let tx = data.transmitted();
            let score = rx + tx;
            if lower.contains("wi-fi") || lower.contains("wifi") || lower.contains("wlan") {
                wifi_fallback = Some((name.clone(), rx, tx));
            }
            if score > best_score {
                best_score = score;
                best_name = name.clone();
                best_rx = rx;
                best_tx = tx;
            }
        }

        if best_score == 0 {
            if let Some((name, rx, tx)) = wifi_fallback {
                best_name = name;
                best_rx = rx;
                best_tx = tx;
            }
        }

        NetworkMetrics {
            adapter: best_name,
            download_kbps: (best_rx as f64 / 1024.0) / elapsed,
            upload_kbps: (best_tx as f64 / 1024.0) / elapsed,
        }
    };

    let gpu = state.gpu_latest.lock().map(|g| g.clone()).unwrap_or(None);

    Ok(SystemMetrics {
        cpu_pct,
        ram_used_gb,
        ram_total_gb,
        ram_pct,
        gpu,
        network,
    })
}

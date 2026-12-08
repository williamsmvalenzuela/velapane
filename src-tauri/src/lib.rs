mod audio;
mod logger;
mod market;
mod metrics;
mod shortcuts;
mod storage;

use logger::LoggerState;
use metrics::MetricsState;
use serde::Serialize;
use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{AppHandle, Manager, PhysicalPosition, PhysicalSize, State};

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MonitorInfo {
    pub index: usize,
    pub name: String,
    pub width: u32,
    pub height: u32,
    pub x: i32,
    pub y: i32,
    pub primary: bool,
}

#[tauri::command]
fn list_monitors(app: AppHandle) -> Result<Vec<MonitorInfo>, String> {
    let win = app
        .get_webview_window("main")
        .ok_or("Ventana principal no encontrada")?;
    let primary = win.primary_monitor().ok().flatten();
    let monitors = win.available_monitors().map_err(|e| e.to_string())?;
    let mut out = Vec::new();
    for (i, m) in monitors.into_iter().enumerate() {
        let pos = m.position();
        let size = m.size();
        let is_primary = primary
            .as_ref()
            .map(|p| p.position().x == pos.x && p.position().y == pos.y)
            .unwrap_or(i == 0);
        out.push(MonitorInfo {
            index: i,
            name: m
                .name()
                .cloned()
                .unwrap_or_else(|| format!("Monitor {}", i + 1)),
            width: size.width,
            height: size.height,
            x: pos.x,
            y: pos.y,
            primary: is_primary,
        });
    }
    Ok(out)
}

fn place_on_monitor(app: &AppHandle, target_index: Option<usize>, borderless: bool) -> Result<(), String> {
    let win = app
        .get_webview_window("main")
        .ok_or("Ventana principal no encontrada")?;
    let monitors = win.available_monitors().map_err(|e| e.to_string())?;
    if monitors.is_empty() {
        return Ok(());
    }

    let primary = win.primary_monitor().ok().flatten();
    let chosen_idx = if let Some(idx) = target_index {
        idx.min(monitors.len() - 1)
    } else if monitors.len() > 1 {
        // Prefer first non-primary monitor (Monitor 2)
        monitors
            .iter()
            .position(|m| {
                primary
                    .as_ref()
                    .map(|p| p.position().x != m.position().x || p.position().y != m.position().y)
                    .unwrap_or(false)
            })
            .unwrap_or(1)
    } else {
        0
    };

    let m = &monitors[chosen_idx];
    let pos = m.position();
    let size = m.size();

    let _ = win.unmaximize();
    let _ = win.set_decorations(!borderless);
    let _ = win.set_skip_taskbar(true);

    if borderless {
        let _ = win.set_position(PhysicalPosition::new(pos.x, pos.y));
        let _ = win.set_size(PhysicalSize::new(size.width, size.height));
    } else {
        let w = (size.width as f64 * 0.85) as u32;
        let h = (size.height as f64 * 0.85) as u32;
        let x = pos.x + ((size.width.saturating_sub(w)) / 2) as i32;
        let y = pos.y + ((size.height.saturating_sub(h)) / 2) as i32;
        let _ = win.set_size(PhysicalSize::new(w, h));
        let _ = win.set_position(PhysicalPosition::new(x, y));
    }

    let _ = win.show();
    let _ = win.set_focus();
    Ok(())
}

#[tauri::command]
fn move_to_monitor(
    index: usize,
    borderless: bool,
    app: AppHandle,
    logger: State<'_, LoggerState>,
) -> Result<(), String> {
    logger.log(
        "WINDOW",
        &format!("Moviendo ventana a monitor {} (sin bordes: {})", index + 1, borderless),
    );
    place_on_monitor(&app, Some(index), borderless)
}

#[tauri::command]
fn set_window_mode(
    borderless: bool,
    app: AppHandle,
    logger: State<'_, LoggerState>,
) -> Result<(), String> {
    let win = app
        .get_webview_window("main")
        .ok_or("Ventana principal no encontrada")?;
    logger.log(
        "WINDOW",
        &format!("Modo ventana cambiado a: {}", if borderless { "Sin bordes maximizada" } else { "Ventana normal" }),
    );
    let _ = win.set_decorations(!borderless);
    let _ = win.set_skip_taskbar(true);
    if borderless {
        let _ = win.maximize();
    } else {
        let _ = win.unmaximize();
    }
    Ok(())
}

#[tauri::command]
fn toggle_maximize_window(
    app: AppHandle,
    logger: State<'_, LoggerState>,
) -> Result<bool, String> {
    let win = app
        .get_webview_window("main")
        .ok_or("Ventana principal no encontrada")?;
    let is_max = win.is_maximized().unwrap_or(false);
    let current_mon = win.current_monitor().ok().flatten();
    let cur_size = win.outer_size().ok();

    let fills_monitor = match (&current_mon, &cur_size) {
        (Some(m), Some(s)) => {
            s.width as f64 >= m.size().width as f64 * 0.96
                && s.height as f64 >= m.size().height as f64 * 0.96
        }
        _ => false,
    };

    let _ = win.set_skip_taskbar(true);
    if is_max || fills_monitor {
        let _ = win.unmaximize();
        if let Some(m) = current_mon {
            let ms = m.size();
            let mp = m.position();
            let w = (ms.width as f64 * 0.82) as u32;
            let h = (ms.height as f64 * 0.82) as u32;
            let x = mp.x + ((ms.width.saturating_sub(w)) / 2) as i32;
            let y = mp.y + ((ms.height.saturating_sub(h)) / 2) as i32;
            let _ = win.set_size(PhysicalSize::new(w, h));
            let _ = win.set_position(PhysicalPosition::new(x, y));
        }
        logger.log("WINDOW", "Ventana restaurada a tamaño normal");
        Ok(false)
    } else {
        if let Some(m) = current_mon {
            let ms = m.size();
            let mp = m.position();
            let _ = win.set_position(PhysicalPosition::new(mp.x, mp.y));
            let _ = win.set_size(PhysicalSize::new(ms.width, ms.height));
        }
        let _ = win.maximize();
        logger.log("WINDOW", "Ventana maximizada");
        Ok(true)
    }
}

#[tauri::command]
fn get_autostart_enabled() -> bool {
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        let out = std::process::Command::new("reg")
            .args([
                "query",
                r"HKCU\Software\Microsoft\Windows\CurrentVersion\Run",
                "/v",
                "VelaPane",
            ])
            .creation_flags(0x08000000)
            .output();
        return matches!(out, Ok(o) if o.status.success());
    }
    #[cfg(not(windows))]
    {
        false
    }
}

#[tauri::command]
fn set_autostart_enabled(enabled: bool, logger: State<'_, LoggerState>) -> Result<bool, String> {
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        if enabled {
            let exe = std::env::current_exe().map_err(|e| e.to_string())?;
            let value = format!("\"{}\" --minimized", exe.display());
            let status = std::process::Command::new("reg")
                .args([
                    "add",
                    r"HKCU\Software\Microsoft\Windows\CurrentVersion\Run",
                    "/v",
                    "VelaPane",
                    "/t",
                    "REG_SZ",
                    "/d",
                    &value,
                    "/f",
                ])
                .creation_flags(0x08000000)
                .status()
                .map_err(|e| e.to_string())?;
            if !status.success() {
                return Err("No se pudo registrar VelaPane en el inicio de Windows".to_string());
            }
            logger.log("SYSTEM", &format!("Inicio con Windows activado (minimizado): {}", value));
            Ok(true)
        } else {
            let _ = std::process::Command::new("reg")
                .args([
                    "delete",
                    r"HKCU\Software\Microsoft\Windows\CurrentVersion\Run",
                    "/v",
                    "VelaPane",
                    "/f",
                ])
                .creation_flags(0x08000000)
                .status();
            logger.log("SYSTEM", "Inicio con Windows desactivado");
            Ok(false)
        }
    }
    #[cfg(not(windows))]
    {
        let _ = (enabled, logger);
        Ok(false)
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    std::panic::set_hook(Box::new(|info| {
        let base = std::env::var("APPDATA")
            .map(std::path::PathBuf::from)
            .unwrap_or_else(|_| std::env::temp_dir());
        let log_path = base.join("VelaPane").join("logs").join("app.log");
        if let Ok(mut f) = std::fs::OpenOptions::new().create(true).append(true).open(&log_path) {
            use std::io::Write;
            let ts = chrono::Utc::now().format("%Y-%m-%dT%H:%M:%S%.3fZ");
            let _ = writeln!(f, "[{}] [PANIC] {}", ts, info);
        }
    }));

    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(LoggerState::new())
        .manage(MetricsState::new())
        .invoke_handler(tauri::generate_handler![
            metrics::get_system_metrics,
            audio::get_audio_sessions,
            audio::set_app_volume,
            audio::set_app_mute,
            audio::set_master_volume,
            audio::set_master_mute,
            market::fetch_market_chart,
            market::fetch_weather,
            shortcuts::launch_shortcut,
            shortcuts::get_shortcut_icons,
            storage::load_config,
            storage::save_config,
            logger::get_logs,
            logger::append_log,
            logger::clear_logs,
            logger::open_logs_folder,
            list_monitors,
            move_to_monitor,
            set_window_mode,
            toggle_maximize_window,
            get_autostart_enabled,
            set_autostart_enabled,
        ])
        .setup(|app| {
            let handle = app.handle().clone();
            let logger = app.state::<LoggerState>();

            if let Ok(mons) = list_monitors(handle.clone()) {
                let summary: Vec<String> = mons
                    .iter()
                    .map(|m| format!("M{}:{}x{}@({},{})[p={}]", m.index + 1, m.width, m.height, m.x, m.y, m.primary))
                    .collect();
                logger.log("WINDOW", &format!("Monitores detectados: {}", summary.join(", ")));
            }

            // Read last saved monitorIndex & borderless from config.json if available
            let (saved_monitor, saved_borderless) = {
                let cfg_path = storage::config_path();
                std::fs::read_to_string(&cfg_path)
                    .ok()
                    .and_then(|s| serde_json::from_str::<serde_json::Value>(&s).ok())
                    .map(|v| {
                        let mon = v["monitorIndex"].as_u64().map(|n| n as usize);
                        let bl = v["borderless"].as_bool().unwrap_or(true);
                        (mon, bl)
                    })
                    .unwrap_or((None, true))
            };

            let start_minimized = std::env::args().any(|a| a == "--minimized");

            match place_on_monitor(&handle, saved_monitor, saved_borderless) {
                Ok(_) => {
                    if let Some(w) = handle.get_webview_window("main") {
                        let _ = w.set_skip_taskbar(true);
                        if start_minimized {
                            let _ = w.hide();
                        }
                    }
                    logger.log(
                        "WINDOW",
                        &format!(
                            "Ventana restaurada (monitor={:?}, sin_bordes={}, bandeja_inicio={})",
                            saved_monitor.map(|i| i + 1),
                            saved_borderless,
                            start_minimized
                        ),
                    );
                }
                Err(e) => logger.log("WINDOW", &format!("Error posicionando ventana: {}", e)),
            }

            // Build system tray menu
            let show_i = MenuItem::with_id(app, "show", "Show / Mostrar VelaPane", true, None::<&str>)?;
            let mon2_i = MenuItem::with_id(app, "mon2", "Monitor 2", true, None::<&str>)?;
            let quit_i = MenuItem::with_id(app, "quit", "Quit / Salir", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&show_i, &mon2_i, &quit_i])?;

            let mut tray_builder = TrayIconBuilder::new()
                .tooltip("VelaPane")
                .menu(&menu)
                .show_menu_on_left_click(false)
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "show" => {
                        if let Some(w) = app.get_webview_window("main") {
                            let _ = w.show();
                            let _ = w.set_focus();
                        }
                    }
                    "mon2" => {
                        let _ = place_on_monitor(app, None, true);
                    }
                    "quit" => {
                        app.exit(0);
                    }
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        let app = tray.app_handle();
                        if let Some(w) = app.get_webview_window("main") {
                            if w.is_visible().unwrap_or(false) {
                                let _ = w.hide();
                            } else {
                                let _ = w.set_skip_taskbar(true);
                                let _ = w.show();
                                let _ = w.set_focus();
                            }
                        }
                    }
                });

            if let Some(icon) = app.default_window_icon() {
                tray_builder = tray_builder.icon(icon.clone());
            }
            let _ = tray_builder.build(app);

            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running VelaPane");
}

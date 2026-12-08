use serde::Serialize;
use std::collections::HashMap;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AudioAppSession {
    pub id: String,
    pub pid: u32,
    pub name: String,
    pub volume: u32,
    pub muted: bool,
    pub active: bool,
    pub peak: f32,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AudioStatePayload {
    pub master_volume: u32,
    pub master_muted: bool,
    pub sessions: Vec<AudioAppSession>,
}

#[cfg(windows)]
mod win_audio {
    use super::*;
    use std::path::Path;
    use windows::core::{Interface, PWSTR};
    use windows::Win32::Foundation::{CloseHandle, BOOL, S_OK};
    use windows::Win32::Media::Audio::Endpoints::{IAudioEndpointVolume, IAudioMeterInformation};
    use windows::Win32::Media::Audio::{
        eMultimedia, eRender, AudioSessionStateActive, AudioSessionStateExpired,
        IAudioSessionControl2, IAudioSessionManager2, IMMDevice, IMMDeviceEnumerator,
        ISimpleAudioVolume, MMDeviceEnumerator, DEVICE_STATE_ACTIVE,
    };
    use windows::Win32::System::Com::{
        CoCreateInstance, CoInitializeEx, CoUninitialize, CLSCTX_ALL, COINIT_MULTITHREADED,
    };
    use windows::Win32::System::Threading::{
        OpenProcess, QueryFullProcessImageNameW, PROCESS_NAME_WIN32,
        PROCESS_QUERY_LIMITED_INFORMATION,
    };

    struct ComGuard(bool);
    impl ComGuard {
        fn new() -> Self {
            unsafe {
                let hr = CoInitializeEx(None, COINIT_MULTITHREADED);
                Self(hr.is_ok())
            }
        }
    }
    impl Drop for ComGuard {
        fn drop(&mut self) {
            if self.0 {
                unsafe { CoUninitialize() };
            }
        }
    }

    unsafe fn get_enumerator() -> Result<IMMDeviceEnumerator, String> {
        CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL)
            .map_err(|e| format!("IMMDeviceEnumerator error: {}", e))
    }

    unsafe fn default_render_device() -> Result<IMMDevice, String> {
        let enumerator = get_enumerator()?;
        enumerator
            .GetDefaultAudioEndpoint(eRender, eMultimedia)
            .map_err(|e| format!("GetDefaultAudioEndpoint error: {}", e))
    }

    unsafe fn all_active_render_devices() -> Result<Vec<IMMDevice>, String> {
        let enumerator = get_enumerator()?;
        let collection = enumerator
            .EnumAudioEndpoints(eRender, DEVICE_STATE_ACTIVE)
            .map_err(|e| format!("EnumAudioEndpoints error: {}", e))?;
        let count = collection.GetCount().unwrap_or(0);
        let mut devices = Vec::with_capacity(count as usize);
        for i in 0..count {
            if let Ok(dev) = collection.Item(i) {
                devices.push(dev);
            }
        }
        if devices.is_empty() {
            if let Ok(def) = enumerator.GetDefaultAudioEndpoint(eRender, eMultimedia) {
                devices.push(def);
            }
        }
        Ok(devices)
    }

    fn friendly_process_name(raw_stem: &str) -> String {
        let lower = raw_stem.to_ascii_lowercase();
        match lower.as_str() {
            "chrome" => "Google Chrome".to_string(),
            "msedge" => "Microsoft Edge".to_string(),
            "brave" => "Brave".to_string(),
            "firefox" => "Firefox".to_string(),
            "opera" => "Opera".to_string(),
            "spotify" => "Spotify".to_string(),
            "discord" => "Discord".to_string(),
            "vlc" => "VLC".to_string(),
            "obs64" | "obs32" => "OBS Studio".to_string(),
            "teams" | "ms-teams" => "Microsoft Teams".to_string(),
            "zoom" => "Zoom".to_string(),
            "steam" | "steamwebhelper" => "Steam".to_string(),
            "whatsapp" => "WhatsApp".to_string(),
            "telegram" => "Telegram".to_string(),
            "code" => "VS Code".to_string(),
            _ => {
                let mut chars = raw_stem.chars();
                match chars.next() {
                    Some(first) => first.to_uppercase().collect::<String>() + chars.as_str(),
                    None => raw_stem.to_string(),
                }
            }
        }
    }

    fn process_identity_from_pid(pid: u32) -> (String, String) {
        if pid == 0 {
            return ("__system__".to_string(), "System Sounds".to_string());
        }
        unsafe {
            let handle = match OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid) {
                Ok(h) => h,
                Err(_) => return (format!("pid:{}", pid), format!("App #{}", pid)),
            };
            let mut buf = vec![0u16; 512];
            let mut size = buf.len() as u32;
            let ok = QueryFullProcessImageNameW(
                handle,
                PROCESS_NAME_WIN32,
                PWSTR(buf.as_mut_ptr()),
                &mut size,
            );
            let _ = CloseHandle(handle);
            if ok.is_ok() && size > 0 {
                let path_str = String::from_utf16_lossy(&buf[..size as usize]);
                if let Some(stem) = Path::new(&path_str).file_stem().and_then(|s| s.to_str()) {
                    let key = format!("exe:{}", stem.to_ascii_lowercase());
                    let display = friendly_process_name(stem);
                    return (key, display);
                }
            }
            (format!("pid:{}", pid), format!("App #{}", pid))
        }
    }

    unsafe fn session_identity(ctrl2: &IAudioSessionControl2) -> (String, String, u32) {
        // CRITICAL: IsSystemSoundsSession() returns S_OK for system sounds and S_FALSE for normal apps!
        // Never use .is_ok() here because S_FALSE.is_ok() is true in Windows COM!
        let is_system = ctrl2.IsSystemSoundsSession() == S_OK;
        if is_system {
            return ("__system__".to_string(), "System Sounds".to_string(), 0);
        }
        let pid = ctrl2.GetProcessId().unwrap_or(0);
        let (id, mut name) = process_identity_from_pid(pid);

        // Fallback to session display name if PID lookup returned generic "App #..."
        if name.starts_with("App #") {
            if let Ok(pwstr) = ctrl2.GetDisplayName() {
                if !pwstr.is_null() {
                    if let Ok(s) = pwstr.to_string() {
                        let clean = s.trim();
                        if !clean.is_empty() && !clean.starts_with('@') {
                            name = clean.to_string();
                        }
                    }
                }
            }
        }
        (id, name, pid)
    }

    pub fn list_audio() -> Result<AudioStatePayload, String> {
        let _com = ComGuard::new();
        unsafe {
            let def_device = default_render_device()?;
            let endpoint_vol: IAudioEndpointVolume = def_device
                .Activate(CLSCTX_ALL, None)
                .map_err(|e| format!("IAudioEndpointVolume error: {}", e))?;
            let master_f = endpoint_vol.GetMasterVolumeLevelScalar().unwrap_or(0.5);
            let master_muted = endpoint_vol.GetMute().map(|b| b.as_bool()).unwrap_or(false);

            let devices = all_active_render_devices()?;
            let mut by_app: HashMap<String, AudioAppSession> = HashMap::new();

            for device in devices {
                let Ok(manager) = device.Activate::<IAudioSessionManager2>(CLSCTX_ALL, None) else {
                    continue;
                };
                let Ok(enumerator) = manager.GetSessionEnumerator() else {
                    continue;
                };
                let count = enumerator.GetCount().unwrap_or(0);

                for i in 0..count {
                    let Ok(ctrl) = enumerator.GetSession(i) else {
                        continue;
                    };
                    let state = ctrl.GetState().unwrap_or(AudioSessionStateExpired);
                    if state == AudioSessionStateExpired {
                        continue;
                    }
                    let Ok(ctrl2) = ctrl.cast::<IAudioSessionControl2>() else {
                        continue;
                    };
                    let (id, name, pid) = session_identity(&ctrl2);

                    let Ok(simple) = ctrl.cast::<ISimpleAudioVolume>() else {
                        continue;
                    };
                    let vol_f = simple.GetMasterVolume().unwrap_or(1.0);
                    let muted = simple.GetMute().map(|b| b.as_bool()).unwrap_or(false);
                    let active = state == AudioSessionStateActive;
                    let peak = ctrl
                        .cast::<IAudioMeterInformation>()
                        .ok()
                        .and_then(|m| m.GetPeakValue().ok())
                        .unwrap_or(0.0)
                        .clamp(0.0, 1.0);
                    let vol_pct = (vol_f.clamp(0.0, 1.0) * 100.0).round() as u32;

                    by_app
                        .entry(id.clone())
                        .and_modify(|existing| {
                            if active && !existing.active {
                                existing.volume = vol_pct;
                                existing.muted = muted;
                                existing.pid = pid;
                            }
                            existing.active = existing.active || active;
                            if peak > existing.peak {
                                existing.peak = peak;
                            }
                        })
                        .or_insert(AudioAppSession {
                            id,
                            pid,
                            name,
                            volume: vol_pct,
                            muted,
                            active,
                            peak,
                        });
                }
            }

            let mut sessions: Vec<AudioAppSession> = by_app.into_values().collect();
            // Sort: active real apps first, then inactive real apps, then System Sounds at bottom
            sessions.sort_by(|a, b| {
                let a_sys = a.id == "__system__";
                let b_sys = b.id == "__system__";
                a_sys
                    .cmp(&b_sys)
                    .then_with(|| b.active.cmp(&a.active))
                    .then_with(|| a.name.to_lowercase().cmp(&b.name.to_lowercase()))
            });

            Ok(AudioStatePayload {
                master_volume: (master_f.clamp(0.0, 1.0) * 100.0).round() as u32,
                master_muted,
                sessions,
            })
        }
    }

    pub fn set_master_volume(volume: f32) -> Result<(), String> {
        let _com = ComGuard::new();
        unsafe {
            let device = default_render_device()?;
            let endpoint_vol: IAudioEndpointVolume = device
                .Activate(CLSCTX_ALL, None)
                .map_err(|e| format!("IAudioEndpointVolume error: {}", e))?;
            endpoint_vol
                .SetMasterVolumeLevelScalar(volume.clamp(0.0, 1.0), std::ptr::null())
                .map_err(|e| format!("SetMasterVolume error: {}", e))
        }
    }

    pub fn set_master_mute(muted: bool) -> Result<(), String> {
        let _com = ComGuard::new();
        unsafe {
            let device = default_render_device()?;
            let endpoint_vol: IAudioEndpointVolume = device
                .Activate(CLSCTX_ALL, None)
                .map_err(|e| format!("IAudioEndpointVolume error: {}", e))?;
            endpoint_vol
                .SetMute(BOOL::from(muted), std::ptr::null())
                .map_err(|e| format!("SetMasterMute error: {}", e))
        }
    }

    pub fn set_app_audio(
        target_id: &str,
        volume: Option<f32>,
        muted: Option<bool>,
    ) -> Result<(), String> {
        let _com = ComGuard::new();
        unsafe {
            let devices = all_active_render_devices()?;
            for device in devices {
                let Ok(manager) = device.Activate::<IAudioSessionManager2>(CLSCTX_ALL, None) else {
                    continue;
                };
                let Ok(enumerator) = manager.GetSessionEnumerator() else {
                    continue;
                };
                let count = enumerator.GetCount().unwrap_or(0);

                for i in 0..count {
                    let Ok(ctrl) = enumerator.GetSession(i) else {
                        continue;
                    };
                    let Ok(ctrl2) = ctrl.cast::<IAudioSessionControl2>() else {
                        continue;
                    };
                    let (id, _, _) = session_identity(&ctrl2);
                    if id != target_id {
                        continue;
                    }
                    if let Ok(simple) = ctrl.cast::<ISimpleAudioVolume>() {
                        if let Some(v) = volume {
                            let _ = simple.SetMasterVolume(v.clamp(0.0, 1.0), std::ptr::null());
                        }
                        if let Some(m) = muted {
                            let _ = simple.SetMute(BOOL::from(m), std::ptr::null());
                        }
                    }
                }
            }
            Ok(())
        }
    }
}

#[tauri::command]
pub fn get_audio_sessions() -> Result<AudioStatePayload, String> {
    #[cfg(windows)]
    {
        win_audio::list_audio()
    }
    #[cfg(not(windows))]
    {
        Ok(AudioStatePayload {
            master_volume: 50,
            master_muted: false,
            sessions: vec![],
        })
    }
}

#[tauri::command]
pub fn set_app_volume(app_id: String, volume: u32) -> Result<(), String> {
    #[cfg(windows)]
    {
        win_audio::set_app_audio(&app_id, Some((volume as f32) / 100.0), None)
    }
    #[cfg(not(windows))]
    {
        let _ = (app_id, volume);
        Ok(())
    }
}

#[tauri::command]
pub fn set_app_mute(app_id: String, muted: bool) -> Result<(), String> {
    #[cfg(windows)]
    {
        win_audio::set_app_audio(&app_id, None, Some(muted))
    }
    #[cfg(not(windows))]
    {
        let _ = (app_id, muted);
        Ok(())
    }
}

#[tauri::command]
pub fn set_master_volume(volume: u32) -> Result<(), String> {
    #[cfg(windows)]
    {
        win_audio::set_master_volume((volume as f32) / 100.0)
    }
    #[cfg(not(windows))]
    {
        let _ = volume;
        Ok(())
    }
}

#[tauri::command]
pub fn set_master_mute(muted: bool) -> Result<(), String> {
    #[cfg(windows)]
    {
        win_audio::set_master_mute(muted)
    }
    #[cfg(not(windows))]
    {
        let _ = muted;
        Ok(())
    }
}

#[cfg(all(test, windows))]
mod tests {
    use super::*;

    #[test]
    fn enumerates_real_windows_audio_sessions() {
        let state = win_audio::list_audio().expect("Core Audio enumeration should succeed");
        println!(
            "Master: {}% (muted={}) | Sessions ({}):",
            state.master_volume,
            state.master_muted,
            state.sessions.len()
        );
        for s in &state.sessions {
            println!(
                "  - id={} name='{}' pid={} vol={}% muted={} active={} peak={:.3}",
                s.id, s.name, s.pid, s.volume, s.muted, s.active, s.peak
            );
        }
        assert!(state.master_volume <= 100);
    }
}

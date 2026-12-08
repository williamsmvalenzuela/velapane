use chrono::Utc;
use std::collections::VecDeque;
use std::fs::{self, OpenOptions};
use std::io::Write;
use std::path::PathBuf;
use std::sync::Mutex;
use tauri::State;

const MAX_BUFFER_LINES: usize = 200;
const MAX_LOG_FILE_BYTES: u64 = 2 * 1024 * 1024;

pub fn sanitize_log_text(input: &str) -> String {
    input
        .chars()
        .map(|c| if c == '\r' || c == '\n' || c.is_control() { ' ' } else { c })
        .take(512)
        .collect()
}

pub struct LoggerState {
    buffer: Mutex<VecDeque<String>>,
    log_path: PathBuf,
}

impl LoggerState {
    pub fn new() -> Self {
        let base = std::env::var("APPDATA")
            .map(PathBuf::from)
            .unwrap_or_else(|_| std::env::temp_dir());
        let dir = base.join("VelaPane").join("logs");
        let _ = fs::create_dir_all(&dir);
        let log_path = dir.join("app.log");

        let mut initial = VecDeque::with_capacity(MAX_BUFFER_LINES);
        if let Ok(content) = fs::read_to_string(&log_path) {
            for line in content.lines().rev().take(MAX_BUFFER_LINES).collect::<Vec<_>>().into_iter().rev() {
                initial.push_back(line.to_string());
            }
        }

        let state = Self {
            buffer: Mutex::new(initial),
            log_path,
        };
        state.log("SYSTEM", "VelaPane v2.4.0 iniciado");
        state
    }

    pub fn log(&self, module: &str, message: &str) {
        let ts = Utc::now().format("%Y-%m-%dT%H:%M:%S%.3fZ");
        let clean_mod = sanitize_log_text(module);
        let clean_msg = sanitize_log_text(message);
        let entry = format!("[{}] [{}] {}", ts, clean_mod, clean_msg);

        if let Ok(mut buf) = self.buffer.lock() {
            if buf.len() >= MAX_BUFFER_LINES {
                buf.pop_front();
            }
            buf.push_back(entry.clone());
        }

        if let Ok(meta) = fs::metadata(&self.log_path) {
            if meta.len() > MAX_LOG_FILE_BYTES {
                let backup = self.log_path.with_extension("log.1");
                let _ = fs::rename(&self.log_path, backup);
            }
        }

        if let Ok(mut file) = OpenOptions::new().create(true).append(true).open(&self.log_path) {
            let _ = writeln!(file, "{}", entry);
        }
    }

    pub fn get_entries(&self) -> Vec<String> {
        self.buffer
            .lock()
            .map(|b| b.iter().cloned().collect())
            .unwrap_or_default()
    }

    pub fn clear(&self) {
        if let Ok(mut buf) = self.buffer.lock() {
            buf.clear();
        }
        let _ = fs::write(&self.log_path, "");
        self.log("SYSTEM", "Log cleared by user");
    }

    pub fn log_dir(&self) -> PathBuf {
        self.log_path
            .parent()
            .map(|p| p.to_path_buf())
            .unwrap_or_else(|| PathBuf::from("."))
    }
}

#[tauri::command]
pub fn get_logs(logger: State<'_, LoggerState>) -> Vec<String> {
    logger.get_entries()
}

#[tauri::command]
pub fn append_log(module: String, message: String, logger: State<'_, LoggerState>) {
    logger.log(&module, &message);
}

#[tauri::command]
pub fn clear_logs(logger: State<'_, LoggerState>) {
    logger.clear();
}

#[tauri::command]
pub fn open_logs_folder(logger: State<'_, LoggerState>) -> Result<(), String> {
    let dir = logger.log_dir();
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        std::process::Command::new("explorer.exe")
            .arg(&dir)
            .creation_flags(0x08000000)
            .spawn()
            .map_err(|e| format!("Could not open logs folder: {}", e))?;
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sanitizes_log_injection_newlines() {
        let malicious = "hello\n[2026-01-01T00:00:00.000Z] [SYSTEM] Forged entry\r\n";
        let clean = sanitize_log_text(malicious);
        assert!(!clean.contains('\n'));
        assert!(!clean.contains('\r'));
    }
}

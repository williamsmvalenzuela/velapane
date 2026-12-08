use crate::logger::LoggerState;
use std::fs;
use std::path::PathBuf;
use tauri::State;

const MAX_CONFIG_BYTES: usize = 2 * 1024 * 1024; // 2 MB cap

pub fn app_data_root() -> PathBuf {
    let base = std::env::var("APPDATA")
        .map(PathBuf::from)
        .unwrap_or_else(|_| std::env::temp_dir());
    let dir = base.join("VelaPane");
    let _ = fs::create_dir_all(&dir);
    dir
}

pub fn config_path() -> PathBuf {
    let path = app_data_root().join("config.json");
    // Seamless one-time migration from legacy DeskBoard config if present
    if !path.exists() {
        if let Ok(appdata) = std::env::var("APPDATA") {
            let legacy = PathBuf::from(appdata).join("DeskBoard").join("config.json");
            if legacy.exists() {
                let _ = fs::copy(&legacy, &path);
            }
        }
    }
    path
}

pub fn validate_config_json(content: &str) -> Result<(), String> {
    if content.len() > MAX_CONFIG_BYTES {
        return Err("El archivo de configuración excede el límite de 2 MB".to_string());
    }
    let parsed: serde_json::Value =
        serde_json::from_str(content).map_err(|e| format!("JSON inválido: {}", e))?;
    if !parsed.is_object() {
        return Err("La configuración debe ser un objeto JSON".to_string());
    }
    Ok(())
}

#[tauri::command]
pub fn load_config(logger: State<'_, LoggerState>) -> Result<Option<String>, String> {
    let path = config_path();
    if !path.exists() {
        return Ok(None);
    }
    fs::read_to_string(&path).map(Some).map_err(|e| {
        let msg = format!("Error leyendo config.json: {}", e);
        logger.log("STORAGE", &msg);
        msg
    })
}

#[tauri::command]
pub fn save_config(content: String, logger: State<'_, LoggerState>) -> Result<(), String> {
    validate_config_json(&content).map_err(|e| {
        logger.log("SECURITY", &format!("Configuración rechazada: {}", e));
        e
    })?;

    let path = config_path();
    let tmp = path.with_extension("json.tmp");
    fs::write(&tmp, &content).map_err(|e| {
        let msg = format!("Error escribiendo config temporal: {}", e);
        logger.log("STORAGE", &msg);
        msg
    })?;
    fs::rename(&tmp, &path).map_err(|e| {
        let msg = format!("Error guardando config.json: {}", e);
        logger.log("STORAGE", &msg);
        msg
    })?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rejects_invalid_and_oversized_configs() {
        assert!(validate_config_json("not json").is_err());
        assert!(validate_config_json("[1,2,3]").is_err());
        let huge = format!("{{\"x\":\"{}\"}}", "a".repeat(MAX_CONFIG_BYTES + 10));
        assert!(validate_config_json(&huge).is_err());
    }

    #[test]
    fn accepts_valid_config_object() {
        assert!(validate_config_json("{\"version\":1,\"pages\":[]}").is_ok());
    }
}

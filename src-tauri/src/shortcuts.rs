use crate::logger::LoggerState;
use std::path::Path;
use tauri::State;

#[derive(Debug, PartialEq, Eq)]
pub enum ResolvedTarget {
    Url(String),
    Folder(String),
    Executable(String),
}

fn expand_safe_env_vars(input: &str) -> String {
    let mut out = input.to_string();
    for var in ["USERPROFILE", "LOCALAPPDATA", "APPDATA", "WINDIR"] {
        let token = format!("%{}%", var);
        if out.contains(&token) {
            if let Ok(val) = std::env::var(var) {
                out = out.replace(&token, &val);
            }
        }
    }
    out
}

/// Validates and classifies a shortcut target without invoking any shell interpreter.
/// Blocks command injection metacharacters, control characters, and dangerous URI schemes.
pub fn validate_and_resolve_target(raw: &str) -> Result<ResolvedTarget, String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Err("La ruta o URL del atajo está vacía".to_string());
    }
    if trimmed.len() > 1024 {
        return Err("La ruta o URL excede la longitud máxima permitida".to_string());
    }
    if trimmed.chars().any(|c| c.is_control()) {
        return Err("Caracteres de control no permitidos en el atajo".to_string());
    }

    let lower = trimmed.to_ascii_lowercase();
    if lower.starts_with("http://") || lower.starts_with("https://") {
        // Basic structural check: no whitespace or quotes in URLs
        if trimmed.chars().any(|c| c.is_whitespace() || c == '"' || c == '\'' || c == '<' || c == '>') {
            return Err("URL inválida".to_string());
        }
        return Ok(ResolvedTarget::Url(trimmed.to_string()));
    }

    // Block dangerous URI schemes (javascript:, file:, vbscript:, ms-msdt:, data:, etc.)
    if let Some(colon_idx) = trimmed.find(':') {
        // Allow only Windows drive letters like C:\... (colon at index 1)
        if colon_idx != 1 {
            return Err("Esquema URI no permitido; solo se admiten http://, https:// o rutas locales".to_string());
        }
    }

    // Block shell metacharacters that could be abused
    const FORBIDDEN: &[char] = &['&', '|', ';', '`', '<', '>', '"', '\''];
    if trimmed.chars().any(|c| FORBIDDEN.contains(&c)) {
        return Err("Caracteres no permitidos en la ruta del atajo".to_string());
    }

    let expanded = expand_safe_env_vars(trimmed);
    let path = Path::new(&expanded);
    if path.is_dir() {
        return Ok(ResolvedTarget::Folder(expanded));
    }

    Ok(ResolvedTarget::Executable(expanded))
}

#[tauri::command]
pub fn launch_shortcut(
    target: String,
    args: Option<String>,
    logger: State<'_, LoggerState>,
) -> Result<(), String> {
    let resolved = validate_and_resolve_target(&target).map_err(|e| {
        logger.log("SECURITY", &format!("Atajo bloqueado: {}", e));
        e
    })?;

    if let Some(ref a) = args {
        if a.chars().any(|c| c.is_control() || matches!(c, '&' | '|' | ';' | '`' | '<' | '>')) {
            let msg = "Argumentos no permitidos en el atajo".to_string();
            logger.log("SECURITY", &msg);
            return Err(msg);
        }
    }

    logger.log("SHORTCUT", &format!("Ejecutando atajo: {}", target.trim()));

    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x08000000;

        match resolved {
            ResolvedTarget::Url(url) | ResolvedTarget::Folder(url) => {
                std::process::Command::new("explorer.exe")
                    .arg(&url)
                    .creation_flags(CREATE_NO_WINDOW)
                    .spawn()
                    .map_err(|e| {
                        let msg = format!("Error abriendo '{}': {}", url, e);
                        logger.log("SHORTCUT", &msg);
                        msg
                    })?;
            }
            ResolvedTarget::Executable(exe) => {
                let mut cmd = std::process::Command::new(&exe);
                if let Some(a) = args {
                    for part in a.split_whitespace() {
                        cmd.arg(part);
                    }
                }
                cmd.creation_flags(CREATE_NO_WINDOW).spawn().map_err(|e| {
                    let msg = format!("Error ejecutando '{}': {}", exe, e);
                    logger.log("SHORTCUT", &msg);
                    msg
                })?;
            }
        }
    }

    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rejects_command_injection_payloads() {
        let payloads = [
            "calc.exe & whoami",
            "notepad.exe && powershell -c id",
            "wt.exe | findstr foo",
            "calc.exe; echo pwned",
            "calc.exe `whoami`",
            "calc.exe > out.txt",
            "calc.exe\nwhoami",
            "calc.exe\0evil",
            "\"calc.exe\"",
        ];
        for p in payloads {
            assert!(
                validate_and_resolve_target(p).is_err(),
                "Payload should have been rejected: {}",
                p
            );
        }
    }

    #[test]
    fn rejects_dangerous_uri_schemes() {
        let schemes = [
            "javascript:alert(1)",
            "file:///C:/Windows/System32/cmd.exe",
            "ms-msdt:/id PCWDiagnostic",
            "vbscript:msgbox(1)",
            "data:text/html,<script>alert(1)</script>",
            "https://example.com/\" onclick=alert(1)",
        ];
        for s in schemes {
            assert!(
                validate_and_resolve_target(s).is_err(),
                "URI should have been rejected: {}",
                s
            );
        }
    }

    #[test]
    fn accepts_safe_urls_apps_and_env_folders() {
        assert_eq!(
            validate_and_resolve_target("https://github.com/williamsmvalenzuela/velapane").unwrap(),
            ResolvedTarget::Url("https://github.com/williamsmvalenzuela/velapane".to_string())
        );
        assert_eq!(
            validate_and_resolve_target("taskmgr.exe").unwrap(),
            ResolvedTarget::Executable("taskmgr.exe".to_string())
        );
        assert!(validate_and_resolve_target("%USERPROFILE%\\Downloads").is_ok());
    }
}

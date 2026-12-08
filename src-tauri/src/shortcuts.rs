use crate::logger::LoggerState;
use std::collections::HashMap;
use std::path::Path;
use std::sync::{Mutex, OnceLock};
use tauri::State;

static ICON_CACHE: OnceLock<Mutex<HashMap<String, Option<String>>>> = OnceLock::new();

fn icon_cache() -> &'static Mutex<HashMap<String, Option<String>>> {
    ICON_CACHE.get_or_init(|| Mutex::new(HashMap::new()))
}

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

#[cfg(windows)]
fn extract_windows_icons_batch(targets: &[String]) -> HashMap<String, Option<String>> {
    use std::io::Write;
    use std::os::windows::process::CommandExt;
    use std::process::{Command, Stdio};

    const CREATE_NO_WINDOW: u32 = 0x08000000;
    let mut results: HashMap<String, Option<String>> = HashMap::new();
    if targets.is_empty() {
        return results;
    }

    // PowerShell script reads newline-separated targets from stdin (no interpolation -> injection-safe),
    // resolves executables via PATH/App Paths if needed, extracts 32x32 Shell icons via SHGetFileInfo,
    // and outputs JSON { target: "data:image/png;base64,..." }.
    const PS_SCRIPT: &str = r#"
$ErrorActionPreference = 'SilentlyContinue'
Add-Type -AssemblyName System.Drawing
$cs = @"
using System;
using System.Runtime.InteropServices;
public static class ShellIconHelper {
    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    public struct SHFILEINFO {
        public IntPtr hIcon;
        public int iIcon;
        public uint dwAttributes;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 260)]
        public string szDisplayName;
        [MarshalAs(UnmanagedType.ByValTStr, SizeConst = 80)]
        public string szTypeName;
    }
    [DllImport("shell32.dll", CharSet = CharSet.Unicode)]
    public static extern IntPtr SHGetFileInfo(string pszPath, uint dwFileAttributes, ref SHFILEINFO psfi, uint cbFileInfo, uint uFlags);
    [DllImport("user32.dll", SetLastError = true)]
    public static extern bool DestroyIcon(IntPtr hIcon);
    public const uint SHGFI_ICON = 0x000000100;
    public const uint SHGFI_LARGEICON = 0x000000000;
    public const uint SHGFI_USEFILEATTRIBUTES = 0x000000010;
    public const uint FILE_ATTRIBUTE_NORMAL = 0x00000080;
}
"@
Add-Type -TypeDefinition $cs -Language CSharp

function Resolve-TargetPath([string]$t) {
    $expanded = [Environment]::ExpandEnvironmentVariables($t.Trim())
    if (Test-Path -LiteralPath $expanded) { return $expanded }
    $cmd = Get-Command $expanded -CommandType Application -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($cmd -and $cmd.Source) { return $cmd.Source }
    $sys32 = Join-Path $env:WINDIR "System32\$expanded"
    if (Test-Path -LiteralPath $sys32) { return $sys32 }
    $winDir = Join-Path $env:WINDIR $expanded
    if (Test-Path -LiteralPath $winDir) { return $winDir }
    foreach ($root in @("HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths", "HKCU:\SOFTWARE\Microsoft\Windows\CurrentVersion\App Paths")) {
        $p = (Get-ItemProperty -Path (Join-Path $root $expanded) -ErrorAction SilentlyContinue).'(default)'
        if ($p) {
            $clean = $p.Trim('"')
            if (Test-Path -LiteralPath $clean) { return $clean }
        }
    }
    return $expanded
}

$inputText = [Console]::In.ReadToEnd()
$lines = $inputText -split "`r?`n" | Where-Object { $_.Trim().Length -gt 0 }
$out = @{}

foreach ($raw in $lines) {
    try {
        $resolved = Resolve-TargetPath $raw
        $shfi = New-Object ShellIconHelper+SHFILEINFO
        $flags = [ShellIconHelper]::SHGFI_ICON -bor [ShellIconHelper]::SHGFI_LARGEICON
        if (-not (Test-Path -LiteralPath $resolved)) {
            $flags = $flags -bor [ShellIconHelper]::SHGFI_USEFILEATTRIBUTES
        }
        $res = [ShellIconHelper]::SHGetFileInfo($resolved, [ShellIconHelper]::FILE_ATTRIBUTE_NORMAL, [ref]$shfi, [uint32][Runtime.InteropServices.Marshal]::SizeOf($shfi), $flags)
        if ($res -ne [IntPtr]::Zero -and $shfi.hIcon -ne [IntPtr]::Zero) {
            try {
                $ico = [System.Drawing.Icon]::FromHandle($shfi.hIcon)
                $bmp = $ico.ToBitmap()
                $ms = New-Object System.IO.MemoryStream
                $bmp.Save($ms, [System.Drawing.Imaging.ImageFormat]::Png)
                $b64 = [Convert]::ToBase64String($ms.ToArray())
                $out[$raw] = "data:image/png;base64,$b64"
                $ms.Dispose()
                $bmp.Dispose()
                $ico.Dispose()
            } finally {
                [void][ShellIconHelper]::DestroyIcon($shfi.hIcon)
            }
        }
    } catch {
        # ignore individual failures
    }
}
$out | ConvertTo-Json -Compress
"#;

    let mut child = match Command::new("powershell.exe")
        .args(["-NoProfile", "-NonInteractive", "-WindowStyle", "Hidden", "-Command", PS_SCRIPT])
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .creation_flags(CREATE_NO_WINDOW)
        .spawn()
    {
        Ok(c) => c,
        Err(_) => return results,
    };

    if let Some(mut stdin) = child.stdin.take() {
        let payload = targets.join("\n");
        let _ = stdin.write_all(payload.as_bytes());
    }

    if let Ok(output) = child.wait_with_output() {
        if output.status.success() {
            let stdout = String::from_utf8_lossy(&output.stdout);
            if let Ok(parsed) = serde_json::from_str::<HashMap<String, String>>(stdout.trim()) {
                for t in targets {
                    results.insert(t.clone(), parsed.get(t).cloned());
                }
                return results;
            }
        }
    }

    for t in targets {
        results.entry(t.clone()).or_insert(None);
    }
    results
}

#[tauri::command]
pub async fn get_shortcut_icons(
    targets: Vec<String>,
    logger: State<'_, LoggerState>,
) -> Result<HashMap<String, String>, String> {
    let mut out: HashMap<String, String> = HashMap::new();
    let mut missing: Vec<String> = Vec::new();

    {
        let cache = icon_cache().lock().map_err(|e| e.to_string())?;
        for raw in targets.into_iter().take(64) {
            let trimmed = raw.trim().to_string();
            if trimmed.is_empty() {
                continue;
            }
            // Skip web URLs (handled via favicon on frontend) and invalid targets
            if matches!(validate_and_resolve_target(&trimmed), Ok(ResolvedTarget::Url(_)) | Err(_)) {
                continue;
            }
            if let Some(cached) = cache.get(&trimmed) {
                if let Some(uri) = cached {
                    out.insert(trimmed, uri.clone());
                }
            } else if !missing.contains(&trimmed) {
                missing.push(trimmed);
            }
        }
    }

    if !missing.is_empty() {
        let to_fetch = missing.clone();
        #[cfg(windows)]
        let fetched = tokio::task::spawn_blocking(move || extract_windows_icons_batch(&to_fetch))
            .await
            .map_err(|e| e.to_string())?;
        #[cfg(not(windows))]
        let fetched: HashMap<String, Option<String>> = HashMap::new();

        let mut extracted_count = 0usize;
        if let Ok(mut cache) = icon_cache().lock() {
            for (k, v) in fetched {
                if let Some(ref uri) = v {
                    out.insert(k.clone(), uri.clone());
                    extracted_count += 1;
                }
                cache.insert(k, v);
            }
        }
        logger.log(
            "SHORTCUT",
            &format!("Íconos nativos resueltos: {}/{}", extracted_count, missing.len()),
        );
    }

    Ok(out)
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

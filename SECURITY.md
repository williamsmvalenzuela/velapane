# Security Policy

## Security Architecture

VelaPane follows a defense-in-depth approach for desktop security:

1. **No Shell Execution for Shortcuts (`src-tauri/src/shortcuts.rs`):**
   - Shortcuts never invoke `cmd.exe /C` or PowerShell.
   - All shortcut targets are strictly validated before execution: control characters, shell metacharacters (`&`, `|`, `;`, `` ` ``, `<`, `>`, quotes), and dangerous URI schemes (`javascript:`, `file:`, `vbscript:`, `ms-msdt:`, `data:`) are rejected and logged.
   - Only `http://`, `https://`, local directories, and direct executable paths are permitted.
2. **Strict External API Input Validation (`src-tauri/src/market.rs`):**
   - Market symbols are restricted to an ASCII allowlist (`[A-Za-z0-9.\-^=]`, max 16 chars, no `..`) to prevent URL path traversal and query injection.
   - Weather city queries reject control characters and enforce a length cap.
3. **Content Security Policy & Sandboxed Embeds (`tauri.conf.json`, `CustomEmbedWidget.tsx`):**
   - Strict CSP restricts scripts to `'self'` and IPC channels.
   - Custom HTML snippets render inside `<iframe sandbox="allow-scripts allow-forms allow-popups">` (without `allow-same-origin`).
   - Custom Web URLs enforce `http://` or `https://` schemes only.
4. **Storage & Log Hardening (`storage.rs`, `logger.rs`):**
   - Configuration writes validate JSON structure, cap payload size at 2 MB, and use atomic temp-file replacement.
   - Log entries strip `\r`, `\n`, and control characters to prevent log injection.
5. **Automated Adversarial Testing:**
   - Run `cargo test --lib` inside `src-tauri/` to verify command-injection, URI-scheme, ticker-injection, oversized-config, and log-forging defenses.

## Reporting a Vulnerability

If you discover a security vulnerability, please **do not** open a public issue with exploit details. Instead, open a private security advisory on GitHub or contact the maintainer directly. We aim to acknowledge reports within 48 hours.

<p align="center">
  <img src="public/logo.svg" width="84" alt="VelaPane logo" />
</p>

<h1 align="center">VelaPane</h1>

<p align="center">
  <b>Open-source, customizable second-screen desktop dashboard for Windows.</b><br />
  Built with Tauri v2 (Rust) + React + TypeScript + Tailwind CSS.<br />
  No cloud account, no Docker, no telemetry — just a single ~5 MB native executable.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Windows-10%20%2F%2011-0078D6?style=flat-square" alt="Windows 10/11" />
  <img src="https://img.shields.io/badge/Tauri-v2%20(Rust)-FFC131?style=flat-square" alt="Tauri v2" />
  <img src="https://img.shields.io/badge/Languages-EN%20%7C%20ES-38BDF8?style=flat-square" alt="English & Spanish" />
  <img src="https://img.shields.io/badge/License-MIT-22C55E?style=flat-square" alt="MIT License" />
</p>

<p align="center">
  <img src="docs/screenshots/velapane-dashboard-en.jpg" alt="VelaPane live dashboard (English)" width="960" />
</p>

<details>
  <summary><b>Ver captura en Español / View Spanish UI screenshot</b></summary>
  <p align="center">
    <img src="docs/screenshots/velapane-dashboard-es.jpg" alt="VelaPane panel en vivo (Español)" width="960" />
  </p>
</details>

---

## Features

- **Second-Monitor Native Mode:** Automatically remembers your target monitor (`M1` / `M2`), borderless or bordered window state, maximize/restore, and lives cleanly in the **Windows System Tray** (`skipTaskbar: true`) with optional **Start with Windows (minimized)**.
- **Free 2D Modular Layout:** Click **Edit** (`Editar`) to drag widgets freely anywhere on a 12-column canvas (no forced vertical gravity) and resize vertically, horizontally, or diagonally from all 8 edges and corners. Includes **Undo** for accidental deletions, multiple customizable tabs (add, inline rename, delete), dark/light themes, custom accent color, and JSON export/import.
- **Bilingual UI (English & Spanish):** Switch seamlessly between **English** and **Español** in Settings.
- **Built-in Widgets:**
  - **Clock & Date:** Dual digital (`HH:MM:SS`) + minimalist live analog dial, atmospheric time-of-day backdrop, configurable local timezone, and optional second **World Clock**.
  - **Weather:** Dynamic day/night atmospheric sky (clear, stars, rain, storm, fog, snow), current temperature, humidity, color-coded **UV Index**, and **next 4 hours** forecast (Open-Meteo, no API key required).
  - **System Performance:** Silky 60 fps Canvas waveforms (non-blocking background GPU thread) with selectable metrics (**GPU** load/VRAM + thermal color scale, **RAM**, **Wi-Fi** down/up, **CPU**).
  - **BTC & Stocks Chart:** Smooth spline charts with real-time polling (5 s crypto / 10 s stocks), TradingView-aligned daily closes (`00:00 UTC` for crypto via Binance, `16:00 ET` regular close for US equities via Yahoo Finance), drag-to-reorder symbol pills, and edit-mode-only deletion to prevent accidental removals.
  - **Per-App Audio Mixer:** Native Windows Core Audio (`IAudioSessionManager2`) mixer for Master volume and every open app.
  - **Windows Shortcuts:** Pre-populated with common Windows folders and tools (`Downloads`, `Documents`, `Desktop`, `Explorer`, `Terminal`, `Task Manager`, `Calculator`, `Notepad`), automatic native Windows app/folder icon extraction (plus favicons for URLs), custom icon & color editor, drag-to-reorder tiles, and a frameless **Icons-only** mode.
  - **Timer & Stopwatch:** Run multiple countdown timers (with presets & chime) and stopwatches simultaneously.
  - **Custom Web / HTML:** Embed any `https://` URL or sandboxed HTML snippet without recompiling.
- **Persistent Diagnostics:** Rotating log at `%APPDATA%\VelaPane\logs\app.log` with an in-app Diagnostics viewer (**Copy Log**, **Clear**, **Open folder**).

---

## Quick Start (Build from Source)

### Prerequisites
- Windows 10/11 (WebView2 Runtime is built into Windows 11)
- [Node.js 20+](https://nodejs.org/)
- [Rust toolchain](https://rustup.rs/) (MSVC target)

### Development
```powershell
npm install
npm run tauri dev
```

### Production Release Build
```powershell
npm run tauri build -- --no-bundle
```
The standalone executable is generated at `src-tauri/target/release/velapane.exe`.

### Running Tests (Including Adversarial Security Tests)
```powershell
cd src-tauri
cargo test --lib
```

---

## Security & Privacy
VelaPane is designed to run **100% locally** with zero telemetry, zero accounts, and strict input validation against command injection, URI abuse, SSRF/ticker injection, and log forging.
- Read [SECURITY.md](SECURITY.md) for our threat model and vulnerability reporting process.
- Read [PRIVACY.md](PRIVACY.md) for the complete list of external public APIs and local files.
- Read [CONTRIBUTING.md](CONTRIBUTING.md) to learn how to add new modular widgets in minutes.

## License
Released under the [MIT License](LICENSE).

import { invoke } from '@tauri-apps/api/core';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { open as openDialog } from '@tauri-apps/plugin-dialog';
import type {
  AudioStatePayload,
  MarketQuote,
  MonitorInfo,
  SystemMetrics,
  WeatherData,
} from '../types/dashboard';

export function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

export async function getSystemMetrics(): Promise<SystemMetrics> {
  if (!isTauriRuntime()) {
    return {
      cpuPct: 24.5,
      ramUsedGb: 10.4,
      ramTotalGb: 16.0,
      ramPct: 65.0,
      gpu: {
        name: 'NVIDIA GeForce RTX 3060 Laptop GPU',
        utilizationPct: 32,
        memoryUsedMb: 1940,
        memoryTotalMb: 6144,
        temperatureC: 54,
        powerW: 28.4,
      },
      network: {
        adapter: 'Wi-Fi',
        downloadKbps: 1420,
        uploadKbps: 260,
      },
    };
  }
  return invoke<SystemMetrics>('get_system_metrics');
}

export async function getAudioSessions(): Promise<AudioStatePayload> {
  if (!isTauriRuntime()) {
    return {
      masterVolume: 72,
      masterMuted: false,
      sessions: [
        { id: 'exe:chrome', pid: 101, name: 'Google Chrome', volume: 85, muted: false, active: true, peak: 0.42 },
        { id: 'exe:spotify', pid: 102, name: 'Spotify', volume: 60, muted: false, active: true, peak: 0.35 },
        { id: 'exe:discord', pid: 103, name: 'Discord', volume: 100, muted: false, active: false, peak: 0 },
      ],
    };
  }
  return invoke<AudioStatePayload>('get_audio_sessions');
}

export async function setAppVolume(appId: string, volume: number): Promise<void> {
  if (!isTauriRuntime()) return;
  await invoke('set_app_volume', { appId, volume: Math.round(volume) });
}

export async function setAppMute(appId: string, muted: boolean): Promise<void> {
  if (!isTauriRuntime()) return;
  await invoke('set_app_mute', { appId, muted });
}

export async function setMasterVolume(volume: number): Promise<void> {
  if (!isTauriRuntime()) return;
  await invoke('set_master_volume', { volume: Math.round(volume) });
}

export async function setMasterMute(muted: boolean): Promise<void> {
  if (!isTauriRuntime()) return;
  await invoke('set_master_mute', { muted });
}

export async function fetchMarketChart(symbol: string, range: string): Promise<MarketQuote> {
  if (!isTauriRuntime()) {
    const base = symbol.includes('BTC') ? 96400 : 185;
    const pts = Array.from({ length: 30 }, (_, i) => ({
      ts: Date.now() / 1000 - (30 - i) * 300,
      price: base + Math.sin(i / 3) * (base * 0.012) + i * (base * 0.0004),
    }));
    const last = pts[pts.length - 1].price;
    return {
      symbol,
      name: symbol,
      currency: 'USD',
      price: last,
      previousClose: pts[0].price,
      change: last - pts[0].price,
      changePct: ((last - pts[0].price) / pts[0].price) * 100,
      points: pts,
    };
  }
  return invoke<MarketQuote>('fetch_market_chart', { symbol, range });
}

export async function fetchWeather(city: string): Promise<WeatherData> {
  if (!isTauriRuntime()) {
    return {
      city,
      country: 'Preview',
      temperature: 21.4,
      apparentTemperature: 20.8,
      humidity: 52,
      uvIndex: 4.5,
      weatherCode: 1,
      isDay: new Date().getHours() >= 7 && new Date().getHours() < 20,
      hourly: [
        { time: '2026-12-08T11:00', weatherCode: 1, temperature: 21, isDay: true },
        { time: '2026-12-08T12:00', weatherCode: 1, temperature: 23, isDay: true },
        { time: '2026-12-08T13:00', weatherCode: 0, temperature: 24, isDay: true },
        { time: '2026-12-08T14:00', weatherCode: 0, temperature: 25, isDay: true },
      ],
    };
  }
  return invoke<WeatherData>('fetch_weather', { city });
}

export async function launchShortcut(target: string, args?: string): Promise<void> {
  if (!isTauriRuntime()) {
    console.info('[Preview] Launch shortcut:', target, args);
    return;
  }
  await invoke('launch_shortcut', { target, args: args || null });
}

export async function getShortcutIcons(targets: string[]): Promise<Record<string, string>> {
  if (!isTauriRuntime() || targets.length === 0) return {};
  return invoke<Record<string, string>>('get_shortcut_icons', { targets });
}

export async function pickFileOrFolder(directory: boolean): Promise<string | null> {
  if (!isTauriRuntime()) return null;
  const result = await openDialog({
    directory,
    multiple: false,
    title: directory ? 'Seleccionar carpeta' : 'Seleccionar aplicación o archivo',
  });
  return typeof result === 'string' ? result : null;
}

export async function loadPersistedConfig(): Promise<string | null> {
  if (!isTauriRuntime()) {
    return localStorage.getItem('deskboard_config');
  }
  return invoke<string | null>('load_config');
}

export async function savePersistedConfig(content: string): Promise<void> {
  if (!isTauriRuntime()) {
    localStorage.setItem('deskboard_config', content);
    return;
  }
  await invoke('save_config', { content });
}

export async function getLogs(): Promise<string[]> {
  if (!isTauriRuntime()) {
    return [`[${new Date().toISOString()}] [PREVIEW] Modo navegador activo`];
  }
  return invoke<string[]>('get_logs');
}

export async function appendLog(module: string, message: string): Promise<void> {
  if (!isTauriRuntime()) return;
  await invoke('append_log', { module, message });
}

export async function clearLogs(): Promise<void> {
  if (!isTauriRuntime()) return;
  await invoke('clear_logs');
}

export async function openLogsFolder(): Promise<void> {
  if (!isTauriRuntime()) return;
  await invoke('open_logs_folder');
}

export async function listMonitors(): Promise<MonitorInfo[]> {
  if (!isTauriRuntime()) {
    return [
      { index: 0, name: 'DISPLAY1', width: 1536, height: 864, x: 0, y: 0, primary: true },
      { index: 1, name: 'DISPLAY2', width: 1536, height: 864, x: 1536, y: 0, primary: false },
    ];
  }
  return invoke<MonitorInfo[]>('list_monitors');
}

export async function moveToMonitor(index: number, borderless: boolean): Promise<void> {
  if (!isTauriRuntime()) return;
  await invoke('move_to_monitor', { index, borderless });
}

export async function setWindowMode(borderless: boolean): Promise<void> {
  if (!isTauriRuntime()) return;
  await invoke('set_window_mode', { borderless });
}

export async function toggleMaximizeWindow(): Promise<boolean> {
  if (!isTauriRuntime()) return true;
  return invoke<boolean>('toggle_maximize_window');
}

export async function minimizeWindow(): Promise<void> {
  if (!isTauriRuntime()) return;
  await getCurrentWindow().minimize();
}

export async function hideToTray(): Promise<void> {
  if (!isTauriRuntime()) return;
  await getCurrentWindow().hide();
}

export async function startWindowDragging(): Promise<void> {
  if (!isTauriRuntime()) return;
  await getCurrentWindow().startDragging();
}

export async function getAutostartEnabled(): Promise<boolean> {
  if (!isTauriRuntime()) return true;
  return invoke<boolean>('get_autostart_enabled');
}

export async function setAutostartEnabled(enabled: boolean): Promise<boolean> {
  if (!isTauriRuntime()) return enabled;
  return invoke<boolean>('set_autostart_enabled', { enabled });
}

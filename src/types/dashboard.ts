import type { ComponentType } from 'react';

export type WidgetType =
  | 'clock'
  | 'timers'
  | 'weather'
  | 'performance'
  | 'market-chart'
  | 'shortcuts'
  | 'audio-mixer'
  | 'custom-embed';

export interface ShortcutItem {
  id: string;
  label: string;
  target: string;
  args?: string;
  kind: 'app' | 'folder' | 'url';
  color?: string;
  customIcon?: string;
}

export interface WidgetInstance {
  id: string;
  type: WidgetType;
  title?: string;
  x: number;
  y: number;
  w: number;
  h: number;
  config: Record<string, unknown>;
}

export interface DashboardPage {
  id: string;
  name: string;
  widgets: WidgetInstance[];
}

export interface DeskBoardConfig {
  version: number;
  language?: 'es' | 'en';
  theme: 'dark' | 'light';
  accentColor: string;
  borderless: boolean;
  monitorIndex: number | null;
  activePageId: string;
  pages: DashboardPage[];
}

export interface MonitorInfo {
  index: number;
  name: string;
  width: number;
  height: number;
  x: number;
  y: number;
  primary: boolean;
}

export interface GpuMetrics {
  name: string;
  utilizationPct: number;
  memoryUsedMb: number;
  memoryTotalMb: number;
  temperatureC: number;
  powerW: number;
}

export interface NetworkMetrics {
  adapter: string;
  downloadKbps: number;
  uploadKbps: number;
}

export interface SystemMetrics {
  cpuPct: number;
  ramUsedGb: number;
  ramTotalGb: number;
  ramPct: number;
  gpu: GpuMetrics | null;
  network: NetworkMetrics;
}

export interface AudioAppSession {
  id: string;
  pid: number;
  name: string;
  volume: number;
  muted: boolean;
  active: boolean;
  peak: number;
}

export interface AudioStatePayload {
  masterVolume: number;
  masterMuted: boolean;
  sessions: AudioAppSession[];
}

export interface ChartPoint {
  ts: number;
  price: number;
}

export interface MarketQuote {
  symbol: string;
  name: string;
  currency: string;
  price: number;
  previousClose: number;
  change: number;
  changePct: number;
  points: ChartPoint[];
}

export interface WeatherHour {
  time: string;
  weatherCode: number;
  temperature: number;
  isDay: boolean;
}

export interface WeatherData {
  city: string;
  country: string;
  temperature: number;
  apparentTemperature: number;
  humidity: number;
  uvIndex: number;
  weatherCode: number;
  isDay: boolean;
  hourly: WeatherHour[];
}

export interface WidgetProps {
  widget: WidgetInstance;
  editMode: boolean;
  onUpdateConfig: (patch: Record<string, unknown>) => void;
}

export interface WidgetDefinition {
  type: WidgetType;
  name: string;
  description: string;
  defaultW: number;
  defaultH: number;
  minW: number;
  minH: number;
  defaultConfig: Record<string, unknown>;
  component: ComponentType<WidgetProps>;
}

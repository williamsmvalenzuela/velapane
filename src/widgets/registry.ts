import { DEFAULT_SHORTCUTS } from '../lib/defaults';
import type { WidgetDefinition, WidgetType } from '../types/dashboard';
import { AudioMixerWidget } from './AudioMixerWidget';
import { ClockWidget } from './ClockWidget';
import { CustomEmbedWidget } from './CustomEmbedWidget';
import { MarketChartWidget } from './MarketChartWidget';
import { PerformanceWidget } from './PerformanceWidget';
import { ShortcutsWidget } from './ShortcutsWidget';
import { TimersWidget } from './TimersWidget';
import { WeatherWidget } from './WeatherWidget';

export const WIDGET_REGISTRY: Record<WidgetType, WidgetDefinition> = {
  clock: {
    type: 'clock',
    name: 'Reloj y Fecha',
    description: 'Hora digital en formato tabular con fecha local.',
    defaultW: 3,
    defaultH: 3,
    minW: 2,
    minH: 1,
    defaultConfig: { showSeconds: true, hour12: false },
    component: ClockWidget,
  },
  timers: {
    type: 'timers',
    name: 'Temporizador y Cronómetro',
    description: 'Crea varios temporizadores y cronómetros funcionando al mismo tiempo.',
    defaultW: 4,
    defaultH: 4,
    minW: 3,
    minH: 2,
    defaultConfig: { items: [] },
    component: TimersWidget,
  },
  weather: {
    type: 'weather',
    name: 'Clima',
    description: 'Temperatura actual, humedad, viento y pronóstico de 4 días (Open-Meteo).',
    defaultW: 3,
    defaultH: 3,
    minW: 2,
    minH: 2,
    defaultConfig: { city: 'Santiago' },
    component: WeatherWidget,
  },
  performance: {
    type: 'performance',
    name: 'Rendimiento (GPU, RAM, Wi-Fi, CPU)',
    description: 'Métricas en tiempo real con gráficos sparkline nativos.',
    defaultW: 6,
    defaultH: 4,
    minW: 3,
    minH: 2,
    defaultConfig: { refreshMs: 2000 },
    component: PerformanceWidget,
  },
  'market-chart': {
    type: 'market-chart',
    name: 'Gráfico BTC y Acciones',
    description: 'Cotización y gráfico interactivo de criptomonedas y acciones.',
    defaultW: 6,
    defaultH: 5,
    minW: 3,
    minH: 2,
    defaultConfig: {
      symbols: ['BTC-USD', 'ETH-USD', 'NVDA', 'AAPL', 'MSFT', 'SPY'],
      activeSymbol: 'BTC-USD',
      range: '1d',
    },
    component: MarketChartWidget,
  },
  shortcuts: {
    type: 'shortcuts',
    name: 'Atajos Windows',
    description: 'Botones rápidos para abrir aplicaciones, carpetas o enlaces.',
    defaultW: 6,
    defaultH: 2,
    minW: 2,
    minH: 1,
    defaultConfig: { items: DEFAULT_SHORTCUTS },
    component: ShortcutsWidget,
  },
  'audio-mixer': {
    type: 'audio-mixer',
    name: 'Audio por Aplicación',
    description: 'Control de volumen maestro y por cada aplicación abierta en Windows.',
    defaultW: 6,
    defaultH: 4,
    minW: 3,
    minH: 2,
    defaultConfig: { refreshMs: 3000 },
    component: AudioMixerWidget,
  },
  'custom-embed': {
    type: 'custom-embed',
    name: 'Web / HTML Personalizado',
    description: 'Incrusta cualquier URL (TradingView, web app) o código HTML propio.',
    defaultW: 6,
    defaultH: 5,
    minW: 2,
    minH: 2,
    defaultConfig: { mode: 'url', url: '', html: '' },
    component: CustomEmbedWidget,
  },
};

export const WIDGET_LIST: WidgetDefinition[] = Object.values(WIDGET_REGISTRY);

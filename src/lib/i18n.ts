import { createContext, useContext } from 'react';

export type Language = 'es' | 'en';

export function detectDefaultLanguage(): Language {
  if (typeof navigator !== 'undefined' && navigator.language?.toLowerCase().startsWith('es')) {
    return 'es';
  }
  return 'en';
}

const MESSAGES = {
  es: {
    // TopBar
    widget: 'Widget',
    edit: 'Editar',
    doneEditing: 'Listo',
    undo: 'Deshacer',
    addTab: 'Agregar nueva pestaña',
    renameTabHint: 'Doble clic para renombrar pestaña',
    renameTab: 'Renombrar',
    deleteTab: 'Eliminar',
    moveToMonitor: 'Mover a Monitor',
    toggleBorderlessOff: 'Cambiar a ventana con bordes',
    toggleBorderlessOn: 'Cambiar a sin bordes',
    diagnostics: 'Diagnóstico y registro de eventos',
    settings: 'Ajustes y temas',
    hideToTray: 'Ocultar en la bandeja del sistema',
    maximizeRestore: 'Maximizar / Restaurar',
    emptyPage: 'Esta página aún no tiene widgets.',
    addFirstWidget: 'Agregar primer widget',
    configureWidget: 'Configurar widget',
    deleteWidget: 'Eliminar widget',
    newPagePrefix: 'Página',

    // Modals
    addWidgetTitle: 'Agregar widget',
    addWidgetSubtitle: 'Elige un widget modular para añadirlo a la página actual',
    initialSize: 'Tamaño inicial',
    visibleTitle: 'Título visible',
    cancel: 'Cancelar',
    save: 'Guardar',
    settingsTitle: 'Ajustes',
    language: 'Idioma',
    autostartTitle: 'Iniciar con Windows (minimizado)',
    autostartSubtitle: 'Arranca oculto en la bandeja al iniciar sesión',
    theme: 'Tema',
    dark: 'Oscuro',
    light: 'Claro',
    accentColor: 'Color de acento',
    backupReset: 'Respaldo y diseño',
    exportJson: 'Exportar JSON',
    importJson: 'Importar JSON',
    reset: 'Restablecer',
    diagTitle: 'Diagnóstico y Registro de Eventos',
    diagPath: 'Archivo persistente en %APPDATA%\\VelaPane\\logs\\app.log',
    copyLog: 'Copiar Registro',
    copied: 'Copiado',
    clear: 'Limpiar',
    openFolder: 'Abrir carpeta',
    noEvents: 'Sin eventos registrados.',

    // Clock
    goodMorning: 'Buenos días',
    goodAfternoon: 'Buenas tardes',
    sunset: 'Atardecer',
    goodNight: 'Buenas noches',
    localTime: 'Hora local',
    localTimeZone: 'Zona horaria local',
    systemAuto: 'Automática (sistema)',
    showSeconds: 'Mostrar segundos',
    format12h: 'Formato 12 horas (AM/PM)',
    showWorldClock: 'Mostrar segunda hora mundial',
    worldTimeZone: 'Zona horaria mundial',
    displayName: 'Nombre visible',

    // Weather
    city: 'Ciudad',
    cityPlaceholder: 'Ej. Madrid, Nueva York, Santiago...',
    loadingWeather: 'Cargando clima de',
    retry: 'Reintentar',
    wxClearDay: 'Despejado',
    wxClearNight: 'Noche despejada',
    wxCloudy: 'Nublado',
    wxCloudyNight: 'Noche nublada',
    wxPartlyCloudy: 'Parcialmente nublado',
    wxFog: 'Niebla',
    wxDrizzle: 'Llovizna',
    wxRain: 'Lluvia',
    wxSnow: 'Nieve',
    wxStorm: 'Tormenta',
    uvLow: 'Bajo',
    uvMod: 'Mod',
    uvHigh: 'Alto',
    uvVeryHigh: 'Muy alto',
    uvExtreme: 'Extremo',

    // Performance
    readingSensors: 'Leyendo sensores del sistema...',
    visibleMetrics: 'Métricas visibles',
    refreshInterval: 'Intervalo de actualización (ms)',
    memory: 'Memoria',
    download: 'Bajada',
    upload: 'Subida',
    processor: 'Procesador',
    total: 'Total',
    noNvidia: 'Sin NVIDIA',
    gpuOpt: 'Óptima',
    gpuWarm: 'Tibia',
    gpuHot: 'Caliente',
    gpuHigh: 'Alta',

    // Market
    symbolsLabel: 'Símbolos (separados por coma — Yahoo / Binance)',
    loadingMarket: 'Cargando datos de mercado...',
    noData: 'Sin datos disponibles',
    max: 'Máx',
    min: 'Mín',
    range1y: '1A',

    // Shortcuts
    newItem: 'Nuevo',
    add: 'Agregar',
    namePlaceholder: 'Nombre (ej. VS Code, Documentos)',
    targetPlaceholder: 'Ruta .exe, carpeta o https://...',
    app: 'App',
    folder: 'Carpeta',
    web: 'Web',
    iconsOnly: 'Solo íconos (ocultar nombres)',
    hideNames: 'Solo íconos',
    showNames: 'Con nombres',
    editShortcut: 'Editar atajo',
    customIcon: 'Ícono personalizado',
    chooseImage: 'Elegir imagen',
    resetIcon: 'Usar ícono automático',
    accentSwatch: 'Color',

    // Audio
    detectingAudio: 'Detectando sesiones de audio...',
    master: 'Maestro',
    noAudioApps: 'No hay aplicaciones reproduciendo audio ahora',

    // Timers
    addTimer: '+ Temporizador',
    addStopwatch: '+ Cronómetro',
    activeCount: 'activos',
    activeSingle: 'activo',
    timerLabelPlaceholder: 'Etiqueta (ej. Pomodoro, Café, Reunión)',
    start: 'Iniciar',
    timersEmpty: 'Crea varios temporizadores o cronómetros simultáneos.',
    finished: 'Finalizado',
    timer: 'Temporizador',
    stopwatch: 'Cronómetro',

    // Custom Embed
    mode: 'Modo',
    embedUrl: 'Incrustar URL (iframe)',
    embedHtml: 'Código HTML personalizado',
    goAndSave: 'Ir y guardar',
    embedEmptyUrl: 'Escribe una URL arriba y pulsa "Ir y guardar" para recordar siempre esta página web.',
    embedEmptyHtml: 'Configura tu código HTML personalizado desde el ícono de ajustes del widget.',
    invalidUrl: 'Solo se permiten URLs http:// o https://',
    refresh: 'Actualizar',
    mute: 'Silenciar',
    unmute: 'Activar sonido',
    remove: 'Quitar',
    pause: 'Pausar',
    resetItem: 'Reiniciar',
    addSymbolHint: 'Agregar símbolo (ej. TSLA, SOL-USD, MELI)',
    dragToReorder: 'Arrastra para reordenar',
    uvIndexLabel: 'Índice UV',
    gpuTempLabel: 'Temperatura GPU',
    systemSounds: 'Sonidos del sistema',

    // Widget Registry Names & Descriptions
    w_clock_name: 'Reloj y Fecha',
    w_clock_desc: 'Reloj digital + esfera analógica con zona horaria local y segunda hora mundial.',
    w_timers_name: 'Temporizador y Cronómetro',
    w_timers_desc: 'Crea varios temporizadores y cronómetros funcionando al mismo tiempo.',
    w_weather_name: 'Clima',
    w_weather_desc: 'Temperatura actual, humedad, índice UV y pronóstico de las próximas 4 horas.',
    w_performance_name: 'Rendimiento del sistema',
    w_performance_desc: 'Gráficos fluidos a 60 fps para GPU (con color térmico), RAM, Wi-Fi y CPU.',
    w_market_name: 'Gráfico BTC y Acciones',
    w_market_desc: 'Cotización en tiempo real con cierres diarios alineados a TradingView.',
    w_shortcuts_name: 'Atajos Windows',
    w_shortcuts_desc: 'Botones rápidos para abrir aplicaciones, carpetas frecuentes o enlaces.',
    w_audio_name: 'Audio por Aplicación',
    w_audio_desc: 'Control de volumen maestro y por cada aplicación abierta en Windows.',
    w_embed_name: 'Web / HTML Personalizado',
    w_embed_desc: 'Incrusta cualquier URL (https://) o código HTML propio.',
  },
  en: {
    // TopBar
    widget: 'Widget',
    edit: 'Edit',
    doneEditing: 'Done',
    undo: 'Undo',
    addTab: 'Add new tab',
    renameTabHint: 'Double-click to rename tab',
    renameTab: 'Rename',
    deleteTab: 'Delete',
    moveToMonitor: 'Move to Monitor',
    toggleBorderlessOff: 'Switch to bordered window',
    toggleBorderlessOn: 'Switch to borderless',
    diagnostics: 'Diagnostics & event log',
    settings: 'Settings & themes',
    hideToTray: 'Hide to system tray',
    maximizeRestore: 'Maximize / Restore',
    emptyPage: 'This page has no widgets yet.',
    addFirstWidget: 'Add first widget',
    configureWidget: 'Configure widget',
    deleteWidget: 'Remove widget',
    newPagePrefix: 'Page',

    // Modals
    addWidgetTitle: 'Add widget',
    addWidgetSubtitle: 'Pick a modular widget to add to the current page',
    initialSize: 'Default size',
    visibleTitle: 'Display title',
    cancel: 'Cancel',
    save: 'Save',
    settingsTitle: 'Settings',
    language: 'Language',
    autostartTitle: 'Start with Windows (minimized)',
    autostartSubtitle: 'Starts hidden in the system tray at sign-in',
    theme: 'Theme',
    dark: 'Dark',
    light: 'Light',
    accentColor: 'Accent color',
    backupReset: 'Backup & layout',
    exportJson: 'Export JSON',
    importJson: 'Import JSON',
    reset: 'Reset',
    diagTitle: 'Diagnostics & Event Log',
    diagPath: 'Persistent log file at %APPDATA%\\VelaPane\\logs\\app.log',
    copyLog: 'Copy Log',
    copied: 'Copied',
    clear: 'Clear',
    openFolder: 'Open folder',
    noEvents: 'No events recorded yet.',

    // Clock
    goodMorning: 'Good morning',
    goodAfternoon: 'Good afternoon',
    sunset: 'Evening',
    goodNight: 'Good night',
    localTime: 'Local time',
    localTimeZone: 'Local time zone',
    systemAuto: 'Automatic (system)',
    showSeconds: 'Show seconds',
    format12h: '12-hour format (AM/PM)',
    showWorldClock: 'Show second world clock',
    worldTimeZone: 'World time zone',
    displayName: 'Display name',

    // Weather
    city: 'City',
    cityPlaceholder: 'e.g. New York, London, Madrid...',
    loadingWeather: 'Loading weather for',
    retry: 'Retry',
    wxClearDay: 'Clear sky',
    wxClearNight: 'Clear night',
    wxCloudy: 'Overcast',
    wxCloudyNight: 'Cloudy night',
    wxPartlyCloudy: 'Partly cloudy',
    wxFog: 'Fog',
    wxDrizzle: 'Drizzle',
    wxRain: 'Rain',
    wxSnow: 'Snow',
    wxStorm: 'Thunderstorm',
    uvLow: 'Low',
    uvMod: 'Mod',
    uvHigh: 'High',
    uvVeryHigh: 'Very high',
    uvExtreme: 'Extreme',

    // Performance
    readingSensors: 'Reading system sensors...',
    visibleMetrics: 'Visible metrics',
    refreshInterval: 'Refresh interval (ms)',
    memory: 'Memory',
    download: 'Down',
    upload: 'Up',
    processor: 'Processor',
    total: 'Total',
    noNvidia: 'No NVIDIA',
    gpuOpt: 'Optimal',
    gpuWarm: 'Warm',
    gpuHot: 'Hot',
    gpuHigh: 'High',

    // Market
    symbolsLabel: 'Symbols (comma-separated — Yahoo / Binance)',
    loadingMarket: 'Loading market data...',
    noData: 'No data available',
    max: 'High',
    min: 'Low',
    range1y: '1Y',

    // Shortcuts
    newItem: 'New',
    add: 'Add',
    namePlaceholder: 'Name (e.g. VS Code, Documents)',
    targetPlaceholder: '.exe path, folder, or https://...',
    app: 'App',
    folder: 'Folder',
    web: 'Web',
    iconsOnly: 'Icons only (hide names)',
    hideNames: 'Icons only',
    showNames: 'Show names',
    editShortcut: 'Edit shortcut',
    customIcon: 'Custom icon',
    chooseImage: 'Choose image',
    resetIcon: 'Use automatic icon',
    accentSwatch: 'Color',

    // Audio
    detectingAudio: 'Detecting audio sessions...',
    master: 'Master',
    noAudioApps: 'No apps playing audio right now',

    // Timers
    addTimer: '+ Timer',
    addStopwatch: '+ Stopwatch',
    activeCount: 'active',
    activeSingle: 'active',
    timerLabelPlaceholder: 'Label (e.g. Pomodoro, Coffee, Meeting)',
    start: 'Start',
    timersEmpty: 'Create multiple simultaneous timers or stopwatches.',
    finished: 'Finished',
    timer: 'Timer',
    stopwatch: 'Stopwatch',

    // Custom Embed
    mode: 'Mode',
    embedUrl: 'Embed URL (iframe)',
    embedHtml: 'Custom HTML snippet',
    goAndSave: 'Go & save',
    embedEmptyUrl: 'Enter an https:// URL above and click "Go & save" to persist this web widget.',
    embedEmptyHtml: 'Configure your custom HTML snippet from the widget settings icon.',
    invalidUrl: 'Only http:// or https:// URLs are allowed',
    refresh: 'Refresh',
    mute: 'Mute',
    unmute: 'Unmute',
    remove: 'Remove',
    pause: 'Pause',
    resetItem: 'Reset',
    addSymbolHint: 'Add symbol (e.g. TSLA, SOL-USD, AAPL)',
    dragToReorder: 'Drag to reorder',
    uvIndexLabel: 'UV Index',
    gpuTempLabel: 'GPU Temperature',
    systemSounds: 'System Sounds',

    // Widget Registry Names & Descriptions
    w_clock_name: 'Clock & Date',
    w_clock_desc: 'Digital + minimalist analog clock with local timezone and world clock.',
    w_timers_name: 'Timer & Stopwatch',
    w_timers_desc: 'Run multiple countdown timers and stopwatches simultaneously.',
    w_weather_name: 'Weather',
    w_weather_desc: 'Live temperature, humidity, UV index, and next 4 hours forecast.',
    w_performance_name: 'System Performance',
    w_performance_desc: 'Smooth 60fps graphs for GPU (thermal colors), RAM, Wi-Fi, and CPU.',
    w_market_name: 'BTC & Stocks Chart',
    w_market_desc: 'Real-time market chart with TradingView-aligned daily closes.',
    w_shortcuts_name: 'Windows Shortcuts',
    w_shortcuts_desc: 'Quick launch tiles for Windows apps, common folders, and URLs.',
    w_audio_name: 'Per-App Audio Mixer',
    w_audio_desc: 'Master volume and individual volume/mute sliders for open Windows apps.',
    w_embed_name: 'Custom Web / HTML',
    w_embed_desc: 'Embed any https:// URL or custom sandboxed HTML widget.',
  },
} as const;

export type MessageKey = keyof typeof MESSAGES.es;

interface I18nContextValue {
  lang: Language;
  locale: string;
  t: (key: MessageKey) => string;
}

export const I18nContext = createContext<I18nContextValue>({
  lang: 'es',
  locale: 'es-ES',
  t: (k) => MESSAGES.es[k],
});

export function createI18nValue(lang: Language): I18nContextValue {
  return {
    lang,
    locale: lang === 'es' ? 'es-ES' : 'en-US',
    t: (key: MessageKey) => MESSAGES[lang][key] ?? MESSAGES.en[key],
  };
}

export function useI18n(): I18nContextValue {
  return useContext(I18nContext);
}

const DEFAULT_WIDGET_TITLE_KEYS: Record<string, MessageKey> = {
  reloj: 'w_clock_name',
  'reloj y fecha': 'w_clock_name',
  clima: 'w_weather_name',
  'rendimiento del sistema': 'w_performance_name',
  'rendimiento (gpu, ram, wi-fi, cpu)': 'w_performance_name',
  'btc y acciones': 'w_market_name',
  'gráfico btc y acciones': 'w_market_name',
  'atajos windows': 'w_shortcuts_name',
  'audio por aplicación': 'w_audio_name',
  'temporizador y cronómetro': 'w_timers_name',
  'widget web personalizado': 'w_embed_name',
  'web / html personalizado': 'w_embed_name',
  clock: 'w_clock_name',
  'clock & date': 'w_clock_name',
  weather: 'w_weather_name',
  'system performance': 'w_performance_name',
  'btc & stocks': 'w_market_name',
  'btc & stocks chart': 'w_market_name',
  'windows shortcuts': 'w_shortcuts_name',
  'per-app audio': 'w_audio_name',
  'per-app audio mixer': 'w_audio_name',
  'timer & stopwatch': 'w_timers_name',
  'custom web / html': 'w_embed_name',
};

const TYPE_TITLE_KEY: Record<string, MessageKey> = {
  clock: 'w_clock_name',
  timers: 'w_timers_name',
  weather: 'w_weather_name',
  performance: 'w_performance_name',
  'market-chart': 'w_market_name',
  shortcuts: 'w_shortcuts_name',
  'audio-mixer': 'w_audio_name',
  'custom-embed': 'w_embed_name',
};

export function localizeWidgetTitle(
  title: string | undefined,
  type: string,
  t: (k: MessageKey) => string
): string {
  const raw = (title || '').trim();
  if (!raw) {
    return TYPE_TITLE_KEY[type] ? t(TYPE_TITLE_KEY[type]) : type;
  }
  const matched = DEFAULT_WIDGET_TITLE_KEYS[raw.toLowerCase()];
  if (matched) return t(matched);
  return raw;
}

export function localizePageName(name: string, lang: Language): string {
  const lower = name.trim().toLowerCase();
  if (lower === 'principal' || lower === 'main') {
    return lang === 'es' ? 'Principal' : 'Main';
  }
  return name;
}

const SHORTCUT_TRANSLATIONS: Record<string, { es: string; en: string }> = {
  descargas: { es: 'Descargas', en: 'Downloads' },
  downloads: { es: 'Descargas', en: 'Downloads' },
  documentos: { es: 'Documentos', en: 'Documents' },
  documents: { es: 'Documentos', en: 'Documents' },
  escritorio: { es: 'Escritorio', en: 'Desktop' },
  desktop: { es: 'Escritorio', en: 'Desktop' },
  proyectos: { es: 'Proyectos', en: 'Projects' },
  projects: { es: 'Proyectos', en: 'Projects' },
  explorador: { es: 'Explorador', en: 'Explorer' },
  explorer: { es: 'Explorador', en: 'Explorer' },
  'monitor tareas': { es: 'Monitor Tareas', en: 'Task Manager' },
  'administrador de tareas': { es: 'Admin. Tareas', en: 'Task Manager' },
  'task manager': { es: 'Monitor Tareas', en: 'Task Manager' },
  calculadora: { es: 'Calculadora', en: 'Calculator' },
  calculator: { es: 'Calculadora', en: 'Calculator' },
  notas: { es: 'Notas', en: 'Notepad' },
  'bloc de notas': { es: 'Bloc de notas', en: 'Notepad' },
  notepad: { es: 'Notas', en: 'Notepad' },
};

export function localizeShortcutLabel(label: string, lang: Language): string {
  const entry = SHORTCUT_TRANSLATIONS[label.trim().toLowerCase()];
  return entry ? entry[lang] : label;
}

export function localizeAudioAppName(name: string, t: (k: MessageKey) => string): string {
  const lower = name.trim().toLowerCase();
  if (lower === 'sonidos del sistema' || lower === 'system sounds') {
    return t('systemSounds');
  }
  return name;
}

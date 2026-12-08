import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import GridLayout, { type Layout } from 'react-grid-layout';
import { GripHorizontal, SlidersHorizontal, Trash2 } from 'lucide-react';
import { AddWidgetModal } from './components/AddWidgetModal';
import { DiagnosticsModal } from './components/DiagnosticsModal';
import { SettingsModal } from './components/SettingsModal';
import { TopBar } from './components/TopBar';
import { WidgetConfigModal } from './components/WidgetConfigModal';
import { DEFAULT_CONFIG } from './lib/defaults';
import {
  createI18nValue,
  detectDefaultLanguage,
  I18nContext,
  localizeWidgetTitle,
} from './lib/i18n';
import {
  appendLog,
  listMonitors,
  loadPersistedConfig,
  moveToMonitor,
  savePersistedConfig,
  setWindowMode,
} from './lib/tauri';
import type {
  DeskBoardConfig,
  MonitorInfo,
  WidgetInstance,
  WidgetType,
} from './types/dashboard';
import { WIDGET_REGISTRY } from './widgets/registry';

const ALL_RESIZE_HANDLES: Array<'s' | 'w' | 'e' | 'n' | 'sw' | 'nw' | 'se' | 'ne'> = [
  's',
  'w',
  'e',
  'n',
  'sw',
  'nw',
  'se',
  'ne',
];

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return `rgba(56, 189, 248, ${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export function App() {
  const [config, setConfig] = useState<DeskBoardConfig>(DEFAULT_CONFIG);
  const [loaded, setLoaded] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [monitors, setMonitors] = useState<MonitorInfo[]>([]);
  const [showAddWidget, setShowAddWidget] = useState(false);
  const [showSettings, setShowSettings] = useState(false);
  const [showDiagnostics, setShowDiagnostics] = useState(false);
  const [editingWidget, setEditingWidget] = useState<WidgetInstance | null>(null);
  const [deletedStack, setDeletedStack] = useState<Array<{ pageId: string; widget: WidgetInstance }>>([]);

  const latestConfigRef = useRef<DeskBoardConfig>(config);
  latestConfigRef.current = config;

  const gridContainerRef = useRef<HTMLDivElement>(null);
  const [gridDims, setGridDims] = useState({ width: 1200, height: 700 });

  // Load persisted config + monitors on mount
  useEffect(() => {
    void (async () => {
      try {
        const raw = await loadPersistedConfig();
        if (raw) {
          const parsed = JSON.parse(raw) as DeskBoardConfig;
          if (parsed && Array.isArray(parsed.pages) && parsed.pages.length > 0) {
            setConfig(parsed);
          }
        }
      } catch (e) {
        void appendLog('CONFIG', `No se pudo cargar config.json: ${String(e)}`);
      } finally {
        setLoaded(true);
      }

      try {
        const mons = await listMonitors();
        setMonitors(mons);
      } catch {
        // ignore in preview
      }
    })();
  }, []);

  // Apply theme & accent tokens
  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-theme', config.theme);
    root.style.setProperty('--accent', config.accentColor);
    root.style.setProperty('--accent-soft', hexToRgba(config.accentColor, 0.15));
  }, [config.theme, config.accentColor]);

  // Fast persist config + flush on page unload
  useEffect(() => {
    if (!loaded) return;
    const id = setTimeout(() => {
      void savePersistedConfig(JSON.stringify(config, null, 2));
    }, 140);
    return () => clearTimeout(id);
  }, [config, loaded]);

  useEffect(() => {
    if (!loaded) return;
    const handleBeforeUnload = () => {
      void savePersistedConfig(JSON.stringify(latestConfigRef.current, null, 2));
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [loaded]);

  // Track grid container size
  useEffect(() => {
    const el = gridContainerRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (rect && rect.width > 100) {
        setGridDims({ width: Math.floor(rect.width), height: Math.floor(rect.height) });
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const activePageId = useMemo(() => {
    const found = config.pages.find((p) => p.id === config.activePageId);
    return found ? found.id : config.pages[0]?.id || '';
  }, [config.pages, config.activePageId]);

  const rowHeight = useMemo(() => {
    const marginY = 14;
    const targetRows = 9;
    const computed = Math.floor((gridDims.height - marginY * (targetRows + 1)) / targetRows);
    return Math.max(54, Math.min(98, computed));
  }, [gridDims.height]);

  const updatePageWidgets = useCallback(
    (pageId: string, updater: (widgets: WidgetInstance[]) => WidgetInstance[]) => {
      setConfig((prev) => ({
        ...prev,
        pages: prev.pages.map((p) => (p.id === pageId ? { ...p, widgets: updater(p.widgets) } : p)),
      }));
    },
    []
  );

  const handleLayoutChange = useCallback(
    (pageId: string, nextLayout: Layout[]) => {
      updatePageWidgets(pageId, (widgets) =>
        widgets.map((w) => {
          const item = nextLayout.find((l) => l.i === w.id);
          return item ? { ...w, x: item.x, y: item.y, w: item.w, h: item.h } : w;
        })
      );
    },
    [updatePageWidgets]
  );

  const handleAddWidget = (type: WidgetType) => {
    const def = WIDGET_REGISTRY[type];
    const currentPage = config.pages.find((p) => p.id === activePageId);
    const maxBottom = (currentPage?.widgets || []).reduce((acc, w) => Math.max(acc, w.y + w.h), 0);
    const instance: WidgetInstance = {
      id: `w-${type}-${Date.now()}`,
      type,
      title: def.name,
      x: 0,
      y: maxBottom,
      w: def.defaultW,
      h: def.defaultH,
      config: JSON.parse(JSON.stringify(def.defaultConfig)) as Record<string, unknown>,
    };
    updatePageWidgets(activePageId, (ws) => [...ws, instance]);
    void appendLog('WIDGET', `Widget agregado: ${def.name}`);
  };

  const handleDeleteWidget = (pageId: string, widget: WidgetInstance) => {
    setDeletedStack((prev) => [...prev.slice(-9), { pageId, widget }]);
    updatePageWidgets(pageId, (ws) => ws.filter((w) => w.id !== widget.id));
    void appendLog('WIDGET', `Widget eliminado: ${widget.title || widget.id}`);
  };

  const handleUndoDelete = () => {
    const last = deletedStack[deletedStack.length - 1];
    if (!last) return;
    setDeletedStack((prev) => prev.slice(0, -1));
    updatePageWidgets(last.pageId, (ws) => [...ws, last.widget]);
    setConfig((prev) => ({ ...prev, activePageId: last.pageId }));
    void appendLog('WIDGET', `Widget restaurado: ${last.widget.title || last.widget.id}`);
  };

  const handleUpdateWidgetConfig = (
    pageId: string,
    id: string,
    patch: Record<string, unknown>,
    title?: string
  ) => {
    updatePageWidgets(pageId, (ws) =>
      ws.map((w) =>
        w.id === id
          ? {
              ...w,
              title: title !== undefined ? title : w.title,
              config: { ...w.config, ...patch },
            }
          : w
      )
    );
  };

  const activeLang = config.language ?? detectDefaultLanguage();
  const i18n = useMemo(() => createI18nValue(activeLang), [activeLang]);

  useEffect(() => {
    document.documentElement.lang = activeLang;
  }, [activeLang]);

  const handleAddPage = () => {
    const num = config.pages.length + 1;
    const id = `page-${Date.now()}`;
    setConfig((prev) => ({
      ...prev,
      activePageId: id,
      pages: [...prev.pages, { id, name: `${i18n.t('newPagePrefix')} ${num}`, widgets: [] }],
    }));
  };

  const handleRenamePage = (pageId: string, name: string) => {
    setConfig((prev) => ({
      ...prev,
      pages: prev.pages.map((p) => (p.id === pageId ? { ...p, name } : p)),
    }));
  };

  const handleDeletePage = (pageId: string) => {
    setConfig((prev) => {
      if (prev.pages.length <= 1) return prev;
      const remaining = prev.pages.filter((p) => p.id !== pageId);
      const nextActive = prev.activePageId === pageId ? remaining[0].id : prev.activePageId;
      return { ...prev, activePageId: nextActive, pages: remaining };
    });
  };

  const handleToggleBorderless = () => {
    const next = !config.borderless;
    setConfig((prev) => ({ ...prev, borderless: next }));
    void setWindowMode(next);
  };

  const handleMoveMonitor = (index: number) => {
    setConfig((prev) => ({ ...prev, monitorIndex: index }));
    void moveToMonitor(index, config.borderless);
  };

  return (
    <I18nContext.Provider value={i18n}>
    <div className="flex h-full flex-col bg-[var(--bg-app)] text-[var(--text-primary)]">
      <TopBar
        pages={config.pages}
        activePageId={activePageId}
        editMode={editMode}
        borderless={config.borderless}
        monitors={monitors}
        canUndo={deletedStack.length > 0}
        onUndo={handleUndoDelete}
        onSelectPage={(id) => setConfig((prev) => ({ ...prev, activePageId: id }))}
        onAddPage={handleAddPage}
        onRenamePage={handleRenamePage}
        onDeletePage={handleDeletePage}
        onToggleEditMode={() => setEditMode((e) => !e)}
        onOpenAddWidget={() => setShowAddWidget(true)}
        onToggleBorderless={handleToggleBorderless}
        onMoveMonitor={handleMoveMonitor}
        onOpenSettings={() => setShowSettings(true)}
        onOpenDiagnostics={() => setShowDiagnostics(true)}
      />

      <main ref={gridContainerRef} className="relative flex-1 overflow-y-auto overflow-x-hidden">
        {/* Wait for persisted config.json before mounting widgets to prevent default-config race conditions */}
        {loaded && config.pages.map((page) => {
          const isActive = page.id === activePageId;
          const layout: Layout[] = page.widgets.map((w) => {
            const def = WIDGET_REGISTRY[w.type];
            return {
              i: w.id,
              x: w.x,
              y: w.y,
              w: w.w,
              h: w.h,
              minW: def?.minW ?? 2,
              minH: def?.minH ?? 1,
            };
          });

          return (
            <div key={page.id} className={isActive ? 'min-h-full' : 'hidden'}>
              {page.widgets.length === 0 ? (
                <div className="flex h-[75vh] flex-col items-center justify-center gap-3 text-center">
                  <p className="text-sm text-[var(--text-secondary)]">
                    {i18n.t('emptyPage')}
                  </p>
                  <button
                    type="button"
                    onClick={() => setShowAddWidget(true)}
                    className="rounded-[var(--radius-control)] bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-[#070a0f]"
                  >
                    {i18n.t('addFirstWidget')}
                  </button>
                </div>
              ) : (
                <GridLayout
                  className="layout"
                  layout={layout}
                  cols={12}
                  rowHeight={rowHeight}
                  width={gridDims.width}
                  margin={[14, 14]}
                  containerPadding={[14, 14]}
                  compactType={null}
                  preventCollision={false}
                  isDraggable={editMode}
                  isResizable={editMode}
                  resizeHandles={ALL_RESIZE_HANDLES}
                  draggableHandle=".widget-drag-handle"
                  onLayoutChange={(next) => handleLayoutChange(page.id, next)}
                >
                  {page.widgets.map((w) => {
                    const def = WIDGET_REGISTRY[w.type];
                    if (!def) return null;
                    const Component = def.component;
                    const isAtmospheric =
                      w.type === 'weather' || w.type === 'clock' || w.type === 'custom-embed';

                    return (
                      <section
                        key={w.id}
                        className={`group/card relative flex flex-col overflow-hidden rounded-[var(--radius-card)] bg-[var(--bg-surface)] shadow-[var(--card-shadow)] transition-shadow ${
                          editMode ? 'outline outline-1 outline-dashed outline-[var(--accent)]/60' : ''
                        }`}
                      >
                        {isAtmospheric ? (
                          <>
                            {/* Floating header overlay for atmospheric/full-bleed cards */}
                            <div
                              className={`pointer-events-none absolute inset-x-0 top-0 z-10 flex h-9 items-center justify-between px-3 ${
                                editMode ? 'widget-drag-handle pointer-events-auto cursor-grab active:cursor-grabbing bg-black/25 backdrop-blur-sm' : ''
                              }`}
                            >
                              <div className="flex items-center gap-1.5">
                                {editMode && (
                                  <GripHorizontal className="h-4 w-4 text-white/85" />
                                )}
                                {editMode && (
                                  <span className="text-xs font-medium text-white/90">
                                    {localizeWidgetTitle(w.title, w.type, i18n.t)}
                                  </span>
                                )}
                              </div>
                              <div className="pointer-events-auto flex items-center gap-1 opacity-0 transition-opacity group-hover/card:opacity-100">
                                <button
                                  type="button"
                                  onClick={() => setEditingWidget(w)}
                                  title={i18n.t('configureWidget')}
                                  className="rounded-lg bg-black/30 p-1.5 text-white/85 backdrop-blur-md hover:bg-black/50 hover:text-white"
                                >
                                  <SlidersHorizontal className="h-3.5 w-3.5" />
                                </button>
                                {editMode && (
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteWidget(page.id, w)}
                                    title={i18n.t('deleteWidget')}
                                    className="rounded-lg bg-black/30 p-1.5 text-white/85 backdrop-blur-md hover:bg-[var(--negative)] hover:text-white"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                )}
                              </div>
                            </div>
                            <div className="h-full w-full overflow-hidden">
                              <Component
                                widget={w}
                                editMode={editMode}
                                onUpdateConfig={(patch) => handleUpdateWidgetConfig(page.id, w.id, patch)}
                              />
                            </div>
                          </>
                        ) : (
                          <>
                            {/* Seamless borderless header */}
                            <div
                              className={`flex h-9 shrink-0 items-center justify-between px-4 pt-1 ${
                                editMode ? 'widget-drag-handle cursor-grab active:cursor-grabbing' : ''
                              }`}
                            >
                              <div className="flex min-w-0 items-center gap-1.5">
                                {editMode && (
                                  <GripHorizontal className="h-4 w-4 shrink-0 text-[var(--accent)]" />
                                )}
                                <h3 className="truncate text-xs font-medium text-[var(--text-secondary)]">
                                  {localizeWidgetTitle(w.title, w.type, i18n.t)}
                                </h3>
                              </div>

                              <div
                                className={`flex items-center gap-1 transition-opacity ${
                                  editMode
                                    ? 'opacity-100'
                                    : 'opacity-0 group-hover/card:opacity-100'
                                }`}
                              >
                                <button
                                  type="button"
                                  onClick={() => setEditingWidget(w)}
                                  title={i18n.t('configureWidget')}
                                  className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                                >
                                  <SlidersHorizontal className="h-3.5 w-3.5" />
                                </button>
                                {editMode && (
                                  <button
                                    type="button"
                                    onClick={() => handleDeleteWidget(page.id, w)}
                                    title={i18n.t('deleteWidget')}
                                    className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--negative)]"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                )}
                              </div>
                            </div>

                            <div className="min-h-0 flex-1 overflow-hidden px-4 pb-4 pt-1">
                              <Component
                                widget={w}
                                editMode={editMode}
                                onUpdateConfig={(patch) => handleUpdateWidgetConfig(page.id, w.id, patch)}
                              />
                            </div>
                          </>
                        )}
                      </section>
                    );
                  })}
                </GridLayout>
              )}
            </div>
          );
        })}
      </main>

      {showAddWidget && (
        <AddWidgetModal onAdd={handleAddWidget} onClose={() => setShowAddWidget(false)} />
      )}

      {editingWidget && (
        <WidgetConfigModal
          widget={editingWidget}
          onSave={(title, cfg) => handleUpdateWidgetConfig(activePageId, editingWidget.id, cfg, title)}
          onClose={() => setEditingWidget(null)}
        />
      )}

      {showSettings && (
        <SettingsModal
          config={config}
          onUpdate={(patch) => setConfig((prev) => ({ ...prev, ...patch }))}
          onImport={(cfg) => setConfig(cfg)}
          onReset={() => setConfig(DEFAULT_CONFIG)}
          onClose={() => setShowSettings(false)}
        />
      )}

      {showDiagnostics && <DiagnosticsModal onClose={() => setShowDiagnostics(false)} />}
    </div>
    </I18nContext.Provider>
  );
}

export default App;

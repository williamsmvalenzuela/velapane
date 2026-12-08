import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AppWindow,
  Eye,
  EyeOff,
  FolderOpen,
  Globe,
  GripVertical,
  ImagePlus,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { localizeShortcutLabel, useI18n } from '../lib/i18n';
import {
  appendLog,
  getShortcutIcons,
  launchShortcut,
  pickFileOrFolder,
} from '../lib/tauri';
import type { ShortcutItem, WidgetProps } from '../types/dashboard';

const ICON_MEMORY_CACHE = new Map<string, string>();
const COLOR_PRESETS = [
  '#38bdf8',
  '#22c55e',
  '#f59e0b',
  '#fb7185',
  '#a855f7',
  '#14b8a6',
  '#6366f1',
  '#94a3b8',
];

function getFaviconUrl(target: string): string | null {
  try {
    const u = new URL(target.trim());
    if (u.protocol === 'http:' || u.protocol === 'https:') {
      return `https://www.google.com/s2/favicons?domain=${encodeURIComponent(u.hostname)}&sz=64`;
    }
  } catch {
    // not a valid URL
  }
  return null;
}

function resizeImageFileToDataUrl(file: File, maxSize = 96): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('No se pudo leer la imagen'));
    reader.onload = () => {
      const rawUrl = String(reader.result || '');
      const img = new Image();
      img.onerror = () => resolve(rawUrl);
      img.onload = () => {
        const scale = Math.min(1, maxSize / Math.max(img.width || 1, img.height || 1));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(rawUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        try {
          resolve(canvas.toDataURL('image/png'));
        } catch {
          resolve(rawUrl);
        }
      };
      img.src = rawUrl;
    };
    reader.readAsDataURL(file);
  });
}

export function ShortcutsWidget({ widget, editMode, onUpdateConfig }: WidgetProps) {
  const { lang, t } = useI18n();
  const items = useMemo<ShortcutItem[]>(() => {
    const raw = widget.config.items;
    return Array.isArray(raw) ? (raw as ShortcutItem[]) : [];
  }, [widget.config.items]);
  const iconsOnly = Boolean(widget.config.iconsOnly);

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [label, setLabel] = useState('');
  const [target, setTarget] = useState('');
  const [kind, setKind] = useState<'app' | 'folder' | 'url'>('app');
  const [color, setColor] = useState('#38bdf8');
  const [customIcon, setCustomIcon] = useState<string | undefined>(undefined);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [iconMap, setIconMap] = useState<Record<string, string>>(() => {
    const initial: Record<string, string> = {};
    for (const [k, v] of ICON_MEMORY_CACHE.entries()) {
      initial[k] = v;
    }
    return initial;
  });
  const [failedFavicons, setFailedFavicons] = useState<Record<string, boolean>>({});

  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOrder, setDragOrder] = useState<ShortcutItem[] | null>(null);
  const dragOrderRef = useRef<ShortcutItem[] | null>(null);
  const suppressClickRef = useRef(false);

  const displayedItems = dragOrder ?? items;

  const targetKey = useMemo(
    () =>
      items
        .filter((i) => !i.customIcon && i.kind !== 'url' && !/^https?:\/\//i.test(i.target.trim()))
        .map((i) => i.target.trim())
        .filter(Boolean)
        .sort()
        .join('|'),
    [items]
  );

  useEffect(() => {
    if (!targetKey) return;
    const uniqueTargets = Array.from(new Set(targetKey.split('|').filter(Boolean)));
    const missing = uniqueTargets.filter((tg) => !ICON_MEMORY_CACHE.has(tg));
    if (missing.length === 0) return;

    let cancelled = false;
    void (async () => {
      try {
        const fetched = await getShortcutIcons(missing);
        if (cancelled) return;
        const entries = Object.entries(fetched);
        if (entries.length > 0) {
          for (const [k, v] of entries) {
            ICON_MEMORY_CACHE.set(k, v);
          }
          setIconMap((prev) => ({ ...prev, ...fetched }));
        }
      } catch (e) {
        void appendLog('SHORTCUT', `Error cargando íconos nativos: ${String(e)}`);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [targetKey]);

  const openAddForm = () => {
    setEditingId(null);
    setLabel('');
    setTarget('');
    setKind('app');
    setColor('#38bdf8');
    setCustomIcon(undefined);
    setFormOpen(true);
  };

  const openEditForm = (item: ShortcutItem) => {
    setEditingId(item.id);
    setLabel(item.label);
    setTarget(item.target);
    setKind(item.kind);
    setColor(item.color || '#38bdf8');
    setCustomIcon(item.customIcon);
    setFormOpen(true);
  };

  const closeForm = () => {
    setFormOpen(false);
    setEditingId(null);
    setLabel('');
    setTarget('');
    setCustomIcon(undefined);
  };

  const handleLaunch = async (item: ShortcutItem) => {
    if (editMode || suppressClickRef.current) return;
    try {
      await launchShortcut(item.target, item.args);
    } catch (e) {
      await appendLog('SHORTCUT', `Error lanzando ${item.label}: ${String(e)}`);
    }
  };

  const handlePick = async (isFolder: boolean) => {
    const selected = await pickFileOrFolder(isFolder);
    if (!selected) return;
    setTarget(selected);
    setKind(isFolder ? 'folder' : 'app');
    if (!label.trim()) {
      const parts = selected.split(/[\\/]/).filter(Boolean);
      const base = parts[parts.length - 1] || 'Atajo';
      setLabel(base.replace(/\.exe$/i, ''));
    }
  };

  const handleCustomIconUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await resizeImageFileToDataUrl(file, 96);
      setCustomIcon(dataUrl);
    } catch (err) {
      void appendLog('SHORTCUT', `Error cargando ícono personalizado: ${String(err)}`);
    }
  };

  const handleSaveForm = () => {
    if (!label.trim() || !target.trim()) return;
    if (editingId) {
      const next = items.map((item) =>
        item.id === editingId
          ? {
              ...item,
              label: label.trim(),
              target: target.trim(),
              kind,
              color,
              customIcon,
            }
          : item
      );
      onUpdateConfig({ items: next });
      void appendLog('SHORTCUT', `Atajo actualizado: ${label.trim()}`);
    } else {
      const next: ShortcutItem[] = [
        ...items,
        {
          id: `sc-${Date.now()}`,
          label: label.trim(),
          target: target.trim(),
          kind,
          color,
          customIcon,
        },
      ];
      onUpdateConfig({ items: next });
      void appendLog('SHORTCUT', `Atajo agregado: ${label.trim()} (${target.trim()})`);
    }
    closeForm();
  };

  const handleDelete = (id: string) => {
    const removed = items.find((i) => i.id === id);
    onUpdateConfig({ items: items.filter((i) => i.id !== id) });
    if (removed) {
      void appendLog('SHORTCUT', `Atajo eliminado: ${removed.label}`);
    }
  };

  const handleToggleIconsOnly = () => {
    const next = !iconsOnly;
    onUpdateConfig({ iconsOnly: next });
    void appendLog('SHORTCUT', `Modo solo íconos: ${next ? 'activado' : 'desactivado'}`);
  };

  const handleItemPointerDown = (id: string, e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || items.length <= 1) return;
    if ((e.target as HTMLElement).closest('button[data-shortcut-action]')) return;

    const startX = e.clientX;
    const startY = e.clientY;
    let isDragging = false;
    dragOrderRef.current = [...items];

    const onPointerMove = (moveEvent: PointerEvent) => {
      const dx = moveEvent.clientX - startX;
      const dy = moveEvent.clientY - startY;

      if (!isDragging) {
        if (Math.hypot(dx, dy) < 6) return;
        isDragging = true;
        suppressClickRef.current = true;
        setDraggingId(id);
        setDragOrder([...items]);
      }

      const hoveredEl = document.elementFromPoint(moveEvent.clientX, moveEvent.clientY);
      const tileEl = hoveredEl?.closest<HTMLElement>('[data-shortcut-id]');
      const targetId = tileEl?.dataset.shortcutId;
      const current = dragOrderRef.current;

      if (!targetId || !current || targetId === id) return;
      const fromIdx = current.findIndex((x) => x.id === id);
      const toIdx = current.findIndex((x) => x.id === targetId);
      if (fromIdx === -1 || toIdx === -1 || fromIdx === toIdx) return;

      const reordered = [...current];
      const [moved] = reordered.splice(fromIdx, 1);
      reordered.splice(toIdx, 0, moved);
      dragOrderRef.current = reordered;
      setDragOrder(reordered);
    };

    const finishDrag = () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', finishDrag);
      window.removeEventListener('pointercancel', finishDrag);

      const finalOrder = dragOrderRef.current;
      dragOrderRef.current = null;
      setDraggingId(null);
      setDragOrder(null);

      if (isDragging) {
        const changed =
          finalOrder &&
          finalOrder.length === items.length &&
          finalOrder.some((item, idx) => item.id !== items[idx].id);
        if (changed && finalOrder) {
          onUpdateConfig({ items: finalOrder });
          void appendLog(
            'SHORTCUT',
            `Orden de atajos actualizado: ${finalOrder.map((i) => i.label).join(', ')}`
          );
        }
        setTimeout(() => {
          suppressClickRef.current = false;
        }, 0);
      }
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', finishDrag);
    window.addEventListener('pointercancel', finishDrag);
  };

  return (
    <div className="flex h-full flex-col gap-2">
      {editMode && !formOpen && (
        <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
          <span className="truncate">{t('dragToReorder')}</span>
          <button
            type="button"
            data-toggle-icons-only="true"
            onClick={handleToggleIconsOnly}
            className={`flex shrink-0 items-center gap-1.5 rounded-lg px-2 py-1 text-[11px] font-medium transition-colors ${
              iconsOnly
                ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                : 'bg-[var(--bg-tile)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
            }`}
          >
            {iconsOnly ? <Eye className="h-3 w-3" /> : <EyeOff className="h-3 w-3" />}
            <span>{iconsOnly ? t('showNames') : t('hideNames')}</span>
          </button>
        </div>
      )}

      {formOpen ? (
        <div className="flex flex-col gap-2 overflow-y-auto rounded-2xl bg-[var(--bg-tile)] p-3 text-xs">
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder={t('namePlaceholder')}
              className="flex-1 rounded-lg bg-[var(--bg-surface)] px-2.5 py-1.5 text-[var(--text-primary)] outline-none focus:ring-1 focus:ring-[var(--accent)]"
            />
            <select
              value={kind}
              onChange={(e) => setKind(e.target.value as 'app' | 'folder' | 'url')}
              className="rounded-lg bg-[var(--bg-surface)] px-2.5 py-1.5 text-[var(--text-primary)] outline-none"
            >
              <option value="app">{t('app')}</option>
              <option value="folder">{t('folder')}</option>
              <option value="url">{t('web')}</option>
            </select>
          </div>
          <div className="flex items-center gap-1.5">
            <input
              type="text"
              value={target}
              onChange={(e) => setTarget(e.target.value)}
              placeholder={t('targetPlaceholder')}
              className="flex-1 rounded-lg bg-[var(--bg-surface)] px-2.5 py-1.5 font-mono-num text-[var(--text-primary)] outline-none focus:ring-1 focus:ring-[var(--accent)]"
            />
            <button
              type="button"
              onClick={() => void handlePick(false)}
              className="rounded-lg bg-[var(--bg-surface)] px-2.5 py-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              {t('app')}
            </button>
            <button
              type="button"
              onClick={() => void handlePick(true)}
              className="rounded-lg bg-[var(--bg-surface)] px-2.5 py-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
            >
              {t('folder')}
            </button>
          </div>

          {/* Custom icon + color customization */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
            <div className="flex items-center gap-1.5">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*,.ico"
                onChange={(e) => void handleCustomIconUpload(e)}
                className="hidden"
              />
              {customIcon && (
                <img
                  src={customIcon}
                  alt={t('customIcon')}
                  className="h-6 w-6 object-contain"
                />
              )}
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex items-center gap-1 rounded-lg bg-[var(--bg-surface)] px-2 py-1 text-[11px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
              >
                <ImagePlus className="h-3.5 w-3.5" />
                <span>{t('chooseImage')}</span>
              </button>
              {customIcon && (
                <button
                  type="button"
                  onClick={() => setCustomIcon(undefined)}
                  title={t('resetIcon')}
                  className="rounded-lg bg-[var(--bg-surface)] p-1 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-1">
              {COLOR_PRESETS.map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => setColor(preset)}
                  title={preset}
                  className={`h-4 w-4 rounded-full transition-transform ${
                    color.toLowerCase() === preset
                      ? 'scale-110 ring-2 ring-white/80'
                      : 'opacity-75 hover:opacity-100'
                  }`}
                  style={{ backgroundColor: preset }}
                />
              ))}
              <input
                type="color"
                value={color}
                onChange={(e) => setColor(e.target.value)}
                title={t('accentSwatch')}
                className="ml-0.5 h-5 w-5 cursor-pointer rounded border-0 bg-transparent p-0"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={closeForm}
              className="rounded-lg px-2.5 py-1 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
            >
              {t('cancel')}
            </button>
            <button
              type="button"
              onClick={handleSaveForm}
              className="rounded-lg bg-[var(--accent)] px-3 py-1 font-semibold text-[#070a0f]"
            >
              {editingId ? t('save') : t('add')}
            </button>
          </div>
        </div>
      ) : (
        <div
          className={`grid flex-1 gap-2 overflow-y-auto select-none ${
            iconsOnly
              ? 'grid-cols-[repeat(auto-fill,minmax(52px,1fr))] content-start'
              : 'grid-cols-3 sm:grid-cols-4'
          }`}
        >
          {displayedItems.map((item) => {
            const Icon =
              item.kind === 'folder'
                ? FolderOpen
                : item.kind === 'url'
                  ? Globe
                  : AppWindow;
            const tint = item.color || '#38bdf8';
            const displayLabel = localizeShortcutLabel(item.label, lang);
            const trimmedTarget = item.target.trim();
            const nativeIcon = iconMap[trimmedTarget];
            const faviconUrl =
              !item.customIcon && !nativeIcon && !failedFavicons[item.id]
                ? getFaviconUrl(trimmedTarget)
                : null;
            const resolvedImg = item.customIcon || nativeIcon || faviconUrl;
            const isBeingDragged = draggingId === item.id;

            return (
              <div
                key={item.id}
                data-shortcut-id={item.id}
                onPointerDown={(e) => handleItemPointerDown(item.id, e)}
                className={`group relative flex items-center rounded-2xl transition-all duration-150 ${
                  iconsOnly
                    ? 'bg-transparent hover:bg-[var(--bg-hover)]/50'
                    : 'bg-[var(--bg-tile)] hover:bg-[var(--bg-hover)]'
                } ${
                  isBeingDragged
                    ? 'z-10 scale-105 cursor-grabbing opacity-85 ring-1 ring-[var(--accent)] shadow-lg'
                    : editMode
                      ? 'cursor-grab'
                      : 'cursor-pointer hover:-translate-y-0.5'
                }`}
              >
                <button
                  type="button"
                  onClick={() => void handleLaunch(item)}
                  title={`${displayLabel} — ${item.target}`}
                  className={`flex h-full w-full items-center ${
                    iconsOnly
                      ? 'aspect-square justify-center p-1.5'
                      : 'gap-2.5 px-3 py-2 text-left'
                  }`}
                >
                  {resolvedImg ? (
                    <img
                      src={resolvedImg}
                      alt={displayLabel}
                      draggable={false}
                      onError={() => {
                        if (faviconUrl && !item.customIcon && !nativeIcon) {
                          setFailedFavicons((prev) => ({ ...prev, [item.id]: true }));
                        }
                      }}
                      className={`shrink-0 object-contain drop-shadow-sm ${
                        iconsOnly ? 'h-9 w-9' : 'h-6 w-6'
                      }`}
                    />
                  ) : (
                    <Icon
                      className={`shrink-0 ${iconsOnly ? 'h-8 w-8' : 'h-5 w-5'}`}
                      style={{ color: tint }}
                    />
                  )}
                  {!iconsOnly && (
                    <span className="truncate text-xs font-medium text-[var(--text-primary)]">
                      {displayLabel}
                    </span>
                  )}
                </button>

                {editMode && items.length > 1 && (
                  <span className="pointer-events-none absolute left-0.5 top-0.5 rounded bg-[var(--bg-surface)]/80 p-0.5 text-[var(--text-muted)]">
                    <GripVertical className="h-3 w-3" />
                  </span>
                )}

                {editMode && (
                  <div className="absolute right-0.5 top-0.5 flex items-center gap-0.5">
                    <button
                      type="button"
                      data-shortcut-action="edit"
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        openEditForm(item);
                      }}
                      title={t('editShortcut')}
                      className="rounded-lg bg-[var(--bg-surface)]/85 p-1 text-[var(--text-muted)] hover:text-[var(--accent)]"
                    >
                      <Pencil className="h-3 w-3" />
                    </button>
                    <button
                      type="button"
                      data-shortcut-action="remove"
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDelete(item.id);
                      }}
                      title={t('remove')}
                      className="rounded-lg bg-[var(--bg-surface)]/85 p-1 text-[var(--text-muted)] hover:text-[var(--negative)]"
                    >
                      <Trash2 className="h-3 w-3" />
                    </button>
                  </div>
                )}
              </div>
            );
          })}

          <button
            type="button"
            onClick={openAddForm}
            title={t('newItem')}
            className={`flex items-center justify-center gap-1.5 rounded-2xl text-xs text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)]/60 hover:text-[var(--text-primary)] ${
              iconsOnly
                ? 'aspect-square bg-transparent p-1.5'
                : 'bg-[var(--bg-tile)] px-3 py-2'
            }`}
          >
            <Plus className="h-4 w-4" />
            {!iconsOnly && <span>{t('newItem')}</span>}
          </button>
        </div>
      )}
    </div>
  );
}

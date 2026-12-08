import { useMemo, useState } from 'react';
import { AppWindow, FolderOpen, Globe, Plus, Trash2 } from 'lucide-react';
import { localizeShortcutLabel, useI18n } from '../lib/i18n';
import { appendLog, launchShortcut, pickFileOrFolder } from '../lib/tauri';
import type { ShortcutItem, WidgetProps } from '../types/dashboard';

export function ShortcutsWidget({ widget, editMode, onUpdateConfig }: WidgetProps) {
  const { lang, t } = useI18n();
  const items = useMemo<ShortcutItem[]>(() => {
    const raw = widget.config.items;
    return Array.isArray(raw) ? (raw as ShortcutItem[]) : [];
  }, [widget.config.items]);

  const [adding, setAdding] = useState(false);
  const [label, setLabel] = useState('');
  const [target, setTarget] = useState('');
  const [kind, setKind] = useState<'app' | 'folder' | 'url'>('app');

  const handleLaunch = async (item: ShortcutItem) => {
    if (editMode) return;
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

  const handleAdd = () => {
    if (!label.trim() || !target.trim()) return;
    const next: ShortcutItem[] = [
      ...items,
      {
        id: `sc-${Date.now()}`,
        label: label.trim(),
        target: target.trim(),
        kind,
        color: '#38bdf8',
      },
    ];
    onUpdateConfig({ items: next });
    setLabel('');
    setTarget('');
    setAdding(false);
  };

  const handleDelete = (id: string) => {
    onUpdateConfig({ items: items.filter((i) => i.id !== id) });
  };

  return (
    <div className="flex h-full flex-col gap-2">
      {adding ? (
        <div className="flex flex-col gap-2 rounded-2xl bg-[var(--bg-tile)] p-3 text-xs">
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
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setAdding(false)}
              className="rounded-lg px-2.5 py-1 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
            >
              {t('cancel')}
            </button>
            <button
              type="button"
              onClick={handleAdd}
              className="rounded-lg bg-[var(--accent)] px-3 py-1 font-semibold text-[#070a0f]"
            >
              {t('add')}
            </button>
          </div>
        </div>
      ) : (
        <div className="grid flex-1 grid-cols-3 gap-2.5 overflow-y-auto sm:grid-cols-4">
          {items.map((item) => {
            const Icon =
              item.kind === 'folder'
                ? FolderOpen
                : item.kind === 'url'
                  ? Globe
                  : AppWindow;
            const tint = item.color || '#38bdf8';
            return (
              <div
                key={item.id}
                className="group relative flex items-center rounded-2xl bg-[var(--bg-tile)] transition-transform duration-150 hover:-translate-y-0.5 hover:bg-[var(--bg-hover)]"
              >
                <button
                  type="button"
                  onClick={() => void handleLaunch(item)}
                  title={item.target}
                  className="flex h-full w-full items-center gap-2.5 px-3 py-2 text-left"
                >
                  <span
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl"
                    style={{ backgroundColor: `${tint}22`, color: tint }}
                  >
                    <Icon className="h-4 w-4" />
                  </span>
                  <span className="truncate text-xs font-medium text-[var(--text-primary)]">
                    {localizeShortcutLabel(item.label, lang)}
                  </span>
                </button>
                {editMode && (
                  <button
                    type="button"
                    onClick={() => handleDelete(item.id)}
                    title={t('remove')}
                    className="absolute right-1.5 top-1.5 rounded-lg bg-[var(--bg-surface)]/80 p-1 text-[var(--text-muted)] hover:text-[var(--negative)]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            );
          })}

          <button
            type="button"
            onClick={() => setAdding(true)}
            className="flex items-center justify-center gap-1.5 rounded-2xl bg-[var(--bg-tile)] px-3 py-2 text-xs text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <Plus className="h-4 w-4" />
            <span>{t('newItem')}</span>
          </button>
        </div>
      )}
    </div>
  );
}

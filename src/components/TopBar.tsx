import { useState } from 'react';
import {
  Activity,
  Check,
  Maximize2,
  Minimize2,
  Minus,
  Monitor,
  Pencil,
  Plus,
  Settings,
  Square,
  Undo2,
  X,
} from 'lucide-react';
import { localizePageName, useI18n } from '../lib/i18n';
import { hideToTray, startWindowDragging, toggleMaximizeWindow } from '../lib/tauri';
import type { DashboardPage, MonitorInfo } from '../types/dashboard';

interface TopBarProps {
  pages: DashboardPage[];
  activePageId: string;
  editMode: boolean;
  borderless: boolean;
  monitors: MonitorInfo[];
  canUndo: boolean;
  onUndo: () => void;
  onSelectPage: (id: string) => void;
  onAddPage: () => void;
  onRenamePage: (id: string, name: string) => void;
  onDeletePage: (id: string) => void;
  onToggleEditMode: () => void;
  onOpenAddWidget: () => void;
  onToggleBorderless: () => void;
  onMoveMonitor: (index: number) => void;
  onOpenSettings: () => void;
  onOpenDiagnostics: () => void;
}

export function TopBar({
  pages,
  activePageId,
  editMode,
  borderless,
  monitors,
  canUndo,
  onUndo,
  onSelectPage,
  onAddPage,
  onRenamePage,
  onDeletePage,
  onToggleEditMode,
  onOpenAddWidget,
  onToggleBorderless,
  onMoveMonitor,
  onOpenSettings,
  onOpenDiagnostics,
}: TopBarProps) {
  const { lang, t } = useI18n();
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState('');

  const startRename = (p: DashboardPage) => {
    setRenamingId(p.id);
    setDraftName(p.name);
  };

  const commitRename = () => {
    if (renamingId) {
      const clean = draftName.trim();
      if (clean) onRenamePage(renamingId, clean);
    }
    setRenamingId(null);
  };

  return (
    <header
      onMouseDown={(e) => {
        if ((e.target as HTMLElement).closest('button, input, select')) return;
        void startWindowDragging();
      }}
      onDoubleClick={(e) => {
        if ((e.target as HTMLElement).closest('button, input, select, nav')) return;
        void toggleMaximizeWindow();
      }}
      className="flex h-12 shrink-0 items-center justify-between bg-[var(--bg-app)] px-4 pt-1"
    >
      {/* Left: Brand + Page Tabs (Add & Rename anytime) */}
      <div className="flex min-w-0 items-center gap-3">
        <div className="flex shrink-0 items-center gap-2 pr-1">
          <img src="/logo.svg" alt="VelaPane" className="h-6 w-6" />
          <span className="text-sm font-semibold tracking-tight text-[var(--text-primary)]">
            VelaPane
          </span>
        </div>

        <nav
          className="flex max-w-[46vw] items-center gap-1 overflow-x-auto rounded-xl bg-[var(--bg-surface)] p-1"
          aria-label="Páginas del panel"
        >
          {pages.map((p) => {
            const active = p.id === activePageId;
            const isRenaming = renamingId === p.id;
            return (
              <div
                key={p.id}
                className={`group/tab flex shrink-0 items-center rounded-lg transition-colors ${
                  active
                    ? 'bg-[var(--accent-soft)] text-[var(--text-primary)]'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
                }`}
              >
                {isRenaming ? (
                  <input
                    type="text"
                    value={draftName}
                    onChange={(e) => setDraftName(e.target.value)}
                    onBlur={commitRename}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') commitRename();
                      if (e.key === 'Escape') setRenamingId(null);
                    }}
                    autoFocus
                    className="w-28 rounded-md bg-[var(--bg-app)] px-2 py-0.5 text-xs font-medium text-[var(--text-primary)] outline-none ring-1 ring-[var(--accent)]"
                  />
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => onSelectPage(p.id)}
                      onDoubleClick={() => startRename(p)}
                      title={t('renameTabHint')}
                      className="px-3 py-1 text-xs font-medium"
                    >
                      {localizePageName(p.name, lang)}
                    </button>
                    <button
                      type="button"
                      onClick={() => startRename(p)}
                      title={`${t('renameTab')} "${localizePageName(p.name, lang)}"`}
                      className={`p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] ${
                        active
                          ? 'opacity-65 hover:opacity-100'
                          : 'hidden group-hover/tab:inline-flex'
                      }`}
                    >
                      <Pencil className="h-2.5 w-2.5" />
                    </button>
                    {pages.length > 1 && (
                      <button
                        type="button"
                        onClick={() => onDeletePage(p.id)}
                        title={`${t('deleteTab')} "${localizePageName(p.name, lang)}"`}
                        className="pr-1.5 text-[var(--text-muted)] opacity-0 hover:text-[var(--negative)] group-hover/tab:opacity-100"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    )}
                  </>
                )}
              </div>
            );
          })}

          <button
            type="button"
            onClick={onAddPage}
            title={t('addTab')}
            className="flex shrink-0 items-center justify-center rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
        </nav>
      </div>

      {/* Right: Controls */}
      <div className="flex shrink-0 items-center gap-1.5">
        {canUndo && (
          <button
            type="button"
            onClick={onUndo}
            title={t('undo')}
            className="flex items-center gap-1.5 rounded-[var(--radius-control)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--warning)] hover:bg-[var(--bg-hover)]"
          >
            <Undo2 className="h-3.5 w-3.5" />
            <span>{t('undo')}</span>
          </button>
        )}

        <button
          type="button"
          onClick={onOpenAddWidget}
          className="flex items-center gap-1.5 rounded-[var(--radius-control)] bg-[var(--accent)] px-3 py-1.5 text-xs font-semibold text-[#070a0f] hover:opacity-90"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>{t('widget')}</span>
        </button>

        <button
          type="button"
          onClick={onToggleEditMode}
          title={editMode ? t('doneEditing') : t('edit')}
          className={`flex items-center gap-1.5 rounded-[var(--radius-control)] px-2.5 py-1.5 text-xs font-medium transition-colors ${
            editMode
              ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
              : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
          }`}
        >
          {editMode ? <Check className="h-3.5 w-3.5" /> : <Pencil className="h-3.5 w-3.5" />}
          <span>{editMode ? t('doneEditing') : t('edit')}</span>
        </button>

        {monitors.length > 1 && (
          <div className="ml-1 flex items-center rounded-[var(--radius-control)] bg-[var(--bg-surface)] p-0.5">
            {monitors.map((m) => (
              <button
                key={m.index}
                type="button"
                onClick={() => onMoveMonitor(m.index)}
                title={`${t('moveToMonitor')} ${m.index + 1} (${m.width}×${m.height})`}
                className="flex items-center gap-1 rounded-md px-2 py-1 text-[11px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
              >
                <Monitor className="h-3 w-3" />
                <span>M{m.index + 1}</span>
              </button>
            ))}
          </div>
        )}

        <button
          type="button"
          onClick={onToggleBorderless}
          title={borderless ? t('toggleBorderlessOff') : t('toggleBorderlessOn')}
          className="rounded-[var(--radius-control)] p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]"
        >
          {borderless ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
        </button>

        <button
          type="button"
          onClick={onOpenDiagnostics}
          title={t('diagnostics')}
          className="rounded-[var(--radius-control)] p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]"
        >
          <Activity className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={onOpenSettings}
          title={t('settings')}
          className="rounded-[var(--radius-control)] p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]"
        >
          <Settings className="h-4 w-4" />
        </button>

        <div className="mx-1 h-4 w-px bg-[var(--border-subtle)]" />

        <button
          type="button"
          onClick={() => void hideToTray()}
          title={t('hideToTray')}
          className="rounded-[var(--radius-control)] p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]"
        >
          <Minus className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => void toggleMaximizeWindow()}
          title={t('maximizeRestore')}
          className="rounded-[var(--radius-control)] p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]"
        >
          <Square className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => void hideToTray()}
          title={t('hideToTray')}
          className="rounded-[var(--radius-control)] p-1.5 text-[var(--text-secondary)] hover:bg-[var(--negative)] hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </header>
  );
}

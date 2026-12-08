import { useEffect, useState } from 'react';
import { Download, Globe, Moon, Power, RotateCcw, Sun, Upload, X } from 'lucide-react';
import { useI18n } from '../lib/i18n';
import { getAutostartEnabled, setAutostartEnabled } from '../lib/tauri';
import type { DeskBoardConfig } from '../types/dashboard';

const ACCENT_PRESETS = [
  '#14b8a6',
  '#38bdf8',
  '#22c55e',
  '#f59e0b',
  '#fb7185',
  '#e2e8f0',
];

interface SettingsModalProps {
  config: DeskBoardConfig;
  onUpdate: (patch: Partial<DeskBoardConfig>) => void;
  onImport: (cfg: DeskBoardConfig) => void;
  onReset: () => void;
  onClose: () => void;
}

export function SettingsModal({
  config,
  onUpdate,
  onImport,
  onReset,
  onClose,
}: SettingsModalProps) {
  const { lang, t } = useI18n();
  const [autostart, setAutostart] = useState(true);
  const [savingAuto, setSavingAuto] = useState(false);

  useEffect(() => {
    void getAutostartEnabled().then(setAutostart).catch(() => {});
  }, []);

  const handleToggleAutostart = async () => {
    try {
      setSavingAuto(true);
      const next = await setAutostartEnabled(!autostart);
      setAutostart(next);
    } finally {
      setSavingAuto(false);
    }
  };

  const handleExport = () => {
    const blob = new Blob([JSON.stringify(config, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'velapane-config.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as DeskBoardConfig;
        if (parsed && Array.isArray(parsed.pages)) {
          onImport(parsed);
          onClose();
        }
      } catch {
        // Invalid JSON ignored
      }
    };
    reader.readAsText(file);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
      onClick={onClose}
    >
      <div
        className="flex w-full max-w-md flex-col rounded-[var(--radius-card)] bg-[var(--bg-surface)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-3.5">
          <h2 className="text-base font-semibold text-[var(--text-primary)]">{t('settingsTitle')}</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-[var(--radius-control)] p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-col gap-5 p-5 text-sm">
          {/* Language switcher (ES / EN) */}
          <div className="flex flex-col gap-2">
            <span className="flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)]">
              <Globe className="h-3.5 w-3.5 text-[var(--accent)]" />
              {t('language')}
            </span>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onUpdate({ language: 'es' })}
                className={`rounded-xl py-2 text-xs font-medium ${
                  lang === 'es'
                    ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'bg-[var(--bg-tile)] text-[var(--text-secondary)]'
                }`}
              >
                Español
              </button>
              <button
                type="button"
                onClick={() => onUpdate({ language: 'en' })}
                className={`rounded-xl py-2 text-xs font-medium ${
                  lang === 'en'
                    ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'bg-[var(--bg-tile)] text-[var(--text-secondary)]'
                }`}
              >
                English
              </button>
            </div>
          </div>

          {/* Start with Windows minimized */}
          <div className="flex items-center justify-between gap-3 rounded-2xl bg-[var(--bg-tile)] px-3.5 py-3">
            <div className="flex items-center gap-2.5">
              <Power className="h-4 w-4 text-[var(--accent)]" />
              <div>
                <div className="text-xs font-semibold text-[var(--text-primary)]">
                  {t('autostartTitle')}
                </div>
                <div className="text-[11px] text-[var(--text-secondary)]">
                  {t('autostartSubtitle')}
                </div>
              </div>
            </div>
            <button
              type="button"
              disabled={savingAuto}
              onClick={() => void handleToggleAutostart()}
              role="switch"
              aria-checked={autostart}
              className={`relative h-6 w-11 shrink-0 rounded-full transition-colors ${
                autostart ? 'bg-[var(--accent)]' : 'bg-[var(--bg-hover)]'
              }`}
            >
              <span
                className={`block h-4 w-4 rounded-full bg-white shadow transition-transform ${
                  autostart ? 'translate-x-6' : 'translate-x-1'
                }`}
              />
            </button>
          </div>

          {/* Theme */}
          <div className="flex flex-col gap-2">
            <span className="text-xs font-medium text-[var(--text-secondary)]">{t('theme')}</span>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onUpdate({ theme: 'dark' })}
                className={`flex items-center justify-center gap-2 rounded-xl py-2 text-xs font-medium ${
                  config.theme === 'dark'
                    ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'bg-[var(--bg-tile)] text-[var(--text-secondary)]'
                }`}
              >
                <Moon className="h-4 w-4" />
                {t('dark')}
              </button>
              <button
                type="button"
                onClick={() => onUpdate({ theme: 'light' })}
                className={`flex items-center justify-center gap-2 rounded-xl py-2 text-xs font-medium ${
                  config.theme === 'light'
                    ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'bg-[var(--bg-tile)] text-[var(--text-secondary)]'
                }`}
              >
                <Sun className="h-4 w-4" />
                {t('light')}
              </button>
            </div>
          </div>

          {/* Accent color */}
          <div className="flex flex-col gap-2">
            <span className="text-xs font-medium text-[var(--text-secondary)]">{t('accentColor')}</span>
            <div className="flex items-center gap-2">
              {ACCENT_PRESETS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => onUpdate({ accentColor: c })}
                  style={{ backgroundColor: c }}
                  title={c}
                  className={`h-7 w-7 rounded-full border-2 ${
                    config.accentColor === c ? 'border-white scale-110' : 'border-transparent'
                  }`}
                />
              ))}
              <input
                type="color"
                value={config.accentColor}
                onChange={(e) => onUpdate({ accentColor: e.target.value })}
                aria-label={t('accentColor')}
                className="ml-auto h-7 w-9 cursor-pointer rounded border border-[var(--border-subtle)] bg-transparent"
              />
            </div>
          </div>

          {/* Backup / Reset */}
          <div className="flex flex-col gap-2 border-t border-[var(--border-subtle)] pt-4">
            <span className="text-xs font-medium text-[var(--text-secondary)]">
              {t('backupReset')}
            </span>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleExport}
                className="flex items-center gap-1.5 rounded-xl bg-[var(--bg-tile)] px-3 py-1.5 text-xs text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
              >
                <Download className="h-3.5 w-3.5" />
                {t('exportJson')}
              </button>
              <label className="flex cursor-pointer items-center gap-1.5 rounded-xl bg-[var(--bg-tile)] px-3 py-1.5 text-xs text-[var(--text-primary)] hover:bg-[var(--bg-hover)]">
                <Upload className="h-3.5 w-3.5" />
                {t('importJson')}
                <input
                  type="file"
                  accept="application/json"
                  className="hidden"
                  onChange={(e) => handleImportFile(e.target.files?.[0])}
                />
              </label>
              <button
                type="button"
                onClick={() => {
                  onReset();
                  onClose();
                }}
                className="ml-auto flex items-center gap-1.5 rounded-xl bg-[var(--bg-tile)] px-3 py-1.5 text-xs text-[var(--negative)] hover:bg-[var(--bg-hover)]"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                {t('reset')}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

import { useCallback, useEffect, useState } from 'react';
import { Check, Copy, FolderOpen, RefreshCw, Trash2, X } from 'lucide-react';
import { useI18n } from '../lib/i18n';
import { clearLogs, getLogs, openLogsFolder } from '../lib/tauri';

interface DiagnosticsModalProps {
  onClose: () => void;
}

export function DiagnosticsModal({ onClose }: DiagnosticsModalProps) {
  const { t } = useI18n();
  const [logs, setLogs] = useState<string[]>([]);
  const [copied, setCopied] = useState(false);

  const load = useCallback(async () => {
    const entries = await getLogs();
    setLogs(entries);
  }, []);

  useEffect(() => {
    void load();
    const id = setInterval(() => void load(), 3000);
    return () => clearInterval(id);
  }, [load]);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(logs.join('\n'));
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleClear = async () => {
    await clearLogs();
    await load();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
      onClick={onClose}
    >
      <div
        className="flex h-[75vh] w-full max-w-3xl flex-col rounded-[var(--radius-card)] bg-[var(--bg-surface)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-3.5">
          <div>
            <h2 className="text-base font-semibold text-[var(--text-primary)]">{t('diagTitle')}</h2>
            <p className="text-xs text-[var(--text-secondary)]">{t('diagPath')}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-[var(--radius-control)] p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex items-center gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-5 py-2.5 text-xs">
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="flex items-center gap-1.5 rounded-[var(--radius-control)] bg-[var(--accent)] px-3 py-1.5 font-medium text-[#070a0f]"
          >
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            <span>{copied ? t('copied') : t('copyLog')}</span>
          </button>
          <button
            type="button"
            onClick={() => void handleClear()}
            className="flex items-center gap-1.5 rounded-[var(--radius-control)] bg-[var(--bg-tile)] px-3 py-1.5 text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>{t('clear')}</span>
          </button>
          <button
            type="button"
            onClick={() => void openLogsFolder()}
            className="flex items-center gap-1.5 rounded-[var(--radius-control)] bg-[var(--bg-tile)] px-3 py-1.5 text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
          >
            <FolderOpen className="h-3.5 w-3.5" />
            <span>{t('openFolder')}</span>
          </button>
          <button
            type="button"
            onClick={() => void load()}
            className="ml-auto rounded-[var(--radius-control)] p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </button>
        </div>

        <pre className="flex-1 overflow-auto bg-[var(--bg-app)] p-4 font-mono-num text-xs leading-relaxed text-[var(--text-secondary)] select-text">
          {logs.length > 0 ? logs.join('\n') : t('noEvents')}
        </pre>
      </div>
    </div>
  );
}

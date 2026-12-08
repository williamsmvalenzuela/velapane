import { useState } from 'react';
import { Globe, RefreshCw } from 'lucide-react';
import { useI18n } from '../lib/i18n';
import type { WidgetProps } from '../types/dashboard';

function isSafeHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function CustomEmbedWidget({ widget, onUpdateConfig }: WidgetProps) {
  const { t } = useI18n();
  const mode = String(widget.config.mode || 'url');
  const savedUrl = String(widget.config.url || '');
  const html = String(widget.config.html || '');

  const [draftUrl, setDraftUrl] = useState(savedUrl);
  const [reloadKey, setReloadKey] = useState(0);
  const [editingUrl, setEditingUrl] = useState(false);
  const [urlError, setUrlError] = useState<string | null>(null);

  const commitUrl = () => {
    const clean = draftUrl.trim();
    if (!clean) {
      setEditingUrl(false);
      return;
    }
    const normalized = /^https?:\/\//i.test(clean) ? clean : `https://${clean}`;
    if (!isSafeHttpUrl(normalized)) {
      setUrlError(t('invalidUrl'));
      return;
    }
    setUrlError(null);
    setDraftUrl(normalized);
    onUpdateConfig({ mode: 'url', url: normalized });
    setEditingUrl(false);
  };

  if (mode === 'html') {
    if (!html.trim()) {
      return (
        <div className="flex h-full items-center justify-center p-4 text-center text-xs text-[var(--text-muted)]">
          {t('embedEmptyHtml')}
        </div>
      );
    }
    return (
      <iframe
        title={widget.title || 'HTML Widget'}
        srcDoc={html}
        sandbox="allow-scripts allow-forms allow-popups"
        className="h-full w-full border-0 bg-transparent"
      />
    );
  }

  const validSavedUrl = savedUrl && isSafeHttpUrl(savedUrl) ? savedUrl : '';

  return (
    <div className="group/web relative flex h-full w-full flex-col bg-[var(--bg-surface)]">
      <div
        className={`absolute left-3 top-2 z-20 flex items-center gap-1.5 rounded-xl bg-black/55 px-2.5 py-1 text-xs text-white backdrop-blur-md transition-opacity ${
          editingUrl || !validSavedUrl
            ? 'opacity-100'
            : 'opacity-0 group-hover/web:opacity-100'
        }`}
      >
        <Globe className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
        {editingUrl || !validSavedUrl ? (
          <>
            <input
              type="url"
              value={draftUrl}
              onChange={(e) => {
                setDraftUrl(e.target.value);
                setUrlError(null);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') commitUrl();
                if (e.key === 'Escape') {
                  setDraftUrl(savedUrl);
                  setEditingUrl(false);
                }
              }}
              placeholder="https://..."
              autoFocus={editingUrl}
              className="w-72 bg-transparent font-mono-num text-xs text-white outline-none placeholder:text-white/50"
            />
            <button
              type="button"
              onClick={commitUrl}
              className="rounded-lg bg-[var(--accent)] px-2 py-0.5 text-[11px] font-semibold text-[#070a0f]"
            >
              {t('goAndSave')}
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              onClick={() => {
                setDraftUrl(validSavedUrl);
                setEditingUrl(true);
              }}
              className="max-w-[260px] truncate font-mono-num text-[11px] text-white/85 hover:text-white"
            >
              {validSavedUrl}
            </button>
            <button
              type="button"
              onClick={() => setReloadKey((k) => k + 1)}
              className="rounded p-1 text-white/75 hover:bg-white/15 hover:text-white"
            >
              <RefreshCw className="h-3 w-3" />
            </button>
          </>
        )}
      </div>

      {urlError && (
        <div className="absolute left-3 top-11 z-20 rounded-lg bg-rose-500/90 px-2.5 py-1 text-[11px] text-white">
          {urlError}
        </div>
      )}

      {validSavedUrl ? (
        <iframe
          key={`${validSavedUrl}-${reloadKey}`}
          title={widget.title || 'Web Widget'}
          src={validSavedUrl}
          className="h-full w-full border-0 bg-[var(--bg-elevated)]"
          allow="fullscreen; clipboard-write"
        />
      ) : (
        <div className="flex h-full items-center justify-center p-6 text-center text-xs text-[var(--text-muted)]">
          {t('embedEmptyUrl')}
        </div>
      )}
    </div>
  );
}

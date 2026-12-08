import { useState } from 'react';
import { X } from 'lucide-react';
import { useI18n } from '../lib/i18n';
import type { WidgetInstance } from '../types/dashboard';

interface WidgetConfigModalProps {
  widget: WidgetInstance;
  onSave: (title: string, config: Record<string, unknown>) => void;
  onClose: () => void;
}

const TIMEZONE_OPTIONS = [
  { tz: 'America/Santiago', label: 'Santiago (CLT)' },
  { tz: 'America/New_York', label: 'New York (ET)' },
  { tz: 'America/Los_Angeles', label: 'Los Angeles (PT)' },
  { tz: 'America/Mexico_City', label: 'Mexico City (CST)' },
  { tz: 'America/Bogota', label: 'Bogotá (COT)' },
  { tz: 'America/Argentina/Buenos_Aires', label: 'Buenos Aires (ART)' },
  { tz: 'America/Sao_Paulo', label: 'São Paulo (BRT)' },
  { tz: 'UTC', label: 'UTC' },
  { tz: 'Europe/London', label: 'London (GMT/BST)' },
  { tz: 'Europe/Madrid', label: 'Madrid (CET)' },
  { tz: 'Europe/Paris', label: 'Paris (CET)' },
  { tz: 'Europe/Berlin', label: 'Berlin (CET)' },
  { tz: 'Asia/Tokyo', label: 'Tokyo (JST)' },
  { tz: 'Asia/Shanghai', label: 'Shanghai (CST)' },
  { tz: 'Australia/Sydney', label: 'Sydney (AEST)' },
];

export function WidgetConfigModal({ widget, onSave, onClose }: WidgetConfigModalProps) {
  const { t } = useI18n();
  const [title, setTitle] = useState(widget.title || '');
  const [cfg, setCfg] = useState<Record<string, unknown>>({ ...widget.config });

  const update = (key: string, value: unknown) => {
    setCfg((prev) => ({ ...prev, [key]: value }));
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
      onClick={onClose}
    >
      <div
        className="flex max-h-[85vh] w-full max-w-lg flex-col rounded-[var(--radius-card)] bg-[var(--bg-surface)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-3.5">
          <h2 className="text-base font-semibold text-[var(--text-primary)]">
            {t('configureWidget')}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-[var(--radius-control)] p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-col gap-4 overflow-y-auto p-5 text-sm">
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-[var(--text-secondary)]">
              {t('visibleTitle')}
            </span>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="rounded-[var(--radius-control)] bg-[var(--bg-elevated)] px-3 py-2 text-sm text-[var(--text-primary)] outline-none focus:ring-1 focus:ring-[var(--accent)]"
            />
          </label>

          {widget.type === 'weather' && (
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-[var(--text-secondary)]">{t('city')}</span>
              <input
                type="text"
                value={String(cfg.city || '')}
                onChange={(e) => update('city', e.target.value)}
                placeholder={t('cityPlaceholder')}
                className="rounded-[var(--radius-control)] bg-[var(--bg-elevated)] px-3 py-2 text-sm text-[var(--text-primary)] outline-none focus:ring-1 focus:ring-[var(--accent)]"
              />
            </label>
          )}

          {widget.type === 'clock' && (
            <div className="flex flex-col gap-3">
              <label className="flex flex-col gap-1">
                <span className="text-xs font-medium text-[var(--text-secondary)]">
                  {t('localTimeZone')}
                </span>
                <select
                  value={String(cfg.localTimeZone || '')}
                  onChange={(e) => update('localTimeZone', e.target.value)}
                  className="rounded-[var(--radius-control)] bg-[var(--bg-elevated)] px-3 py-2 text-xs text-[var(--text-primary)]"
                >
                  <option value="">{t('systemAuto')}</option>
                  {TIMEZONE_OPTIONS.map((o) => (
                    <option key={o.tz} value={o.tz}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex items-center gap-2.5 text-xs text-[var(--text-primary)]">
                <input
                  type="checkbox"
                  checked={cfg.showSeconds !== false}
                  onChange={(e) => update('showSeconds', e.target.checked)}
                />
                {t('showSeconds')}
              </label>
              <label className="flex items-center gap-2.5 text-xs text-[var(--text-primary)]">
                <input
                  type="checkbox"
                  checked={Boolean(cfg.hour12)}
                  onChange={(e) => update('hour12', e.target.checked)}
                />
                {t('format12h')}
              </label>

              <div className="mt-1 border-t border-[var(--border-subtle)] pt-3">
                <label className="flex items-center gap-2.5 text-xs font-medium text-[var(--text-primary)]">
                  <input
                    type="checkbox"
                    checked={Boolean(cfg.worldEnabled)}
                    onChange={(e) => {
                      update('worldEnabled', e.target.checked);
                      if (e.target.checked && !cfg.worldTimeZone) {
                        update('worldTimeZone', 'America/New_York');
                        update('worldLabel', 'New York');
                      }
                    }}
                  />
                  {t('showWorldClock')}
                </label>

                {Boolean(cfg.worldEnabled) && (
                  <div className="mt-3 flex flex-col gap-2.5">
                    <label className="flex flex-col gap-1">
                      <span className="text-xs text-[var(--text-secondary)]">
                        {t('worldTimeZone')}
                      </span>
                      <select
                        value={String(cfg.worldTimeZone || 'America/New_York')}
                        onChange={(e) => {
                          const tz = e.target.value;
                          const match = TIMEZONE_OPTIONS.find((o) => o.tz === tz);
                          update('worldTimeZone', tz);
                          if (match) update('worldLabel', match.label.split(' (')[0]);
                        }}
                        className="rounded-[var(--radius-control)] bg-[var(--bg-elevated)] px-3 py-2 text-xs text-[var(--text-primary)]"
                      >
                        {TIMEZONE_OPTIONS.map((o) => (
                          <option key={o.tz} value={o.tz}>
                            {o.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="text-xs text-[var(--text-secondary)]">
                        {t('displayName')}
                      </span>
                      <input
                        type="text"
                        value={String(cfg.worldLabel || '')}
                        onChange={(e) => update('worldLabel', e.target.value)}
                        className="rounded-[var(--radius-control)] bg-[var(--bg-elevated)] px-3 py-2 text-xs text-[var(--text-primary)] outline-none focus:ring-1 focus:ring-[var(--accent)]"
                      />
                    </label>
                  </div>
                )}
              </div>
            </div>
          )}

          {widget.type === 'performance' && (
            <div className="flex flex-col gap-4">
              <div className="flex flex-col gap-2">
                <span className="text-xs font-medium text-[var(--text-secondary)]">
                  {t('visibleMetrics')}
                </span>
                <div className="grid grid-cols-2 gap-2">
                  {(
                    [
                      { id: 'gpu', label: 'GPU' },
                      { id: 'ram', label: 'RAM' },
                      { id: 'wifi', label: 'Wi-Fi' },
                      { id: 'cpu', label: 'CPU' },
                    ] as const
                  ).map((m) => {
                    const current: string[] =
                      Array.isArray(cfg.visibleMetrics) && cfg.visibleMetrics.length > 0
                        ? (cfg.visibleMetrics as string[])
                        : ['gpu', 'ram', 'wifi', 'cpu'];
                    const checked = current.includes(m.id);
                    return (
                      <label
                        key={m.id}
                        className="flex cursor-pointer items-center gap-2 rounded-xl bg-[var(--bg-elevated)] px-3 py-2 text-xs text-[var(--text-primary)]"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            if (e.target.checked) {
                              update('visibleMetrics', [...current, m.id]);
                            } else if (current.length > 1) {
                              update(
                                'visibleMetrics',
                                current.filter((x) => x !== m.id)
                              );
                            }
                          }}
                        />
                        <span>{m.label}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-[var(--text-secondary)]">
                  {t('refreshInterval')}
                </span>
                <input
                  type="number"
                  min={600}
                  step={200}
                  value={Number(cfg.refreshMs) || 1000}
                  onChange={(e) => update('refreshMs', Number(e.target.value))}
                  className="rounded-[var(--radius-control)] bg-[var(--bg-elevated)] px-3 py-2 font-mono-num text-sm text-[var(--text-primary)]"
                />
              </label>
            </div>
          )}

          {widget.type === 'market-chart' && (
            <label className="flex flex-col gap-1.5">
              <span className="text-xs font-medium text-[var(--text-secondary)]">
                {t('symbolsLabel')}
              </span>
              <input
                type="text"
                value={Array.isArray(cfg.symbols) ? cfg.symbols.join(', ') : ''}
                onChange={(e) =>
                  update(
                    'symbols',
                    e.target.value
                      .split(',')
                      .map((s) => s.trim().toUpperCase())
                      .filter(Boolean)
                  )
                }
                placeholder="BTC-USD, ETH-USD, NVDA, AAPL, MSFT"
                className="rounded-[var(--radius-control)] bg-[var(--bg-elevated)] px-3 py-2 font-mono-num text-xs text-[var(--text-primary)]"
              />
            </label>
          )}

          {widget.type === 'shortcuts' && (
            <label className="flex cursor-pointer items-center gap-2.5 rounded-xl bg-[var(--bg-elevated)] px-3 py-2.5 text-xs text-[var(--text-primary)]">
              <input
                type="checkbox"
                checked={Boolean(cfg.iconsOnly)}
                onChange={(e) => update('iconsOnly', e.target.checked)}
              />
              <span>{t('iconsOnly')}</span>
            </label>
          )}

          {widget.type === 'custom-embed' && (
            <>
              <label className="flex flex-col gap-1.5">
                <span className="text-xs font-medium text-[var(--text-secondary)]">{t('mode')}</span>
                <select
                  value={String(cfg.mode || 'url')}
                  onChange={(e) => update('mode', e.target.value)}
                  className="rounded-[var(--radius-control)] bg-[var(--bg-elevated)] px-3 py-2 text-sm text-[var(--text-primary)]"
                >
                  <option value="url">{t('embedUrl')}</option>
                  <option value="html">{t('embedHtml')}</option>
                </select>
              </label>

              {String(cfg.mode || 'url') === 'url' ? (
                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-medium text-[var(--text-secondary)]">URL</span>
                  <input
                    type="url"
                    value={String(cfg.url || '')}
                    onChange={(e) => update('url', e.target.value)}
                    placeholder="https://..."
                    className="rounded-[var(--radius-control)] bg-[var(--bg-elevated)] px-3 py-2 font-mono-num text-xs text-[var(--text-primary)]"
                  />
                </label>
              ) : (
                <label className="flex flex-col gap-1.5">
                  <span className="text-xs font-medium text-[var(--text-secondary)]">
                    HTML / CSS / JS
                  </span>
                  <textarea
                    rows={6}
                    value={String(cfg.html || '')}
                    onChange={(e) => update('html', e.target.value)}
                    className="rounded-[var(--radius-control)] bg-[var(--bg-elevated)] p-2.5 font-mono-num text-xs text-[var(--text-primary)]"
                  />
                </label>
              )}
            </>
          )}
        </div>

        <div className="flex justify-end gap-2 border-t border-[var(--border-subtle)] px-5 py-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-[var(--radius-control)] px-3.5 py-1.5 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
          >
            {t('cancel')}
          </button>
          <button
            type="button"
            onClick={() => {
              onSave(title, cfg);
              onClose();
            }}
            className="rounded-[var(--radius-control)] bg-[var(--accent)] px-4 py-1.5 text-xs font-semibold text-[#070a0f]"
          >
            {t('save')}
          </button>
        </div>
      </div>
    </div>
  );
}

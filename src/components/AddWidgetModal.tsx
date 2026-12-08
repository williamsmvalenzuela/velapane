import { Plus, X } from 'lucide-react';
import { useI18n, type MessageKey } from '../lib/i18n';
import { WIDGET_LIST } from '../widgets/registry';
import type { WidgetType } from '../types/dashboard';

interface AddWidgetModalProps {
  onAdd: (type: WidgetType) => void;
  onClose: () => void;
}

const WIDGET_I18N_MAP: Record<WidgetType, { name: MessageKey; desc: MessageKey }> = {
  clock: { name: 'w_clock_name', desc: 'w_clock_desc' },
  timers: { name: 'w_timers_name', desc: 'w_timers_desc' },
  weather: { name: 'w_weather_name', desc: 'w_weather_desc' },
  performance: { name: 'w_performance_name', desc: 'w_performance_desc' },
  'market-chart': { name: 'w_market_name', desc: 'w_market_desc' },
  shortcuts: { name: 'w_shortcuts_name', desc: 'w_shortcuts_desc' },
  'audio-mixer': { name: 'w_audio_name', desc: 'w_audio_desc' },
  'custom-embed': { name: 'w_embed_name', desc: 'w_embed_desc' },
};

export function AddWidgetModal({ onAdd, onClose }: AddWidgetModalProps) {
  const { t } = useI18n();

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4"
      onClick={onClose}
    >
      <div
        className="flex max-h-[80vh] w-full max-w-2xl flex-col rounded-[var(--radius-card)] bg-[var(--bg-surface)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-5 py-3.5">
          <div>
            <h2 className="text-base font-semibold text-[var(--text-primary)]">{t('addWidgetTitle')}</h2>
            <p className="text-xs text-[var(--text-secondary)]">{t('addWidgetSubtitle')}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-[var(--radius-control)] p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3 overflow-y-auto p-5 sm:grid-cols-2">
          {WIDGET_LIST.map((def) => {
            const keys = WIDGET_I18N_MAP[def.type];
            return (
              <button
                key={def.type}
                type="button"
                onClick={() => {
                  onAdd(def.type);
                  onClose();
                }}
                className="flex flex-col items-start gap-1.5 rounded-[var(--radius-card)] bg-[var(--bg-tile)] p-4 text-left transition-colors hover:bg-[var(--bg-hover)]"
              >
                <div className="flex w-full items-center justify-between">
                  <span className="text-sm font-semibold text-[var(--text-primary)]">
                    {keys ? t(keys.name) : def.name}
                  </span>
                  <Plus className="h-4 w-4 text-[var(--accent)]" />
                </div>
                <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
                  {keys ? t(keys.desc) : def.description}
                </p>
                <span className="mt-1 font-mono-num text-[11px] text-[var(--text-muted)]">
                  {t('initialSize')}: {def.defaultW}×{def.defaultH}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

import { useEffect, useMemo, useRef, useState } from 'react';
import { Bell, Pause, Play, Plus, RotateCcw, Timer, Trash2, Watch } from 'lucide-react';
import { useI18n } from '../lib/i18n';
import type { WidgetProps } from '../types/dashboard';

export interface TimerEntry {
  id: string;
  label: string;
  mode: 'timer' | 'stopwatch';
  /** Total duration in ms (only used for countdown timer) */
  durationMs: number;
  /** Accumulated elapsed ms when paused (stopwatch) OR remaining ms when paused (timer) */
  storedMs: number;
  running: boolean;
  /** Wall-clock Date.now() timestamp when last started */
  startedAt: number | null;
  finished?: boolean;
}

const PRESETS = [
  { label: '5m', ms: 5 * 60 * 1000 },
  { label: '10m', ms: 10 * 60 * 1000 },
  { label: '15m', ms: 15 * 60 * 1000 },
  { label: '25m', ms: 25 * 60 * 1000 },
  { label: '45m', ms: 45 * 60 * 1000 },
  { label: '1h', ms: 60 * 60 * 1000 },
];

function playFinishChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = [880, 1174.66];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const start = ctx.currentTime + idx * 0.18;
      gain.gain.setValueAtTime(0.001, start);
      gain.gain.exponentialRampToValueAtTime(0.12, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.38);
    });
  } catch {
    // Ignore audio context restriction errors
  }
}

function formatDuration(ms: number, showTenths = false): string {
  const clamped = Math.max(0, ms);
  const totalSec = Math.floor(clamped / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  const tenths = Math.floor((clamped % 1000) / 100);

  const hh = h > 0 ? `${String(h).padStart(2, '0')}:` : '';
  const mm = String(m).padStart(2, '0');
  const ss = String(s).padStart(2, '0');
  return showTenths ? `${hh}${mm}:${ss}.${tenths}` : `${hh}${mm}:${ss}`;
}

function currentDisplayMs(entry: TimerEntry, now: number): number {
  if (!entry.running || entry.startedAt === null) {
    return entry.storedMs;
  }
  const delta = Math.max(0, now - entry.startedAt);
  if (entry.mode === 'stopwatch') {
    return entry.storedMs + delta;
  }
  return Math.max(0, entry.storedMs - delta);
}

export function TimersWidget({ widget, onUpdateConfig }: WidgetProps) {
  const { t } = useI18n();
  const items = useMemo<TimerEntry[]>(() => {
    const raw = widget.config.items;
    return Array.isArray(raw) ? (raw as TimerEntry[]) : [];
  }, [widget.config.items]);

  const [now, setNow] = useState(() => Date.now());
  const [adding, setAdding] = useState(false);
  const [newMode, setNewMode] = useState<'timer' | 'stopwatch'>('timer');
  const [newLabel, setNewLabel] = useState('');
  const [mins, setMins] = useState(15);
  const [secs, setSecs] = useState(0);

  const chimedIdsRef = useRef<Set<string>>(new Set());

  const hasRunning = items.some((i) => i.running);

  useEffect(() => {
    if (!hasRunning) return;
    const id = setInterval(() => setNow(Date.now()), 100);
    return () => clearInterval(id);
  }, [hasRunning]);

  // Detect countdown completion and play a gentle chime once
  useEffect(() => {
    let changed = false;
    const next = items.map((item) => {
      if (item.mode === 'timer' && item.running && currentDisplayMs(item, now) <= 0) {
        if (!chimedIdsRef.current.has(item.id)) {
          chimedIdsRef.current.add(item.id);
          playFinishChime();
        }
        changed = true;
        return { ...item, running: false, storedMs: 0, startedAt: null, finished: true };
      }
      return item;
    });
    if (changed) {
      onUpdateConfig({ items: next });
    }
  }, [items, now, onUpdateConfig]);

  const updateItems = (next: TimerEntry[]) => {
    onUpdateConfig({ items: next });
  };

  const handleAdd = (overrideMs?: number, overrideMode?: 'timer' | 'stopwatch', overrideLabel?: string) => {
    const mode = overrideMode ?? newMode;
    const durationMs =
      mode === 'timer'
        ? Math.max(1000, overrideMs ?? (Math.max(0, mins) * 60 + Math.max(0, secs)) * 1000)
        : 0;
    const label =
      (overrideLabel ?? newLabel).trim() ||
      (mode === 'timer' ? `${t('timer')} ${items.length + 1}` : `${t('stopwatch')} ${items.length + 1}`);

    const entry: TimerEntry = {
      id: `tm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      label,
      mode,
      durationMs,
      storedMs: mode === 'timer' ? durationMs : 0,
      running: true,
      startedAt: Date.now(),
      finished: false,
    };
    setNow(Date.now());
    updateItems([...items, entry]);
    setNewLabel('');
    setAdding(false);
  };

  const toggleRun = (id: string) => {
    const ts = Date.now();
    setNow(ts);
    updateItems(
      items.map((item) => {
        if (item.id !== id) return item;
        if (item.running) {
          return {
            ...item,
            storedMs: currentDisplayMs(item, ts),
            running: false,
            startedAt: null,
          };
        }
        // If timer finished, restart from full duration
        const baseMs = item.mode === 'timer' && item.storedMs <= 0 ? item.durationMs : item.storedMs;
        chimedIdsRef.current.delete(item.id);
        return {
          ...item,
          storedMs: baseMs,
          running: true,
          startedAt: ts,
          finished: false,
        };
      })
    );
  };

  const resetItem = (id: string) => {
    chimedIdsRef.current.delete(id);
    updateItems(
      items.map((item) =>
        item.id === id
          ? {
              ...item,
              storedMs: item.mode === 'timer' ? item.durationMs : 0,
              running: false,
              startedAt: null,
              finished: false,
            }
          : item
      )
    );
  };

  const removeItem = (id: string) => {
    chimedIdsRef.current.delete(id);
    updateItems(items.filter((i) => i.id !== id));
  };

  return (
    <div className="flex h-full flex-col gap-2.5 overflow-hidden">
      {/* Quick action bar */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setNewMode('timer');
              setAdding((a) => !a || newMode !== 'timer');
            }}
            className="flex items-center gap-1.5 rounded-xl bg-[var(--accent-soft)] px-2.5 py-1.5 text-xs font-medium text-[var(--accent)] hover:opacity-90"
          >
            <Timer className="h-3.5 w-3.5" />
            <span>{t('addTimer')}</span>
          </button>
          <button
            type="button"
            onClick={() => handleAdd(0, 'stopwatch', '')}
            className="flex items-center gap-1.5 rounded-xl bg-[var(--bg-tile)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
          >
            <Watch className="h-3.5 w-3.5 text-[var(--accent)]" />
            <span>{t('addStopwatch')}</span>
          </button>
        </div>
        <span className="font-mono-num text-[11px] text-[var(--text-muted)]">
          {items.length} {items.length === 1 ? t('activeSingle') : t('activeCount')}
        </span>
      </div>

      {/* Inline creator for countdown timer */}
      {adding && (
        <div className="flex flex-col gap-2 rounded-2xl bg-[var(--bg-tile)] p-3 text-xs">
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={newLabel}
              onChange={(e) => setNewLabel(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleAdd();
                if (e.key === 'Escape') setAdding(false);
              }}
              placeholder={t('timerLabelPlaceholder')}
              autoFocus
              className="flex-1 rounded-lg bg-[var(--bg-surface)] px-2.5 py-1.5 text-[var(--text-primary)] outline-none focus:ring-1 focus:ring-[var(--accent)]"
            />
            <div className="flex items-center gap-1 font-mono-num">
              <input
                type="number"
                min={0}
                max={999}
                value={mins}
                onChange={(e) => setMins(Number(e.target.value))}
                aria-label="Minutos"
                className="w-14 rounded-lg bg-[var(--bg-surface)] px-2 py-1.5 text-center text-[var(--text-primary)] outline-none"
              />
              <span className="text-[var(--text-muted)]">m</span>
              <input
                type="number"
                min={0}
                max={59}
                value={secs}
                onChange={(e) => setSecs(Number(e.target.value))}
                aria-label="Segundos"
                className="w-12 rounded-lg bg-[var(--bg-surface)] px-2 py-1.5 text-center text-[var(--text-primary)] outline-none"
              />
              <span className="text-[var(--text-muted)]">s</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <div className="flex flex-wrap gap-1">
              {PRESETS.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => handleAdd(p.ms, 'timer', newLabel || `${t('timer')} ${p.label}`)}
                  className="rounded-lg bg-[var(--bg-surface)] px-2 py-1 font-mono-num text-[11px] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
                >
                  {p.label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setAdding(false)}
                className="rounded-lg px-2.5 py-1 text-[var(--text-secondary)] hover:bg-[var(--bg-hover)]"
              >
                {t('cancel')}
              </button>
              <button
                type="button"
                onClick={() => handleAdd()}
                className="flex items-center gap-1 rounded-lg bg-[var(--accent)] px-3 py-1 font-semibold text-[#070a0f]"
              >
                <Plus className="h-3.5 w-3.5" />
                {t('start')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Active timers & stopwatches list */}
      <div className="flex flex-1 flex-col gap-2 overflow-y-auto pr-1">
        {items.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-1 text-center text-xs text-[var(--text-muted)]">
            <span>{t('timersEmpty')}</span>
          </div>
        ) : (
          items.map((item) => {
            const ms = currentDisplayMs(item, now);
            const pct =
              item.mode === 'timer' && item.durationMs > 0
                ? Math.max(0, Math.min(100, (ms / item.durationMs) * 100))
                : 100;
            const isDone = Boolean(item.finished) || (item.mode === 'timer' && ms <= 0);

            return (
              <div
                key={item.id}
                className={`flex flex-col gap-2 rounded-2xl p-3 transition-colors ${
                  isDone ? 'bg-amber-500/15' : 'bg-[var(--bg-tile)]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-xl ${
                        isDone
                          ? 'bg-amber-500/20 text-amber-400'
                          : 'bg-[var(--accent-soft)] text-[var(--accent)]'
                      }`}
                    >
                      {isDone ? (
                        <Bell className="h-3.5 w-3.5" />
                      ) : item.mode === 'timer' ? (
                        <Timer className="h-3.5 w-3.5" />
                      ) : (
                        <Watch className="h-3.5 w-3.5" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <div className="truncate text-xs font-semibold text-[var(--text-primary)]">
                        {item.label}
                      </div>
                      <div className="text-[10px] text-[var(--text-muted)]">
                        {isDone
                          ? t('finished')
                          : item.mode === 'timer'
                            ? t('timer')
                            : t('stopwatch')}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <span
                      className={`font-mono-num text-xl font-semibold tracking-tight ${
                        isDone ? 'text-amber-400' : 'text-[var(--text-primary)]'
                      }`}
                    >
                      {formatDuration(ms, item.mode === 'stopwatch' && item.running)}
                    </span>

                    <button
                      type="button"
                      onClick={() => toggleRun(item.id)}
                      title={item.running ? t('pause') : t('start')}
                      className="flex h-7 w-7 items-center justify-center rounded-xl bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--accent)] hover:text-[#070a0f]"
                    >
                      {item.running ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                    </button>
                    <button
                      type="button"
                      onClick={() => resetItem(item.id)}
                      title={t('resetItem')}
                      className="flex h-7 w-7 items-center justify-center rounded-xl bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeItem(item.id)}
                      title={t('remove')}
                      className="flex h-7 w-7 items-center justify-center rounded-xl bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--negative)]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {item.mode === 'timer' && (
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-black/25">
                    <div
                      className="h-full rounded-full transition-[width] duration-100"
                      style={{
                        width: `${pct}%`,
                        backgroundColor: isDone ? '#f59e0b' : 'var(--accent)',
                      }}
                    />
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

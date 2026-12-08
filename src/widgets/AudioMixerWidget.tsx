import { useCallback, useEffect, useRef, useState } from 'react';
import { RefreshCw, Volume2, VolumeX } from 'lucide-react';
import { localizeAudioAppName, useI18n } from '../lib/i18n';
import {
  getAudioSessions,
  setAppMute,
  setAppVolume,
  setMasterMute,
  setMasterVolume,
} from '../lib/tauri';
import type { AudioStatePayload, WidgetProps } from '../types/dashboard';

function VolumeBarSlider({
  value,
  muted,
  peak = 0,
  label,
  onStartDrag,
  onEndDrag,
  onChange,
}: {
  value: number;
  muted: boolean;
  peak?: number;
  label: string;
  onStartDrag: () => void;
  onEndDrag: () => void;
  onChange: (val: number) => void;
}) {
  const effectivePeak = muted ? 0 : Math.min(value, Math.round(peak * value));
  return (
    <div className="relative flex h-6 flex-1 items-center">
      <div className="relative h-2 w-full overflow-hidden rounded-full bg-black/25 dark:bg-white/10">
        <div
          className="h-full rounded-full transition-[width] duration-75"
          style={{
            width: `${muted ? 0 : value}%`,
            backgroundColor: muted ? 'var(--text-muted)' : 'var(--accent)',
          }}
        />
        {effectivePeak > 2 && (
          <div
            className="pointer-events-none absolute inset-y-0 left-0 rounded-full bg-white/35 transition-[width] duration-100"
            style={{ width: `${effectivePeak}%` }}
          />
        )}
      </div>
      <input
        type="range"
        min={0}
        max={100}
        value={value}
        onPointerDown={onStartDrag}
        onPointerUp={onEndDrag}
        onBlur={onEndDrag}
        onChange={(e) => onChange(Number(e.target.value))}
        aria-label={label}
        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
      />
    </div>
  );
}

export function AudioMixerWidget({ widget }: WidgetProps) {
  const { t } = useI18n();
  const refreshMs = Math.max(1000, Number(widget.config.refreshMs) || 1800);
  const [audio, setAudio] = useState<AudioStatePayload | null>(null);
  const [loading, setLoading] = useState(false);

  // Prevent polling from overwriting a slider while the user is actively dragging it
  const draggingKeyRef = useRef<string | null>(null);
  const dragReleaseTimerRef = useRef<number | null>(null);

  const beginDrag = (key: string) => {
    if (dragReleaseTimerRef.current) {
      window.clearTimeout(dragReleaseTimerRef.current);
      dragReleaseTimerRef.current = null;
    }
    draggingKeyRef.current = key;
  };

  const endDrag = () => {
    dragReleaseTimerRef.current = window.setTimeout(() => {
      draggingKeyRef.current = null;
    }, 400);
  };

  const load = useCallback(async () => {
    try {
      setLoading(true);
      const data = await getAudioSessions();
      setAudio((prev) => {
        const dragging = draggingKeyRef.current;
        if (!prev || !dragging) return data;
        return {
          masterVolume: dragging === '__master__' ? prev.masterVolume : data.masterVolume,
          masterMuted: data.masterMuted,
          sessions: data.sessions.map((s) => {
            if (s.id === dragging) {
              const old = prev.sessions.find((o) => o.id === s.id);
              return old ? { ...s, volume: old.volume } : s;
            }
            return s;
          }),
        };
      });
    } catch {
      // ignore transient audio poll errors
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
    const id = setInterval(() => void load(), refreshMs);
    return () => clearInterval(id);
  }, [load, refreshMs]);

  const handleMasterVol = (val: number) => {
    setAudio((prev) => (prev ? { ...prev, masterVolume: val } : prev));
    void setMasterVolume(val);
  };

  const handleMasterMute = () => {
    if (!audio) return;
    const next = !audio.masterMuted;
    setAudio({ ...audio, masterMuted: next });
    void setMasterMute(next);
  };

  const handleAppVol = (appId: string, val: number) => {
    setAudio((prev) =>
      prev
        ? {
            ...prev,
            sessions: prev.sessions.map((s) => (s.id === appId ? { ...s, volume: val } : s)),
          }
        : prev
    );
    void setAppVolume(appId, val);
  };

  const handleAppMute = (appId: string, currentMuted: boolean) => {
    const next = !currentMuted;
    setAudio((prev) =>
      prev
        ? {
            ...prev,
            sessions: prev.sessions.map((s) => (s.id === appId ? { ...s, muted: next } : s)),
          }
        : prev
    );
    void setAppMute(appId, next);
  };

  if (!audio) {
    return (
      <div className="flex h-full items-center justify-center text-xs text-[var(--text-muted)]">
        {t('detectingAudio')}
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col gap-2.5 overflow-hidden">
      {/* Master row */}
      <div className="flex items-center gap-3 rounded-2xl bg-[var(--bg-tile)] px-3.5 py-2.5">
        <button
          type="button"
          onClick={handleMasterMute}
          title={audio.masterMuted ? t('unmute') : t('mute')}
          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-xl transition-colors ${
            audio.masterMuted
              ? 'bg-rose-500/15 text-rose-400'
              : 'bg-[var(--accent-soft)] text-[var(--accent)] hover:opacity-85'
          }`}
        >
          {audio.masterMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
        </button>
        <span className="w-28 shrink-0 truncate text-xs font-semibold text-[var(--text-primary)]">
          {t('master')}
        </span>
        <VolumeBarSlider
          value={audio.masterVolume}
          muted={audio.masterMuted}
          label={t('master')}
          onStartDrag={() => beginDrag('__master__')}
          onEndDrag={endDrag}
          onChange={handleMasterVol}
        />
        <span className="w-9 text-right font-mono-num text-xs font-medium text-[var(--text-primary)]">
          {audio.masterVolume}%
        </span>
        <button
          type="button"
          onClick={() => void load()}
          title={t('refresh')}
          className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {/* Per-app sessions */}
      <div className="flex flex-1 flex-col gap-1.5 overflow-y-auto pr-1">
        {audio.sessions.length === 0 ? (
          <div className="flex flex-1 items-center justify-center text-xs text-[var(--text-muted)]">
            {t('noAudioApps')}
          </div>
        ) : (
          audio.sessions.map((s) => {
            const displayName = localizeAudioAppName(s.name, t);
            return (
              <div
                key={s.id}
                className="flex items-center gap-3 rounded-xl px-3 py-2 transition-colors hover:bg-[var(--bg-tile)]"
              >
                <button
                  type="button"
                  onClick={() => handleAppMute(s.id, s.muted)}
                  title={s.muted ? t('unmute') : t('mute')}
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-xl ${
                    s.muted
                      ? 'bg-rose-500/15 text-rose-400'
                      : s.active
                        ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'bg-[var(--bg-tile)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {s.muted ? <VolumeX className="h-3.5 w-3.5" /> : <Volume2 className="h-3.5 w-3.5" />}
                </button>
                <div className="flex w-28 shrink-0 items-center gap-1.5 overflow-hidden">
                  <span
                    className={`truncate text-xs ${
                      s.active
                        ? 'font-semibold text-[var(--text-primary)]'
                        : 'text-[var(--text-secondary)]'
                    }`}
                    title={displayName}
                  >
                    {displayName}
                  </span>
                </div>
                <VolumeBarSlider
                  value={s.volume}
                  muted={s.muted}
                  peak={s.peak}
                  label={displayName}
                  onStartDrag={() => beginDrag(s.id)}
                  onEndDrag={endDrag}
                  onChange={(val) => handleAppVol(s.id, val)}
                />
                <span className="w-9 text-right font-mono-num text-xs text-[var(--text-secondary)]">
                  {s.volume}%
                </span>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

import { useEffect, useRef, useState } from 'react';
import { Cpu, Gpu, MemoryStick, Wifi } from 'lucide-react';
import { useI18n, type MessageKey } from '../lib/i18n';
import { getSystemMetrics } from '../lib/tauri';
import type { SystemMetrics, WidgetProps } from '../types/dashboard';

interface TimedSample {
  t: number; // performance.now() ms
  v: number;
}

interface ThermalStyle {
  badgeClass: string;
  labelKey: MessageKey;
  barColor: string;
}

function getGpuThermalStyle(tempC: number): ThermalStyle {
  if (tempC < 60) {
    return {
      badgeClass: 'bg-emerald-500/15 text-emerald-400',
      labelKey: 'gpuOpt',
      barColor: '#10b981',
    };
  }
  if (tempC < 75) {
    return {
      badgeClass: 'bg-amber-500/15 text-amber-400',
      labelKey: 'gpuWarm',
      barColor: '#f59e0b',
    };
  }
  if (tempC < 85) {
    return {
      badgeClass: 'bg-orange-500/18 text-orange-400',
      labelKey: 'gpuHot',
      barColor: '#f97316',
    };
  }
  return {
    badgeClass: 'bg-rose-500/20 text-rose-400',
    labelKey: 'gpuHigh',
    barColor: '#f43f5e',
  };
}

function hexToRgba(hex: string, alpha: number): string {
  const c = hex.replace('#', '');
  if (c.length !== 6) return `rgba(20, 184, 166, ${alpha})`;
  const r = parseInt(c.slice(0, 2), 16);
  const g = parseInt(c.slice(2, 4), 16);
  const b = parseInt(c.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

const WINDOW_MS = 32_000; // 32s visible scrolling history
const BUFFER_DELAY_MS = 1_100; // 1.1s look-behind buffer eliminates poll-jitter hitches

/**
 * Zero-stutter 60fps time-axis Canvas waveform.
 * Never triggers React re-renders during animation.
 */
function SmoothCanvasWave({
  samplesRef,
  color,
  fixedMax,
}: {
  samplesRef: React.MutableRefObject<TimedSample[]>;
  color: string;
  fixedMax?: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const colorRef = useRef(color);
  colorRef.current = color;
  const maxRef = useRef(fixedMax);
  maxRef.current = fixedMax;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let smoothedMax = fixedMax ?? 200;

    const draw = (now: number) => {
      const dpr = window.devicePixelRatio || 1;
      const cssW = canvas.clientWidth;
      const cssH = canvas.clientHeight;
      if (cssW > 0 && cssH > 0) {
        const targetW = Math.round(cssW * dpr);
        const targetH = Math.round(cssH * dpr);
        if (canvas.width !== targetW || canvas.height !== targetH) {
          canvas.width = targetW;
          canvas.height = targetH;
        }

        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, cssW, cssH);

        const list = samplesRef.current;
        if (list.length >= 2) {
          const rightTime = now - BUFFER_DELAY_MS;
          const leftTime = rightTime - WINDOW_MS;

          // Smoothly adapt Y scale for dynamic series (Wi-Fi)
          let targetMax = maxRef.current ?? 100;
          if (!maxRef.current) {
            let peak = 250;
            for (let i = 0; i < list.length; i++) {
              if (list[i].t >= leftTime && list[i].v > peak) {
                peak = list[i].v;
              }
            }
            smoothedMax += (peak * 1.15 - smoothedMax) * 0.08;
            targetMax = Math.max(100, smoothedMax);
          }

          const padTop = 4;
          const padBottom = 3;
          const usableH = cssH - padTop - padBottom;

          const pts: Array<{ x: number; y: number }> = [];
          for (let i = 0; i < list.length; i++) {
            const s = list[i];
            const x = ((s.t - leftTime) / WINDOW_MS) * cssW;
            const norm = Math.max(0, Math.min(1, s.v / targetMax));
            const y = padTop + (1 - norm) * usableH;
            pts.push({ x, y });
          }

          // Build smooth Catmull-Rom path on Canvas
          ctx.beginPath();
          ctx.moveTo(pts[0].x, pts[0].y);
          for (let i = 0; i < pts.length - 1; i++) {
            const p0 = pts[Math.max(0, i - 1)];
            const p1 = pts[i];
            const p2 = pts[i + 1];
            const p3 = pts[Math.min(pts.length - 1, i + 2)];
            const t = 0.22;
            const cp1x = p1.x + (p2.x - p0.x) * t;
            const cp1y = Math.max(padTop, Math.min(cssH - padBottom, p1.y + (p2.y - p0.y) * t));
            const cp2x = p2.x - (p3.x - p1.x) * t;
            const cp2y = Math.max(padTop, Math.min(cssH - padBottom, p2.y - (p3.y - p1.y) * t));
            ctx.bezierCurveTo(cp1x, cp1y, cp2x, cp2y, p2.x, p2.y);
          }

          // Stroke line
          const strokeCol = colorRef.current;
          ctx.strokeStyle = strokeCol;
          ctx.lineWidth = 2;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.stroke();

          // Area fill under curve
          const last = pts[pts.length - 1];
          const first = pts[0];
          ctx.lineTo(last.x, cssH);
          ctx.lineTo(first.x, cssH);
          ctx.closePath();

          const grad = ctx.createLinearGradient(0, 0, 0, cssH);
          grad.addColorStop(0, hexToRgba(strokeCol, 0.34));
          grad.addColorStop(1, hexToRgba(strokeCol, 0.0));
          ctx.fillStyle = grad;
          ctx.fill();
        }
      }

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [samplesRef, fixedMax]);

  return <canvas ref={canvasRef} className="block h-11 w-full" />;
}

function formatRate(kbps: number): string {
  if (kbps >= 1024) {
    return `${(kbps / 1024).toFixed(1)} MB/s`;
  }
  return `${Math.round(kbps)} KB/s`;
}

export function PerformanceWidget({ widget }: WidgetProps) {
  const { t } = useI18n();
  const pollMs = Math.max(600, Math.min(2000, Number(widget.config.refreshMs) || 1000));
  const [metrics, setMetrics] = useState<SystemMetrics | null>(null);

  const gpuSamples = useRef<TimedSample[]>([]);
  const ramSamples = useRef<TimedSample[]>([]);
  const cpuSamples = useRef<TimedSample[]>([]);
  const netSamples = useRef<TimedSample[]>([]);

  useEffect(() => {
    let active = true;
    const pushSample = (ref: React.MutableRefObject<TimedSample[]>, t: number, v: number) => {
      const arr = ref.current;
      if (arr.length === 0) {
        // Seed smooth baseline across the entire window + buffer
        for (let dt = WINDOW_MS + BUFFER_DELAY_MS + 2000; dt >= 0; dt -= pollMs) {
          arr.push({ t: t - dt, v });
        }
      } else {
        arr.push({ t, v });
        const cutoff = t - WINDOW_MS - BUFFER_DELAY_MS - 4000;
        while (arr.length > 4 && arr[0].t < cutoff) {
          arr.shift();
        }
      }
    };

    const poll = async () => {
      try {
        const m = await getSystemMetrics();
        if (!active) return;
        const now = performance.now();
        setMetrics(m);
        pushSample(gpuSamples, now, m.gpu?.utilizationPct ?? 0);
        pushSample(ramSamples, now, m.ramPct);
        pushSample(cpuSamples, now, m.cpuPct);
        pushSample(netSamples, now, m.network.downloadKbps);
      } catch {
        // ignore transient poll errors
      }
    };

    void poll();
    const id = setInterval(() => void poll(), pollMs);
    return () => {
      active = false;
      clearInterval(id);
    };
  }, [pollMs]);

  if (!metrics) {
    return (
      <div className="flex h-full items-center justify-center text-xs text-[var(--text-muted)]">
        {t('readingSensors')}
      </div>
    );
  }

  const gpu = metrics.gpu;
  const gpuMemGb = gpu ? (gpu.memoryUsedMb / 1024).toFixed(1) : '0';
  const gpuTotalGb = gpu ? (gpu.memoryTotalMb / 1024).toFixed(0) : '0';
  const thermal = gpu ? getGpuThermalStyle(gpu.temperatureC) : null;

  const rawVisible = widget.config.visibleMetrics;
  const visible: string[] =
    Array.isArray(rawVisible) && rawVisible.length > 0
      ? rawVisible.map(String)
      : ['gpu', 'ram', 'wifi', 'cpu'];

  const showGpu = visible.includes('gpu');
  const showRam = visible.includes('ram');
  const showWifi = visible.includes('wifi');
  const showCpu = visible.includes('cpu');
  const gridCols = visible.length === 1 ? 'grid-cols-1' : 'grid-cols-2';

  return (
    <div className={`grid h-full ${gridCols} gap-3`}>
      {/* GPU */}
      {showGpu && (
      <div className="flex flex-col justify-between rounded-2xl bg-[var(--bg-tile)] p-3.5">
        <div className="flex items-center justify-between text-xs">
          <span className="flex items-center gap-2 font-medium text-[var(--text-primary)]">
            <span
              className="flex h-6 w-6 items-center justify-center rounded-lg"
              style={{
                backgroundColor: thermal ? `${thermal.barColor}22` : 'rgba(20,184,166,0.15)',
                color: thermal ? thermal.barColor : '#14b8a6',
              }}
            >
              <Gpu className="h-3.5 w-3.5" />
            </span>
            GPU
          </span>
          {gpu && thermal ? (
            <span
              title={`${t('gpuTempLabel')}: ${t(thermal.labelKey)}`}
              className={`rounded-full px-2.5 py-0.5 font-mono-num text-[11px] font-semibold transition-colors ${thermal.badgeClass}`}
            >
              {Math.round(gpu.temperatureC)}°C
            </span>
          ) : (
            <span className="font-mono-num text-[11px] text-[var(--text-muted)]">N/D</span>
          )}
        </div>
        <div className="my-1 flex items-baseline justify-between">
          <span className="font-mono-num text-2xl font-semibold text-[var(--text-primary)]">
            {gpu ? `${Math.round(gpu.utilizationPct)}%` : '--'}
          </span>
          <span className="font-mono-num text-[11px] text-[var(--text-secondary)]">
            {gpu ? `${gpuMemGb} / ${gpuTotalGb} GB` : t('noNvidia')}
          </span>
        </div>
        <SmoothCanvasWave
          samplesRef={gpuSamples}
          color={thermal ? thermal.barColor : '#14b8a6'}
          fixedMax={100}
        />
      </div>
      )}

      {/* RAM */}
      {showRam && (
      <div className="flex flex-col justify-between rounded-2xl bg-[var(--bg-tile)] p-3.5">
        <div className="flex items-center justify-between text-xs">
          <span className="flex items-center gap-2 font-medium text-[var(--text-primary)]">
            <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-sky-500/15 text-sky-400">
              <MemoryStick className="h-3.5 w-3.5" />
            </span>
            RAM
          </span>
          <span className="font-mono-num text-[11px] text-[var(--text-secondary)]">
            {metrics.ramUsedGb.toFixed(1)}/{metrics.ramTotalGb.toFixed(0)} GB
          </span>
        </div>
        <div className="my-1 flex items-baseline justify-between">
          <span className="font-mono-num text-2xl font-semibold text-[var(--text-primary)]">
            {Math.round(metrics.ramPct)}%
          </span>
          <span className="text-[11px] text-[var(--text-muted)]">{t('memory')}</span>
        </div>
        <SmoothCanvasWave samplesRef={ramSamples} color="#38bdf8" fixedMax={100} />
      </div>
      )}

      {/* Wi-Fi */}
      {showWifi && (
      <div className="flex flex-col justify-between rounded-2xl bg-[var(--bg-tile)] p-3.5">
        <div className="flex items-center justify-between text-xs">
          <span className="flex min-w-0 items-center gap-2 font-medium text-[var(--text-primary)]">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-400">
              <Wifi className="h-3.5 w-3.5" />
            </span>
            <span className="truncate">{metrics.network.adapter}</span>
          </span>
        </div>
        <div className="my-1 flex flex-col gap-0.5 font-mono-num">
          <div className="flex items-baseline justify-between text-sm font-semibold text-[var(--text-primary)]">
            <span className="text-[11px] font-normal text-[var(--text-muted)]">{t('download')}</span>
            <span className="text-emerald-400">{formatRate(metrics.network.downloadKbps)}</span>
          </div>
          <div className="flex items-baseline justify-between text-xs text-[var(--text-secondary)]">
            <span className="text-[11px] text-[var(--text-muted)]">{t('upload')}</span>
            <span>{formatRate(metrics.network.uploadKbps)}</span>
          </div>
        </div>
        <SmoothCanvasWave samplesRef={netSamples} color="#22c55e" />
      </div>
      )}

      {/* CPU */}
      {showCpu && (
      <div className="flex flex-col justify-between rounded-2xl bg-[var(--bg-tile)] p-3.5">
        <div className="flex items-center justify-between text-xs">
          <span className="flex items-center gap-2 font-medium text-[var(--text-primary)]">
            <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-amber-500/15 text-amber-400">
              <Cpu className="h-3.5 w-3.5" />
            </span>
            CPU
          </span>
          <span className="text-[11px] text-[var(--text-muted)]">Total</span>
        </div>
        <div className="my-1 flex items-baseline justify-between">
          <span className="font-mono-num text-2xl font-semibold text-[var(--text-primary)]">
            {Math.round(metrics.cpuPct)}%
          </span>
          <span className="text-[11px] text-[var(--text-muted)]">{t('processor')}</span>
        </div>
        <SmoothCanvasWave samplesRef={cpuSamples} color="#f59e0b" fixedMax={100} />
      </div>
      )}
    </div>
  );
}

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Cloud,
  CloudDrizzle,
  CloudFog,
  CloudLightning,
  CloudMoon,
  CloudRain,
  CloudSnow,
  CloudSun,
  Droplets,
  Moon,
  RefreshCw,
  Sun,
  SunMedium,
  Thermometer,
} from 'lucide-react';
import { useI18n } from '../lib/i18n';
import { fetchWeather } from '../lib/tauri';
import type { WeatherData, WidgetProps } from '../types/dashboard';

interface WeatherTheme {
  label: string;
  Icon: typeof Sun;
  background: string;
  orbStyle: string;
  effect: 'stars' | 'rain' | 'sun' | 'none';
  iconColor: string;
}

function getWeatherTheme(code: number, isDay: boolean): WeatherTheme {
  // Clear sky
  if (code === 0) {
    return isDay
      ? {
          label: 'Despejado',
          Icon: Sun,
          background: 'linear-gradient(145deg, #0b4a8b 0%, #1d6fb8 52%, #3a8fd4 100%)',
          orbStyle: 'radial-gradient(circle, rgba(253, 224, 71, 0.55) 0%, rgba(251, 146, 60, 0.16) 45%, transparent 72%)',
          effect: 'sun',
          iconColor: '#fde047',
        }
      : {
          label: 'Noche despejada',
          Icon: Moon,
          background: 'linear-gradient(150deg, #070b1a 0%, #0f1b3d 55%, #162650 100%)',
          orbStyle: 'radial-gradient(circle, rgba(147, 197, 253, 0.30) 0%, rgba(56, 189, 248, 0.08) 50%, transparent 72%)',
          effect: 'stars',
          iconColor: '#bae6fd',
        };
  }
  // Partly cloudy / overcast
  if (code <= 3) {
    return isDay
      ? {
          label: code === 3 ? 'Nublado' : 'Parcialmente nublado',
          Icon: code === 3 ? Cloud : CloudSun,
          background: 'linear-gradient(145deg, #1e3a5f 0%, #335c81 55%, #4a7699 100%)',
          orbStyle: 'radial-gradient(circle, rgba(254, 240, 138, 0.32) 0%, transparent 68%)',
          effect: 'none',
          iconColor: '#fde68a',
        }
      : {
          label: code === 3 ? 'Noche nublada' : 'Parcialmente nublado',
          Icon: code === 3 ? Cloud : CloudMoon,
          background: 'linear-gradient(150deg, #0b1120 0%, #172338 55%, #22304a 100%)',
          orbStyle: 'radial-gradient(circle, rgba(148, 163, 184, 0.22) 0%, transparent 68%)',
          effect: 'stars',
          iconColor: '#cbd5e1',
        };
  }
  // Fog
  if (code <= 48) {
    return {
      label: 'Niebla',
      Icon: CloudFog,
      background: isDay
        ? 'linear-gradient(145deg, #334155 0%, #475569 55%, #64748b 100%)'
        : 'linear-gradient(150deg, #0f172a 0%, #1e293b 55%, #334155 100%)',
      orbStyle: 'radial-gradient(circle, rgba(226, 232, 240, 0.18) 0%, transparent 70%)',
      effect: 'none',
      iconColor: '#e2e8f0',
    };
  }
  // Drizzle / Rain
  if (code <= 67 || (code >= 80 && code <= 82)) {
    return {
      label: code <= 57 ? 'Llovizna' : 'Lluvia',
      Icon: code <= 57 ? CloudDrizzle : CloudRain,
      background: isDay
        ? 'linear-gradient(150deg, #132a45 0%, #1d4468 55%, #27587e 100%)'
        : 'linear-gradient(150deg, #081221 0%, #10243d 55%, #163252 100%)',
      orbStyle: 'radial-gradient(circle, rgba(56, 189, 248, 0.28) 0%, transparent 68%)',
      effect: 'rain',
      iconColor: '#7dd3fc',
    };
  }
  // Snow
  if (code <= 77 || (code >= 85 && code <= 86)) {
    return {
      label: 'Nieve',
      Icon: CloudSnow,
      background: isDay
        ? 'linear-gradient(145deg, #27476e 0%, #446f99 55%, #6994ba 100%)'
        : 'linear-gradient(150deg, #0c1a2e 0%, #1a3352 55%, #274a70 100%)',
      orbStyle: 'radial-gradient(circle, rgba(224, 242, 254, 0.35) 0%, transparent 70%)',
      effect: 'stars',
      iconColor: '#e0f2fe',
    };
  }
  // Storm
  return {
    label: 'Tormenta',
    Icon: CloudLightning,
    background: 'linear-gradient(150deg, #0c101c 0%, #1c2238 55%, #2a2f4d 100%)',
    orbStyle: 'radial-gradient(circle, rgba(251, 191, 36, 0.30) 0%, transparent 65%)',
    effect: 'rain',
    iconColor: '#fbbf24',
  };
}

function smallHourIcon(code: number, isDay: boolean) {
  if (code === 0) return isDay ? Sun : Moon;
  if (code <= 3) return code === 3 ? Cloud : isDay ? CloudSun : CloudMoon;
  if (code <= 48) return CloudFog;
  if (code <= 67 || (code >= 80 && code <= 82)) return CloudRain;
  if (code <= 77 || (code >= 85 && code <= 86)) return CloudSnow;
  return CloudLightning;
}

function uvBadgeColor(uv: number): { color: string; label: string } {
  if (uv < 3) return { color: '#4ade80', label: 'Bajo' };
  if (uv < 6) return { color: '#facc15', label: 'Mod' };
  if (uv < 8) return { color: '#fb923c', label: 'Alto' };
  if (uv < 11) return { color: '#f87171', label: 'Muy alto' };
  return { color: '#e879f9', label: 'Extremo' };
}

const STARS = [
  { x: 16, y: 18, r: 1.4, d: '0s' },
  { x: 34, y: 11, r: 1.0, d: '0.8s' },
  { x: 58, y: 22, r: 1.6, d: '1.5s' },
  { x: 74, y: 12, r: 1.1, d: '0.4s' },
  { x: 86, y: 28, r: 1.3, d: '2.1s' },
  { x: 46, y: 34, r: 0.9, d: '1.1s' },
];

const RAIN_DROPS = [14, 28, 44, 62, 76, 88];

export function WeatherWidget({ widget }: WidgetProps) {
  const { t } = useI18n();
  const city = String(widget.config.city || 'Madrid');
  const [data, setData] = useState<WeatherData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const reqIdRef = useRef(0);

  const load = useCallback(
    async (clearPrev = false) => {
      const myReq = ++reqIdRef.current;
      try {
        setLoading(true);
        setError(null);
        if (clearPrev) setData(null);
        const res = await fetchWeather(city);
        if (myReq !== reqIdRef.current) return;
        setData(res);
      } catch (e) {
        if (myReq !== reqIdRef.current) return;
        setError(String(e));
      } finally {
        if (myReq === reqIdRef.current) {
          setLoading(false);
        }
      }
    },
    [city]
  );

  useEffect(() => {
    void load(true);
    const id = setInterval(() => void load(false), 15 * 60 * 1000);
    return () => {
      reqIdRef.current += 1;
      clearInterval(id);
    };
  }, [load]);

  if (loading && !data) {
    return (
      <div className="flex h-full items-center justify-center bg-[var(--bg-surface)] text-xs text-[var(--text-muted)]">
        {t('loadingWeather')} {city}...
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="flex h-full flex-col items-center justify-center gap-2 bg-[var(--bg-surface)] p-4 text-center text-xs text-[var(--negative)]">
        <span>{error}</span>
        <button
          type="button"
          onClick={() => void load()}
          className="rounded-lg bg-[var(--bg-elevated)] px-3 py-1 text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
        >
          {t('retry')}
        </button>
      </div>
    );
  }

  if (!data) return null;
  const theme = getWeatherTheme(data.weatherCode, data.isDay);
  const HeroIcon = theme.Icon;

  return (
    <div
      className="relative flex h-full w-full flex-col justify-between overflow-hidden p-4 text-white"
      style={{ background: theme.background }}
    >
      {/* Ambient celestial orb glow */}
      <div
        className="pointer-events-none absolute -right-10 -top-10 h-44 w-44 rounded-full"
        style={{ background: theme.orbStyle }}
      />

      {/* Dynamic atmospheric effect (stars / rain) */}
      {theme.effect === 'stars' && (
        <svg
          viewBox="0 0 100 60"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-x-0 top-0 h-28 w-full opacity-80"
        >
          {STARS.map((s, idx) => (
            <circle
              key={idx}
              cx={s.x}
              cy={s.y}
              r={s.r}
              fill="#e2e8f0"
              className="animate-twinkle"
              style={{ animationDelay: s.d }}
            />
          ))}
        </svg>
      )}

      {theme.effect === 'rain' && (
        <div className="pointer-events-none absolute inset-0 overflow-hidden opacity-60">
          {RAIN_DROPS.map((left, idx) => (
            <div
              key={idx}
              className="animate-rain absolute top-2 h-6 w-[1.5px] rotate-[16deg] rounded-full bg-sky-200/70"
              style={{ left: `${left}%`, animationDelay: `${idx * 0.22}s` }}
            />
          ))}
        </div>
      )}

      {/* Top row: city + weather icon */}
      <div className="relative z-10 flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="truncate text-sm font-semibold tracking-tight text-white">
            {data.city}
          </div>
          <div className="text-xs text-white/75">{theme.label}</div>
        </div>
        <div className="flex items-center gap-1.5 pr-6">
          <HeroIcon className="h-7 w-7 drop-shadow-sm" style={{ color: theme.iconColor }} />
          <button
            type="button"
            onClick={() => void load()}
            title="Actualizar clima"
            className="rounded-lg p-1 text-white/65 hover:bg-white/10 hover:text-white"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* Center hero temperature + metrics pills */}
      <div className="relative z-10 my-1 flex items-end justify-between gap-2">
        <div className="flex items-baseline gap-2">
          <span className="font-mono-num text-5xl font-semibold leading-none tracking-tight text-white">
            {Math.round(data.temperature)}°
          </span>
          <span className="flex items-center gap-0.5 text-xs text-white/75">
            <Thermometer className="h-3 w-3" />
            {Math.round(data.apparentTemperature)}°
          </span>
        </div>

        <div className="flex flex-col items-end gap-1 text-[11px] text-white/85">
          <span className="flex items-center gap-1 rounded-full bg-black/20 px-2 py-0.5 backdrop-blur-sm">
            <Droplets className="h-3 w-3 text-sky-300" />
            {Math.round(data.humidity)}%
          </span>
          {(() => {
            const uv = uvBadgeColor(data.uvIndex);
            return (
              <span
                title={`Índice UV: ${data.uvIndex.toFixed(1)} (${uv.label})`}
                className="flex items-center gap-1 rounded-full bg-black/20 px-2 py-0.5 font-mono-num backdrop-blur-sm"
              >
                <SunMedium className="h-3 w-3" style={{ color: uv.color }} />
                <span>UV {Math.round(data.uvIndex)}</span>
              </span>
            );
          })()}
        </div>
      </div>

      {/* Bottom next-4-hours translucent forecast strip */}
      {data.hourly.length > 0 && (
        <div className="relative z-10 grid grid-cols-4 gap-1 rounded-xl bg-black/20 px-2 py-1.5 text-center text-[11px] backdrop-blur-sm">
          {data.hourly.slice(0, 4).map((h) => {
            const HourIcon = smallHourIcon(h.weatherCode, h.isDay);
            const hourLabel = h.time.includes('T') ? h.time.split('T')[1].slice(0, 5) : h.time;
            return (
              <div key={h.time} className="flex flex-col items-center gap-0.5">
                <span className="font-mono-num text-white/70">{hourLabel}</span>
                <HourIcon className="h-3.5 w-3.5 text-white/90" />
                <span className="font-mono-num font-medium text-white">
                  {Math.round(h.temperature)}°
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

import { useEffect, useState } from 'react';
import { Globe, Moon, Sun, Sunrise, Sunset } from 'lucide-react';
import { useI18n, type MessageKey } from '../lib/i18n';
import type { WidgetProps } from '../types/dashboard';

interface TimeMood {
  greetingKey: MessageKey;
  Icon: typeof Sun;
  background: string;
  orb: string;
  iconColor: string;
}

function getTimeMood(hour: number): TimeMood {
  if (hour >= 6 && hour < 12) {
    return {
      greetingKey: 'goodMorning',
      Icon: Sunrise,
      background: 'linear-gradient(145deg, #162235 0%, #1d3147 58%, #2a3e4d 100%)',
      orb: 'radial-gradient(circle, rgba(251, 191, 36, 0.28) 0%, transparent 70%)',
      iconColor: '#fbbf24',
    };
  }
  if (hour >= 12 && hour < 18) {
    return {
      greetingKey: 'goodAfternoon',
      Icon: Sun,
      background: 'linear-gradient(145deg, #111b2c 0%, #182c45 58%, #1e3a56 100%)',
      orb: 'radial-gradient(circle, rgba(56, 189, 248, 0.26) 0%, transparent 70%)',
      iconColor: '#38bdf8',
    };
  }
  if (hour >= 18 && hour < 21) {
    return {
      greetingKey: 'sunset',
      Icon: Sunset,
      background: 'linear-gradient(145deg, #1a1626 0%, #2d1f38 58%, #3c263b 100%)',
      orb: 'radial-gradient(circle, rgba(251, 146, 60, 0.28) 0%, transparent 70%)',
      iconColor: '#fb923c',
    };
  }
  return {
    greetingKey: 'goodNight',
    Icon: Moon,
    background: 'linear-gradient(150deg, #0b101b 0%, #111a2e 58%, #16223a 100%)',
    orb: 'radial-gradient(circle, rgba(56, 189, 248, 0.22) 0%, transparent 70%)',
    iconColor: '#7dd3fc',
  };
}

function extractTimeParts(now: Date, timeZone?: string): { hours: number; minutes: number; seconds: number } {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: timeZone || undefined,
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(now);
    const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
    return { hours: get('hour'), minutes: get('minute'), seconds: get('second') };
  } catch {
    return { hours: now.getHours(), minutes: now.getMinutes(), seconds: now.getSeconds() };
  }
}

function MinimalAnalogDial({ hours, minutes, seconds, ms }: { hours: number; minutes: number; seconds: number; ms: number }) {
  const sec = seconds + ms / 1000;
  const min = minutes + sec / 60;
  const hr = (hours % 12) + min / 60;

  const secDeg = sec * 6;
  const minDeg = min * 6;
  const hrDeg = hr * 30;

  return (
    <svg viewBox="0 0 100 100" className="h-20 w-20 shrink-0 drop-shadow-sm xl:h-24 xl:w-24">
      <circle
        cx="50"
        cy="50"
        r="45"
        fill="rgba(255, 255, 255, 0.04)"
        stroke="rgba(255, 255, 255, 0.14)"
        strokeWidth="1.5"
      />
      {Array.from({ length: 12 }, (_, i) => {
        const angle = (i * 30 * Math.PI) / 180;
        const isCardinal = i % 3 === 0;
        const r1 = isCardinal ? 35 : 38;
        const r2 = 42;
        return (
          <line
            key={i}
            x1={50 + r1 * Math.sin(angle)}
            y1={50 - r1 * Math.cos(angle)}
            x2={50 + r2 * Math.sin(angle)}
            y2={50 - r2 * Math.cos(angle)}
            stroke={isCardinal ? 'rgba(255,255,255,0.72)' : 'rgba(255,255,255,0.28)'}
            strokeWidth={isCardinal ? '2.2' : '1.3'}
            strokeLinecap="round"
          />
        );
      })}
      <line
        x1="50"
        y1="50"
        x2="50"
        y2="27"
        stroke="#f8fafc"
        strokeWidth="3.2"
        strokeLinecap="round"
        transform={`rotate(${hrDeg.toFixed(2)} 50 50)`}
      />
      <line
        x1="50"
        y1="50"
        x2="50"
        y2="17"
        stroke="#cbd5e1"
        strokeWidth="2.2"
        strokeLinecap="round"
        transform={`rotate(${minDeg.toFixed(2)} 50 50)`}
      />
      <line
        x1="50"
        y1="58"
        x2="50"
        y2="14"
        stroke="var(--accent)"
        strokeWidth="1.3"
        strokeLinecap="round"
        transform={`rotate(${secDeg.toFixed(2)} 50 50)`}
      />
      <circle cx="50" cy="50" r="3" fill="var(--accent)" />
    </svg>
  );
}

function formatWorldClock(
  now: Date,
  locale: string,
  timeZone: string,
  localTimeZone: string | undefined,
  showSeconds: boolean,
  hour12: boolean
): { time: string; dayDiff: string } {
  try {
    const time = now.toLocaleTimeString(locale, {
      timeZone,
      hour: '2-digit',
      minute: '2-digit',
      second: showSeconds ? '2-digit' : undefined,
      hour12,
    });
    const localDay = now.toLocaleDateString('en-CA', { timeZone: localTimeZone || undefined });
    const worldDay = now.toLocaleDateString('en-CA', { timeZone });
    const dayDiff = worldDay > localDay ? '+1d' : worldDay < localDay ? '-1d' : '';
    return { time, dayDiff };
  } catch {
    return { time: '--:--', dayDiff: '' };
  }
}

export function ClockWidget({ widget }: WidgetProps) {
  const { locale, t } = useI18n();
  const [now, setNow] = useState(() => new Date());
  const showSeconds = widget.config.showSeconds !== false;
  const hour12 = Boolean(widget.config.hour12);
  const localTimeZone = String(widget.config.localTimeZone || '').trim() || undefined;
  const worldEnabled = Boolean(widget.config.worldEnabled);
  const worldTimeZone = String(widget.config.worldTimeZone || 'America/New_York');
  const worldLabel = String(widget.config.worldLabel || 'New York');

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 100);
    return () => clearInterval(id);
  }, []);

  const { hours, minutes, seconds } = extractTimeParts(now, localTimeZone);
  const mood = getTimeMood(hours);
  const MoodIcon = mood.Icon;

  const fullTime = (() => {
    try {
      return now.toLocaleTimeString(locale, {
        timeZone: localTimeZone,
        hour: '2-digit',
        minute: '2-digit',
        second: showSeconds ? '2-digit' : undefined,
        hour12,
      });
    } catch {
      return now.toLocaleTimeString(locale);
    }
  })();

  const weekday = now.toLocaleDateString(locale, { timeZone: localTimeZone, weekday: 'long' });
  const dayMonth = now.toLocaleDateString(locale, {
    timeZone: localTimeZone,
    day: 'numeric',
    month: 'long',
  });

  const tzLabel = (() => {
    if (localTimeZone) {
      return localTimeZone.split('/').pop()?.replace(/_/g, ' ') || localTimeZone;
    }
    const tzOffsetMin = -now.getTimezoneOffset();
    const tzSign = tzOffsetMin >= 0 ? '+' : '-';
    const tzHours = Math.floor(Math.abs(tzOffsetMin) / 60);
    return `UTC${tzSign}${tzHours}`;
  })();

  const world = worldEnabled
    ? formatWorldClock(now, locale, worldTimeZone, localTimeZone, showSeconds, hour12)
    : null;

  return (
    <div
      className="relative flex h-full w-full flex-col justify-between overflow-hidden p-4 text-white"
      style={{ background: mood.background }}
    >
      <div
        className="pointer-events-none absolute -right-10 -top-10 h-44 w-44 rounded-full"
        style={{ background: mood.orb }}
      />

      <div className="relative z-10 flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-xs font-medium text-white/90 backdrop-blur-sm">
          <MoodIcon className="h-3.5 w-3.5" style={{ color: mood.iconColor }} />
          {t(mood.greetingKey)}
        </span>
        <span className="pr-6 font-mono-num text-[11px] text-white/55">{tzLabel}</span>
      </div>

      <div className="relative z-10 my-1 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="font-mono-num text-4xl font-semibold leading-none tracking-tight text-white xl:text-[42px]">
            {fullTime}
          </div>
          <div className="mt-2 flex items-baseline gap-1.5 text-sm">
            <span className="font-medium capitalize text-white/90">{weekday},</span>
            <span className="capitalize text-white/70">{dayMonth}</span>
          </div>
        </div>

        <MinimalAnalogDial
          hours={hours}
          minutes={minutes}
          seconds={seconds}
          ms={now.getMilliseconds()}
        />
      </div>

      {world ? (
        <div className="relative z-10 flex items-center justify-between gap-2 rounded-xl bg-black/25 px-3 py-1.5 text-xs backdrop-blur-sm">
          <span className="flex min-w-0 items-center gap-1.5 text-white/80">
            <Globe className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
            <span className="truncate font-medium">{worldLabel}</span>
          </span>
          <span className="flex shrink-0 items-center gap-1.5 font-mono-num font-semibold text-white">
            <span>{world.time}</span>
            {world.dayDiff && (
              <span className="rounded bg-white/15 px-1 py-0.5 text-[10px] text-white/80">
                {world.dayDiff}
              </span>
            )}
          </span>
        </div>
      ) : (
        <div className="relative z-10 flex items-center justify-between text-[11px] text-white/50">
          <span>{t('localTime')}</span>
          <span className="font-mono-num">{now.getFullYear()}</span>
        </div>
      )}
    </div>
  );
}

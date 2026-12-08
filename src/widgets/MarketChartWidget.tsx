import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { GripVertical, Plus, RefreshCw, TrendingDown, TrendingUp, X } from 'lucide-react';
import { buildSmoothLinePath } from '../lib/charts';
import { useI18n } from '../lib/i18n';
import { appendLog, fetchMarketChart } from '../lib/tauri';
import type { MarketQuote, WidgetProps } from '../types/dashboard';

const RANGES = [
  { id: '1d', label: '1D' },
  { id: '5d', label: '5D' },
  { id: '1mo', label: '1M' },
  { id: '3mo', label: '3M' },
  { id: '1y', label: '1A' },
];

function formatPrice(value: number, currency: string): string {
  const digits = value >= 1000 ? 0 : value >= 1 ? 2 : 4;
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: currency || 'USD',
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value);
}

export function MarketChartWidget({ widget, editMode, onUpdateConfig }: WidgetProps) {
  const { locale, t } = useI18n();
  const symbols = useMemo(() => {
    const raw = widget.config.symbols;
    return Array.isArray(raw) && raw.length > 0
      ? raw.map(String)
      : ['BTC-USD', 'ETH-USD', 'NVDA', 'AAPL', 'MSFT', 'SPY'];
  }, [widget.config.symbols]);

  const activeSymbol = String(widget.config.activeSymbol || symbols[0] || 'BTC-USD');
  const range = String(widget.config.range || '1d');

  const [quote, setQuote] = useState<MarketQuote | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [newSym, setNewSym] = useState('');
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [draggingSym, setDraggingSym] = useState<string | null>(null);
  const [dragOrder, setDragOrder] = useState<string[] | null>(null);

  const dragOrderRef = useRef<string[] | null>(null);
  const suppressClickRef = useRef(false);
  const displayedSymbols = dragOrder ?? symbols;

  const load = useCallback(
    async (silent = false) => {
      try {
        if (!silent) setLoading(true);
        setError(null);
        const q = await fetchMarketChart(activeSymbol, range);
        setQuote(q);
      } catch (e) {
        if (!silent) setError(String(e));
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [activeSymbol, range]
  );

  useEffect(() => {
    void load(false);
    // Real-time refresh: 5s for crypto (Binance), 10s for stocks (Yahoo)
    const intervalMs = activeSymbol.endsWith('-USD') ? 5000 : 10000;
    const id = setInterval(() => void load(true), intervalMs);
    return () => clearInterval(id);
  }, [load, activeSymbol]);

  const handleAddSymbol = () => {
    const clean = newSym.trim().toUpperCase();
    if (!clean) return;
    const isNew = !symbols.includes(clean);
    const next = isNew ? [...symbols, clean] : symbols;
    onUpdateConfig({ symbols: next, activeSymbol: clean });
    if (isNew) {
      void appendLog('MARKET', `Símbolo agregado: ${clean}`);
    }
    setNewSym('');
    setAdding(false);
  };

  const handleRemoveSymbol = (sym: string) => {
    if (!editMode || symbols.length <= 1) return;
    const next = symbols.filter((s) => s !== sym);
    onUpdateConfig({
      symbols: next,
      activeSymbol: activeSymbol === sym ? next[0] : activeSymbol,
    });
    void appendLog('MARKET', `Símbolo eliminado: ${sym}`);
  };

  const handlePillPointerDown = (sym: string, e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || symbols.length <= 1) return;
    // Ignore pointer down on the delete button
    if ((e.target as HTMLElement).closest('button[data-remove-symbol]')) return;

    const startX = e.clientX;
    const startY = e.clientY;
    let isDragging = false;
    dragOrderRef.current = [...symbols];

    const onPointerMove = (moveEvent: PointerEvent) => {
      const dx = moveEvent.clientX - startX;
      const dy = moveEvent.clientY - startY;

      if (!isDragging) {
        if (Math.hypot(dx, dy) < 6) return;
        isDragging = true;
        suppressClickRef.current = true;
        setDraggingSym(sym);
        setDragOrder([...symbols]);
      }

      const hoveredEl = document.elementFromPoint(moveEvent.clientX, moveEvent.clientY);
      const pillEl = hoveredEl?.closest<HTMLElement>('[data-symbol-pill]');
      const targetSym = pillEl?.dataset.symbolPill;
      const current = dragOrderRef.current;

      if (!targetSym || !current || targetSym === sym) return;
      const fromIdx = current.indexOf(sym);
      const toIdx = current.indexOf(targetSym);
      if (fromIdx === -1 || toIdx === -1 || fromIdx === toIdx) return;

      const reordered = [...current];
      const [moved] = reordered.splice(fromIdx, 1);
      reordered.splice(toIdx, 0, moved);
      dragOrderRef.current = reordered;
      setDragOrder(reordered);
    };

    const finishDrag = () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', finishDrag);
      window.removeEventListener('pointercancel', finishDrag);

      const finalOrder = dragOrderRef.current;
      dragOrderRef.current = null;
      setDraggingSym(null);
      setDragOrder(null);

      if (isDragging) {
        const changed =
          finalOrder &&
          finalOrder.length === symbols.length &&
          finalOrder.some((item, idx) => item !== symbols[idx]);
        if (changed && finalOrder) {
          onUpdateConfig({ symbols: finalOrder });
          void appendLog('MARKET', `Orden de símbolos actualizado: ${finalOrder.join(', ')}`);
        }
        setTimeout(() => {
          suppressClickRef.current = false;
        }, 0);
      }
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', finishDrag);
    window.addEventListener('pointercancel', finishDrag);
  };

  const points = quote?.points ?? [];
  const isUp = (quote?.change ?? 0) >= 0;
  const strokeColor = isUp ? '#22c55e' : '#f43f5e';

  const chartGeometry = useMemo(() => {
    if (points.length < 2) return null;
    const prices = points.map((p) => p.price);
    const min = Math.min(...prices);
    const max = Math.max(...prices);
    const span = max - min || 1;

    const coords = points.map((p, i) => {
      const x = (i / (points.length - 1)) * 100;
      const y = 8 + (1 - (p.price - min) / span) * 80;
      return { x, y, price: p.price, ts: p.ts };
    });

    const linePath = buildSmoothLinePath(coords, 0.18, 5, 92);
    const areaPath = `${linePath} L 100 100 L 0 100 Z`;
    return { coords, linePath, areaPath, min, max, last: coords[coords.length - 1] };
  }, [points]);

  const activePoint =
    hoverIdx !== null && chartGeometry?.coords[hoverIdx]
      ? chartGeometry.coords[hoverIdx]
      : null;

  return (
    <div className="flex h-full flex-col gap-3">
      {/* Borderless symbol pills */}
      <div className="flex flex-wrap items-center gap-1.5 select-none">
        {displayedSymbols.map((sym) => {
          const selected = sym === activeSymbol;
          const isBeingDragged = draggingSym === sym;
          return (
            <div
              key={sym}
              data-symbol-pill={sym}
              onPointerDown={(e) => handlePillPointerDown(sym, e)}
              title={symbols.length > 1 ? t('dragToReorder') : undefined}
              className={`group flex items-center rounded-lg text-xs transition-all ${
                selected
                  ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'bg-[var(--bg-tile)] text-[var(--text-secondary)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]'
              } ${
                isBeingDragged
                  ? 'z-10 scale-105 cursor-grabbing opacity-85 ring-1 ring-[var(--accent)] shadow-md'
                  : symbols.length > 1
                    ? editMode
                      ? 'cursor-grab'
                      : 'cursor-pointer'
                    : ''
              }`}
            >
              {editMode && symbols.length > 1 && (
                <span className="pl-1.5 text-[var(--text-muted)]">
                  <GripVertical className="h-3 w-3" />
                </span>
              )}
              <button
                type="button"
                onClick={() => {
                  if (suppressClickRef.current) return;
                  onUpdateConfig({ activeSymbol: sym });
                }}
                className={`${editMode && symbols.length > 1 ? 'px-1.5' : 'px-2.5'} py-1 font-mono-num font-semibold`}
              >
                {sym.replace('-USD', '')}
              </button>
              {editMode && symbols.length > 1 && (
                <button
                  type="button"
                  data-remove-symbol="true"
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleRemoveSymbol(sym);
                  }}
                  title={`${t('remove')} ${sym}`}
                  className="pr-1.5 text-[var(--text-muted)] transition-colors hover:text-[var(--negative)]"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>
          );
        })}

        {adding ? (
          <div className="flex items-center gap-1">
            <input
              type="text"
              value={newSym}
              onChange={(e) => setNewSym(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleAddSymbol();
                if (e.key === 'Escape') setAdding(false);
              }}
              placeholder="TSLA, SOL-USD..."
              autoFocus
              className="w-28 rounded-lg bg-[var(--bg-elevated)] px-2.5 py-1 text-xs text-[var(--text-primary)] outline-none ring-1 ring-[var(--accent)]"
            />
            <button
              type="button"
              onClick={handleAddSymbol}
              className="rounded-lg bg-[var(--accent)] px-2 py-1 text-xs font-semibold text-[#070a0f]"
            >
              OK
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setAdding(true)}
            title={t('addSymbolHint')}
            className="flex items-center gap-1 rounded-lg bg-[var(--bg-tile)] px-2 py-1 text-xs text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {/* Price header + range switcher */}
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <div className="flex items-center gap-2.5">
            <span className="font-mono-num text-3xl font-semibold tracking-tight text-[var(--text-primary)]">
              {quote
                ? formatPrice(activePoint ? activePoint.price : quote.price, quote.currency)
                : '--'}
            </span>
            {quote && (
              <span
                className={`flex items-center gap-1 rounded-full px-2.5 py-0.5 font-mono-num text-xs font-semibold ${
                  isUp
                    ? 'bg-emerald-500/15 text-emerald-400'
                    : 'bg-rose-500/15 text-rose-400'
                }`}
              >
                {isUp ? <TrendingUp className="h-3.5 w-3.5" /> : <TrendingDown className="h-3.5 w-3.5" />}
                {isUp ? '+' : ''}
                {quote.changePct.toFixed(2)}%
              </span>
            )}
          </div>
          <div className="mt-0.5 flex items-center gap-3 text-xs text-[var(--text-secondary)]">
            <span>
              {activePoint
                ? new Date(activePoint.ts * 1000).toLocaleString(locale, {
                    day: '2-digit',
                    month: 'short',
                    hour: '2-digit',
                    minute: '2-digit',
                  })
                : quote?.name || activeSymbol}
            </span>
            {chartGeometry && quote && (
              <span className="font-mono-num text-[11px] text-[var(--text-muted)]">
                {t('max')} {formatPrice(chartGeometry.max, quote.currency)} / {t('min')}{' '}
                {formatPrice(chartGeometry.min, quote.currency)}
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-0.5 rounded-xl bg-[var(--bg-tile)] p-1">
          {RANGES.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => onUpdateConfig({ range: r.id })}
              className={`rounded-lg px-2 py-1 text-xs font-medium transition-colors ${
                range === r.id
                  ? 'bg-[var(--accent)] text-[#070a0f]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {r.id === '1y' ? t('range1y') : r.label}
            </button>
          ))}
          <button
            type="button"
            onClick={() => void load(false)}
            title={t('refresh')}
            className="ml-0.5 rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {/* SVG Area Chart */}
      <div className="relative min-h-[100px] flex-1">
        {error && !quote ? (
          <div className="flex h-full items-center justify-center text-xs text-[var(--negative)]">
            {error}
          </div>
        ) : chartGeometry ? (
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="h-full w-full cursor-crosshair overflow-visible"
            onMouseMove={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
              setHoverIdx(Math.round(ratio * (chartGeometry.coords.length - 1)));
            }}
            onMouseLeave={() => setHoverIdx(null)}
          >
            <defs>
              <linearGradient id={`grad-${widget.id}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={strokeColor} stopOpacity="0.34" />
                <stop offset="85%" stopColor={strokeColor} stopOpacity="0.03" />
                <stop offset="100%" stopColor={strokeColor} stopOpacity="0.0" />
              </linearGradient>
            </defs>
            <path d={chartGeometry.areaPath} fill={`url(#grad-${widget.id})`} />
            <path
              d={chartGeometry.linePath}
              fill="none"
              stroke={strokeColor}
              strokeWidth="2.1"
              strokeLinecap="round"
              strokeLinejoin="round"
              vectorEffect="non-scaling-stroke"
            />
            {activePoint && (
              <line
                x1={activePoint.x}
                y1={0}
                x2={activePoint.x}
                y2={100}
                stroke="var(--border-strong)"
                strokeWidth="1"
                strokeDasharray="2 2"
                vectorEffect="non-scaling-stroke"
              />
            )}
          </svg>
        ) : (
          <div className="flex h-full items-center justify-center text-xs text-[var(--text-muted)]">
            {loading ? t('loadingMarket') : t('noData')}
          </div>
        )}
      </div>
    </div>
  );
}

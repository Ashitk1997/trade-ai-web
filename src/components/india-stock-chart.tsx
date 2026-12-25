'use client';

import { useState, type PointerEvent } from 'react';
import { candleTime, rupees, type StockCandle, type StockChart } from '@/lib/india-stocks';

const W = 900;
const H = 340;
const RIGHT = 62;
const BOTTOM = 22;

/** Candles with the Ichimoku cloud and the signals on them. */
export function IndiaStockChart({ chart }: { chart: StockChart }) {
  const [hover, setHover] = useState<number | null>(null);
  const { candles, timeframe } = chart;
  if (!candles.length) return <p className="ia-empty">No candles yet.</p>;
  const values = candles.flatMap((c) => [c.high, c.low, c.cloudA, c.cloudB]).filter((v): v is number => v !== null);
  const low = Math.min(...values);
  const span = Math.max(...values) - low || 1;
  const step = (W - RIGHT) / candles.length;
  const x = (i: number) => (i + 0.5) * step;
  const y = (value: number) => 10 + (1 - (value - low) / span) * (H - BOTTOM - 20);
  const path = (key: 'conversion' | 'base') => candles
    .map((c, i) => (c[key] === null ? '' : `${i && candles[i - 1][key] !== null ? 'L' : 'M'}${x(i).toFixed(1)},${y(c[key]!).toFixed(1)}`)).join('');
  const width = Math.max(2, step * 0.62);
  const ticks = [0, 1, 2, 3, 4].map((k) => low + (span * k) / 4);
  const index = new Map(candles.map((c, i) => [c.time, i]));
  const shown: StockCandle = candles[hover ?? candles.length - 1];
  const move = (event: PointerEvent<SVGSVGElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const i = Math.floor(((event.clientX - box.left) / box.width) * W / step);
    setHover(i >= 0 && i < candles.length ? i : null);
  };
  const open = chart.signals.find((s) => s.open);
  return (
    <figure className="nst-chart">
      <figcaption>
        <span className="nst-key"><i className="nst-conversion" /> Conversion {rupees(shown.conversion ?? undefined)}</span>
        <span className="nst-key"><i className="nst-base" /> Base {rupees(shown.base ?? undefined)}</span>
        <span className="nst-key"><i className="nst-cloud" /> Cloud {shown.cloudA === null || shown.cloudB === null ? '—' : `${rupees(Math.min(shown.cloudA, shown.cloudB))} – ${rupees(Math.max(shown.cloudA, shown.cloudB))}`}</span>
        <span>{candleTime(shown.time, timeframe)} · O {shown.open} H {shown.high} L {shown.low} C {shown.close}</span>
      </figcaption>
      <svg
        viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${chart.symbol}: last ${candles.length} candles, last close ${candles[candles.length - 1].close}`}
        onPointerMove={move} onPointerLeave={() => setHover(null)}
      >
        {ticks.map((value) => (
          <g key={value}>
            <line x1={0} x2={W - RIGHT} y1={y(value)} y2={y(value)} className="nst-grid" />
            <text x={W - RIGHT + 6} y={y(value) + 3} className="nst-axis">{value.toLocaleString('en-IN', { maximumFractionDigits: 1 })}</text>
          </g>
        ))}
        {candles.map((c, i) => (c.cloudA === null || c.cloudB === null ? null : (
          <rect
            key={c.time} x={i * step} width={step + 0.3} y={y(Math.max(c.cloudA, c.cloudB))}
            height={Math.max(1, Math.abs(y(c.cloudA) - y(c.cloudB)))} className={c.cloudA >= c.cloudB ? 'nst-cloud-up' : 'nst-cloud-down'}
          />
        )))}
        {candles.map((c, i) => (
          <g key={c.time} className={c.close >= c.open ? 'nst-up' : 'nst-down'}>
            <line x1={x(i)} x2={x(i)} y1={y(c.high)} y2={y(c.low)} />
            <rect x={x(i) - width / 2} width={width} y={y(Math.max(c.open, c.close))} height={Math.max(1, Math.abs(y(c.open) - y(c.close)))} />
          </g>
        ))}
        <path d={path('conversion')} className="nst-line nst-conversion" />
        <path d={path('base')} className="nst-line nst-base" />
        {open && open.stopLoss >= low && open.stopLoss <= low + span ? (
          <g>
            <line x1={0} x2={W - RIGHT} y1={y(open.stopLoss)} y2={y(open.stopLoss)} className="nst-stop" />
            <rect x={W - RIGHT + 1} y={y(open.stopLoss) - 7} width={RIGHT - 1} height={14} className="nst-tag" />
            <text x={W - RIGHT + 4} y={y(open.stopLoss) + 3} className="nst-mark">SL {open.stopLoss}</text>
          </g>
        ) : null}
        {chart.signals.map((s) => {
          const i = index.get(s.barTime);
          if (i === undefined) return null;
          const buy = s.side === 'BUY';
          const at = buy ? Math.min(H - BOTTOM - 4, y(candles[i].low) + 16) : Math.max(12, y(candles[i].high) - 8);
          return <text key={s.barTime} x={x(i)} y={at} textAnchor="middle" className="nst-mark">{buy ? '▲ BUY' : '▼ SELL'}</text>;
        })}
        {[0, Math.floor(candles.length / 3), Math.floor((2 * candles.length) / 3)].map((i) => (
          <text key={i} x={x(i)} y={H - 6} className="nst-axis">{candleTime(candles[i].time, timeframe)}</text>
        ))}
        {hover === null ? null : <line x1={x(hover)} x2={x(hover)} y1={0} y2={H - BOTTOM} className="nst-cross" />}
      </svg>
    </figure>
  );
}

'use client';

import { useEffect, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { Pause, Play, X } from 'lucide-react';
import { dayText, type PeriodCell } from '@/lib/strategy-performance';
import { compact, ticks, useWidth } from './result-charts';

export type ChartRow = {
  key: string; name: string; market: string; trades: number; winRate: number; profitFactor: number | null; net: string; netValue: number; cells?: PeriodCell[];
};
type Range = { from: string; to: string };

/** The scale of the map is the same for every market and date, so a circle that moves really changed. */
const HEIGHT = 460;
const PF_TICKS = [0.25, 0.5, 1, 2, 4, 8];
const FEW = 20;
const LABELS = 14;
const DAY_MS = 86_400_000;
/** Room between the edge of the plot and its lowest and highest values, so circles there do not cover the numbers of the axis. */
const INSET = 18;
const pad = { top: 26, right: 34, bottom: 44, left: 46 };

export const factorText = (row: { trades: number; profitFactor: number | null }) => (!row.trades ? '—' : row.profitFactor === null ? 'no losses' : row.profitFactor.toFixed(2));
const direction = (value: number) => (value > 0 ? 'up' : value < 0 ? 'down' : 'flat');
const count = (n: number) => `${n.toLocaleString('en-IN')} ${n === 1 ? 'trade' : 'trades'}`;

type Box = { x: number; y: number; w: number; h: number };
const hits = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** Every strategy as a circle: right wins more often, up earns more per lost pip or point, larger traded more. */
export function StrategyMap({ rows, selected, onSelect, several }: { rows: ChartRow[]; selected: string | null; onSelect: (key: string) => void; several: boolean }) {
  const [box, width] = useWidth();
  const [hover, setHover] = useState<string | null>(null);
  const right = width - pad.right;
  const bottom = HEIGHT - pad.bottom;
  const small = width < 560;
  const x = (rate: number) => pad.left + (Math.min(100, Math.max(0, rate)) / 100) * (right - pad.left - 2 * INSET) + INSET;
  const [low, high] = [Math.log2(PF_TICKS[0]), Math.log2(PF_TICKS[PF_TICKS.length - 1])];
  const y = (factor: number | null) => {
    const value = factor === null ? high : Math.min(high, Math.max(low, Math.log2(Math.max(factor, 0.001))));
    return bottom - INSET - ((value - low) / (high - low)) * (bottom - pad.top - 2 * INSET);
  };
  const traded = rows.filter((row) => row.trades > 0);
  const most = Math.max(1, ...traded.map((row) => row.trades));
  // Large ones first, so a small circle is never hidden behind a large one.
  const dots = traded
    .map((row) => ({ row, x: x(row.winRate), y: y(row.profitFactor), r: 5 + Math.sqrt(row.trades / most) * (small ? 13 : 21) }))
    .sort((a, b) => b.r - a.r || a.row.key.localeCompare(b.row.key));
  const title = (row: ChartRow) => (several ? `${row.name} · ${row.market}` : row.name);

  // Names only where they fit: the chosen one first, then the largest results.
  const placed: Box[] = [
    { x: pad.left, y: y(1) - 20, w: 90, h: 18 }, { x: pad.left, y: pad.top, w: 170, h: 24 }, { x: right - 180, y: bottom - 24, w: 180, h: 24 },
  ];
  const fixed = placed.length;
  const labels = [...dots]
    .sort((a, b) => Number(b.row.key === selected) - Number(a.row.key === selected) || Math.abs(b.row.netValue) - Math.abs(a.row.netValue))
    .flatMap((dot) => {
      if (placed.length - fixed >= (small ? 5 : LABELS)) return [];
      const w = title(dot.row).length * 6.4 + 4;
      const spots: Box[] = [
        { x: dot.x + dot.r + 5, y: dot.y - 8, w, h: 16 }, { x: dot.x - dot.r - 5 - w, y: dot.y - 8, w, h: 16 },
        { x: dot.x - w / 2, y: dot.y - dot.r - 19, w, h: 16 }, { x: dot.x - w / 2, y: dot.y + dot.r + 4, w, h: 16 },
      ];
      const free = spots.find((spot) => spot.x > pad.left && spot.x + spot.w < width - 4 && spot.y > 2 && spot.y + spot.h < bottom
        && !placed.some((other) => hits(spot, other))
        && !dots.some((other) => other !== dot && hits(spot, { x: other.x - other.r, y: other.y - other.r, w: other.r * 2, h: other.r * 2 })));
      if (!free) return [];
      placed.push(free);
      return [{ key: dot.row.key, text: title(dot.row), x: free.x + 2, y: free.y + 12 }];
    });
  const at = dots.find((dot) => dot.row.key === hover);

  return (
    <figure className="rch">
      <figcaption className="rch-head">
        <span><strong>Strategy map</strong> <small>Right: wins more often · Up: earns more than it loses · Larger circle: more trades</small></span>
        <span className="rch-keys"><i className="rch-key rch-key-up" /> Profit <i className="rch-key rch-key-down" /> Loss <i className="smap-key-few" /> Under {FEW} trades</span>
      </figcaption>
      <div ref={box} className="rch-box" style={{ minHeight: HEIGHT }}>
        {width > 0 ? (
          <svg width={width} height={HEIGHT} role="group" aria-label={`Strategy map, ${traded.length} strategies by win rate and profit factor. The table has the same numbers.`}>
            <rect x={pad.left} y={pad.top} width={Math.max(0, right - pad.left)} height={y(1) - pad.top} className="smap-up" />
            <rect x={pad.left} y={y(1)} width={Math.max(0, right - pad.left)} height={bottom - y(1)} className="smap-down" />
            {PF_TICKS.map((tick) => (
              <g key={tick}>
                <line x1={pad.left} x2={right} y1={y(tick)} y2={y(tick)} className={tick === 1 ? 'smap-even' : 'rch-grid'} />
                <text x={pad.left - 8} y={y(tick) + 4} textAnchor="end" className="rch-axis">{tick === 8 ? '8+' : tick}</text>
              </g>
            ))}
            {[0, 25, 50, 75, 100].map((rate) => (
              <g key={rate}>
                <line x1={x(rate)} x2={x(rate)} y1={pad.top} y2={bottom} className="rch-grid" />
                <text x={x(rate)} y={bottom + 17} textAnchor="middle" className="rch-axis">{rate}%</text>
              </g>
            ))}
            <text x={pad.left - 38} y={14} className="rch-mark">Profit factor</text>
            <text x={right} y={HEIGHT - 6} textAnchor="end" className="rch-mark">Win rate</text>
            <text x={pad.left + 10} y={y(1) - 8} className="rch-mark">Break-even 1</text>
            <text x={pad.left + 10} y={pad.top + 18} className="smap-zone">{small ? 'Wins less, earns' : 'Wins less often, still earns'}</text>
            <text x={right - 10} y={bottom - 10} textAnchor="end" className="smap-zone">{small ? 'Wins often, loses' : 'Wins often, still loses money'}</text>
            {dots.map(({ row, x: cx, y: cy, r }) => (
              <g
                key={row.key} role="button" tabIndex={0} aria-pressed={selected === row.key}
                aria-label={`${title(row)}: win rate ${row.winRate.toFixed(1)}%, profit factor ${factorText(row)}, ${row.net}, ${count(row.trades)}`}
                className={`smap-dot smap-dot-${direction(row.netValue)}${row.trades < FEW ? ' smap-dot-few' : ''}${selected === row.key ? ' smap-dot-on' : ''}${(hover ?? selected) && (hover ?? selected) !== row.key ? ' smap-dot-back' : ''}`}
                style={{ transform: `translate(${cx}px, ${cy}px)` }}
                onPointerEnter={() => setHover(row.key)} onPointerLeave={() => setHover(null)} onFocus={() => setHover(row.key)} onBlur={() => setHover(null)}
                onClick={() => onSelect(row.key)}
                onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onSelect(row.key); } }}
              >
                <circle r={Math.max(13, r + 3)} className="smap-hit" />
                <circle r={r} className="smap-mark" />
              </g>
            ))}
            {labels.map((label) => <text key={label.key} x={label.x} y={label.y} className="smap-name">{label.text}</text>)}
          </svg>
        ) : null}
        {!traded.length && width > 0 ? <p className="smap-empty">No backtest trades on these dates.</p> : null}
        {at ? (
          <div className="rch-tip" style={{ top: Math.max(4, Math.min(HEIGHT - 110, at.y - 50)), ...(at.x > width / 2 ? { right: width - at.x + at.r + 12 } : { left: at.x + at.r + 12 }) }}>
            <b>{at.row.net}</b>
            <span>{title(at.row)}</span>
            <span>Win rate {at.row.winRate.toFixed(1)}% · profit factor {factorText(at.row)}</span>
            <span>{count(at.row.trades)}</span>
          </div>
        ) : null}
      </div>
    </figure>
  );
}

const dayMs = (day: string) => Date.parse(`${day}T00:00:00Z`);
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const short = (day: string) => dayText(day).replace(/ \d{4}$/, '');

const place = (day: string, cell: 'DAY' | 'WEEK') => (cell === 'WEEK' ? `Week of ${short(day)}` : short(day));

/** The first day of every day or week of the dates. Saturday and Sunday only when something traded on them. */
function columnsOf(rows: ChartRow[], range: Range, cell: 'DAY' | 'WEEK') {
  const step = (cell === 'WEEK' ? 7 : 1) * DAY_MS;
  // Weeks begin on Monday, as in the API.
  const first = dayMs(range.from) - (cell === 'WEEK' ? ((new Date(dayMs(range.from)).getUTCDay() + 6) % 7) * DAY_MS : 0);
  const used = new Set(rows.flatMap((row) => (row.cells ?? []).map(([day]) => day)));
  const columns: string[] = [];
  for (let at = first; at <= dayMs(range.to); at += step) if (cell === 'WEEK' || used.has(iso(at)) || new Date(at).getUTCDay() % 6 !== 0) columns.push(iso(at));
  return columns;
}
const signedAmount = (net: number, unit: string) => `${net > 0 ? '+' : net < 0 ? '−' : ''}${Math.abs(net).toLocaleString('en-IN', { maximumFractionDigits: 1 })} ${unit}`;

/** One line for each strategy, one box for each day or week: green made money, red lost it, stronger is more. */
export function StrategyHeatmap({ rows, range, cell, unit, selected, onSelect, several }: {
  rows: ChartRow[]; range: Range; cell: 'DAY' | 'WEEK'; unit: string; selected: string | null; onSelect: (key: string) => void; several: boolean;
}) {
  const [read, setRead] = useState<{ row: ChartRow; cell: PeriodCell } | null>(null);
  const [box, width] = useWidth();
  const columns = columnsOf(rows, range, cell);
  const sizes = rows.flatMap((row) => (row.cells ?? []).map(([, net]) => Math.abs(net))).sort((a, b) => a - b);
  const strong = sizes[Math.floor(sizes.length * 0.9)] || 1;
  const every = Math.max(1, Math.ceil(columns.length / Math.max(2, Math.min(10, Math.floor((width - 240) / 60)))));
  const amount = (net: number) => signedAmount(net, unit);
  return (
    <figure className="rch">
      <figcaption className="rch-head">
        <span><strong>{cell === 'WEEK' ? 'Week by week' : 'Day by day'}</strong> <small>Best result first. Many green boxes: works steadily. One strong green box: one lucky {cell === 'WEEK' ? 'week' : 'day'}.</small></span>
        <span className="rch-keys" role="status">
          {read ? <>{read.row.name} · {place(read.cell[0], cell)} <b>{amount(read.cell[1])}</b> · {count(read.cell[2])}</> : <>Loss <i className="rch-scale" /> Profit</>}
        </span>
      </figcaption>
      <div ref={box} className="sheat" onPointerLeave={() => setRead(null)}>
        <div className="sheat-grid" style={{ gridTemplateColumns: `minmax(130px, 240px) repeat(${columns.length}, minmax(${columns.length > 30 ? 9 : 14}px, 1fr)) auto` }}>
          <span />
          {columns.map((day, i) => <span key={day} className="sheat-date">{i % every === 0 && i <= columns.length - Math.ceil(every / 2) ? short(day) : ''}</span>)}
          <span className="sheat-end">In profit</span>
          {rows.map((row) => {
            const known = new Map((row.cells ?? []).map((one) => [one[0], one]));
            const won = (row.cells ?? []).filter(([, net]) => net > 0).length;
            return (
              <div key={row.key} className={`sheat-row${selected === row.key ? ' sheat-row-on' : ''}`}>
                <button type="button" className="sheat-name" aria-pressed={selected === row.key} title={row.name} onClick={() => onSelect(row.key)}>
                  {row.name}{several ? <small> {row.market}</small> : null}
                </button>
                {columns.map((day) => {
                  const one = known.get(day);
                  return one ? (
                    <span
                      key={day} role="img" aria-label={`${place(day, cell)}: ${amount(one[1])}, ${count(one[2])}`} className={`rch-day rch-day-${direction(one[1])}`}
                      style={{ ['--level' as string]: `${Math.round(28 + Math.min(1, Math.abs(one[1]) / strong) * 72)}%` }}
                      onPointerEnter={() => setRead({ row, cell: one })} onPointerDown={() => setRead({ row, cell: one })} onClick={() => onSelect(row.key)}
                    />
                  ) : <span key={day} className="rch-day sheat-none" onPointerEnter={() => setRead(null)} />;
                })}
                <span className="sheat-end">{won} of {known.size}</span>
              </div>
            );
          })}
        </div>
      </div>
    </figure>
  );
}

const LANES = 5;
const RACE_MS = 5_000;
const RACE_HEIGHT = 320;
const LINE = 46;

/**
 * The running total of up to five strategies, one colour each. A strategy keeps its colour when the dates change.
 * `rows`: best result first. Play draws the lines day by day; the order at the side follows.
 */
export function StrategyRace({ rows, range, cell, unit, several, note }: { rows: ChartRow[]; range: Range; cell: 'DAY' | 'WEEK'; unit: string; several: boolean; note?: string }) {
  const [box, width] = useWidth();
  /** One place for each colour. */
  const [lanes, setLanes] = useState<Array<string | null>>(() => rows.slice(0, LANES).map((row) => row.key));
  const [own, setOwn] = useState(false);
  /** How far the lines are drawn, in columns; null: to the end. */
  const [head, setHead] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const [hover, setHover] = useState<number | null>(null);

  const best = rows.slice(0, LANES).map((row) => row.key).join('|');
  useEffect(() => {
    if (own) return;
    const wanted = best ? best.split('|') : [];
    setLanes((now) => {
      const kept = Array.from({ length: LANES }, (_, i) => (now[i] && wanted.includes(now[i]!) ? now[i]! : null));
      for (const key of wanted) if (!kept.includes(key)) kept[kept.indexOf(null)] = key;
      return kept;
    });
  }, [best, own]);

  const columns = columnsOf(rows, range, cell);
  const end = columns.length;
  const span = `${range.from}|${range.to}|${end}`;
  useEffect(() => { setHead(null); setPlaying(false); setHover(null); }, [span]);
  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    let start: number | undefined;
    const from = head === null || head >= end ? 0 : head;
    const run = (now: number) => {
      start ??= now;
      const at = from + ((now - start) / RACE_MS) * end;
      if (at >= end) { setHead(null); setPlaying(false); return; }
      setHead(at);
      frame = requestAnimationFrame(run);
    };
    frame = requestAnimationFrame(run);
    return () => cancelAnimationFrame(frame);
    // The start is read once, when Play is pressed.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playing, end]);

  const lines = lanes.flatMap((key, lane) => {
    const row = rows.find((one) => one.key === key);
    if (!row) return [];
    const known = new Map((row.cells ?? []).map(([day, net]) => [day, net]));
    let total = 0;
    return [{ row, lane, totals: [0, ...columns.map((day) => { total += known.get(day) ?? 0; return total; })] }];
  });
  const values = lines.flatMap((line) => line.totals);
  const axis = ticks(Math.min(0, ...values), Math.max(0, ...values));
  const [low, high] = [axis[0], axis[axis.length - 1]];
  const [left, right, top, bottom] = [52, width - 16, 14, RACE_HEIGHT - 28];
  const x = (i: number) => left + (i / Math.max(1, end)) * (right - left);
  const y = (value: number) => bottom - ((value - low) / (high - low || 1)) * (bottom - top);
  const drawn = head ?? end;
  const valueAt = (totals: number[], at: number) => {
    const i = Math.min(end, Math.floor(at));
    return i >= end ? totals[end] : totals[i] + (totals[i + 1] - totals[i]) * (at - i);
  };
  const reading = hover ?? drawn;
  const order = [...lines].sort((a, b) => valueAt(b.totals, reading) - valueAt(a.totals, reading) || a.lane - b.lane);
  const title = (row: ChartRow) => (several ? `${row.name} · ${row.market}` : row.name);
  const free = rows.filter((row) => !lines.some((line) => line.row.key === row.key));
  const full = lines.length >= LANES;
  const day = Math.ceil(reading) <= 0 ? 'Start' : place(columns[Math.min(end, Math.ceil(reading)) - 1] ?? range.from, cell);
  const every = Math.max(1, Math.ceil(end / Math.max(2, Math.floor((right - left) / 84))));

  const add = (key: string) => {
    const next = Array.from({ length: LANES }, (_, i) => (lines.some((line) => line.lane === i) ? lanes[i] : null));
    if (!key || !next.includes(null)) return;
    next[next.indexOf(null)] = key;
    setOwn(true);
    setLanes(next);
  };
  const remove = (key: string) => { setOwn(true); setLanes(lanes.map((one) => (one === key ? null : one))); };
  const move = (event: PointerEvent<SVGSVGElement>) => {
    if (playing) return;
    const at = event.clientX - event.currentTarget.getBoundingClientRect().left;
    setHover(Math.max(0, Math.min(Math.floor(drawn), Math.round(((at - left) / (right - left)) * end))));
  };
  const keys = (event: KeyboardEvent) => {
    const by = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (by) { event.preventDefault(); setHover((now) => Math.max(0, Math.min(end, (now ?? end) + by))); }
    if (event.key === 'Escape') setHover(null);
  };

  return (
    <figure className="rch">
      <figcaption className="rch-head">
        <span><strong>Strategy race</strong> <small>Total {unit} since the first day. The best {LANES} at first; choose any {LANES}.{note ? ` ${note}` : ''}</small></span>
        <span className="srace-tools">
          <select value="" disabled={full || !free.length} onChange={(event) => add(event.target.value)} aria-label="Add a strategy to the race">
            <option value="">{full ? `Remove one to add another` : 'Add a strategy…'}</option>
            {free.map((row) => <option key={row.key} value={row.key}>{title(row)}</option>)}
          </select>
          <button type="button" className="spf-chip" disabled={!lines.length} onClick={() => { setHover(null); setPlaying(!playing); }}>
            {playing ? <Pause size={13} aria-hidden /> : <Play size={13} aria-hidden />} {playing ? 'Pause' : 'Play'}
          </button>
        </span>
      </figcaption>
      <div className="srace">
        <div ref={box} className="rch-box" style={{ minHeight: RACE_HEIGHT }}>
          {width > 0 ? (
            <svg
              width={width} height={RACE_HEIGHT} tabIndex={0} role="img"
              aria-label={`Running totals: ${order.map((line) => `${title(line.row)} ${signedAmount(line.totals[end], unit)}`).join(', ')}. Use the arrow keys to read each ${cell === 'WEEK' ? 'week' : 'day'}.`}
              onPointerMove={move} onPointerDown={move} onPointerLeave={() => setHover(null)} onKeyDown={keys} onBlur={() => setHover(null)}
            >
              {axis.map((value) => (
                <g key={value}>
                  <line x1={left} x2={right} y1={y(value)} y2={y(value)} className={value === 0 ? 'rch-zero' : 'rch-grid'} />
                  <text x={left - 8} y={y(value) + 4} textAnchor="end" className="rch-axis">{compact(value)}</text>
                </g>
              ))}
              {columns.map((one, i) => ((end - 1 - i) % every === 0 ? <text key={one} x={x(i + 1)} y={RACE_HEIGHT - 6} textAnchor={i === end - 1 ? 'end' : 'middle'} className="rch-axis">{short(one)}</text> : null))}
              {lines.map((line) => {
                const whole = line.totals.slice(0, Math.min(end, Math.floor(drawn)) + 1).map((value, i) => `${x(i)},${y(value)}`);
                const tip = [x(drawn), y(valueAt(line.totals, drawn))];
                return (
                  <g key={line.row.key} className={`srace-${line.lane + 1}`}>
                    <polyline points={[...whole, tip.join(',')].join(' ')} className="srace-line" />
                    <circle cx={tip[0]} cy={tip[1]} r="5" className="srace-dot" />
                  </g>
                );
              })}
              {hover !== null ? (
                <g pointerEvents="none">
                  <line x1={x(hover)} x2={x(hover)} y1={top} y2={bottom} className="rch-cross" />
                  {lines.map((line) => <circle key={line.row.key} cx={x(hover)} cy={y(line.totals[hover])} r="5" className={`srace-dot srace-${line.lane + 1}`} />)}
                </g>
              ) : null}
            </svg>
          ) : null}
        </div>
        <div className="srace-side">
          <p>{day}</p>
          <ol style={{ height: LANES * LINE }}>
            {[...lines].map((line) => (
              <li key={line.row.key} className={`srace-${line.lane + 1}`} style={{ transform: `translateY(${order.indexOf(line) * LINE}px)` }}>
                <i aria-hidden />
                <span title={title(line.row)}>{title(line.row)}<b>{signedAmount(valueAt(line.totals, reading), unit)}</b></span>
                <button type="button" onClick={() => remove(line.row.key)} aria-label={`Remove ${title(line.row)} from the race`}><X size={13} /></button>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </figure>
  );
}

export type VersusRow = { key: string; name: string; backtest: { winRate: number; trades: number }; mine: { winRate: number; trades: number } };

/** Win rate in the backtest and in the user's own closed trades of the same dates. A long line: the two differ. */
export function BacktestVersus({ rows, failed }: { rows: VersusRow[]; failed: boolean }) {
  const list = [...rows].sort((a, b) => b.mine.trades - a.mine.trades || a.name.localeCompare(b.name));
  return (
    <figure className="rch">
      <figcaption className="rch-head">
        <span><strong>Backtest against your trades</strong> <small>Win rate on the same dates. The longer the line, the more your trades differ.</small></span>
        <span className="rch-keys"><i className="svs-key svs-key-back" /> Backtest <i className="svs-key svs-key-mine" /> Your trades</span>
      </figcaption>
      {list.length ? (
        <ul className="svs">
          {list.map((row) => {
            const [a, b] = [row.backtest.winRate, row.mine.winRate];
            const gap = Math.round(b - a);
            return (
              <li key={row.key}>
                <span className="svs-name" title={row.name}>{row.name}</span>
                <span
                  className="svs-track" role="img" title={`Backtest ${a.toFixed(1)}% of ${count(row.backtest.trades)} · yours ${b}% of ${count(row.mine.trades)}`}
                  aria-label={`${row.name}: backtest ${a.toFixed(1)}% of ${count(row.backtest.trades)}, yours ${b}% of ${count(row.mine.trades)}`}
                >
                  <i className="svs-line" style={{ left: `${Math.min(a, b)}%`, width: `${Math.abs(b - a)}%` }} />
                  <i className="svs-dot svs-dot-back" style={{ left: `${a}%` }} />
                  <i className="svs-dot svs-dot-mine" style={{ left: `${b}%` }} />
                </span>
                <span className="svs-text">
                  <b>{a.toFixed(0)}% → {b.toFixed(0)}%</b>
                  <small>{row.mine.trades < FEW ? `Too early · ${row.mine.trades} of ${FEW} trades` : `${gap > 0 ? '+' : gap < 0 ? '−' : ''}${Math.abs(gap)} points · ${count(row.mine.trades)}`}</small>
                </span>
              </li>
            );
          })}
          <li className="svs-axis" aria-hidden><span /><span className="svs-scale">{[0, 25, 50, 75, 100].map((rate) => <i key={rate} style={{ left: `${rate}%` }}>{rate}%</i>)}</span><span /></li>
        </ul>
      ) : <p className="ia-muted">{failed ? 'Your own trades could not be loaded.' : 'No strategy has both a closed auto trade of yours and a backtest trade on these dates. Pick a longer period; strategies appear here as soon as your trades close.'}</p>}
    </figure>
  );
}

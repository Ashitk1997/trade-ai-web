'use client';

import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';
import { hourText, percent, type HourResult, type LivePaper } from '@/lib/result-advice';

export type ResultDay = { day: string; trades: number; net: number; cumulative: number };
type Money = (value: number) => string;

const shortDay = (day: string, year = false) => new Date(`${day}T00:00:00Z`).toLocaleDateString('en-IN', { timeZone: 'UTC', day: 'numeric', month: 'short', ...(year ? { year: 'numeric' } : {}) });
export const compact = (value: number) => {
  const abs = Math.abs(value);
  const text = abs >= 100_000 ? `${+(abs / 100_000).toFixed(1)}L` : abs >= 1_000 ? `${+(abs / 1_000).toFixed(1)}k` : `${+abs.toFixed(1)}`;
  return `${value < 0 ? '−' : ''}${text}`;
};
const direction = (value: number) => (value > 0 ? 'up' : value < 0 ? 'down' : 'flat');

/** The box's width, so the drawing is never stretched. */
export function useWidth() {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    if (!ref.current) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)));
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

/** Round axis values that include zero. */
export function ticks(min: number, max: number, count = 4) {
  const span = max - min || 1;
  const rough = span / count;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((n) => n * power).find((n) => n >= rough) ?? rough;
  const list: number[] = [];
  for (let n = Math.floor(min / step); n <= Math.ceil(max / step); n += 1) list.push(n * step);
  return list;
}

/** A smooth line that never goes above or below its points (monotone cubic). */
function smooth(points: Array<[number, number]>) {
  if (points.length < 3) return points.map(([x, y], i) => `${i ? 'L' : 'M'}${x},${y}`).join('');
  const slope = points.slice(1).map(([x, y], i) => (y - points[i][1]) / (x - points[i][0]));
  const tangent = points.map((_, i) => {
    if (i === 0) return slope[0];
    if (i === points.length - 1) return slope[i - 1];
    const [a, b] = [slope[i - 1], slope[i]];
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  });
  return points.reduce((path, [x, y], i) => {
    if (!i) return `M${x},${y}`;
    const [px, py] = points[i - 1];
    const third = (x - px) / 3;
    return `${path}C${px + third},${py + tangent[i - 1] * third} ${x - third},${y - tangent[i] * third} ${x},${y}`;
  }, '');
}

/** The running total as an area, and under it what each day made. One pointer reads both. */
export function ResultCurve({ daily, money, unit }: { daily: ResultDay[]; money: Money; unit: string }) {
  const [box, width] = useWidth();
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const [active, setActive] = useState<number | null>(null);
  const narrow = width < 520;
  const left = narrow ? 42 : 54;
  const right = width - 14;
  const curve = { top: 18, bottom: narrow ? 200 : 250 };
  const bars = { top: curve.bottom + 34, bottom: curve.bottom + 34 + 84 };
  const height = bars.bottom + 26;

  const totals = daily.map((d) => d.cumulative);
  const totalTicks = ticks(Math.min(0, ...totals), Math.max(0, ...totals));
  const [low, high] = [totalTicks[0], totalTicks[totalTicks.length - 1]];
  const y = (value: number) => curve.bottom - ((value - low) / (high - low || 1)) * (curve.bottom - curve.top);
  const biggest = Math.max(1, ...daily.map((d) => Math.abs(d.net)));
  const hasUp = daily.some((d) => d.net > 0);
  const hasDown = daily.some((d) => d.net < 0);
  const zero = hasUp && hasDown ? (bars.top + bars.bottom) / 2 : hasUp ? bars.bottom : bars.top;
  const room = hasUp && hasDown ? (bars.bottom - bars.top) / 2 : bars.bottom - bars.top;
  const step = (right - left) / daily.length;
  const x = (i: number) => left + step * (i + 0.5);
  const bar = Math.max(1.5, Math.min(24, step - 2));

  const line = smooth(daily.map((d, i) => [x(i), y(d.cumulative)]));
  const last = daily.length - 1;
  const tone = direction(totals[last]);
  const peak = totals.indexOf(Math.max(...totals));
  const every = Math.max(1, Math.ceil(daily.length / Math.max(2, Math.floor((right - left) / 84))));
  const at = active === null ? null : daily[active];
  const move = (event: PointerEvent<SVGSVGElement>) => {
    const from = event.currentTarget.getBoundingClientRect().left;
    setActive(Math.max(0, Math.min(last, Math.floor((event.clientX - from - left) / step))));
  };
  const key = (event: KeyboardEvent) => {
    const by = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (by) { event.preventDefault(); setActive((now) => Math.max(0, Math.min(last, (now ?? last) + by))); }
    if (event.key === 'Escape') setActive(null);
  };

  return (
    <figure className={`rch rch-${tone}`}>
      <figcaption className="rch-head">
        <span><strong>Total over time</strong> <small>{unit}</small></span>
        <span className="rch-keys"><i className="rch-key rch-key-up" /> Profit day <i className="rch-key rch-key-down" /> Loss day</span>
      </figcaption>
      <div ref={box} className="rch-box" style={{ minHeight: height }}>
        {width > 0 ? (
          <svg
            width={width} height={height} tabIndex={0} role="img"
            aria-label={`Total over ${daily.length} trading days: ${money(totals[last])}. Use the arrow keys to read each day.`}
            onPointerMove={move} onPointerDown={move} onPointerLeave={() => setActive(null)} onKeyDown={key} onFocus={() => setActive((now) => now ?? last)} onBlur={() => setActive(null)}
          >
            <defs>
              <linearGradient id={`${id}f`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" className="rch-stop" stopOpacity=".42" /><stop offset="1" className="rch-stop" stopOpacity="0" />
              </linearGradient>
              <filter id={`${id}g`} x="-10%" y="-40%" width="120%" height="180%"><feGaussianBlur stdDeviation="7" /></filter>
            </defs>
            {totalTicks.map((value) => (
              <g key={value}>
                <line x1={left} x2={right} y1={y(value)} y2={y(value)} className={value === 0 ? 'rch-zero' : 'rch-grid'} />
                <text x={left - 8} y={y(value) + 4} textAnchor="end" className="rch-axis">{compact(value)}</text>
              </g>
            ))}
            <path d={`${line}L${x(last)},${y(0)}L${x(0)},${y(0)}Z`} fill={`url(#${id}f)`} className="rch-area" />
            <path d={line} className="rch-glow" filter={`url(#${id}g)`} />
            <path d={line} className="rch-line" pathLength={1} />
            {peak !== last && totals[peak] > 0 ? (
              <g>
                <circle cx={x(peak)} cy={y(totals[peak])} r="4" className="rch-peak" />
                <text x={Math.max(left + 40, Math.min(right - 40, x(peak)))} y={y(totals[peak]) - 9} textAnchor="middle" className="rch-mark">Highest {money(totals[peak])}</text>
              </g>
            ) : null}
            <circle cx={x(last)} cy={y(totals[last])} r="9" className="rch-halo" />
            <circle cx={x(last)} cy={y(totals[last])} r="4.5" className="rch-dot" />

            <text x={left} y={bars.top - 10} className="rch-mark">Each day</text>
            {daily.map((d, i) => {
              const size = Math.max(d.net ? 2 : 0, (Math.abs(d.net) / biggest) * room);
              const round = Math.min(4, bar / 2, size);
              const [a, b, up] = [x(i) - bar / 2, x(i) + bar / 2, d.net >= 0];
              const end = up ? zero - size : zero + size;
              const inner = up ? end + round : end - round;
              return size ? (
                <path
                  key={d.day} className={`rch-bar rch-bar-${up ? 'up' : 'down'}`} opacity={active === null || active === i ? 1 : 0.35}
                  d={`M${a},${zero}V${inner}Q${a},${end} ${a + round},${end}H${b - round}Q${b},${end} ${b},${inner}V${zero}Z`}
                />
              ) : null;
            })}
            <line x1={left} x2={right} y1={zero} y2={zero} className="rch-zero" />
            {daily.map((d, i) => ((last - i) % every === 0
              ? <text key={d.day} x={x(i)} y={height - 6} textAnchor="middle" className="rch-axis">{shortDay(d.day)}</text> : null))}
            {active !== null && at ? (
              <g pointerEvents="none">
                <line x1={x(active)} x2={x(active)} y1={curve.top} y2={bars.bottom} className="rch-cross" />
                <circle cx={x(active)} cy={y(at.cumulative)} r="5" className="rch-dot" />
              </g>
            ) : null}
          </svg>
        ) : null}
        {active !== null && at ? (
          <div className="rch-tip" style={x(active) > width / 2 ? { right: width - x(active) + 14 } : { left: x(active) + 14 }}>
            <small>{shortDay(at.day, true)} · {at.trades} {at.trades === 1 ? 'trade' : 'trades'}</small>
            <span><b>{money(at.net)}</b> this day</span>
            <span><b>{money(at.cumulative)}</b> total</span>
          </div>
        ) : null}
      </div>
    </figure>
  );
}

/** Profit and loss per row (strategy, way of closing) from one zero line, best first. */
export function NetBars({ title, note, rows, money }: {
  title: string; note?: ReactNode; rows: Array<{ id: string; name: string; net: number; detail?: string }>; money: Money;
}) {
  const list = [...rows].sort((a, b) => b.net - a.net);
  const most = Math.max(1, ...list.map((row) => Math.abs(row.net)));
  const loses = list.some((row) => row.net < 0);
  const wins = list.some((row) => row.net > 0);
  const zero = loses && wins ? 50 : loses ? 100 : 0;
  const room = loses && wins ? 50 : 100;
  return (
    <figure className="rch">
      <figcaption className="rch-head"><span><strong>{title}</strong></span></figcaption>
      <ul className="rch-rows">
        {list.map((row) => {
          const size = Math.max(0.8, (Math.abs(row.net) / most) * room);
          return (
            <li key={row.id}>
              <div><span title={row.name}>{row.name}</span><b>{row.detail ? <small>{row.detail} · </small> : null}{money(row.net)}</b></div>
              <div className="rch-track">
                <i className={`rch-fill rch-fill-${direction(row.net)}`} style={{ width: `${size}%`, left: `${row.net >= 0 ? zero : zero - size}%` }} />
                {loses && wins ? <em style={{ left: `${zero}%` }} /> : null}
              </div>
            </li>
          );
        })}
      </ul>
      {note ? <p className="rch-note">{note}</p> : null}
    </figure>
  );
}

/** What each hour of the day made, as columns from one zero line. */
export function HourBars({ hours, money, title }: { hours: HourResult[]; money: Money; title: string }) {
  const [picked, setPicked] = useState<number | null>(null);
  const first = hours[0].hour;
  const all = Array.from({ length: hours[hours.length - 1].hour - first + 1 }, (_, i) => hours.find((one) => one.hour === first + i) ?? { hour: first + i, trades: 0, wins: 0, net: 0 });
  const up = Math.max(0, ...all.map((one) => one.net));
  const down = Math.max(0, ...all.map((one) => -one.net));
  const span = up + down || 1;
  const zero = (up / span) * 100;
  const roomy = all.length <= 8;
  const shown = all.find((one) => one.hour === picked);
  return (
    <figure className="rch">
      <figcaption className="rch-head">
        <span><strong>{title}</strong> <small>IST</small></span>
        <span className="rch-keys" role="status">{shown ? <>{hourText(shown.hour)} <b>{money(shown.net)}</b> · {shown.wins} of {shown.trades} won</> : null}</span>
      </figcaption>
      <div className="rch-hours" onPointerLeave={() => setPicked(null)}>
        {all.map((one) => {
          const size = (Math.abs(one.net) / span) * 100;
          return (
            <button
              key={one.hour} type="button" aria-label={`${hourText(one.hour)}: ${money(one.net)}, ${one.wins} of ${one.trades} trades won`}
              onPointerEnter={() => setPicked(one.hour)} onFocus={() => setPicked(one.hour)} onBlur={() => setPicked(null)}
            >
              <span className="rch-col">
                <em style={{ top: `${zero}%` }} />
                {one.trades ? <i className={`rch-col-${direction(one.net)}`} style={{ height: `${size}%`, top: `${one.net >= 0 ? zero - size : zero}%` }} /> : null}
                {roomy && one.trades ? <b style={one.net >= 0 ? { bottom: `calc(${100 - zero + size}% + 4px)` } : { top: `calc(${zero + size}% + 4px)` }}>{compact(one.net)}</b> : null}
              </span>
              <small>{one.hour % 12 || 12}{one.hour < 12 ? 'a' : 'p'}</small>
            </button>
          );
        })}
      </div>
    </figure>
  );
}

/** Your win rate as a bar, the backtest's as a mark on the same scale. */
export function WinRateBars({ rows }: { rows: Array<{ id: string; name: string; winRate: number; trades: number; wins: number; backtest?: number }> }) {
  const compared = rows.some((row) => row.backtest !== undefined);
  return (
    <figure className="rch">
      <figcaption className="rch-head">
        <span><strong>Win rate</strong></span>
        {compared ? <span className="rch-keys"><i className="rch-key rch-key-rate" /> You <i className="rch-key rch-key-past" /> Backtest</span> : null}
      </figcaption>
      <ul className="rch-rows">
        {rows.map((row) => (
          <li key={row.id}>
            <div><span title={row.name}>{row.name}</span><b>{row.winRate}%<small> {row.wins} of {row.trades}</small></b></div>
            <div className="rch-track">
              <i className="rch-fill rch-fill-rate" style={{ width: `${Math.min(100, row.winRate)}%`, left: 0 }} />
              {row.backtest !== undefined ? <em className="rch-past" style={{ left: `${Math.min(100, row.backtest)}%` }} title={`Backtest ${Math.round(row.backtest)}%`} /> : null}
            </div>
          </li>
        ))}
      </ul>
    </figure>
  );
}

const DAY_MS = 86_400_000;
const MONTH = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Every day of the period as a square: greener or redder the bigger the day. */
export function ResultCalendar({ daily, days, money }: { daily: ResultDay[]; days: number; money: Money }) {
  const [picked, setPicked] = useState<ResultDay | null>(null);
  const known = new Map(daily.map((d) => [d.day, d]));
  const end = Date.parse(new Date(Date.now() + 5.5 * 3_600_000).toISOString().slice(0, 10));
  const start = end - (days - 1) * DAY_MS;
  const monday = start - ((new Date(start).getUTCDay() + 6) % 7) * DAY_MS;
  const weeks = Math.ceil((end - monday + DAY_MS) / (7 * DAY_MS));
  const sizes = daily.map((d) => Math.abs(d.net)).sort((a, b) => a - b);
  const strong = sizes[Math.floor(sizes.length * 0.9)] || 1;
  /** Saturday and Sunday only when something closed on them. */
  const rows = daily.some((d) => [0, 6].includes(new Date(`${d.day}T00:00:00Z`).getUTCDay())) ? 7 : 5;
  const won = daily.filter((d) => d.net > 0).length;
  return (
    <figure className="rch">
      <figcaption className="rch-head">
        <span><strong>Day by day</strong> <small>{won} of {daily.length} days in profit</small></span>
        <span className="rch-keys" role="status">{picked ? <>{shortDay(picked.day)} <b>{money(picked.net)}</b> · {picked.trades} {picked.trades === 1 ? 'trade' : 'trades'}</> : <>Loss <i className="rch-scale" /> Profit</>}</span>
      </figcaption>
      <div className="rch-cal" style={{ gridTemplateColumns: `repeat(${weeks}, minmax(${weeks > 30 ? 9 : 16}px, ${weeks > 30 ? 20 : 46}px))` }} onPointerLeave={() => setPicked(null)}>
        {Array.from({ length: weeks }, (_, week) => {
          const first = new Date(Math.max(start, monday + week * 7 * DAY_MS));
          const near = (by: number) => new Date(Math.max(start, monday + (week + by) * 7 * DAY_MS)).getUTCMonth();
          /** The first week has no name when the next month starts right after it: the two would overlap. */
          const label = week === 0 ? near(1) === first.getUTCMonth() : near(-1) !== first.getUTCMonth();
          return <span key={`m${week}`} className="rch-month" style={{ gridColumn: week + 1, gridRow: 1 }}>{label ? MONTH[first.getUTCMonth()] : ''}</span>;
        })}
        {Array.from({ length: weeks * 7 }, (_, i) => {
          const time = monday + i * DAY_MS;
          if (time < start || time > end || i % 7 >= rows) return null;
          const key = new Date(time).toISOString().slice(0, 10);
          const d = known.get(key);
          const place = { gridColumn: Math.floor(i / 7) + 1, gridRow: (i % 7) + 2 };
          if (!d) return <span key={key} className="rch-day" style={place} title={`${shortDay(key)} · no trades`} />;
          const level = Math.round(28 + Math.min(1, Math.abs(d.net) / strong) * 72);
          return (
            <button
              key={key} type="button" className={`rch-day rch-day-${direction(d.net)}`} style={{ ...place, ['--level' as string]: `${level}%` }}
              aria-label={`${shortDay(key)}: ${money(d.net)}, ${d.trades} trades`} onPointerEnter={() => setPicked(d)} onFocus={() => setPicked(d)} onBlur={() => setPicked(null)}
            />
          );
        })}
      </div>
    </figure>
  );
}

type RateSide = { trades: number; wins: number; winRate: number };

/** One win rate as a circle, with its result below. */
function RateCircle({ side, label, result }: { side?: RateSide; label: 'Live' | 'Paper'; result: string }) {
  const r = 42;
  const around = 2 * Math.PI * r;
  const known = Boolean(side?.trades);
  return (
    <div className={`rch-circle rch-circle-${label.toLowerCase()}`}>
      <svg viewBox="0 0 100 100" role="img" aria-label={known ? `${label} win rate ${side!.winRate}%, ${side!.wins} of ${side!.trades} trades` : `${label}: no closed trades`}>
        <circle cx="50" cy="50" r={r} className="rch-circle-track" />
        {known && side!.winRate > 0 ? <circle cx="50" cy="50" r={r} className="rch-circle-fill" strokeDasharray={`${(Math.min(100, side!.winRate) / 100) * around} ${around}`} transform="rotate(-90 50 50)" /> : null}
        <text x="50" y="52" textAnchor="middle">{known ? `${side!.winRate}%` : '—'}</text>
        <text x="50" y="66" textAnchor="middle" className="rch-circle-sub">{known ? 'won' : 'no trades'}</text>
      </svg>
      <strong>{label}</strong>
      <span>{known ? result : 'No closed trades'}</span>
      {known ? <small>{side!.wins} of {side!.trades} won</small> : null}
    </div>
  );
}

/** Win rate live and on paper, side by side: all trades, then each strategy that was traded in both. */
export function LivePaperCircles({ live, paper, pairs, money }: {
  live?: RateSide & { net: number }; paper?: RateSide & { net: number }; pairs: LivePaper[]; money: Money;
}) {
  return (
    <figure className="rch">
      <figcaption className="rch-head"><span><strong>Live against paper</strong> <small>Win rate</small></span></figcaption>
      <div className="rch-pairs">
        <section>
          <h4>All trades</h4>
          <div><RateCircle label="Live" side={live} result={money(live?.net ?? 0)} /><RateCircle label="Paper" side={paper} result={money(paper?.net ?? 0)} /></div>
        </section>
        {pairs.map((pair) => (
          <section key={pair.id}>
            <h4>{pair.name} <span className={`rdb-state rdb-state-${pair.tone === 'bad' ? 'down' : pair.tone === 'good' ? 'up' : 'wait'}`}>{pair.text}</span></h4>
            <div><RateCircle label="Live" side={pair.live} result={percent(pair.live.returnPct)} /><RateCircle label="Paper" side={pair.paper} result={percent(pair.paper.returnPct)} /></div>
          </section>
        ))}
      </div>
      <p className="rch-note">
        {pairs.length
          ? 'The % under a strategy is net per ₹100 of option premium, so different lots compare fairly. All trades can hold different strategies live and on paper.'
          : 'No strategy has closed trades in both yet, so these are different strategies. Each strategy gets its own two circles once it has traded live and on paper.'}
      </p>
    </figure>
  );
}

'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Activity, AlertTriangle, CircleCheck, Info, Lightbulb, LoaderCircle, TrendingDown, Trophy } from 'lucide-react';
import { indiaApi, type IndiaPositionHistory, type IndiaPositions, type Overview } from '@/lib/india-auto-trade';
import { connectPositionsRealtime } from '@/lib/positions-realtime';
import { adviceFor, ENOUGH, livePaper, type AdviceStrategy, type ExitResult, type HourResult } from '@/lib/result-advice';
import type { StrategyPerformance } from '@/lib/strategy-performance';
import { Ring } from './india-closed-insights';
import type { OpenPositionsSnapshot } from './open-positions-panel';
import { HourBars, LivePaperCircles, NetBars, ResultCalendar, ResultCurve, WinRateBars } from './result-charts';

type Source = 'LIVE' | 'PAPER' | 'FOREX';
type StrategyRow = AdviceStrategy;
type Results = {
  trades: number; wins: number; winRate: number; net: number; profitFactor: number | null; maxDrawdown: number;
  byStrategy: StrategyRow[]; daily: Array<{ day: string; trades: number; net: number; cumulative: number }>;
  byHour?: HourResult[]; exits?: ExitResult[];
  /** Over the trades with a known best price: how much more they were worth there. */
  high?: { trades: number; missed: number };
};
type AutoSession = { accountId: string; symbol?: string; strategyId?: string; enabled?: boolean };

const PERIODS = [{ days: 7, label: '7 days' }, { days: 30, label: '30 days' }, { days: 90, label: '3 months' }, { days: 365, label: '1 year' }];
const SOURCE: Record<Source, string> = { LIVE: 'India live', PAPER: 'India paper', FOREX: 'Forex' };

const day = (back = 0) => new Date(Date.now() + 5.5 * 3_600_000 - back * 86_400_000).toISOString().slice(0, 10);
const plain = (value: number, digits = 0) => Math.abs(value).toLocaleString('en-IN', { maximumFractionDigits: digits });
const sign = (value: number) => (value > 0 ? '+' : value < 0 ? '−' : '');
const rupees = (value: number) => `${sign(value)}₹${plain(value)}`;
const pips = (value: number) => `${sign(value)}${plain(value, 1)} pips`;
const color = (value: number) => ({ color: value > 0 ? 'var(--mint)' : value < 0 ? 'var(--red)' : undefined });
const factorText = (row: { profitFactor?: number | null; wins: number; trades: number }) =>
  (row.profitFactor === undefined || (row.profitFactor === null && !row.wins) ? '—' : row.profitFactor === null ? '∞' : row.profitFactor.toFixed(2));

const fromIndia = (history: IndiaPositionHistory): Results => ({
  trades: history.summary.trades,
  wins: history.summary.wins,
  winRate: history.summary.winRate,
  net: history.summary.netPnl,
  profitFactor: history.insights?.profitFactor ?? null,
  maxDrawdown: history.insights?.maxDrawdown ?? 0,
  byStrategy: (history.insights?.byStrategy ?? []).map((row) => ({ ...row, net: row.netPnl })),
  daily: (history.insights?.daily ?? []).map((row) => ({ day: row.day, trades: row.trades, net: row.netPnl, cumulative: row.cumulative })),
  byHour: (history.insights?.byHour ?? []).map((row) => ({ ...row, net: row.netPnl })),
  exits: (history.insights?.exits ?? []).map((row) => ({ ...row, net: row.netPnl ?? 0 })),
  high: history.insights?.high,
});

/** Backtest win rate per strategy, over all its indices or symbols. */
function backtestRates(data: StrategyPerformance | null, india: boolean) {
  const totals = new Map<string, { trades: number; wins: number }>();
  const rows = india ? data?.india?.rows ?? [] : [...(data?.forexEngine?.rows ?? []), ...(data?.forex?.rows ?? [])];
  for (const row of rows) {
    const total = totals.get(row.strategyId) ?? { trades: 0, wins: 0 };
    totals.set(row.strategyId, { trades: total.trades + row.trades, wins: total.wins + row.wins });
  }
  return totals;
}

function verdict(row: StrategyRow) {
  if (row.trades < ENOUGH) return { text: `Too early · ${row.trades}/${ENOUGH}`, tone: 'wait' };
  return row.net > 0 ? { text: 'In profit', tone: 'up' } : { text: 'In loss', tone: 'down' };
}

async function getJson<T>(url: string): Promise<T> {
  const response = await fetch(url, { cache: 'no-store' });
  const body = (await response.json().catch(() => ({}))) as T & { message?: string };
  if (!response.ok) throw new Error(body.message || `Request failed (${response.status}).`);
  return body;
}

/** Home: today, the user's own win rate per strategy, the daily result and what runs now. Only real data. */
export function ResultsDashboard({ showIndia, onSummary }: { showIndia: boolean; onSummary?: (summary: OpenPositionsSnapshot) => void }) {
  const [days, setDays] = useState(30);
  const [picked, setPicked] = useState<Source | null>(null);
  const [results, setResults] = useState<Partial<Record<Source, Results>>>({});
  const [errors, setErrors] = useState<Partial<Record<Source, string>>>({});
  const [loading, setLoading] = useState(true);
  const [today, setToday] = useState<IndiaPositions['summary'] | null>(null);
  const [india, setIndia] = useState<Overview | null>(null);
  const [forex, setForex] = useState<OpenPositionsSnapshot | null>(null);
  const [sessions, setSessions] = useState<AutoSession[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  const [backtest, setBacktest] = useState<StrategyPerformance | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    const range = `from=${day(days - 1)}&to=${day()}`;
    const jobs: Array<[Source, Promise<Results>]> = [['FOREX', getJson<Results>(`/api/auto-trade/strategy-results?days=${days}`)]];
    if (showIndia) {
      for (const mode of ['LIVE', 'PAPER'] as const) {
        jobs.push([mode, indiaApi<IndiaPositionHistory>(`positions/history?${range}&mode=${mode}`).then(fromIndia)]);
      }
    }
    void Promise.allSettled(jobs.map(([, job]) => job)).then((done) => {
      if (!active) return;
      const next: Partial<Record<Source, Results>> = {};
      const failed: Partial<Record<Source, string>> = {};
      done.forEach((one, i) => {
        if (one.status === 'fulfilled') next[jobs[i][0]] = one.value;
        else failed[jobs[i][0]] = one.reason instanceof Error ? one.reason.message : 'Could not load the results.';
      });
      setResults(next);
      setErrors(failed);
      setLoading(false);
    });
    return () => { active = false; };
  }, [days, showIndia]);

  useEffect(() => {
    let active = true;
    const keep = <T,>(set: (value: T) => void) => (value: T) => { if (active) set(value); };
    getJson<AutoSession[]>('/api/auto-trade').then(keep((rows) => setSessions(Array.isArray(rows) ? rows : []))).catch(() => undefined);
    getJson<Array<{ id: string; name: string }>>('/api/strategies/catalog')
      .then(keep((rows) => setNames(Array.isArray(rows) ? Object.fromEntries(rows.map((row) => [row.id, row.name])) : {}))).catch(() => undefined);
    getJson<StrategyPerformance>('/api/strategy-performance').then(keep(setBacktest)).catch(() => undefined);
    return () => { active = false; };
  }, []);

  const loadIndia = useCallback(() => {
    indiaApi<IndiaPositions>('positions').then((next) => setToday(next.summary)).catch(() => undefined);
    indiaApi<Overview>('overview').then(setIndia).catch(() => undefined);
  }, []);
  useEffect(() => {
    if (!showIndia) return;
    loadIndia();
    const timer = window.setInterval(() => { if (!document.hidden) loadIndia(); }, 30_000);
    return () => window.clearInterval(timer);
  }, [showIndia, loadIndia]);

  useEffect(() => {
    let closed = false;
    let connection: Awaited<ReturnType<typeof connectPositionsRealtime>> | undefined;
    void connectPositionsRealtime({
      onHydrate: (payload) => {
        const next = payload.summary as OpenPositionsSnapshot | undefined;
        if (closed || !next) return;
        setForex(next);
        onSummary?.(next);
      },
      onPositionProfit: () => undefined,
    }).then((opened) => { if (closed) opened.close(); else connection = opened; }).catch(() => undefined);
    return () => { closed = true; connection?.close(); };
  }, [onSummary]);

  const sources: Source[] = showIndia ? ['LIVE', 'PAPER', 'FOREX'] : ['FOREX'];
  const source = picked ?? sources.find((id) => results[id]?.trades) ?? (showIndia ? 'PAPER' : 'FOREX');
  const data = results[source];
  const isIndia = source !== 'FOREX';
  const money = isIndia ? rupees : pips;
  const rates = useMemo(() => backtestRates(backtest, isIndia), [backtest, isIndia]);
  const rows = data ? [...data.byStrategy].sort((a, b) => Number(b.trades >= ENOUGH) - Number(a.trades >= ENOUGH) || b.winRate - a.winRate || b.net - a.net) : [];
  const proven = rows.filter((row) => row.trades >= ENOUGH);
  const best = [...proven].sort((a, b) => b.net - a.net)[0];
  const worst = [...proven].sort((a, b) => a.net - b.net)[0];

  const backtestOf = (id: string) => { const past = rates.get(id); return past?.trades ? (past.wins / past.trades) * 100 : undefined; };
  const advice = data?.trades ? adviceFor({ source, rows, hours: data.byHour ?? [], backtest: backtestOf, money }) : [];
  const pairs = isIndia ? livePaper(results.LIVE?.byStrategy ?? [], results.PAPER?.byStrategy ?? []) : [];

  const running = [
    ...(india?.deployments ?? []).filter((row) => row.enabled).map((row) => ({
      key: row._id, href: '/indian/auto-trade', tag: row.mode === 'LIVE' ? 'Live' : 'Paper',
      name: india!.options.strategies.find((one) => one.id === row.strategyId)?.name ?? row.strategyId,
      detail: `${row.underlying} · ${row.timeframe}m · ${row.lots} ${row.lots === 1 ? 'lot' : 'lots'}`,
      problem: row.lastError,
    })),
    ...sessions.filter((row) => row.enabled).map((row) => ({
      key: `${row.accountId}-${row.symbol}-${row.strategyId}`, href: '/forex/auto-trade', tag: 'MT5',
      name: names[row.strategyId ?? ''] ?? row.strategyId ?? 'Strategy', detail: row.symbol ?? 'XAUUSD', problem: undefined,
    })),
  ];
  const alerts = [
    india?.live?.haltedToday ? 'India live trading has stopped for today: the daily loss limit was reached.' : '',
    india && !india.engineRunning && india.deployments.some((row) => row.enabled) ? 'The India trading engine is not running, so no India trade is opened or closed now.' : '',
  ].filter(Boolean);
  const forexOn = Boolean(forex && (forex.connectedAccounts || forex.totalPositions));
  const floating = forex?.totalFloatingProfit ?? 0;

  return (
    <div className="rdb">
      <header className="rdb-head">
        <div className="spf-tabs" role="group" aria-label="Period">
          {PERIODS.map((period) => (
            <button key={period.days} type="button" aria-pressed={days === period.days} className={days === period.days ? 'spf-tab spf-tab-on' : 'spf-tab'} onClick={() => setDays(period.days)}>
              {period.label}
            </button>
          ))}
        </div>
      </header>

      {alerts.map((text) => <p key={text} className="rdb-alert" role="status"><AlertTriangle size={15} /> {text}</p>)}

      <div className="ipx-tiles">
        {showIndia ? (
          <Link href="/indian/positions" className="ipx-tile">
            <span className="ipx-label">India today · paper + live</span>
            <b style={color(today?.day.netPnl ?? 0)}>{today ? rupees(today.day.netPnl) : '—'}</b>
            <small>{today ? `${today.open} open · ${today.closed} closed · after charges` : 'Loading…'}</small>
          </Link>
        ) : null}
        {showIndia && india?.live?.todayTrades ? (
          <Link href="/indian/positions" className="ipx-tile">
            <span className="ipx-label">India live today</span>
            <b style={color(india.live.todayPnl)}>{rupees(india.live.todayPnl)}</b>
            <small>Closed trades, before charges · loss limit ₹{plain(india.live.maxDailyLoss)}</small>
          </Link>
        ) : null}
        {forexOn ? (
          <Link href="/forex/positions" className="ipx-tile">
            <span className="ipx-label">Forex open now</span>
            <b style={color(floating)}>{sign(floating)}{forex?.currency ? `${forex.currency} ` : ''}{Math.abs(floating).toFixed(2)}</b>
            <small>{forex?.totalPositions ?? 0} open {forex?.totalPositions === 1 ? 'position' : 'positions'}</small>
          </Link>
        ) : null}
        <div className="ipx-tile">
          <span className="ipx-label">Strategies running</span>
          <b>{running.length}</b>
          <small>{running.filter((row) => row.tag === 'Live').length} India live · {running.filter((row) => row.tag === 'Paper').length} paper · {running.filter((row) => row.tag === 'MT5').length} forex</small>
        </div>
      </div>

      <section className="section-panel spf rdb-main">
        <div className="spf-head">
          <div>
            <span className="spf-kicker"><Trophy size={13} /> Your trades · {PERIODS.find((period) => period.days === days)?.label}</span>
            <h2>Win rate by strategy</h2>
            <p>{isIndia ? 'Closed trades. Net is after estimated charges.' : 'Closed auto trades, in pips.'}{source === 'PAPER' ? ' Paper: no real money.' : ''}</p>
          </div>
          {sources.length > 1 ? (
            <div className="spf-tabs" role="tablist" aria-label="Trades">
              {sources.map((id) => (
                <button key={id} type="button" role="tab" aria-selected={source === id} className={source === id ? 'spf-tab spf-tab-on' : 'spf-tab'} onClick={() => setPicked(id)}>
                  {SOURCE[id]}{results[id]?.trades ? ` · ${results[id]!.trades}` : ''}
                </button>
              ))}
            </div>
          ) : null}
        </div>

        {loading ? <p className="secure-note"><LoaderCircle size={14} className="spin" /> Loading your results…</p> : null}
        {errors[source] && !loading ? <p className="form-error">{errors[source]}</p> : null}
        {!loading && data && !data.trades ? (
          <p className="ia-empty">
            No closed {SOURCE[source].toLowerCase()} trades in this period. Pick a longer period, or{' '}
            <Link href={isIndia ? '/indian/auto-trade' : '/forex/auto-trade'}>start a strategy</Link>.
          </p>
        ) : null}

        {!loading && data?.trades ? (
          <>
            <div className={`rdb-hero rdb-hero-${data.net >= 0 ? 'up' : 'down'}`}>
              <div className="rdb-hero-net">
                <span className="ipx-label">Net result</span>
                <strong>{money(data.net)}</strong>
                <small>{data.trades} trades · {data.wins} won · {data.trades - data.wins} lost</small>
              </div>
              <Ring rate={data.winRate} />
              <dl>
                <div><dt>Profit factor</dt><dd>{factorText(data)}</dd><small>Above 1 is profit</small></div>
                <div><dt>Largest fall</dt><dd>{money(-data.maxDrawdown)}</dd><small>From the highest point</small></div>
                {best && best.net > 0 ? <div><dt>Best strategy</dt><dd>{money(best.net)}</dd><small title={best.name}>{best.name}</small></div> : null}
                {worst && worst.net < 0 ? <div><dt>Weakest strategy</dt><dd>{money(worst.net)}</dd><small title={worst.name}>{worst.name}</small></div> : null}
              </dl>
            </div>
            {advice.length ? (
              <div className="rdb-advice">
                <h3><Lightbulb size={15} /> What stands out</h3>
                <ul>
                  {advice.map((one) => (
                    <li key={one.title} className={`rdb-advice-${one.tone}`}>
                      {one.tone === 'bad' ? <TrendingDown size={16} /> : one.tone === 'good' ? <CircleCheck size={16} /> : <Info size={16} />}
                      <div><strong>{one.title}</strong><span>{one.text}</span></div>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            {data.daily.length > 1 ? <ResultCurve key={`${source}-${days}`} daily={data.daily} money={money} unit={isIndia ? '₹, after charges' : 'pips'} /> : null}
            <div className="rdb-pair">
              <WinRateBars rows={rows.map((row) => ({ ...row, backtest: backtestOf(row.id) }))} />
              <NetBars title="Profit and loss by strategy" rows={rows} money={money} />
              {data.byHour?.length ? <HourBars key={`${source}-${days}`} hours={data.byHour} money={money} title={isIndia ? 'By the hour you entered' : 'By the hour it closed'} /> : null}
              {data.exits?.length ? (
                <NetBars
                  title="How trades closed" money={money}
                  rows={data.exits.map((row) => ({ id: row.reason, name: row.label, net: row.net, detail: `${row.count} ${row.count === 1 ? 'trade' : 'trades'}` }))}
                  note={data.high?.trades && data.high.missed > 0
                    ? <>At their best price, {data.high.trades} trades were worth <b>{money(data.high.missed).replace('+', '')}</b> more in all. Nobody sells every trade at the top; a very large number means exits may be late.</> : undefined}
                />
              ) : null}
            </div>
            {isIndia ? <LivePaperCircles live={results.LIVE} paper={results.PAPER} pairs={pairs} money={money} /> : null}
            {days > 30 ? <ResultCalendar daily={data.daily} days={days} money={money} /> : null}
            {isIndia ? <div className="open-positions-table-wrap">
              <table className="open-positions-table spf-table">
                <thead><tr><th>Strategy</th><th>Win rate</th><th>Net</th><th>Status</th><th>Trades</th><th>Won / lost</th><th>Profit factor</th><th>Backtest win rate</th></tr></thead>
                <tbody>
                  {rows.map((row) => {
                    const past = rates.get(row.id);
                    const state = verdict(row);
                    return (
                      <tr key={row.id}>
                        <td><strong>{row.name}</strong></td>
                        <td><span className="spf-bar"><i style={{ width: `${Math.min(100, row.winRate)}%` }} /></span>{row.winRate}%</td>
                        <td style={color(row.net)}>{money(row.net)}</td>
                        <td><span className={`rdb-state rdb-state-${state.tone}`}>{state.text}</span></td>
                        <td>{row.trades}</td>
                        <td>{row.wins} / {row.trades - row.wins}</td>
                        <td>{factorText(row)}</td>
                        <td className="ia-muted">{past?.trades ? `${Math.round((past.wins / past.trades) * 100)}%` : '—'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div> : null}
            <p className="ia-muted rdb-note">
              A high win rate alone is not profit: check Net too. Under {ENOUGH} trades the win rate can still change a lot.
              Backtest win rate is with default settings{isIndia ? ', over all indices' : ''}.
            </p>
          </>
        ) : null}
      </section>

      <section className="section-panel spf">
        <div className="spf-head"><div><span className="spf-kicker"><Activity size={13} /> Now</span><h2>Running strategies</h2></div></div>
        {running.length ? (
          <div className="rdb-running">
            {running.map((row) => (
              <Link key={row.key} href={row.href} className="rdb-run">
                <span className={`rdb-tag${row.tag === 'Live' ? ' rdb-tag-live' : ''}`}>{row.tag}</span>
                <strong>{row.name}</strong>
                <small>{row.detail}</small>
                {row.problem ? <small className="rdb-problem">{row.problem}</small> : null}
              </Link>
            ))}
          </div>
        ) : <p className="ia-empty">No strategy is running. <Link href={showIndia ? '/indian/auto-trade' : '/forex/auto-trade'}>Start one</Link>.</p>}
      </section>
    </div>
  );
}

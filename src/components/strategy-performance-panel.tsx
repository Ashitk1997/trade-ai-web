'use client';

import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { BarChart3, CalendarDays, ChartScatter, LoaderCircle, Lock, Table2 } from 'lucide-react';
import { forexStrategyRows, type ForexStrategyRow } from '@/lib/forex-strategy-rows';
import type { AdviceStrategy } from '@/lib/result-advice';
import { byResult, byWinRate, dayText, resultAs, type ResultKind, usdAtMicroLot, usdText, type PeriodCell, type StrategyPerformance } from '@/lib/strategy-performance';
import { BacktestVersus, factorText, StrategyHeatmap, StrategyMap, StrategyRace } from './strategy-charts';
import { sortRows, SortTh, type Sort } from './sortable-table';

type Market = 'india' | 'forex' | 'gold';
const TAB: Record<Market, string> = { india: 'India · index options', forex: 'Forex · candlestick', gold: 'Gold · strategies' };
type Column = 'name' | 'market' | 'trades' | 'winRate' | 'profitFactor' | 'net' | 'extra' | 'real' | 'drawdown' | 'running' | 'ownTrades' | 'ownWinRate' | 'ownNet';
type Preset = 'D7' | 'D30' | 'D91' | 'D365' | 'CUSTOM';
/** The same for every market. Gold has only three months of backtest; the line under the dates says so. */
const PRESETS: Array<{ id: Preset; label: string; days: number }> = [
  { id: 'D7', label: '7 days', days: 7 }, { id: 'D30', label: 'Last month', days: 30 }, { id: 'D91', label: '3 months', days: 91 },
  { id: 'D365', label: '1 year', days: 365 }, { id: 'CUSTOM', label: 'Choose dates', days: 0 },
];
type Session = { strategyId?: string; enabled?: boolean };
/** IST day, `back` days ago. */
const istDay = (back = 0) => new Date(Date.now() + 5.5 * 3_600_000 - back * 86_400_000).toISOString().slice(0, 10);
async function getJson<T>(url: string): Promise<T> {
  const response = await fetch(url, { cache: 'no-store' });
  const body = (await response.json().catch(() => ({}))) as T & { message?: string };
  if (!response.ok) throw new Error(body.message || `Request failed (${response.status}).`);
  return body;
}
const TOP = 8;
/** Lines of the heatmap before "Show all". */
const LINES = 12;
type Row = {
  id: string; key: string; name: string; side: string; market: string; timeframe: string; trades: number; winRate: number; profitFactor: number | null;
  net: string; netValue: number; extra: string; extraValue?: number; drawdown: string; drawdownValue: number;
  cells?: PeriodCell[];
  /** Dollars of the realistic result for 0.01 lot. */
  real?: number;
  /** The user's own closed trades of the same dates (gold). */
  mine?: ForexStrategyRow;
};

const num = (value: number, digits = 1) => value.toLocaleString('en-IN', { maximumFractionDigits: digits });
const signed = (value: number, digits = 1) => `${value >= 0 ? '+' : '−'}${num(Math.abs(value), digits)}`;
const rupees = (value: number) => `${value >= 0 ? '+' : '−'}₹${Math.abs(Math.round(value)).toLocaleString('en-IN')}`;

/**
 * Dashboard: what every India, forex candlestick and gold strategy did in a backtest. India: best profit factor first;
 * forex and gold: highest win rate first. All over the chosen dates, the last month at first. Gold also shows the user's own
 * closed auto trades of the same dates.
 * `links` open the strategy pages, or Billing when the plan does not include them.
 */
export function StrategyPerformancePanel({ links }: { links: Record<Market, { href: string; locked: boolean }> }) {
  const [data, setData] = useState<StrategyPerformance | null>(null);
  const [error, setError] = useState('');
  const [market, setMarket] = useState<Market>('india');
  const [filter, setFilter] = useState('ALL');
  const [all, setAll] = useState(false);
  const [view, setView] = useState<'chart' | 'table'>('chart');
  const [kind, setKind] = useState<ResultKind>('original');
  const [chosen, setChosen] = useState<string | null>(null);
  const [picked, setPicked] = useState<Sort<Column> | null>(null);
  const sort: Sort<Column> = picked ?? { key: market === 'india' ? 'profitFactor' : 'winRate', down: true };

  const [preset, setPreset] = useState<Preset>('D30');
  const [custom, setCustom] = useState(() => ({ from: istDay(29), to: istDay() }));
  const [loading, setLoading] = useState(true);
  const [own, setOwn] = useState<AdviceStrategy[] | null>(null);
  const [ownError, setOwnError] = useState('');
  const [running, setRunning] = useState<string[]>([]);
  const [names, setNames] = useState<Record<string, string>>({});
  const opened = useRef(false);
  const today = istDay();
  const from = preset === 'CUSTOM' ? custom.from : istDay(PRESETS.find((one) => one.id === preset)!.days - 1);
  const to = preset === 'CUSTOM' ? custom.to : today;

  useEffect(() => {
    let active = true;
    const range = `from=${from}&to=${to}`;
    setLoading(true);
    setError('');
    setOwnError('');
    void Promise.all([
      getJson<StrategyPerformance>(`/api/strategy-performance?${range}`).then((body) => {
        if (!active) return;
        setData(body);
        if (!opened.current && !body.india?.rows.length && body.forex?.rows.length) setMarket('forex');
        opened.current = true;
      }).catch((e: unknown) => {
        if (!active) return;
        setData(null);
        setError(e instanceof Error ? e.message : 'Could not load strategy results.');
      }),
      getJson<{ byStrategy: AdviceStrategy[] }>(`/api/auto-trade/strategy-results?${range}`).then((body) => { if (active) setOwn(body.byStrategy ?? []); })
        .catch((e: unknown) => {
          if (!active) return;
          setOwn(null);
          setOwnError(e instanceof Error ? e.message : 'Request failed.');
        }),
    ]).then(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [from, to]);

  useEffect(() => {
    let active = true;
    getJson<Session[]>('/api/auto-trade')
      .then((list) => { if (active && Array.isArray(list)) setRunning(list.filter((row) => row.enabled).map((row) => row.strategyId ?? '')); }).catch(() => undefined);
    getJson<Array<{ id: string; name: string }>>('/api/strategies/catalog')
      .then((list) => { if (active && Array.isArray(list)) setNames(Object.fromEntries(list.map((row) => [row.id, row.name]))); }).catch(() => undefined);
    return () => { active = false; };
  }, []);

  const rows = useMemo(() => {
    if (!data && market !== 'gold') return [];
    const mine = new Map((market === 'gold' ? forexStrategyRows(names, own ?? [], running) : []).map((row) => [row.id, row]));
    const list: Row[] = market === 'india'
      ? (data?.india?.rows ?? []).map((r) => ({
        id: r.strategyId, key: `${r.strategyId}-${r.underlying}`, name: r.name, side: r.side, market: r.underlying, timeframe: `${r.timeframe}m`,
        trades: r.trades, winRate: r.winRate, profitFactor: r.profitFactor,
        net: `${signed(r.netPoints)} pts`, netValue: r.netPoints, extra: r.estimateInr === undefined ? '—' : rupees(r.estimateInr), extraValue: r.estimateInr,
        drawdown: `${num(r.maxDrawdownPoints)} pts`, drawdownValue: r.maxDrawdownPoints, cells: r.cells,
      }))
      : ((market === 'gold' ? data?.forexEngine?.rows : data?.forex?.rows) ?? []).map((row) => ({ ...resultAs(row, kind), real: row.realistic && usdAtMicroLot(row.symbol, row.realistic.netPips) })).map((r) => ({
        id: r.strategyId, real: r.real, mine: mine.get(r.strategyId), key: `${r.strategyId}-${r.symbol}`, name: r.name, side: r.side, market: r.symbol, timeframe: r.timeframe,
        trades: r.trades, winRate: r.winRate, profitFactor: r.profitFactor,
        net: `${signed(r.netPips)} pips`, netValue: r.netPips, extra: usdText(usdAtMicroLot(r.symbol, r.netPips)), extraValue: usdAtMicroLot(r.symbol, r.netPips), drawdown: `${num(r.maxDrawdownPips)} pips`, drawdownValue: r.maxDrawdownPips, cells: r.cells,
      }));
    // Own trades of a strategy that has no backtest row.
    const known = new Set(list.map((r) => r.id));
    for (const row of mine.values()) {
      if (known.has(row.id)) continue;
      list.push({
        id: row.id, mine: row, key: row.id, name: row.name, side: '', market: '—', timeframe: '', trades: 0, winRate: 0, profitFactor: null,
        net: '—', netValue: 0, extra: '—', drawdown: '—', drawdownValue: 0,
      });
    }
    const usual = list.filter((r) => filter === 'ALL' || r.market === filter).sort(market === 'india' ? byResult : byWinRate);
    if (!picked) return usual;
    return sortRows(usual, (r) => {
      if (picked.key === 'name') return r.name;
      if (picked.key === 'market') return r.market;
      if (picked.key === 'running') return Number(r.mine?.running ?? false);
      if (picked.key === 'ownTrades') return r.mine?.trades;
      if (picked.key === 'ownWinRate') return r.mine?.trades ? r.mine.winRate : undefined;
      if (picked.key === 'ownNet') return r.mine?.trades ? r.mine.net : undefined;
      if (!r.trades) return undefined;
      switch (picked.key) {
        case 'trades': return r.trades;
        case 'winRate': return r.winRate;
        case 'profitFactor': return r.profitFactor ?? Infinity;
        case 'net': return r.netValue;
        case 'extra': return r.extraValue;
        case 'real': return r.real;
        case 'drawdown': return r.drawdownValue;
      }
    }, picked.down);
  }, [data, market, filter, picked, own, running, names, kind]);

  const set = market === 'gold' ? data?.forexEngine : data?.[market];
  const markets = useMemo(() => (market === 'gold' ? ['XAUUSD'] : [...new Set(market === 'india'
    ? (data?.india?.rows ?? []).map((r) => r.underlying) : (data?.forex?.rows ?? []).map((r) => r.symbol))]), [data, market]);
  const hasRealistic = market !== 'india' && Boolean((market === 'gold' ? data?.forexEngine : data?.forex)?.rows.some((row) => row.realistic));
  const realColumn = hasRealistic && kind === 'original';
  const chart = view === 'chart';
  const traded = rows.filter((row) => row.trades > 0).sort((a, b) => b.netValue - a.netValue);
  const lines = all ? traded : traded.slice(0, LINES);
  const several = new Set(rows.map((row) => row.market)).size > 1;
  const detail = rows.find((row) => row.key === chosen);
  const pick = (key: string) => setChosen((now) => (now === key ? null : key));
  const more = chart ? traded.length > LINES : all || rows.length > TOP;
  const shown = all ? rows : rows.filter((row, i) => i < TOP || row.mine?.trades || row.mine?.running);
  const link = links[market];
  const stored = set && 'stored' in set ? set.stored : undefined;
  const waiting = Boolean(set && 'ready' in set && set.ready === false);
  const outside = Boolean(stored && !waiting && (to < stored.from || from > stored.to));
  const showOwn = market === 'gold';
  // The table keeps the largest height it had, so the page does not jump when another market or date has fewer rows.
  const tableBox = useRef<HTMLDivElement>(null);
  const [tall, setTall] = useState(0);
  useLayoutEffect(() => {
    if (tableBox.current && !all) setTall(Math.max(tall, tableBox.current.offsetHeight));
  }, [rows, all, tall, view]);
  const covers = stored ? `The backtest covers ${dayText(stored.from)} – ${dayText(stored.to)}.` : '';
  const when = !set ? ''
    : waiting ? `The dates start working after the next daily backtest. Until then the numbers are for ${dayText(set.from)} – ${dayText(set.to)}.`
      : outside ? `No backtest for these dates. ${covers}`
        : `${dayText(set.from)} – ${dayText(set.to)}${stored && from < stored.from ? `. ${covers}` : ''}`;

  return (
    <section className="section-panel spf">
      <div className="spf-head spf-head-stack">
        <div>
          <span className="spf-kicker"><BarChart3 size={13} /> Backtest · {preset === 'CUSTOM' ? `${dayText(from)} – ${dayText(to)}` : PRESETS.find((one) => one.id === preset)!.label}</span>
          <h2>Strategy results</h2>
          <p>Win rate, profit factor and drawdown of every strategy with its default settings, updated every day. Gold also shows your own closed auto trades.</p>
        </div>
        <div className="spf-tabs" role="tablist" aria-label="Market">
          {(['india', 'forex', 'gold'] as Market[]).map((id) => (
            <button
              key={id} type="button" role="tab" aria-selected={market === id}
              className={market === id ? 'spf-tab spf-tab-on' : 'spf-tab'}
              onClick={() => { setMarket(id); setFilter('ALL'); setPicked(null); setChosen(null); }}
            >
              {TAB[id]}
            </button>
          ))}
        </div>
      </div>

      <div>
        <div className="spf-filters spf-dates" role="group" aria-label="Dates">
          {PRESETS.map((one) => (
            <button
              key={one.id} type="button" aria-pressed={preset === one.id} className={preset === one.id ? 'spf-chip spf-chip-on' : 'spf-chip'}
              onClick={() => { if (one.id === 'CUSTOM') setCustom({ from, to }); setPreset(one.id); }}
            >
              {one.label}
            </button>
          ))}
          {preset === 'CUSTOM' ? (
            <span className="ip-dates">
              <CalendarDays size={14} />
              <input type="date" value={custom.from} min={stored?.from} max={custom.to} aria-label="From" onChange={(event) => { if (event.target.value && event.target.value <= custom.to) setCustom({ ...custom, from: event.target.value }); }} />
              <span>to</span>
              <input type="date" value={custom.to} min={custom.from} max={today} aria-label="To" onChange={(event) => { if (event.target.value >= custom.from) setCustom({ ...custom, to: event.target.value }); }} />
            </span>
          ) : null}
          <span className="spf-view" role="group" aria-label="View">
            {([['chart', 'Charts', ChartScatter], ['table', 'Table', Table2]] as const).map(([id, label, Icon]) => (
              <button key={id} type="button" aria-pressed={view === id} className={view === id ? 'spf-chip spf-chip-on' : 'spf-chip'} onClick={() => { setTall(0); setAll(false); setView(id); }}>
                <Icon size={13} aria-hidden /> {label}
              </button>
            ))}
          </span>
          {hasRealistic ? (
            <span className="spf-view" role="group" aria-label="Result">
              {([['original', 'Original backtest'], ['realistic', 'Realistic result']] as const).map(([id, label]) => (
                <button key={id} type="button" aria-pressed={kind === id} className={kind === id ? 'spf-chip spf-chip-on' : 'spf-chip'} onClick={() => setKind(id)}>{label}</button>
              ))}
            </span>
          ) : null}
          <LoaderCircle size={14} className="spin" aria-hidden style={{ visibility: loading ? 'visible' : 'hidden' }} />
        </div>
        <p className="spf-when" role="status">{when || (loading ? 'Loading…' : '')}</p>
        {hasRealistic ? (
          <p className="spf-when">
            {kind === 'realistic'
              ? 'Realistic: the same entries, but each trade is followed on smaller candles and pays the spread. This is closer to what auto trade can earn.'
              : 'The original backtest can show too much profit on strategies with a trailing SL. Compare it with the realistic result.'}
          </p>
        ) : null}
      </div>
      {showOwn && ownError ? <p className="form-error">Your own trades: {ownError}</p> : null}
      {error ? <p className="form-error">{error}</p> : null}
      {data && !set?.rows.length ? (
        <p className="ia-empty">
          {market === 'india'
            ? 'The first India backtest is still running. Results appear here when it is done.'
            : market === 'gold'
              ? 'Gold strategy results appear after the daily backtest has run on the MT5 account.'
              : 'Forex results appear after the daily backtest has run.'}
        </p>
      ) : null}

      {rows.length ? (
        <>
          {markets.length ? <div className="spf-filters">
            {(markets.length > 1 ? ['ALL', ...markets] : markets).map((m) => (
              <button key={m} type="button" className={filter === m || markets.length === 1 ? 'spf-chip spf-chip-on' : 'spf-chip'} onClick={() => setFilter(markets.length > 1 ? m : 'ALL')}>
                {m === 'ALL' ? 'All' : m}
              </button>
            ))}
          </div> : null}
          {chart ? (
            <div ref={tableBox} className={loading ? 'spf-charts spf-charts-wait' : 'spf-charts'} style={{ minHeight: all ? undefined : tall }}>
              <StrategyMap rows={rows} selected={chosen} onSelect={pick} several={several} />
              <div className="smap-detail" role="status">
                {detail ? (
                  <>
                    <strong>{detail.name}<small> {detail.market} · {detail.timeframe}</small></strong>
                    <dl>
                      <div><dt>Net</dt><dd>{detail.net}</dd></div>
                      <div><dt>{market === 'india' ? 'Est. ₹ (2 lots)' : 'P&L $ (0.01 lot)'}</dt><dd>{detail.extra}</dd></div>
                      {realColumn ? <div><dt>Realistic $ (0.01 lot)</dt><dd>{usdText(detail.real)}</dd></div> : null}
                      <div><dt>Win rate</dt><dd>{detail.trades ? `${detail.winRate.toFixed(1)}%` : '—'}</dd></div>
                      <div><dt>Profit factor</dt><dd>{factorText(detail)}</dd></div>
                      <div><dt>Trades</dt><dd>{detail.trades}</dd></div>
                      <div><dt>Max drawdown</dt><dd>{detail.drawdown}</dd></div>
                      {showOwn ? <div><dt>Your trades</dt><dd>{!own ? '—' : detail.mine?.trades ? `${detail.mine.trades} · ${detail.mine.winRate}% · ${signed(detail.mine.net)} pips` : 'None'}</dd></div> : null}
                    </dl>
                  </>
                ) : <span className="ia-muted">Click a circle or a strategy name to see all its numbers here.</span>}
              </div>
              {set && traded.some((row) => row.cells) ? <>
                <StrategyRace
                  key={market} rows={traded} range={set} cell={('cell' in set && set.cell) || 'WEEK'} unit={market === 'india' ? 'pts' : 'pips'} several={several}
                  note={market === 'india' && several ? 'One index point is not the same size on every index.' : undefined}
                />
                <StrategyHeatmap
                  rows={lines} range={set} cell={('cell' in set && set.cell) || 'WEEK'} unit={market === 'india' ? 'pts' : 'pips'}
                  selected={chosen} onSelect={pick} several={several}
                />
              </> : null}
              {showOwn ? (
                <BacktestVersus
                  failed={Boolean(ownError)}
                  rows={own ? rows.flatMap((row) => (row.trades && row.mine?.trades ? [{ key: row.key, name: row.name, backtest: row, mine: row.mine }] : [])) : []}
                />
              ) : null}
            </div>
          ) : <div className="open-positions-table-wrap" ref={tableBox} style={{ minHeight: all ? undefined : tall }}>
            <table className="open-positions-table spf-table">
              <thead>
                <tr>
                  <SortTh id="name" label="Strategy" text sort={sort} onSort={setPicked} />
                  <SortTh id="market" label={market === 'india' ? 'Index' : 'Symbol'} text sort={sort} onSort={setPicked} />
                  <SortTh id="trades" label="Trades" sort={sort} onSort={setPicked} />
                  <SortTh id="winRate" label="Win rate" sort={sort} onSort={setPicked} />
                  <SortTh id="profitFactor" label="Profit factor" sort={sort} onSort={setPicked} />
                  <SortTh id="net" label="Net" sort={sort} onSort={setPicked} />
                  <SortTh id="extra" label={market === 'india' ? 'Est. ₹ (2 lots)' : 'P&L $ (0.01 lot)'} sort={sort} onSort={setPicked} />
                  {realColumn ? <SortTh id="real" label="Realistic $" sort={sort} onSort={setPicked} /> : null}
                  <SortTh id="drawdown" label="Max drawdown" sort={sort} onSort={setPicked} />
                  {showOwn ? <>
                    <SortTh id="running" label="Auto trade" sort={sort} onSort={setPicked} />
                    <SortTh id="ownTrades" label="Your trades" sort={sort} onSort={setPicked} />
                    <SortTh id="ownWinRate" label="Your win rate" sort={sort} onSort={setPicked} />
                    <SortTh id="ownNet" label="Your net" sort={sort} onSort={setPicked} />
                  </> : null}
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => (
                  <tr key={r.key}>
                    <td>
                      <strong>{r.name}</strong>{' '}
                      {r.side ? <span className={`ia-side ${r.side === 'BUY' ? 'ia-side-ce' : r.side === 'SELL' ? 'ia-side-pe' : 'ia-side-both'}`}>
                        {market === 'india' ? (r.side === 'BUY' ? 'CE' : r.side === 'SELL' ? 'PE' : 'CE / PE') : r.side === 'BOTH' ? 'BUY / SELL' : r.side}
                      </span> : null}
                      <span className="ia-muted"> {r.timeframe}</span>
                    </td>
                    <td>{market === 'india' ? <span className={`ia-ix ia-ix-${r.market}`}>{r.market}</span> : r.market}</td>
                    <td>{r.trades}</td>
                    <td>
                      {r.trades ? <><span className="spf-bar"><i style={{ width: `${Math.min(100, r.winRate)}%` }} /></span>
                      {r.winRate.toFixed(1)}%</> : '—'}
                    </td>
                    <td>{!r.trades ? '—' : r.profitFactor === null ? '∞' : r.profitFactor.toFixed(2)}</td>
                    <td style={{ color: r.netValue > 0 ? 'var(--mint)' : r.netValue < 0 ? 'var(--red)' : undefined }}>{r.net}</td>
                    <td style={market === 'india' || r.extra === '—' ? undefined : { color: r.netValue > 0 ? 'var(--mint)' : r.netValue < 0 ? 'var(--red)' : undefined }}>{r.extra}</td>
                    {realColumn ? <td style={{ color: (r.real ?? 0) > 0 ? 'var(--mint)' : (r.real ?? 0) < 0 ? 'var(--red)' : undefined }}>{usdText(r.real)}</td> : null}
                    <td>{r.drawdown}</td>
                    {showOwn ? <>
                      <td><span className={`rdb-state${r.mine?.running ? ' rdb-state-up' : ''}`}>{r.mine?.running ? 'On' : 'Off'}</span></td>
                      <td>{own ? r.mine?.trades ?? 0 : '—'}</td>
                      <td>{own && r.mine?.trades ? `${r.mine.winRate}% · ${r.mine.wins}/${r.mine.trades}` : '—'}</td>
                      <td style={own && r.mine?.trades ? { color: r.mine.net > 0 ? 'var(--mint)' : r.mine.net < 0 ? 'var(--red)' : undefined } : undefined}>
                        {own && r.mine?.trades ? `${signed(r.mine.net)} pips` : '—'}
                      </td>
                    </> : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>}
          <div className="spf-foot">
            <span className="ia-muted">
              {market === 'india' ? '₹ estimated from India VIX, after charges' : market === 'gold' ? 'XAUUSD, MT5 candles, each strategy on its own timeframe and default exit' : 'Hourly candles from MT5'}
              {market === 'india' ? '' : ` · $ for a fixed 0.01 lot, ${kind === 'realistic' && hasRealistic ? 'after' : 'before'} spread`}
              {showOwn ? ' · Your trades: all symbols, demo and real accounts together. Live results are usually lower than the backtest' : ''}
              {data ? ` · ${data.note}` : ''}
            </span>
            <span className="spf-actions">
              {more ? (
                <button type="button" className="ia-btn ia-btn-sm" onClick={() => { setTall(0); setAll(!all); }}>
                  {all ? 'Show less' : `Show all ${chart ? traded.length : rows.length}`}
                </button>
              ) : null}
              <Link className="ia-btn ia-btn-primary ia-btn-sm" href={link.href}>
                {link.locked ? <><Lock size={12} /> Upgrade to use</> : market === 'india' ? 'Set up India alerts' : market === 'gold' ? 'Open strategies' : 'Open candlestick strategies'}
              </Link>
            </span>
          </div>
        </>
      ) : null}
    </section>
  );
}

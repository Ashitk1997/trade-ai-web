'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { BarChart3, LoaderCircle, Lock } from 'lucide-react';
import { byResult, dayText, type StrategyPerformance } from '@/lib/strategy-performance';

type Market = 'india' | 'forex' | 'gold';
const TAB: Record<Market, string> = { india: 'India · index options', forex: 'Forex · candlestick', gold: 'Gold · strategies' };
const TOP = 8;

const num = (value: number, digits = 1) => value.toLocaleString('en-IN', { maximumFractionDigits: digits });
const signed = (value: number, digits = 1) => `${value >= 0 ? '+' : '−'}${num(Math.abs(value), digits)}`;
const rupees = (value: number) => `${value >= 0 ? '+' : '−'}₹${Math.abs(Math.round(value)).toLocaleString('en-IN')}`;

/**
 * Dashboard: what every India, forex candlestick and gold strategy did in a backtest, best first.
 * `links` open the strategy pages, or Billing when the plan does not include them.
 */
export function StrategyPerformancePanel({ links }: { links: Record<Market, { href: string; locked: boolean }> }) {
  const [data, setData] = useState<StrategyPerformance | null>(null);
  const [error, setError] = useState('');
  const [market, setMarket] = useState<Market>('india');
  const [filter, setFilter] = useState('ALL');
  const [all, setAll] = useState(false);

  useEffect(() => {
    fetch('/api/strategy-performance', { cache: 'no-store' })
      .then(async (response) => {
        if (!response.ok) throw new Error(`Request failed (${response.status}).`);
        const body = (await response.json()) as StrategyPerformance;
        setData(body);
        if (!body.india?.rows.length && body.forex?.rows.length) setMarket('forex');
      })
      .catch((e: unknown) => setError(e instanceof Error ? e.message : 'Could not load strategy results.'));
  }, []);

  const rows = useMemo(() => {
    if (!data) return [];
    const list = market === 'india'
      ? (data.india?.rows ?? []).map((r) => ({
        key: `${r.strategyId}-${r.underlying}`, name: r.name, side: r.side, market: r.underlying, timeframe: `${r.timeframe}m`,
        trades: r.trades, winRate: r.winRate, profitFactor: r.profitFactor,
        net: `${signed(r.netPoints)} pts`, netValue: r.netPoints, extra: r.estimateInr === undefined ? '—' : rupees(r.estimateInr),
        drawdown: `${num(r.maxDrawdownPoints)} pts`,
      }))
      : ((market === 'gold' ? data.forexEngine?.rows : data.forex?.rows) ?? []).map((r) => ({
        key: `${r.strategyId}-${r.symbol}`, name: r.name, side: r.side, market: r.symbol, timeframe: r.timeframe,
        trades: r.trades, winRate: r.winRate, profitFactor: r.profitFactor,
        net: `${signed(r.netPips)} pips`, netValue: r.netPips, extra: '', drawdown: `${num(r.maxDrawdownPips)} pips`,
      }));
    return list.filter((r) => filter === 'ALL' || r.market === filter).sort(byResult);
  }, [data, market, filter]);

  const set = market === 'gold' ? data?.forexEngine : data?.[market];
  const markets = useMemo(() => (market === 'gold' ? [] : [...new Set(market === 'india'
    ? (data?.india?.rows ?? []).map((r) => r.underlying) : (data?.forex?.rows ?? []).map((r) => r.symbol))]), [data, market]);
  const shown = all ? rows : rows.slice(0, TOP);
  const link = links[market];

  return (
    <section className="section-panel spf">
      <div className="spf-head">
        <div>
          <span className="spf-kicker"><BarChart3 size={13} /> Backtest · {market === 'gold' ? 'last 3 months' : 'last 1 year'}</span>
          <h2>Strategy results</h2>
          <p>Win rate, profit factor and drawdown of every strategy with its default settings, updated every day.</p>
        </div>
        <div className="spf-tabs" role="tablist" aria-label="Market">
          {(['india', 'forex', 'gold'] as Market[]).map((id) => (
            <button
              key={id} type="button" role="tab" aria-selected={market === id}
              className={market === id ? 'spf-tab spf-tab-on' : 'spf-tab'}
              onClick={() => { setMarket(id); setFilter('ALL'); setAll(false); }}
            >
              {TAB[id]}
            </button>
          ))}
        </div>
      </div>

      {error ? <p className="form-error">{error}</p> : null}
      {!data && !error ? <p className="secure-note"><LoaderCircle size={14} className="spin" /> Loading strategy results…</p> : null}
      {data && !set?.rows.length ? (
        <p className="ia-empty">
          {market === 'india'
            ? 'The first India backtest is still running. Results appear here when it is done.'
            : market === 'gold'
              ? 'Gold strategy results appear after the daily backtest has run on the MT5 account.'
              : 'Forex results appear after the daily backtest has run.'}
        </p>
      ) : null}

      {set?.rows.length ? (
        <>
          {markets.length > 1 ? <div className="spf-filters">
            {['ALL', ...markets].map((m) => (
              <button key={m} type="button" className={filter === m ? 'spf-chip spf-chip-on' : 'spf-chip'} onClick={() => setFilter(m)}>
                {m === 'ALL' ? 'All' : m}
              </button>
            ))}
          </div> : null}
          <div className="open-positions-table-wrap">
            <table className="open-positions-table spf-table">
              <thead>
                <tr>
                  <th>Strategy</th><th>{market === 'india' ? 'Index' : 'Symbol'}</th><th>Trades</th><th>Win rate</th>
                  <th>Profit factor</th><th>Net</th>{market === 'india' ? <th>Est. ₹ (2 lots)</th> : null}<th>Max drawdown</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => (
                  <tr key={r.key}>
                    <td>
                      <strong>{r.name}</strong>{' '}
                      <span className={`ia-side ${r.side === 'BUY' ? 'ia-side-ce' : r.side === 'SELL' ? 'ia-side-pe' : 'ia-side-both'}`}>
                        {market === 'india' ? (r.side === 'BUY' ? 'CE' : r.side === 'SELL' ? 'PE' : 'CE / PE') : r.side === 'BOTH' ? 'BUY / SELL' : r.side}
                      </span>
                      <span className="ia-muted"> {r.timeframe}</span>
                    </td>
                    <td>{market === 'india' ? <span className={`ia-ix ia-ix-${r.market}`}>{r.market}</span> : r.market}</td>
                    <td>{r.trades}</td>
                    <td>
                      <span className="spf-bar"><i style={{ width: `${Math.min(100, r.winRate)}%` }} /></span>
                      {r.winRate.toFixed(1)}%
                    </td>
                    <td>{!r.trades ? '—' : r.profitFactor === null ? '∞' : r.profitFactor.toFixed(2)}</td>
                    <td style={{ color: r.netValue > 0 ? 'var(--mint)' : r.netValue < 0 ? 'var(--red)' : undefined }}>{r.net}</td>
                    {market === 'india' ? <td>{r.extra}</td> : null}
                    <td>{r.drawdown}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="spf-foot">
            <span className="ia-muted">
              {dayText(set.from)} – {dayText(set.to)}
              {market === 'india' ? ' · ₹ estimated from India VIX, after charges' : market === 'gold' ? ' · XAUUSD, MT5 candles, each strategy on its own timeframe and default exit' : ' · hourly candles from MT5'}
              {' · '}{data!.note}
            </span>
            <span className="spf-actions">
              {rows.length > TOP ? (
                <button type="button" className="ia-btn ia-btn-sm" onClick={() => setAll(!all)}>
                  {all ? `Show best ${TOP}` : `Show all ${rows.length}`}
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

'use client';

import Link from 'next/link';
import { FormEvent, useState } from 'react';
import {
  CircleAlert,
  ExternalLink,
  FlaskConical,
  LoaderCircle,
  Save,
  Shield,
  Sparkles,
  Target,
  TrendingUp,
  Zap,
} from 'lucide-react';
import { timeframeLabel, useStrategyChart, type StrategyId } from '@/hooks/use-strategy-chart';
import {
  STRATEGY_RISK_KEYS,
  STRATEGY_RISK_LABELS,
  TRAIL_AFTER_OPTIONS,
  autoProfileName,
  formatStrategyParamLabel,
  strategyLogicParamKeys,
} from '@/lib/strategy-form-fields';
import { brokerAccountLabel } from '@/lib/broker-account-label';
import { TRADING_TIMEFRAME_OPTIONS } from '@/lib/trading-timeframes';
import { writeStrategySetup } from '@/lib/strategy-config-store';
import {
  chartMinutesToCandlestickTf,
  isCandlestickCatalogEntry,
} from '@/lib/candlestick-strategies';
import { SymbolInput } from './symbol-input';

type BacktestResult = {
  totalTrades: number;
  wins: number;
  losses: number;
  winRate: number;
  netPoints: number;
  barsUsed: number;
  trades: Array<{ side: string; points: number; entryPrice: number; exitPrice: number }>;
};
type ForwardTestResult = {
  signal: string;
  ask?: number;
  bid?: number;
  note?: string;
  entryPrice?: number;
  stopLoss?: number;
  takeProfit?: number;
};

function errorMessage(message: string | string[] | undefined, fallback: string) {
  return Array.isArray(message) ? message.join(' ') : message ?? fallback;
}

/** `strategyId`: the strategy of its Forex Strategies page; without it, a dropdown. */
export function StrategyLab({ strategyId }: { strategyId?: string } = {}) {
  const [volume, setVolume] = useState('0.01');
  const [backtest, setBacktest] = useState<BacktestResult | null>(null);
  const [forward, setForward] = useState<ForwardTestResult | null>(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  const chart = useStrategyChart(undefined, { loadChart: false, strategyId });

  async function saveProfile(event: FormEvent) {
    event.preventDefault();
    setBusy('save');
    setError('');
    try {
      const numericParams: Record<string, number> = {};
      for (const [key, value] of Object.entries(chart.params)) numericParams[key] = Number(value);
      const response = await fetch('/api/strategies/profiles', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: autoProfileName(chart.strategyLabel, chart.symbol, timeframeLabel(chart.timeframe)),
          strategyId: chart.strategyId,
          symbol: chart.symbol.trim(),
          volume: Number(volume),
          timeframe: Number(chart.timeframe),
          accountId: chart.activeAccountId,
          params: numericParams,
        }),
      });
      const payload = await response.json();
      if (!response.ok) {
        setError(errorMessage(payload.message, 'Could not save strategy profile.'));
        return;
      }
      writeStrategySetup({
        strategyId: chart.strategyId,
        symbol: chart.symbol.trim(),
        timeframe: chart.timeframe,
        accountId: chart.activeAccountId,
        paramsForStrategy: { id: chart.strategyId, params: chart.params },
      }, { broadcast: true });
    } catch {
      setError('Could not reach the strategy API.');
    } finally {
      setBusy('');
    }
  }

  async function runBacktest() {
    setBusy('backtest');
    setError('');
    setBacktest(null);
    try {
      const picked = chart.catalog.find((row) => row.id === chart.strategyId);
      if (isCandlestickCatalogEntry(picked)) {
        if (!chart.activeAccountId) {
          setError('Connect and select a broker account for candlestick backtest.');
          return;
        }
        const response = await fetch(`/api/candlestick-strategies/${chart.strategyId}/backtest`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            accountId: chart.activeAccountId,
            symbol: chart.symbol.trim(),
            timeframe: chartMinutesToCandlestickTf(Number(chart.timeframe)),
          }),
        });
        const payload = await response.json();
        if (!response.ok) {
          setError(errorMessage(payload.message, 'Candlestick backtest failed.'));
          return;
        }
        const r = payload.report as { totalTrades: number; wins: number; losses: number; winRate: number; netProfit: number };
        setBacktest({
          totalTrades: r.totalTrades,
          wins: r.wins,
          losses: r.losses,
          winRate: r.winRate * 100,
          netPoints: r.netProfit,
          barsUsed: 0,
          trades: [],
        });
        return;
      }
      const response = await fetch('/api/strategies/backtest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(chart.buildPayload()),
      });
      const payload = await response.json();
      if (!response.ok) {
        setError(errorMessage(payload.message, 'Backtest failed.'));
        return;
      }
      setBacktest(payload as BacktestResult);
    } catch {
      setError('Backtest request timed out or failed.');
    } finally {
      setBusy('');
    }
  }

  async function runForwardTest() {
    setBusy('forward');
    setError('');
    setForward(null);
    try {
      const response = await fetch('/api/strategies/forward-test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(chart.buildPayload()),
      });
      const payload = await response.json();
      if (!response.ok) {
        setError(errorMessage(payload.message, 'Forward test failed.'));
        return;
      }
      setForward(payload as ForwardTestResult);
    } catch {
      setError('Forward test failed.');
    } finally {
      setBusy('');
    }
  }

  return (
    <div className="strategy-lab-layout">
      <div className="strategy-workspace strategy-workspace-solo">
        <section className="section-panel strategy-config-panel">
          <div className="panel-heading strategy-panel-head">
            <div>
              <span className="eyebrow">CONFIGURATION</span>
              <h2>Strategy setup</h2>
            </div>
            <Link className="secure-note strategy-chart-link" href="/forex/chart"><Sparkles size={14} /> Open full chart</Link>
          </div>

          <form className="strategy-form" onSubmit={saveProfile}>
            <div className="lab-section">
              <h3 className="lab-section-title"><Zap size={14} /> Account &amp; instrument</h3>
              <div className="broker-form-grid strategy-form-grid">
                <label>
                  Strategy
                  {strategyId ? (
                    <input value={chart.catalog.find((row) => row.id === chart.strategyId)?.name ?? chart.strategyId} readOnly aria-readonly />
                  ) : (
                    <select value={chart.strategyId} onChange={(e) => chart.setStrategyId(e.target.value as StrategyId)}>
                      {chart.catalog.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                    </select>
                  )}
                </label>
                {isCandlestickCatalogEntry(chart.catalog.find((row) => row.id === chart.strategyId)) ? (
                  <p className="lab-strategy-desc">
                    Candlestick engine — pattern alerts (not MT5 orders).{' '}
                    <Link href={`/forex/strategies/${chart.strategyId}`}>Configure &amp; signals</Link>
                  </p>
                ) : null}
                <label>
                  Timeframe
                  <select value={chart.timeframe} onChange={(e) => chart.setTimeframe(e.target.value)}>
                    {TRADING_TIMEFRAME_OPTIONS.map((item) => (
                      <option key={item.value} value={item.value}>{item.label}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Broker account
                  <select value={chart.activeAccountId} onChange={(e) => chart.setAccountId(e.target.value)} disabled={chart.connected.length === 0}>
                    {chart.connected.map((account) => (
                      <option key={account.id} value={account.id}>{brokerAccountLabel(account)}</option>
                    ))}
                  </select>
                </label>
                <label>Symbol<SymbolInput value={chart.symbol} onValueChange={chart.setSymbol} required /></label>
                <label>Volume (lots)<input value={volume} onChange={(e) => setVolume(e.target.value)} required inputMode="decimal" /></label>
              </div>
            </div>

            <div className="lab-section">
              <h3 className="lab-section-title"><Shield size={14} /> Risk &amp; exits</h3>
              <p className="lab-strategy-desc">
                Same fields for every strategy. Liquidity sweep still uses the sweep wick for stop when it is wider than your SL points.
                Auto trade uses <strong>trailSlAfterTarget</strong> for when the stop trails behind price.
              </p>
              <div className="broker-form-grid strategy-form-grid">
                {STRATEGY_RISK_KEYS.map((key) => (
                  <label key={key}>
                    {STRATEGY_RISK_LABELS[key] ?? formatStrategyParamLabel(key)}
                    <input
                      value={chart.params[key] ?? ''}
                      onChange={(e) => chart.setParams((current) => ({ ...current, [key]: e.target.value }))}
                      inputMode="decimal"
                      required
                    />
                  </label>
                ))}
                <label>
                  Trail SL after target
                  <select
                    value={chart.params.trailSlAfterTarget ?? '2'}
                    onChange={(e) => chart.setParams((current) => ({ ...current, trailSlAfterTarget: e.target.value }))}
                  >
                    {TRAIL_AFTER_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>{opt.label}</option>
                    ))}
                  </select>
                </label>
              </div>
            </div>

            <div className="lab-section">
              <h3 className="lab-section-title"><Target size={14} /> Strategy parameters</h3>
              {chart.selected && <p className="lab-strategy-desc">{chart.selected.description}</p>}
              <div className="broker-form-grid strategy-form-grid">
                {strategyLogicParamKeys(Object.keys(chart.params)).map((key) => (
                  <label key={key}>
                    {formatStrategyParamLabel(key)}
                    <input
                      value={chart.params[key]}
                      onChange={(e) => chart.setParams((current) => ({ ...current, [key]: e.target.value }))}
                      inputMode="decimal"
                      required
                    />
                  </label>
                ))}
              </div>
            </div>

            <p className="lab-hint">
              Changes sync to the chart automatically (chart → <strong>My setup</strong>).{' '}
              <Link href="/forex/chart">Open chart</Link> · <Link href="/forex/auto-trade">Auto trade</Link>.
            </p>

            {error && (
              <p className="broker-alert" role="alert"><CircleAlert size={15} />{error}</p>
            )}

            <div className="strategy-action-row lab-actions">
              <button type="submit" className="submit-button broker-submit" disabled={!!busy || !chart.activeAccountId}>
                {busy === 'save' ? <LoaderCircle size={15} className="spin" /> : <Save size={15} />} Save profile
              </button>
              <button type="button" className="lab-secondary-btn" disabled={!!busy || !chart.activeAccountId} onClick={() => void runForwardTest()}>
                {busy === 'forward' ? <LoaderCircle size={14} className="spin" /> : <FlaskConical size={14} />} Forward
              </button>
              <button type="button" className="lab-secondary-btn" disabled={!!busy || !chart.activeAccountId} onClick={() => void runBacktest()}>
                {busy === 'backtest' ? <LoaderCircle size={14} className="spin" /> : <TrendingUp size={14} />} Backtest
              </button>
            </div>
          </form>
        </section>

        <aside className="strategy-side-stack">
          <section className="section-panel strategy-results-panel">
            <div className="panel-heading strategy-panel-head">
              <div>
                <span className="eyebrow">INSIGHTS</span>
                <h2>Signals &amp; backtest</h2>
              </div>
            </div>

            {backtest && (
              <div className="strategy-stat-grid">
                <div className="strategy-stat">
                  <span>Trades</span>
                  <strong>{backtest.totalTrades}</strong>
                </div>
                <div className="strategy-stat">
                  <span>Win rate</span>
                  <strong>{backtest.winRate.toFixed(0)}%</strong>
                </div>
                <div className="strategy-stat">
                  <span>Net pts</span>
                  <strong className={backtest.netPoints >= 0 ? 'pos' : 'neg'}>{backtest.netPoints.toFixed(2)}</strong>
                </div>
                <div className="strategy-stat">
                  <span>Bars</span>
                  <strong>{backtest.barsUsed}</strong>
                </div>
              </div>
            )}

            {forward && (
              <p className="trade-success strategy-forward-banner">
                Live signal: <b>{forward.signal}</b>
                {forward.ask !== undefined && <> · Ask {forward.ask}</>}
                {forward.entryPrice !== undefined && <> · Entry {forward.entryPrice}</>}
                {forward.stopLoss !== undefined && <> · SL {forward.stopLoss}</>}
                {forward.takeProfit !== undefined && <> · TP {forward.takeProfit}</>}
                {forward.note && <> · {forward.note}</>}
              </p>
            )}

            {!forward && !backtest && (
              <div className="strategy-results-empty">
                <TrendingUp size={22} />
                <strong>No test run yet</strong>
                <p>Run Forward or Backtest here, or use the dedicated Backtest page for full reports.</p>
              </div>
            )}

            {backtest && backtest.trades.length > 0 && (
              <ul className="strategy-trade-list">
                {backtest.trades.map((trade, index) => (
                  <li key={index}>
                    {trade.side} {trade.entryPrice} → {trade.exitPrice}
                    <span className={trade.points >= 0 ? 'pos' : 'neg'}>{trade.points.toFixed(2)} pts</span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="section-panel auto-trade-info-panel">
            <div className="panel-heading strategy-panel-head">
              <div><span className="eyebrow">LIVE TRADING</span><h2>Forex Auto Trade</h2></div>
            </div>
            <p className="lab-hint">Start/stop execution on a dedicated screen — use Chart for live candles and this page for profiles and tests.</p>
            <Link className="submit-button broker-submit auto-trade-nav-btn" href="/forex/auto-trade">
              <ExternalLink size={15} /> Open auto trade
            </Link>
          </section>
        </aside>
      </div>
    </div>
  );
}

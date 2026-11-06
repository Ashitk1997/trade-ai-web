'use client';

import Link from 'next/link';
import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CircleAlert,
  ExternalLink,
  FlaskConical,
  LineChart,
  LoaderCircle,
  Radio,
  Save,
  Sparkles,
  Target,
  TrendingUp,
  Zap,
} from 'lucide-react';
import { TradingChart, type ChartPayload, type LiveTick, type TradingChartHandle } from './trading-chart';

type StrategyId = 'AI_MOMENTUM' | 'EMA_CROSS' | 'RSI_REVERSION';
type BrokerAccount = { id: string; platform: 'MT4' | 'MT5'; brokerName: string; accountLogin: string; connectionStatus: string };
type StrategyDefinition = { id: StrategyId; name: string; description: string; defaults: Record<string, number> };
type BacktestResult = {
  totalTrades: number;
  wins: number;
  losses: number;
  winRate: number;
  netPoints: number;
  barsUsed: number;
  trades: Array<{ side: string; points: number; entryPrice: number; exitPrice: number }>;
};
type ForwardTestResult = { signal: string; ask?: number; bid?: number; note?: string };

const LIVE_REFRESH_MS = 30_000;
const LIVE_REFRESH_WITH_TICKS_MS = 60_000;

function errorMessage(message: string | string[] | undefined, fallback: string) {
  return Array.isArray(message) ? message.join(' ') : message ?? fallback;
}

function timeframeLabel(value: string) {
  if (value === '16385') return 'H1';
  if (value === '15') return 'M15';
  if (value === '5') return 'M5';
  return `TF ${value}`;
}

export function StrategyLab() {
  const [catalog, setCatalog] = useState<StrategyDefinition[]>([]);
  const [accounts, setAccounts] = useState<BrokerAccount[]>([]);
  const [strategyId, setStrategyId] = useState<StrategyId>('AI_MOMENTUM');
  const [profileName, setProfileName] = useState('Gold demo strategy');
  const [accountId, setAccountId] = useState('');
  const [symbol, setSymbol] = useState('XAUUSD');
  const [volume, setVolume] = useState('0.01');
  const [timeframe, setTimeframe] = useState('5');
  const [params, setParams] = useState<Record<string, string>>({ movePercent: '0.05' });
  const [backtest, setBacktest] = useState<BacktestResult | null>(null);
  const [forward, setForward] = useState<ForwardTestResult | null>(null);
  const [chartData, setChartData] = useState<ChartPayload | null>(null);
  const [chartSessionActive, setChartSessionActive] = useState(false);
  const [liveChart, setLiveChart] = useState(true);
  const [lastChartUpdate, setLastChartUpdate] = useState<number | null>(null);
  const [busy, setBusy] = useState('');
  const [chartRefreshing, setChartRefreshing] = useState(false);
  const [liveTick, setLiveTick] = useState<LiveTick | null>(null);
  const [tickStreamConnected, setTickStreamConnected] = useState(false);
  const [error, setError] = useState('');
  const chartRef = useRef<TradingChartHandle>(null);
  const pendingUiTickRef = useRef<LiveTick | null>(null);
  const uiTickFlushRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [chartViewLocked, setChartViewLocked] = useState(false);

  const connected = useMemo(
    () => accounts.filter((account) => account.platform === 'MT5' && account.connectionStatus === 'CONNECTED'),
    [accounts],
  );
  const activeAccountId = accountId || connected[0]?.id || '';
  const activeAccount = connected.find((a) => a.id === activeAccountId);
  const selected = catalog.find((item) => item.id === strategyId);
  const strategyLabel = selected?.name ?? strategyId.replaceAll('_', ' ');

  const chartConfigKey = useMemo(
    () => JSON.stringify({ strategyId, symbol: symbol.trim(), timeframe, params, activeAccountId }),
    [strategyId, symbol, timeframe, params, activeAccountId],
  );

  useEffect(() => {
    setChartViewLocked(false);
  }, [chartConfigKey]);

  const buildPayload = useCallback(() => {
    const numericParams: Record<string, number> = {};
    for (const [key, value] of Object.entries(params)) numericParams[key] = Number(value);
    return {
      accountId: activeAccountId,
      strategyId,
      symbol: symbol.trim(),
      timeframe: Number(timeframe),
      maxBars: 450,
      params: numericParams,
    };
  }, [activeAccountId, strategyId, symbol, timeframe, params]);

  const loadChart = useCallback(async (options?: { silent?: boolean }) => {
    if (!activeAccountId) return;
    if (options?.silent) setChartRefreshing(true);
    else setBusy('chart');
    if (!options?.silent) setError('');
    try {
      const response = await fetch('/api/strategies/chart-data', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(buildPayload()),
      });
      const payload = await response.json();
      if (!response.ok) {
        if (!options?.silent) setError(errorMessage(payload.message, 'Chart data could not be loaded.'));
        return;
      }
      setChartData(payload as ChartPayload);
      setChartSessionActive(true);
      setLastChartUpdate(Date.now());
      setBacktest({
        totalTrades: payload.pnl.totalTrades,
        wins: payload.pnl.wins,
        losses: payload.pnl.losses,
        winRate: payload.pnl.winRate,
        netPoints: payload.pnl.netPoints,
        barsUsed: payload.bars?.length ?? 0,
        trades: [],
      });
    } catch {
      if (!options?.silent) setError('Chart request timed out or failed.');
    } finally {
      if (options?.silent) setChartRefreshing(false);
      else setBusy('');
    }
  }, [activeAccountId, buildPayload]);

  useEffect(() => {
    void Promise.all([
      fetch('/api/strategies/catalog').then((r) => r.json()),
      fetch('/api/brokers/accounts', { cache: 'no-store' }).then((r) => r.json()),
    ]).then(([catalogRows, accountRows]) => {
      if (Array.isArray(catalogRows)) setCatalog(catalogRows);
      if (Array.isArray(accountRows)) setAccounts(accountRows);
    }).catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!selected) return;
    const next: Record<string, string> = {};
    for (const [key, value] of Object.entries(selected.defaults)) next[key] = String(value);
    setParams(next);
  }, [strategyId, selected]);

  useEffect(() => {
    if (!activeAccountId) return;
    void loadChart();
  }, [activeAccountId]);

  useEffect(() => {
    if (!chartSessionActive || !activeAccountId || chartViewLocked) return;
    const timer = window.setTimeout(() => { void loadChart({ silent: true }); }, 350);
    return () => window.clearTimeout(timer);
  }, [chartConfigKey, chartSessionActive, activeAccountId, loadChart, chartViewLocked]);

  useEffect(() => {
    if (!liveChart || !chartSessionActive || !activeAccountId || chartViewLocked) return;
    const intervalMs = tickStreamConnected ? LIVE_REFRESH_WITH_TICKS_MS : LIVE_REFRESH_MS;
    const timer = window.setInterval(() => { void loadChart({ silent: true }); }, intervalMs);
    return () => window.clearInterval(timer);
  }, [liveChart, chartSessionActive, activeAccountId, chartConfigKey, loadChart, tickStreamConnected, chartViewLocked]);

  useEffect(() => {
    if (!liveChart || !activeAccountId || !symbol.trim()) {
      setLiveTick(null);
      setTickStreamConnected(false);
      return;
    }

    let closed = false;
    let retryMs = 2000;
    let retryTimer: ReturnType<typeof setTimeout> | undefined;
    let source: EventSource | null = null;

    const connect = () => {
      if (closed) return;
      const qs = new URLSearchParams({
        accountId: activeAccountId,
        symbol: symbol.trim(),
      });
      source = new EventSource(`/api/strategies/tick-stream?${qs.toString()}`);
      source.onopen = () => {
        setTickStreamConnected(true);
        retryMs = 2000;
      };
      source.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data) as LiveTick & {
            type?: string;
            source?: string;
            message?: string;
          };
          if (payload.type === 'ready') {
            setTickStreamConnected(true);
            return;
          }
          if (payload.type === 'error') {
            setTickStreamConnected(false);
            setError(payload.message ?? 'Tick stream error.');
            return;
          }
          if (typeof payload.bid === 'number' && typeof payload.ask === 'number') {
            const tick: LiveTick = {
              bid: payload.bid,
              ask: payload.ask,
              mid: payload.mid ?? (payload.bid + payload.ask) / 2,
              source: payload.source,
              time: typeof payload.time === 'number' ? payload.time : undefined,
            };
            chartRef.current?.applyTick(tick);
            pendingUiTickRef.current = tick;
            if (!uiTickFlushRef.current) {
              uiTickFlushRef.current = setTimeout(() => {
                if (pendingUiTickRef.current) setLiveTick(pendingUiTickRef.current);
                uiTickFlushRef.current = null;
              }, 120);
            }
          }
        } catch {
          /* ignore */
        }
      };
      source.onerror = () => {
        setTickStreamConnected(false);
        source?.close();
        source = null;
        if (closed) return;
        retryTimer = setTimeout(connect, retryMs);
        retryMs = Math.min(Math.floor(retryMs * 1.4), 20_000);
      };
    };

    connect();

    return () => {
      closed = true;
      if (retryTimer) clearTimeout(retryTimer);
      if (uiTickFlushRef.current) clearTimeout(uiTickFlushRef.current);
      setTickStreamConnected(false);
      source?.close();
    };
  }, [liveChart, activeAccountId, symbol]);

  async function saveProfile(event: FormEvent) {
    event.preventDefault();
    setBusy('save');
    setError('');
    try {
      const numericParams: Record<string, number> = {};
      for (const [key, value] of Object.entries(params)) numericParams[key] = Number(value);
      const response = await fetch('/api/strategies/profiles', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: profileName.trim(),
          strategyId,
          symbol: symbol.trim(),
          volume: Number(volume),
          timeframe: Number(timeframe),
          accountId: activeAccountId,
          params: numericParams,
        }),
      });
      const payload = await response.json();
      if (!response.ok) setError(errorMessage(payload.message, 'Could not save strategy profile.'));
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
      const response = await fetch('/api/strategies/backtest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(buildPayload()),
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
        body: JSON.stringify(buildPayload()),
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
    <div className="strategy-lab-layout strategy-chart-first">
      {connected.length === 0 && (
        <div className="strategy-top-alert" role="alert">
          <CircleAlert size={16} />
          <div>
            <strong>No MT5 account connected</strong>
            <p>Connect a demo account under Broker accounts — the chart needs a live MT5 terminal.</p>
          </div>
        </div>
      )}

      <section className="section-panel tv-chart-panel strategy-chart-panel">
        <div className="panel-heading tv-chart-heading">
          <div>
            <span className="eyebrow">PRO CHART</span>
            <h2>{symbol.trim() || 'Instrument'} · {timeframeLabel(timeframe)}</h2>
          </div>
          <div className="tv-chart-controls">
            <label className="tv-inline-control">
              Strategy
              <select value={strategyId} onChange={(e) => setStrategyId(e.target.value as StrategyId)}>
                {catalog.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </label>
            <label className="tv-inline-control">
              Symbol
              <input value={symbol} onChange={(e) => setSymbol(e.target.value)} maxLength={32} />
            </label>
            <label className="tv-inline-control">
              Timeframe
              <select value={timeframe} onChange={(e) => setTimeframe(e.target.value)}>
                <option value="5">M5</option>
                <option value="15">M15</option>
                <option value="16385">H1</option>
              </select>
            </label>
            <button
              type="button"
              className={`row-connect ${liveChart ? 'live-toggle-on' : ''}`}
              onClick={() => setLiveChart((c) => !c)}
            >
              <Radio size={14} /> {liveChart ? 'Live' : 'Paused'}
            </button>
            <button type="button" className="row-connect" disabled={!!busy || !activeAccountId} onClick={() => void loadChart()}>
              {busy === 'chart' ? <LoaderCircle size={14} className="spin" /> : <LineChart size={14} />} Refresh
            </button>
          </div>
        </div>
        <div className="strategy-chart-meta">
          <span className="strategy-sync-chip">{strategyLabel}</span>
          {activeAccount && (
            <span className="strategy-sync-chip muted">{activeAccount.brokerName} · {activeAccount.accountLogin}</span>
          )}
          {tickStreamConnected && <span className="strategy-sync-chip live">Tick stream</span>}
          {chartViewLocked && <span className="strategy-sync-chip muted">History view · click Latest on chart</span>}
          <Link className="strategy-sync-chip live strategy-go-auto" href="/auto-trade">Auto trade →</Link>
        </div>
        <TradingChart
          ref={chartRef}
          size="pro"
          data={chartData}
          live={liveChart && chartSessionActive}
          updatedAt={lastChartUpdate}
          refreshing={chartRefreshing}
          liveTick={liveTick}
          tickStreamConnected={tickStreamConnected}
          onChartViewLockChange={setChartViewLocked}
        />
      </section>

      <div className="strategy-workspace">
        <section className="section-panel strategy-config-panel">
          <div className="panel-heading strategy-panel-head">
            <div>
              <span className="eyebrow">CONFIGURATION</span>
              <h2>Strategy setup</h2>
            </div>
            <span className="secure-note"><Sparkles size={14} /> Synced with chart</span>
          </div>

          <form className="strategy-form" onSubmit={saveProfile}>
            <div className="lab-section">
              <h3 className="lab-section-title"><Zap size={14} /> Profile &amp; account</h3>
            <div className="broker-form-grid strategy-form-grid">
                <label className="span-2">Profile name<input value={profileName} onChange={(e) => setProfileName(e.target.value)} required /></label>
                <label>
                  Strategy
                  <select value={strategyId} onChange={(e) => setStrategyId(e.target.value as StrategyId)}>
                    {catalog.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                  </select>
                </label>
                <label>
                  Timeframe
                  <select value={timeframe} onChange={(e) => setTimeframe(e.target.value)}>
                    <option value="5">M5</option>
                    <option value="15">M15</option>
                    <option value="16385">H1</option>
                  </select>
                </label>
                <label>
                  Broker account
                  <select value={activeAccountId} onChange={(e) => setAccountId(e.target.value)} disabled={connected.length === 0}>
                    {connected.map((account) => (
                      <option key={account.id} value={account.id}>{account.brokerName} · {account.accountLogin}</option>
                    ))}
                  </select>
                </label>
                <label>Symbol<input value={symbol} onChange={(e) => setSymbol(e.target.value)} required /></label>
                <label>Volume (lots)<input value={volume} onChange={(e) => setVolume(e.target.value)} required inputMode="decimal" /></label>
              </div>
            </div>

            <div className="lab-section">
              <h3 className="lab-section-title"><Target size={14} /> Strategy parameters</h3>
              {selected && <p className="lab-strategy-desc">{selected.description}</p>}
              <div className="broker-form-grid strategy-form-grid">
                {Object.keys(params).map((key) => (
                  <label key={key}>
                    {key.replace(/([A-Z])/g, ' $1').trim()}
                    <input
                      value={params[key]}
                      onChange={(e) => setParams((current) => ({ ...current, [key]: e.target.value }))}
                      inputMode="decimal"
                      required
                    />
                  </label>
                ))}
              </div>
            </div>

            <p className="lab-hint">
              Chart risk lines use stopLossPoints, takeProfitPoints, and takeProfit2Points (points). Deploy live on{' '}
              <Link href="/auto-trade">AI auto trade</Link>.
            </p>

            {error && (
              <p className="broker-alert" role="alert"><CircleAlert size={15} />{error}</p>
            )}

            <div className="strategy-action-row lab-actions">
              <button type="submit" className="submit-button broker-submit" disabled={!!busy || !activeAccountId}>
                {busy === 'save' ? <LoaderCircle size={15} className="spin" /> : <Save size={15} />} Save profile
              </button>
              <button type="button" className="lab-secondary-btn" disabled={!!busy || !activeAccountId} onClick={() => void runForwardTest()}>
                {busy === 'forward' ? <LoaderCircle size={14} className="spin" /> : <FlaskConical size={14} />} Forward
              </button>
              <button type="button" className="lab-secondary-btn" disabled={!!busy || !activeAccountId} onClick={() => void runBacktest()}>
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
                {forward.note && <> · {forward.note}</>}
              </p>
            )}

            {!forward && !backtest && (
              <div className="strategy-results-empty">
                <TrendingUp size={22} />
                <strong>No test run yet</strong>
                <p>Chart loads backtest P&amp;L automatically. Run Forward or Backtest for fresh numbers.</p>
              </div>
            )}

            {backtest && backtest.trades.length > 0 && (
              <ul className="strategy-trade-list">
                {backtest.trades.slice(-5).map((trade, index) => (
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
              <div><span className="eyebrow">LIVE TRADING</span><h2>AI auto trade</h2></div>
            </div>
            <p className="lab-hint">Start/stop execution, set SL and target on a dedicated screen — keep this page for chart and research.</p>
            <Link className="submit-button broker-submit auto-trade-nav-btn" href="/auto-trade">
              <ExternalLink size={15} /> Open auto trade
            </Link>
          </section>
        </aside>
      </div>
    </div>
  );
}

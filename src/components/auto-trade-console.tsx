'use client';

import Link from 'next/link';
import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CircleAlert,
  ExternalLink,
  LoaderCircle,
  Pause,
  Play,
  Radio,
  Shield,
  Sparkles,
  Target,
  Zap,
} from 'lucide-react';
import { OpenPositionsPanel } from './open-positions-panel';

type StrategyId = 'AI_MOMENTUM' | 'EMA_CROSS' | 'RSI_REVERSION';
type BrokerAccount = {
  id: string;
  platform: 'MT4' | 'MT5';
  brokerName: string;
  accountLogin: string;
  connectionStatus: string;
};
type StrategyDefinition = { id: StrategyId; name: string; description: string; defaults: Record<string, number> };
type AutoTradeLogEntry = { at: string; kind: string; message: string };
type AutoTradeSession = {
  id: string;
  accountId: string;
  enabled: boolean;
  symbol: string;
  volume: number;
  strategyId: StrategyId;
  strategyParams?: Record<string, number>;
  timeframe?: number;
  stopLossPoints?: number;
  takeProfitPoints?: number;
  takeProfit2Points?: number;
  trailBufferPoints?: number;
  enableTargetTrailing?: boolean;
  takeProfitMoney?: number;
  closeOnOppositeSignal?: boolean;
  lastSignal?: 'BUY' | 'SELL' | 'HOLD';
  lastSignalAt?: string;
  lastBid?: number;
  lastAsk?: number;
  lastError?: string;
  lastTradeAt?: string;
  lastOrderTicket?: number;
  tradesToday: number;
  maxTradesPerDay?: number;
  lastRunAt?: string;
  openPositionCount?: number;
  openPositions?: Array<{ ticket: number; side: string; volume: number; profit?: number; priceOpen: number; symbol?: string }>;
  executionsToday?: number;
  activityLog?: AutoTradeLogEntry[];
};

function errorMessage(message: string | string[] | undefined, fallback: string) {
  return Array.isArray(message) ? message.join(' ') : message ?? fallback;
}

function timeframeLabel(value: string) {
  if (value === '16385') return 'H1';
  if (value === '15') return 'M15';
  if (value === '5') return 'M5';
  return `TF ${value}`;
}

/** Same priority as the API bot: strategyParams (chart) win over legacy session fields. */
function resolveRiskFields(
  row: Pick<AutoTradeSession, 'strategyParams' | 'stopLossPoints' | 'takeProfitPoints' | 'takeProfit2Points' | 'trailBufferPoints'>,
  catalogDefaults?: Record<string, number>,
) {
  const p = row.strategyParams ?? {};
  const takeProfitPoints =
    p.takeProfitPoints ?? catalogDefaults?.takeProfitPoints ?? row.takeProfitPoints ?? 10;
  return {
    stopLossPoints: p.stopLossPoints ?? catalogDefaults?.stopLossPoints ?? row.stopLossPoints ?? 5,
    takeProfitPoints,
    takeProfit2Points:
      p.takeProfit2Points ?? catalogDefaults?.takeProfit2Points ?? row.takeProfit2Points ?? takeProfitPoints * 2,
    trailBufferPoints: p.trailBufferPoints ?? catalogDefaults?.trailBufferPoints ?? row.trailBufferPoints ?? 2,
  };
}

function applyRiskDefaultsFromCatalog(
  defaults: Record<string, number>,
  setters: {
    setStopLossPoints: (v: string) => void;
    setTakeProfitPoints: (v: string) => void;
    setTakeProfit2Points: (v: string) => void;
    setTrailBufferPoints: (v: string) => void;
  },
) {
  if (defaults.stopLossPoints !== undefined) setters.setStopLossPoints(String(defaults.stopLossPoints));
  if (defaults.takeProfitPoints !== undefined) setters.setTakeProfitPoints(String(defaults.takeProfitPoints));
  if (defaults.takeProfit2Points !== undefined) setters.setTakeProfit2Points(String(defaults.takeProfit2Points));
  if (defaults.trailBufferPoints !== undefined) setters.setTrailBufferPoints(String(defaults.trailBufferPoints));
}

export function AutoTradeConsole() {
  const [catalog, setCatalog] = useState<StrategyDefinition[]>([]);
  const [accounts, setAccounts] = useState<BrokerAccount[]>([]);
  const [session, setSession] = useState<AutoTradeSession | null>(null);
  const [strategyId, setStrategyId] = useState<StrategyId>('AI_MOMENTUM');
  const [accountId, setAccountId] = useState('');
  const [symbol, setSymbol] = useState('XAUUSD');
  const [volume, setVolume] = useState('0.01');
  const [timeframe, setTimeframe] = useState('5');
  const [params, setParams] = useState<Record<string, string>>({ movePercent: '0.05' });
  const [stopLossPoints, setStopLossPoints] = useState('5');
  const [takeProfitPoints, setTakeProfitPoints] = useState('10');
  const [takeProfit2Points, setTakeProfit2Points] = useState('20');
  const [trailBufferPoints, setTrailBufferPoints] = useState('2');
  const [enableTargetTrailing, setEnableTargetTrailing] = useState(true);
  const [takeProfitMoney, setTakeProfitMoney] = useState('0');
  const [closeOnOppositeSignal, setCloseOnOppositeSignal] = useState(false);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [lastSyncAt, setLastSyncAt] = useState<Date | null>(null);
  const hydratedSessionKeyRef = useRef('');

  const MAX_TRADES_PER_DAY = 20;

  const connected = useMemo(
    () => accounts.filter((a) => a.platform === 'MT5' && a.connectionStatus === 'CONNECTED'),
    [accounts],
  );
  const activeAccountId = accountId || connected[0]?.id || '';
  const selected = catalog.find((item) => item.id === strategyId);
  const running = Boolean(session?.enabled);
  const maxTrades = session?.maxTradesPerDay ?? MAX_TRADES_PER_DAY;
  const tradesToday = session?.executionsToday ?? session?.tradesToday ?? 0;
  const openCount = session?.openPositionCount ?? 0;
  const statusMode = !session ? 'idle' : running ? (session.lastError ? 'error' : 'running') : 'stopped';
  const tradeProgress = maxTrades > 0 ? Math.min(100, (tradesToday / maxTrades) * 100) : 0;

  const applySession = useCallback((
    row: AutoTradeSession | null,
    options?: { refreshForm?: boolean; catalogDefaults?: Record<string, number> },
  ) => {
    setSession(row);
    if (!row || options?.refreshForm === false) return;
    setStrategyId(row.strategyId ?? 'AI_MOMENTUM');
    setSymbol(row.symbol);
    setVolume(String(row.volume));
    setAccountId(row.accountId);
    if (row.timeframe) setTimeframe(String(row.timeframe));
    const risk = resolveRiskFields(row, options?.catalogDefaults);
    setStopLossPoints(String(risk.stopLossPoints));
    setTakeProfitPoints(String(risk.takeProfitPoints));
    setTakeProfit2Points(String(risk.takeProfit2Points));
    setTrailBufferPoints(String(risk.trailBufferPoints));
    if (row.enableTargetTrailing !== undefined) setEnableTargetTrailing(row.enableTargetTrailing);
    if (row.takeProfitMoney !== undefined) setTakeProfitMoney(String(row.takeProfitMoney));
    if (row.closeOnOppositeSignal !== undefined) setCloseOnOppositeSignal(row.closeOnOppositeSignal);
    if (row.strategyParams) {
      const next: Record<string, string> = {};
      for (const [key, value] of Object.entries(row.strategyParams)) next[key] = String(value);
      setParams(next);
    }
  }, []);

  const loadSession = useCallback(async () => {
    try {
      const response = await fetch('/api/auto-trade', { cache: 'no-store' });
      const rows = (await response.json()) as AutoTradeSession[] | { message?: string };
      if (!response.ok || !Array.isArray(rows)) return;
      const match = rows.find((row) => row.accountId === activeAccountId) ?? rows[0] ?? null;
      setSession(match);
      const hydrateKey = match ? `${match.id}:${match.accountId}` : '';
      if (hydrateKey !== hydratedSessionKeyRef.current) {
        hydratedSessionKeyRef.current = hydrateKey;
        const catalogDefaults = catalog.find((item) => item.id === match?.strategyId)?.defaults;
        applySession(match, { refreshForm: true, catalogDefaults });
      }
      setLastSyncAt(new Date());
    } catch {
      /* polling */
    }
  }, [activeAccountId, applySession, catalog]);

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
    hydratedSessionKeyRef.current = '';
  }, [activeAccountId]);

  useEffect(() => {
    if (!selected) return;
    if (session?.strategyId === strategyId) return;
    const next: Record<string, string> = {};
    for (const [key, value] of Object.entries(selected.defaults)) next[key] = String(value);
    setParams(next);
    applyRiskDefaultsFromCatalog(selected.defaults, {
      setStopLossPoints,
      setTakeProfitPoints,
      setTakeProfit2Points,
      setTrailBufferPoints,
    });
  }, [strategyId, selected, session?.strategyId]);

  const strategyParamKeys = Object.keys(params).filter(
    (key) => !['stopLossPoints', 'takeProfitPoints', 'takeProfit2Points', 'trailBufferPoints'].includes(key),
  );

  useEffect(() => {
    if (!activeAccountId) return;
    void loadSession();
    const intervalMs = session?.enabled ? 5000 : 15000;
    const timer = setInterval(() => void loadSession(), intervalMs);
    return () => clearInterval(timer);
  }, [activeAccountId, loadSession, session?.enabled]);

  async function deploy(enabled: boolean, event?: FormEvent) {
    event?.preventDefault();
    if (!activeAccountId) return;
    setBusy(enabled ? 'start' : 'stop');
    setError('');
    try {
      const numericParams: Record<string, number> = {};
      for (const [key, value] of Object.entries(params)) numericParams[key] = Number(value);
      numericParams.stopLossPoints = Number(stopLossPoints);
      numericParams.takeProfitPoints = Number(takeProfitPoints);
      numericParams.takeProfit2Points = Number(takeProfit2Points);
      numericParams.trailBufferPoints = Number(trailBufferPoints);
      const response = await fetch('/api/auto-trade', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          accountId: activeAccountId,
          enabled,
          strategyId,
          symbol: symbol.trim(),
          volume: Number(volume),
          timeframe: Number(timeframe),
          params: numericParams,
          stopLossPoints: Number(stopLossPoints),
          takeProfitPoints: Number(takeProfitPoints),
          takeProfit2Points: Number(takeProfit2Points),
          trailBufferPoints: Number(trailBufferPoints),
          enableTargetTrailing,
          takeProfitMoney: enableTargetTrailing ? 0 : Number(takeProfitMoney),
          closeOnOppositeSignal: enableTargetTrailing ? false : closeOnOppositeSignal,
        }),
      });
      const payload = (await response.json()) as AutoTradeSession & { message?: string | string[] };
      if (!response.ok) {
        setError(errorMessage(payload.message, 'Auto-trade could not be updated.'));
        return;
      }
      applySession(payload, {
        refreshForm: true,
        catalogDefaults: catalog.find((item) => item.id === payload.strategyId)?.defaults,
      });
      hydratedSessionKeyRef.current = `${payload.id}:${payload.accountId}`;
    } catch {
      setError('Could not reach the auto-trade API.');
    } finally {
      setBusy('');
    }
  }

  return (
    <div className="auto-trade-page">
      <div className={`auto-trade-status-banner auto-trade-status-${statusMode}`} role="status">
        <div className="auto-trade-status-main">
          <span className="auto-trade-status-dot" aria-hidden />
          <div>
            <strong>
              {statusMode === 'running' && 'AI auto trade is RUNNING'}
              {statusMode === 'stopped' && 'AI auto trade is STOPPED'}
              {statusMode === 'idle' && 'Auto trade not configured yet'}
              {statusMode === 'error' && 'AI auto trade RUNNING — needs attention'}
            </strong>
            <p>
              {statusMode === 'running' && 'Engine checks MT5 every ~45s. “Executions” = each open or close — not open positions.'}
              {statusMode === 'stopped' && 'Press Start auto trade to enable live execution on this account.'}
              {statusMode === 'idle' && 'Choose settings and press Start — status will show here.'}
              {statusMode === 'error' && (session?.lastError ?? 'Check the activity log.')}
            </p>
          </div>
        </div>
        <div className="auto-trade-status-metrics">
          <div className="auto-trade-metric-box highlight">
            <span>Open positions ({symbol.trim() || 'symbol'})</span>
            <strong className={openCount > 0 ? 'pos' : ''}>{openCount}</strong>
            <small>{openCount === 0 ? 'None on MT5 for this symbol' : 'Live from broker'}</small>
          </div>
          <div className="auto-trade-metric-box">
            <span>Executions today</span>
            <strong>{tradesToday} / {maxTrades}</strong>
            <small>Each open or close counts · not open positions</small>
            <div className="auto-trade-progress" aria-hidden>
              <i style={{ width: `${tradeProgress}%` }} />
            </div>
          </div>
          <div className="auto-trade-metric-box">
            <span>Last signal</span>
            <strong>{session?.lastSignal ?? '—'}</strong>
            <small>{session?.lastSignalAt ? new Date(session.lastSignalAt).toLocaleTimeString() : '—'}</small>
          </div>
          <div className="auto-trade-metric-box">
            <span>Server sync</span>
            <strong>{lastSyncAt ? lastSyncAt.toLocaleTimeString() : '—'}</strong>
            <small>{session?.lastRunAt ? `Last cycle ${new Date(session.lastRunAt).toLocaleTimeString()}` : 'No cycle yet'}</small>
          </div>
        </div>
      </div>

      {connected.length === 0 && (
        <div className="strategy-top-alert" role="alert">
          <CircleAlert size={16} />
          <div>
            <strong>No MT5 account connected</strong>
            <p>Connect a demo account on Broker accounts before starting AI auto trade.</p>
          </div>
        </div>
      )}

      <section className={`section-panel auto-trade-hero ${running ? 'is-running' : ''}`}>
        <div className="auto-trade-hero-grid">
          <div>
            <span className="eyebrow">AI EXECUTION</span>
            <h2 className="auto-trade-hero-title">Auto trade engine</h2>
            <p className="lab-hint">
              Runs your strategy on MT5 every ~45s with broker SL/TP, profit target, and signal-based exits.
            </p>
          </div>
          <div className="auto-trade-hero-status">
            <span className={`auto-status-pill ${running ? 'on' : 'off'}`}>{running ? 'Running' : 'Stopped'}</span>
            {session?.lastSignal && (
              <span className="strategy-sync-chip">Signal {session.lastSignal}</span>
            )}
            {session && (
              <span className="strategy-sync-chip muted">Open {openCount} · Exec {tradesToday}/{maxTrades}</span>
            )}
          </div>
        </div>
        {session?.lastError && (
          <p className="broker-alert" role="status"><CircleAlert size={15} />{session.lastError}</p>
        )}
        {activeAccountId && (
          <div className="auto-trade-open-positions">
            <OpenPositionsPanel accountId={activeAccountId} pollMs={10_000} compact />
          </div>
        )}
        {session && (
          <div className="auto-trade-live-stats">
            <div><span>Bid / Ask</span><strong>{session.lastBid ?? '—'} / {session.lastAsk ?? '—'}</strong></div>
            <div><span>Symbol</span><strong>{session.symbol}</strong></div>
            <div><span>Last ticket</span><strong>{session.lastOrderTicket ?? '—'}</strong></div>
            <div><span>Last run</span><strong>{session.lastRunAt ? new Date(session.lastRunAt).toLocaleTimeString() : '—'}</strong></div>
          </div>
        )}
      </section>

      <div className="auto-trade-workspace">
        <section className="section-panel strategy-config-panel">
          <div className="panel-heading strategy-panel-head">
            <div>
              <span className="eyebrow">DEPLOYMENT</span>
              <h2>Trade settings</h2>
            </div>
            <Link className="lab-secondary-btn auto-trade-chart-link" href="/strategies">
              <ExternalLink size={14} /> Open strategy chart
            </Link>
          </div>

          <form className="strategy-form" onSubmit={(e) => void deploy(true, e)}>
            <div className="lab-section">
              <h3 className="lab-section-title"><Zap size={14} /> Market &amp; account</h3>
              <div className="broker-form-grid strategy-form-grid">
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
                <label>Symbol<input value={symbol} onChange={(e) => setSymbol(e.target.value)} required maxLength={32} /></label>
                <label>Volume (lots)<input value={volume} onChange={(e) => setVolume(e.target.value)} inputMode="decimal" required /></label>
              </div>
            </div>

            <div className="lab-section">
              <h3 className="lab-section-title"><Shield size={14} /> Risk &amp; target</h3>
              <p className="lab-strategy-desc">
                Same SL / TP1 / TP2 as the strategy chart. With trailing on, SL locks to TP1, then TP2. After TP2, SL keeps following price by the trail buffer.
              </p>
              <div className="broker-form-grid strategy-form-grid">
                <label>Stop loss (pts)<input value={stopLossPoints} onChange={(e) => setStopLossPoints(e.target.value)} inputMode="decimal" required /></label>
                <label>Target 1 (pts)<input value={takeProfitPoints} onChange={(e) => setTakeProfitPoints(e.target.value)} inputMode="decimal" required /></label>
                <label>Target 2 (pts)<input value={takeProfit2Points} onChange={(e) => setTakeProfit2Points(e.target.value)} inputMode="decimal" required /></label>
                <label>Trail buffer (pts)<input value={trailBufferPoints} onChange={(e) => setTrailBufferPoints(e.target.value)} inputMode="decimal" required /></label>
                <label className="lab-toggle">
                  <input type="checkbox" checked={enableTargetTrailing} onChange={(e) => setEnableTargetTrailing(e.target.checked)} />
                  <span>Trail SL at TP1 / TP2, then keep trailing</span>
                </label>
                {!enableTargetTrailing && (
                  <>
                    <label>Early exit profit ($)<input value={takeProfitMoney} onChange={(e) => setTakeProfitMoney(e.target.value)} inputMode="decimal" placeholder="0 = off" /></label>
                    <label className="lab-toggle">
                      <input type="checkbox" checked={closeOnOppositeSignal} onChange={(e) => setCloseOnOppositeSignal(e.target.checked)} />
                      <span>Close on opposite signal</span>
                    </label>
                  </>
                )}
              </div>
            </div>

            <div className="lab-section">
              <h3 className="lab-section-title"><Target size={14} /> Strategy parameters</h3>
              {selected && <p className="lab-strategy-desc">{selected.description}</p>}
              <div className="broker-form-grid strategy-form-grid">
                {strategyParamKeys.map((key) => (
                  <label key={key}>
                    {key.replace(/([A-Z])/g, ' $1').trim()}
                    <input value={params[key]} onChange={(e) => setParams((c) => ({ ...c, [key]: e.target.value }))} inputMode="decimal" required />
                  </label>
                ))}
              </div>
            </div>

            {error && <p className="broker-alert" role="alert"><CircleAlert size={15} />{error}</p>}

            <div className="manual-trade-actions strategy-deploy-actions">
              <button type="submit" className="submit-button trade-buy" disabled={!!busy || running || !activeAccountId}>
                {busy === 'start' ? <LoaderCircle size={15} className="spin" /> : <Play size={15} />} Start auto trade
              </button>
              <button type="button" className="submit-button trade-sell" disabled={!!busy || !running} onClick={() => void deploy(false)}>
                {busy === 'stop' ? <LoaderCircle size={15} className="spin" /> : <Pause size={15} />} Stop
              </button>
            </div>
          </form>
        </section>

        <aside className="strategy-side-stack">
          <section className="section-panel auto-trade-log-panel">
            <div className="panel-heading strategy-panel-head">
              <div>
                <span className="eyebrow">ACTIVITY</span>
                <h2>Engine log</h2>
              </div>
              <button type="button" className="lab-secondary-btn" onClick={() => void loadSession()}>
                Refresh
              </button>
            </div>
            {(session?.activityLog?.length ?? 0) === 0 ? (
              <div className="strategy-results-empty">
                <Radio size={22} />
                <strong>No log entries yet</strong>
                <p>Start auto trade — opens, closes, errors, and daily trade count appear here.</p>
              </div>
            ) : (
              <ul className="auto-trade-log-list">
                {session!.activityLog!.map((entry, index) => (
                  <li key={`${entry.at}-${index}`} className={`auto-trade-log-item kind-${entry.kind.toLowerCase()}`}>
                    <span className="auto-trade-log-time">{new Date(entry.at).toLocaleString()}</span>
                    <span className="auto-trade-log-kind">{entry.kind}</span>
                    <span className="auto-trade-log-msg">{entry.message}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="section-panel auto-trade-info-panel">
            <div className="panel-heading strategy-panel-head">
              <div><span className="eyebrow">HOW IT WORKS</span><h2>Execution rules</h2></div>
              <span className="secure-note"><Sparkles size={14} /> MT5 only</span>
            </div>
            <ul className="auto-trade-rules">
              <li>One open position per symbol; 3 min cooldown between entries.</li>
              <li>Max 20 auto trades per day per account.</li>
              <li>Every entry sends broker <b>SL</b> and <b>TP</b> from point distance.</li>
              <li>Closes early if floating profit ≥ $ target or strategy flips signal.</li>
            </ul>
            <p className="lab-hint">
              Chart, backtest, and indicators live on <Link href="/strategies">Strategies</Link> ({timeframeLabel(timeframe)} · {symbol.trim()}).
            </p>
          </section>
        </aside>
      </div>
    </div>
  );
}

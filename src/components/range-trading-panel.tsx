'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { CandlestickChart, LoaderCircle, Play, RefreshCw } from 'lucide-react';

type BrokerAccount = {
  id: string;
  brokerName: string;
  accountLogin: string;
  connectionStatus: string;
};

type RangeConfig = {
  enabled: boolean;
  symbol: string;
  timeframe: number;
  tradingMode: string;
  params: Record<string, number>;
};

type DashboardPayload = {
  symbol: string;
  enabled: boolean;
  tradingMode: string;
  activeZone?: {
    zoneId: string;
    support: number;
    resistance: number;
    status: string;
    tradesInZone?: number;
    atr?: number;
  } | null;
  liveSignal?: {
    signal: string;
    note?: string;
    entryPrice?: number;
    stopLoss?: number;
    takeProfit?: number;
  };
  stats?: { totalSignals: number; buySignals: number; sellSignals: number };
  recentSetups?: Array<{ side: string; entryPrice: number; signalTime: number; reason: string }>;
};

type BacktestReport = {
  totalTrades: number;
  buyTrades: number;
  sellTrades: number;
  winRate: number;
  netPoints: number;
  profitFactor: number;
  maxDrawdownPoints: number;
  averageRewardRisk: number;
  commissionPoints: number;
  spreadCostPoints: number;
  monthly: Array<{ month: string; trades: number; netPoints: number; winRate: number }>;
};

function formatTime(sec: number) {
  return new Date(sec * 1000).toLocaleString();
}

export function RangeTradingPanel() {
  const [accounts, setAccounts] = useState<BrokerAccount[]>([]);
  const [accountId, setAccountId] = useState('');
  const [config, setConfig] = useState<RangeConfig | null>(null);
  const [dashboard, setDashboard] = useState<DashboardPayload | null>(null);
  const [report, setReport] = useState<BacktestReport | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const loadAccounts = useCallback(() => {
    void fetch('/api/brokers/accounts', { cache: 'no-store' })
      .then((r) => r.json())
      .then((rows) => {
        if (!Array.isArray(rows)) return;
        const connected = rows.filter((a: BrokerAccount) => a.connectionStatus === 'CONNECTED');
        setAccounts(connected);
        if (!accountId && connected[0]?.id) setAccountId(connected[0].id);
      })
      .catch(() => undefined);
  }, [accountId]);

  const loadConfig = useCallback(() => {
    void fetch('/api/range-trading/config', { cache: 'no-store' })
      .then((r) => r.json())
      .then((row) => setConfig(row as RangeConfig))
      .catch(() => setError('Could not load range config.'));
  }, []);

  const refreshDashboard = useCallback(() => {
    if (!accountId) return;
    setBusy(true);
    setError('');
    void fetch(`/api/range-trading/dashboard/${accountId}`, { cache: 'no-store' })
      .then((r) => r.json())
      .then((row) => {
        if (row.message) setError(row.message);
        else setDashboard(row as DashboardPayload);
      })
      .catch(() => setError('Dashboard request failed.'))
      .finally(() => setBusy(false));
  }, [accountId]);

  useEffect(() => {
    loadAccounts();
    loadConfig();
  }, [loadAccounts, loadConfig]);

  useEffect(() => {
    refreshDashboard();
    const timer = window.setInterval(refreshDashboard, 60_000);
    return () => window.clearInterval(timer);
  }, [refreshDashboard]);

  async function toggleEnabled(next: boolean) {
    setBusy(true);
    const response = await fetch('/api/range-trading/config', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled: next, symbol: 'XAUUSD', timeframe: 5, tradingMode: 'BOTH' }),
    });
    const row = await response.json();
    if (row.enabled !== undefined) setConfig(row as RangeConfig);
    setBusy(false);
    refreshDashboard();
  }

  async function runBacktest() {
    if (!accountId) return;
    setBusy(true);
    setError('');
    setReport(null);
    const response = await fetch('/api/range-trading/backtest', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ accountId, symbol: 'XAUUSD', maxBars: 26_000 }),
    });
    const row = await response.json();
    setBusy(false);
    if (!response.ok) {
      setError(row.message ?? 'Backtest failed.');
      return;
    }
    setReport(row.report as BacktestReport);
  }

  const zone = dashboard?.activeZone;
  const signal = dashboard?.liveSignal;

  return (
    <section className="section-panel range-trading-panel">
      <div className="panel-heading">
        <div>
          <span className="eyebrow">XAUUSD · M5</span>
          <h2>Range Trading</h2>
        </div>
        <div className="range-trading-actions">
          <Link className="tv-chart-btn" href="/chart">
            <CandlestickChart size={14} /> Chart
          </Link>
          <Link className="tv-chart-btn" href="/auto-trade">
            Auto trade
          </Link>
          <button type="button" className="tv-chart-btn" disabled={busy || !accountId} onClick={() => refreshDashboard()}>
            <RefreshCw size={14} /> Refresh
          </button>
        </div>
      </div>

      {error && <p className="form-error">{error}</p>}

      <div className="range-trading-toolbar">
        <label>
          MT5 account
          <select value={accountId} onChange={(e) => setAccountId(e.target.value)}>
            <option value="">Select account</option>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.brokerName} · {a.accountLogin}
              </option>
            ))}
          </select>
        </label>
        <label className="range-toggle">
          Strategy
          <button
            type="button"
            className={`connect-button ${config?.enabled ? 'active-connect' : ''}`}
            disabled={busy}
            onClick={() => void toggleEnabled(!config?.enabled)}
          >
            {config?.enabled ? 'ON — tap to stop' : 'OFF — tap to start'}
          </button>
        </label>
        <button type="button" className="connect-button active-connect" disabled={busy || !accountId} onClick={() => void runBacktest()}>
          {busy ? <LoaderCircle className="spin" size={16} /> : <Play size={16} />}
          3-month backtest
        </button>
      </div>

      <div className="metrics-grid">
        <article className="metric-panel">
          <div className="metric-top"><span>ZONE STATUS</span></div>
          <strong>{zone?.status ?? '—'}</strong>
          <small>{zone ? `${zone.support.toFixed(2)} – ${zone.resistance.toFixed(2)}` : 'No active range'}</small>
        </article>
        <article className="metric-panel">
          <div className="metric-top"><span>LIVE SIGNAL</span></div>
          <strong>{signal?.signal ?? 'HOLD'}</strong>
          <small>{signal?.note ?? 'Waiting for M5 close'}</small>
        </article>
        <article className="metric-panel">
          <div className="metric-top"><span>SIGNALS (CHART WINDOW)</span></div>
          <strong>{dashboard?.stats?.totalSignals ?? 0}</strong>
          <small>
            BUY {dashboard?.stats?.buySignals ?? 0} · SELL {dashboard?.stats?.sellSignals ?? 0}
          </small>
        </article>
        <article className="metric-panel">
          <div className="metric-top"><span>TRADES IN ZONE</span></div>
          <strong>{zone?.tradesInZone ?? 0} / 3</strong>
          <small>Max 1 open position per symbol</small>
        </article>
      </div>

      {signal && (signal.signal === 'BUY' || signal.signal === 'SELL') && (
        <div className="range-levels-card">
          <h3>Levels</h3>
          <ul>
            <li>Entry: {signal.entryPrice?.toFixed(2) ?? '—'}</li>
            <li>SL: {signal.stopLoss?.toFixed(2) ?? '—'}</li>
            <li>TP: {signal.takeProfit?.toFixed(2) ?? '—'}</li>
          </ul>
        </div>
      )}

      {report && (
        <div className="range-backtest-report">
          <h3>Latest backtest</h3>
          <p>
            {report.totalTrades} trades · WR {report.winRate.toFixed(1)}% · Net {report.netPoints.toFixed(2)} pts · PF{' '}
            {report.profitFactor.toFixed(2)} · Max DD {report.maxDrawdownPoints.toFixed(2)} · Avg RR {report.averageRewardRisk.toFixed(2)}
          </p>
          <p>
            Costs: spread {report.spreadCostPoints.toFixed(2)} · commission {report.commissionPoints.toFixed(2)}
          </p>
          {report.monthly.length > 0 && (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Month</th>
                  <th>Trades</th>
                  <th>Net pts</th>
                  <th>Win %</th>
                </tr>
              </thead>
              <tbody>
                {report.monthly.map((row) => (
                  <tr key={row.month}>
                    <td>{row.month}</td>
                    <td>{row.trades}</td>
                    <td>{row.netPoints.toFixed(2)}</td>
                    <td>{row.winRate.toFixed(1)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {dashboard?.recentSetups && dashboard.recentSetups.length > 0 && (
        <RecentSetups setups={dashboard.recentSetups} />
      )}
    </section>
  );
}

function RecentSetups({ setups }: { setups: NonNullable<DashboardPayload['recentSetups']> }) {
  if (!setups?.length) return null;
  return (
    <div className="range-recent-setups">
      <h3>Recent setups</h3>
      <ul>
        {setups.map((s, i) => (
          <li key={`${s.signalTime}-${i}`}>
            <strong>{s.side}</strong> @ {s.entryPrice.toFixed(2)} · {formatTime(s.signalTime)} — {s.reason}
          </li>
        ))}
      </ul>
    </div>
  );
}

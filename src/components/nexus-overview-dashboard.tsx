'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Brain, Crown, LineChart, Shield, Sparkles, TrendingUp, WalletCards, Zap,
} from 'lucide-react';
import { brokerAccountTitle } from '@/lib/broker-account-label';
import { connectPositionsRealtime } from '@/lib/positions-realtime';
import { pickStrategyLabAccountId } from '@/lib/broker-connection';
import type { SessionUser } from '@/lib/session';
import type { OpenPositionRow, OpenPositionsSnapshot } from './open-positions-panel';
import { SuiteEquityChart } from './suite-equity-chart';

type BrokerAccount = {
  id: string;
  displayName?: string;
  brokerName: string;
  platform?: string;
  connectionStatus: string;
  terminalId?: string | null;
};

type AutoSession = {
  accountId: string;
  symbol?: string;
  strategyId?: string;
  enabled?: boolean;
};

type Subscription = {
  plan?: { name?: string };
  status?: string;
  currentPeriodEnd?: string;
};

function money(currency: string, value: number | undefined) {
  if (value === undefined) return '—';
  const prefix = currency ? `${currency} ` : '';
  const sign = value > 0 ? '+' : '';
  return `${sign}${prefix}${value.toFixed(2)}`;
}

function riskLabel(autoLive: boolean, floating: number) {
  if (!autoLive) return 'Low';
  if (floating < -50) return 'High';
  if (floating > 0) return 'Low';
  return 'Medium';
}

function connectionTone(status: string) {
  const s = status.toLowerCase();
  if (s === 'connected') return 'ok';
  if (s === 'connecting' || s === 'degraded') return 'warn';
  return 'bad';
}

export function NexusOverviewDashboard({
  user,
  autoTradeLive,
  onSummary,
}: {
  user: SessionUser;
  autoTradeLive: boolean;
  onSummary?: (summary: OpenPositionsSnapshot, rows: OpenPositionRow[]) => void;
}) {
  const [summary, setSummary] = useState<OpenPositionsSnapshot | null>(null);
  const [accounts, setAccounts] = useState<BrokerAccount[]>([]);
  const [autoSessions, setAutoSessions] = useState<AutoSession[]>([]);
  const [subscription, setSubscription] = useState<Subscription | null>(null);
  const [aiConfidence, setAiConfidence] = useState(72);
  const [riskLevel, setRiskLevel] = useState('Medium Risk');
  const [strategyMode, setStrategyMode] = useState('Balanced');

  useEffect(() => {
    let closed = false;
    let conn: Awaited<ReturnType<typeof connectPositionsRealtime>> | undefined;
    void connectPositionsRealtime({
      onHydrate: (payload) => {
        const nextSummary = payload.summary as OpenPositionsSnapshot | undefined;
        if (!nextSummary) return;
        setSummary(nextSummary);
        onSummary?.(nextSummary, (payload.positions ?? []) as OpenPositionRow[]);
      },
      onPositionProfit: () => {
        /* floating P/L updates on Positions tab; overview uses last hydrate + auto-trade */
      },
    })
      .then((c) => {
        if (closed) {
          c.close();
          return;
        }
        conn = c;
      })
      .catch(() => undefined);
    return () => {
      closed = true;
      conn?.close();
    };
  }, [onSummary]);

  useEffect(() => {
    Promise.all([
      fetch('/api/brokers/accounts', { cache: 'no-store' }).then((r) => r.json()),
      fetch('/api/auto-trade', { cache: 'no-store' }).then((r) => r.json()),
      fetch('/api/billing/subscription', { cache: 'no-store' }).then((r) => r.json()),
    ])
      .then(([acc, auto, sub]) => {
        if (Array.isArray(acc)) setAccounts(acc);
        if (Array.isArray(auto)) setAutoSessions(auto);
        if (sub && typeof sub === 'object') setSubscription(sub);
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    const accountId = pickStrategyLabAccountId(accounts);
    if (!accountId) return;
    fetch('/api/strategies/forward-test', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        accountId,
        strategyId: 'GOLD_SCALP',
        symbol: 'XAUUSD',
        timeframe: 5,
      }),
    })
      .then((r) => r.json())
      .then((payload) => {
        const c =
          payload?.signal === 'BUY' || payload?.signal === 'SELL'
            ? 0.72
            : undefined;
        if (typeof c === 'number') setAiConfidence(Math.round(Math.min(99, Math.max(40, c * 100))));
        else if (autoTradeLive) setAiConfidence(88);
      })
      .catch(() => undefined);
  }, [accounts, autoTradeLive]);

  const currency = summary?.currency ?? '';
  const floating = summary?.totalFloatingProfit ?? 0;
  const equity = summary?.totalEquity;
  const balance = summary?.totalBalance;
  const openCount = summary?.totalPositions ?? 0;
  const connectedCount = summary?.connectedAccounts ?? 0;

  const headerStats = useMemo(
    () => [
      {
        label: 'Floating P/L',
        value: money(currency, floating),
        tone: floating >= 0 ? 'pos' : 'neg',
        icon: LineChart,
      },
      {
        label: '24h equity view',
        value: equity !== undefined ? money(currency, equity - (balance ?? equity)) : '—',
        tone: 'gold',
        icon: TrendingUp,
      },
      {
        label: 'Risk score',
        value: riskLabel(autoTradeLive, floating),
        tone: 'shield',
        icon: Shield,
      },
    ],
    [autoTradeLive, balance, currency, equity, floating],
  );

  const activeStrategies = autoSessions.filter((s) => s.enabled);

  const planName = subscription?.plan?.name ?? 'Starter';
  const planEnd = subscription?.currentPeriodEnd
    ? new Date(subscription.currentPeriodEnd).toLocaleDateString()
    : '—';

  return (
    <div className="suite-dashboard">
      <header className="suite-hero">
        <div className="suite-hero-copy">
          <h1 className="suite-title">
            Pro AI Trading Suite <span className="suite-pro-badge"><Crown size={12} /> Pro</span>
          </h1>
          <p className="suite-subtitle">Advanced institutional-grade trading algorithms.</p>
        </div>
        <div className="suite-header-stats">
          {headerStats.map(({ label, value, tone, icon: Icon }) => (
            <article key={label} className={`suite-stat-chip tone-${tone}`}>
              <Icon size={15} />
              <div>
                <span>{label}</span>
                <strong>{value}</strong>
              </div>
            </article>
          ))}
        </div>
      </header>

      <section className="suite-plan-strip">
        <div>
          <Brain size={16} />
          <strong>{planName} plan active</strong>
          <span>Expires {planEnd}</span>
        </div>
        <div className="suite-plan-pills">
          <span>Advanced AI features</span>
          <span>Priority execution</span>
          <span>Enhanced security</span>
        </div>
      </section>

      <div className="suite-main-grid">
        <section className="section-panel suite-trading-card">
          <div className="suite-card-head">
            <div>
              <h2>Pro Trading Suite</h2>
              <p>Execute with MT5-connected rule engines.</p>
            </div>
            <div className="suite-card-actions">
              <Link className="suite-btn-gold" href="/forex/auto-trade">
                <Zap size={15} /> Execute smart trade
              </Link>
              <Link className="suite-btn-ghost" href="/forex/strategies">
                <Sparkles size={15} /> Customize AI
              </Link>
            </div>
          </div>
          <div className="suite-trading-body">
            <article className="suite-chart-wrap">
              <SuiteEquityChart equity={equity} />
            </article>
            <aside className="suite-sliders">
              <label className="suite-meter">
                <span>AI confidence</span>
                <strong>{aiConfidence}%</strong>
                <div className="suite-meter-track">
                  <i style={{ width: `${aiConfidence}%` }} className="fill-mint" />
                </div>
              </label>
              <label className="suite-meter">
                <span>Risk level</span>
                <select value={riskLevel} onChange={(e) => setRiskLevel(e.target.value)}>
                  <option>Low Risk</option>
                  <option>Medium Risk</option>
                  <option>High Risk</option>
                </select>
                <div className="suite-meter-track tri">
                  <i className="fill-mint" style={{ width: '33%' }} />
                  <i className="fill-gold" style={{ width: '33%' }} />
                  <i className="fill-risk" style={{ width: '34%' }} />
                </div>
              </label>
              <label className="suite-meter">
                <span>AI strategy</span>
                <select value={strategyMode} onChange={(e) => setStrategyMode(e.target.value)}>
                  <option>Balanced</option>
                  <option>Aggressive</option>
                  <option>Conservative</option>
                </select>
                <div className="suite-meter-track">
                  <i
                    className="fill-strategy"
                    style={{ width: strategyMode === 'Aggressive' ? '88%' : strategyMode === 'Conservative' ? '52%' : '72%' }}
                  />
                </div>
              </label>
            </aside>
          </div>
        </section>

        <aside className="section-panel suite-performance-card">
          <h2>Pro performance</h2>
          <dl className="suite-perf-list">
            <div><dt>Open positions</dt><dd>{openCount}</dd></div>
            <div><dt>Connected MT5</dt><dd>{connectedCount}</dd></div>
            <div><dt>Floating P/L</dt><dd className={floating >= 0 ? 'pos' : 'neg'}>{money(currency, floating)}</dd></div>
            <div><dt>Total equity</dt><dd>{money(currency, equity)}</dd></div>
            <div><dt>Auto sessions</dt><dd>{activeStrategies.length}</dd></div>
            <div><dt>API status</dt><dd>{connectedCount > 0 ? 'Live' : 'Standby'}</dd></div>
          </dl>
          <p className="suite-roi">
            <span>Session ROI</span>
            <strong className={floating >= 0 ? 'pos' : 'neg'}>
              {balance && balance > 0 ? `${((floating / balance) * 100).toFixed(1)}%` : '—'}
            </strong>
          </p>
          <Link className="suite-optimize-btn" href="/forex/auto-trade">
            <Brain size={14} /> AI optimization {autoTradeLive ? 'active' : 'ready'}
          </Link>
        </aside>
      </div>

      <div className="suite-bottom-grid">
        <section className="section-panel suite-history-card suite-positions-teaser">
          <h2>Open positions</h2>
          <p className="suite-positions-teaser-stat">
            <strong>{openCount}</strong> live · Floating{' '}
            <span className={floating >= 0 ? 'pos' : 'neg'}>{money(currency, floating)}</span>
          </p>
          <p className="zone-copy">Full ticket list, SL/TP, and per-terminal breakdown on the Positions page.</p>
          <Link className="suite-optimize-btn" href="/forex/positions">
            <TrendingUp size={14} /> View all positions
          </Link>
        </section>

        <section className="section-panel suite-connect-card">
          <h2>Broker connectivity</h2>
          <ul className="suite-connect-list">
            {accounts.length === 0 && <li className="suite-connect-empty">No broker accounts yet.</li>}
            {accounts.map((acc) => (
              <li key={acc.id}>
                <div>
                  <strong>{brokerAccountTitle(acc)}</strong>
                  <span>MT5 terminal</span>
                </div>
                <span className={`suite-connect-state ${connectionTone(acc.connectionStatus)}`}>
                  {acc.connectionStatus}
                </span>
              </li>
            ))}
          </ul>
          <Link className="text-action" href="/brokers/accounts">
            Manage accounts
          </Link>
        </section>

        <section className="section-panel suite-strategies-card">
          <h2>Active AI strategies</h2>
          <ul className="suite-strategy-list">
            {activeStrategies.length === 0 && (
              <li className="suite-strategy-empty">
                <WalletCards size={16} />
                <span>No auto-trade running.</span>
                <Link href="/forex/auto-trade">Start</Link>
              </li>
            )}
            {activeStrategies.map((s) => (
              <li key={`${s.accountId}-${s.symbol}`}>
                <div>
                  <strong>{s.strategyId ?? 'Strategy'}</strong>
                  <span>{s.symbol ?? 'XAUUSD'}</span>
                </div>
                <Link className="suite-manage-btn" href="/forex/auto-trade">
                  Manage
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <p className="suite-user-foot" aria-hidden>
        Workspace · {user.email}
      </p>
    </div>
  );
}
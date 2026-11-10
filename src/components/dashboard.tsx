'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Activity, ArrowDownToLine, ArrowUpRight, Bell, CandlestickChart, FlaskConical,
  CircleHelp, Command, Gauge, LayoutDashboard, LogOut, PanelLeftClose, PanelLeftOpen,
  Radio, Search, Settings2, ShieldCheck, Sparkles, WalletCards,
} from 'lucide-react';
import type { SessionUser } from '@/lib/session';
import { AutoTradeConsole } from './auto-trade-console';
import { BrokerAccounts } from './broker-accounts';
import { ControlRoom } from './control-room';
import { OpenPositionsPanel, type OpenPositionsSnapshot } from './open-positions-panel';
import { StrategyAssignments } from './strategy-assignments';
import { BacktestScreen } from './backtest-screen';
import { ChartPage } from './chart-page';
import { StrategyLab } from './strategy-lab';
import { TradeReports } from './trade-reports';
import { RangeTradingPanel } from './range-trading-panel';

type DashboardView = 'overview' | 'accounts' | 'strategies' | 'chart' | 'auto-trade' | 'reports' | 'backtest' | 'range-trading';
type ApiStatus = 'checking' | 'online' | 'offline';

const SIDEBAR_STORAGE_KEY = 'tradeai-sidebar-open';

const viewMeta: Record<DashboardView, { crumb: string; eyebrow: string; title: string; subtitle: string; footer: string; phase: string }> = {
  overview: { crumb: 'Overview', eyebrow: 'MARKET OVERVIEW', title: 'Good to have you back.', subtitle: 'Your trading workspace at a glance.', footer: 'FOUNDATION BUILD', phase: 'PHASE 01' },
  accounts: { crumb: 'Broker accounts', eyebrow: 'BROKER CONNECTIONS', title: 'Broker accounts', subtitle: 'Connect and monitor your MetaTrader terminal accounts.', footer: 'TERMINAL CONNECTIONS', phase: 'PHASE 02' },
  strategies: { crumb: 'Strategies', eyebrow: 'STRATEGY LAB', title: 'Strategy setup & research', subtitle: 'Profiles, parameters, forward test, and backtest — live chart on Chart page.', footer: 'STRATEGY LAB', phase: 'PHASE 03' },
  chart: { crumb: 'Chart', eyebrow: 'PRO CHART', title: 'Live strategy chart', subtitle: 'Strategy, symbol, timeframe, ticks, and signals in one view.', footer: 'PRO CHART', phase: 'CHART' },
  'auto-trade': { crumb: 'AI auto trade', eyebrow: 'AUTO EXECUTION', title: 'AI auto trade', subtitle: 'Live MT5 execution with SL, target, and strategy signals.', footer: 'AUTO EXECUTION', phase: 'PHASE 04' },
  reports: { crumb: 'Reports', eyebrow: 'TRADE REPORTS', title: 'Daily & weekly P&L', subtitle: '100 pips = 1.00 price = $1 on 0.01 lot. INR uses the dollar rate you enter.', footer: 'TRADE REPORTS', phase: 'PHASE 05' },
  backtest: { crumb: 'Backtest', eyebrow: 'STRATEGY BACKTEST', title: 'Strategy backtest', subtitle: 'Historical signals, stops, targets, and P&L for each strategy.', footer: 'HISTORICAL SIMULATION', phase: 'PHASE 06' },
  'range-trading': { crumb: 'Range trading', eyebrow: 'RANGE TRADING', title: 'XAUUSD range trading', subtitle: 'Live zone, signals, MongoDB state, and 3-month backtest.', footer: 'RANGE ENGINE', phase: 'PHASE 07' },
};

export function Dashboard({ user, view = 'overview' }: { user: SessionUser; view?: DashboardView }) {
  const [apiStatus, setApiStatus] = useState<ApiStatus>('checking');
  const [autoTradeLive, setAutoTradeLive] = useState(false);
  const [overviewSummary, setOverviewSummary] = useState<OpenPositionsSnapshot | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const handleOverviewSummary = useCallback((summary: OpenPositionsSnapshot) => {
    setOverviewSummary(summary);
  }, []);
  const meta = viewMeta[view];

  useEffect(() => {
    if (view !== 'overview') return;
    if (typeof window === 'undefined' || window.location.hash !== '#positions') return;
    const el = document.getElementById('positions');
    if (!el) return;
    const t = window.setTimeout(() => {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 120);
    return () => window.clearTimeout(t);
  }, [view, overviewSummary]);

  useEffect(() => {
    let active = true;
    fetch('/api/auto-trade', { cache: 'no-store' })
      .then((r) => r.json())
      .then((rows) => {
        if (!active || !Array.isArray(rows)) return;
        setAutoTradeLive(rows.some((row: { enabled?: boolean }) => row.enabled));
      })
      .catch(() => undefined);
    return () => { active = false; };
  }, [view]);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(SIDEBAR_STORAGE_KEY);
      if (saved === '0') setSidebarOpen(false);
    } catch {
      /* ignore */
    }
  }, []);

  const toggleSidebar = useCallback(() => {
    setSidebarOpen((open) => {
      const next = !open;
      try {
        window.localStorage.setItem(SIDEBAR_STORAGE_KEY, next ? '1' : '0');
      } catch {
        /* ignore */
      }
      window.requestAnimationFrame(() => {
        window.dispatchEvent(new Event('resize'));
      });
      return next;
    });
  }, []);

  useEffect(() => {
    let active = true;
    fetch('/api/health', { cache: 'no-store' })
      .then((response) => {
        if (active) setApiStatus(response.ok ? 'online' : 'offline');
      })
      .catch(() => {
        if (active) setApiStatus('offline');
      });
    return () => { active = false; };
  }, []);

  async function signOut() {
    await fetch('/api/auth/logout', { method: 'POST' });
    window.location.reload();
  }

  const currency = overviewSummary?.currency ?? '';
  const money = (value: number | undefined) =>
    value === undefined ? '—' : `${currency ? `${currency} ` : ''}${value.toFixed(2)}`;
  const connected = overviewSummary?.connectedAccounts ?? 0;
  const openCount = overviewSummary?.totalPositions ?? 0;
  const hasLiveAccount = connected > 0 || openCount > 0;

  const metrics = [
    {
      label: 'TOTAL BALANCE',
      value: hasLiveAccount ? money(overviewSummary?.totalBalance) : '—',
      note: hasLiveAccount ? `${connected} MT5 account(s) connected` : 'Connect an account to view',
      icon: WalletCards,
    },
    {
      label: 'TOTAL EQUITY',
      value: hasLiveAccount ? money(overviewSummary?.totalEquity) : '—',
      note: hasLiveAccount ? 'Live from MetaRPC terminal' : 'No broker accounts connected',
      icon: Activity,
    },
    {
      label: 'FLOATING P/L',
      value: hasLiveAccount ? money(overviewSummary?.totalFloatingProfit) : '—',
      note: hasLiveAccount ? 'Open positions on MT5' : 'No trading activity',
      icon: ArrowUpRight,
    },
    {
      label: 'OPEN POSITIONS',
      value: overviewSummary === null ? '…' : String(openCount),
      note:
        overviewSummary === null
          ? 'Syncing MT5…'
          : openCount === 0
            ? hasLiveAccount
              ? 'No open trades right now'
              : 'Connect MT5 to sync'
            : 'Manual + auto trades',
      icon: CandlestickChart,
    },
  ];

  return (
    <div className={`workspace${view === 'chart' ? ' chart-page' : ''}${sidebarOpen ? '' : ' sidebar-collapsed'}`}>
      <aside className="sidebar" aria-hidden={!sidebarOpen}>
        <a className="brand-lockup" href="#overview"><span className="brand-mark"><CandlestickChart size={19} /></span><span>TRADEAI <b>PRO</b></span></a>
        <div className="workspace-label">
          WORKSPACE
          <button type="button" onClick={toggleSidebar} aria-label="Hide navigation" aria-expanded={sidebarOpen}>
            <PanelLeftClose size={15} />
          </button>
        </div>
        <nav className="side-nav" aria-label="Main navigation">
          <Link className={`nav-item ${view === 'overview' ? 'active' : ''}`} href="/"><LayoutDashboard size={17} /> Overview</Link>
          <span className="nav-section">MARKETS</span>
          <a className="nav-item disabled" aria-disabled="true"><CandlestickChart size={17} /> Market watch <span className="nav-lock">02</span></a>
          <a className="nav-item disabled" aria-disabled="true"><Sparkles size={17} /> AI analysis</a>
          <span className="nav-section">TRADING</span>
          <Link className={`nav-item ${view === 'accounts' ? 'active' : ''}`} href="/brokers/accounts"><WalletCards size={17} /> Broker accounts</Link>
          <Link className={`nav-item ${view === 'overview' ? 'active' : ''}`} href="/#positions"><Activity size={17} /> Positions</Link>
          <Link className={`nav-item ${view === 'chart' ? 'active' : ''}`} href="/chart"><CandlestickChart size={17} /> Chart</Link>
          <Link className={`nav-item ${view === 'strategies' ? 'active' : ''}`} href="/strategies"><Gauge size={17} /> Strategies</Link>
          <Link className={`nav-item ${view === 'auto-trade' ? 'active' : ''}`} href="/auto-trade">
            <Sparkles size={17} /> AI auto trade
            {autoTradeLive && <span className="nav-run-dot" title="Auto trade running" />}
          </Link>
          <Link className={`nav-item ${view === 'reports' ? 'active' : ''}`} href="/reports"><Activity size={17} /> Reports</Link>
          <Link className={`nav-item ${view === 'backtest' ? 'active' : ''}`} href="/backtest"><FlaskConical size={17} /> Backtest</Link>
          <Link className={`nav-item ${view === 'range-trading' ? 'active' : ''}`} href="/range-trading"><Radio size={17} /> Range trading</Link>
          <span className="nav-section">SYSTEM</span>
          <a className="nav-item disabled" aria-disabled="true"><Settings2 size={17} /> Settings</a>
        </nav>
        <div className="sidebar-bottom">
          <div className="mode-card"><div><ShieldCheck size={15} /><span>TRADING MODE</span></div><strong><i /> PAPER TRADING</strong><small>Live execution is disabled</small></div>
          <div className="user-row"><span className="avatar">{user.email.slice(0, 1).toUpperCase()}</span><div className="user-meta"><strong>{user.email}</strong><span>Personal workspace</span></div><button onClick={signOut} aria-label="Sign out" title="Sign out"><LogOut size={15} /></button></div>
        </div>
      </aside>

      <main className="main-panel" id="overview">
        <header className="topbar">
          <div className="topbar-leading">
            {!sidebarOpen && (
              <button
                type="button"
                className="icon-button sidebar-expand-btn"
                onClick={toggleSidebar}
                aria-label="Show navigation"
                title="Show navigation"
              >
                <PanelLeftOpen size={17} />
              </button>
            )}
            <div className="breadcrumb"><span>Workspace</span><span className="crumb-slash">/</span><strong>{meta.crumb}</strong></div>
          </div>
          <div className="topbar-actions"><div className="api-indicator"><i className={`status-dot ${apiStatus}`} /> API {apiStatus === 'checking' ? 'CHECKING' : apiStatus === 'online' ? 'CONNECTED' : 'OFFLINE'}</div><button className="icon-button" aria-label="Search"><Search size={17} /></button><button className="icon-button" aria-label="Notifications"><Bell size={17} /></button><span className="top-avatar">{user.email.slice(0, 1).toUpperCase()}</span></div>
        </header>

        <div className="page-content">
          {view !== 'chart' && <section className="page-heading">
            <div><span className="eyebrow">TRADEAI PRO <span className="heading-separator">/</span> {meta.eyebrow}</span><h1>{meta.title}</h1><p>{meta.subtitle}</p></div>
            {view === 'accounts' ? (
              <a className="connect-button active-connect" href="#account-form"><ArrowDownToLine size={16} /> Add account</a>
            ) : view === 'strategies' ? (
              <Link className="connect-button active-connect" href="/chart"><CandlestickChart size={16} /> Full chart</Link>
            ) : view === 'auto-trade' ? (
              <Link className="connect-button active-connect" href="/chart"><CandlestickChart size={16} /> Chart</Link>
            ) : (
              <Link className="connect-button active-connect" href="/brokers/accounts"><ArrowDownToLine size={16} /> Connect account</Link>
            )}
          </section>}

          {view === 'overview' && (
            <section className="section-panel positions-panel positions-panel-prominent" id="positions">
              <div className="panel-heading">
                <div>
                  <span className="eyebrow">LIVE FROM MT5</span>
                  <h2>Open positions</h2>
                </div>
                {openCount > 0 && (
                  <div className="overview-quick-actions">
                    <Link className="tv-chart-btn" href="/strategies">Chart</Link>
                    <Link className="tv-chart-btn" href="/auto-trade">Auto trade</Link>
                  </div>
                )}
              </div>
              <OpenPositionsPanel pollMs={15_000} onSummary={handleOverviewSummary} />
            </section>
          )}

          {view === 'overview' && <section className="metrics-grid" aria-label="Account summary">
            {metrics.map(({ label, value, note, icon: Icon }) => <article className="metric-panel" key={label}><div className="metric-top"><span>{label}</span><Icon size={16} /></div><strong>{value}</strong><small>{note}</small></article>)}
          </section>}

          {view === 'overview' && <ControlRoom focus="all" />}

          {view === 'overview' && openCount === 0 && overviewSummary !== null && (
          <section className="overview-grid">
            <article className="section-panel chart-panel">
              <div className="panel-heading"><div><span className="eyebrow">MARKET ACTIVITY</span><h2>Price overview</h2></div><Link className="select-placeholder" href="/strategies">Open chart <ArrowUpRight size={12} /></Link></div>
              <div className="empty-chart"><div className="chart-orbit"><CandlestickChart size={23} /></div><strong>No open trades</strong><p>{hasLiveAccount ? 'Your MT5 is connected. Open Strategies for live chart and signals.' : 'Connect a broker account to stream live prices and chart data.'}</p><Link className="text-action" href={hasLiveAccount ? '/strategies' : '/brokers/accounts'}>{hasLiveAccount ? 'Open strategy chart' : 'Connect broker'} <ArrowUpRight size={14} /></Link></div>
              <div className="chart-footer"><span><i className="legend-line" /> PRICE</span><span>TIMEFRAME <b>—</b></span><span>LAST UPDATE <b>—</b></span></div>
            </article>
            <article className="section-panel signal-panel">
              <div className="panel-heading"><div><span className="eyebrow">DECISION ENGINE</span><h2>AI analysis</h2></div><span className="engine-badge"><i /> STANDBY</span></div>
              <div className="signal-empty"><div className="signal-icon"><Sparkles size={19} /></div><strong>Analysis is on standby</strong><p>Signals appear after live market data and strategy rules are configured.</p></div>
              <div className="signal-foot"><span><Radio size={14} /> ENGINE</span><b>RULES + AI</b><span>MODE</span><b>PAPER</b></div>
            </article>
          </section>
          )}

          {view === 'accounts' && (
            <>
              <BrokerAccounts />
              <ControlRoom focus="terminals" />
            </>
          )}

          {view === 'chart' && (
            <div className="chart-page-body">
              <ChartPage />
            </div>
          )}

          {view === 'strategies' && (
            <>
              <StrategyAssignments />
              <ControlRoom focus="assignments" />
              <StrategyLab />
            </>
          )}

          {view === 'auto-trade' && <AutoTradeConsole />}

          {view === 'reports' && <TradeReports />}

          {view === 'backtest' && <BacktestScreen />}

          {view === 'range-trading' && <RangeTradingPanel />}

          {view !== 'chart' && (
            <footer className="page-footer"><span><Command size={13} /> TRADEAI PRO <b>·</b> {meta.phase}</span><span><CircleHelp size={13} /> {meta.footer}</span></footer>
          )}
        </div>
      </main>
    </div>
  );
}
'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Activity, ArrowDownToLine, ArrowLeftRight, ArrowUpRight, Bell, CandlestickChart, CreditCard, Crown, FlaskConical,
  CircleHelp, Command, Gauge, History, LayoutDashboard, LogOut, PanelLeftClose, PanelLeftOpen,
  Radio, Newspaper, Search, Settings2, ShieldCheck, Sparkles, TrendingUp, WalletCards,
  Lock, Users, Layers, ListChecks, ListTree, Receipt, Server, ScrollText, Store, FileText,
 Plug, BrainCircuit,
} from 'lucide-react';
import { OwnerConsole, type OwnerSection } from './owner/owner-console';
import { PLAN_FEATURE_LABELS, usePlanAccess, VIEW_FEATURE } from '@/lib/plan-access';
import type { SessionUser } from '@/lib/session';
import { AutoTradeConsole } from './auto-trade-console';
import { BrokerAccounts } from './broker-accounts';
import type { OpenPositionsSnapshot } from './open-positions-panel';
import { BacktestScreen } from './backtest-screen';
import { ChartPage } from './chart-page';
import { TradeReports } from './trade-reports';
import { TradeHistoryPage } from './trade-history-page';
import { MobileNav } from './mobile-nav';
import { PwaInstallHint } from './pwa-install-hint';
import { ResultsDashboard } from './results-dashboard';
import { PositionsPage } from './positions-page';
import { SettingsPanel } from './settings-panel';
import { BillingPanel } from './billing-panel';
import { AdminDashboard } from './admin-dashboard';
import { PlanUsageBanner } from './plan-usage-banner';
import { MultiTradePage } from './multi-trade-page';
import { SuitePageStrip } from './suite-page-strip';
import { TelegramGroupSignalsPanel } from './telegram-group-signals-panel';
import { EconomicNewsPanel } from './economic-news-panel';
import { FusionAgentPanel } from './fusion-agent-panel';
import { ForexStrategiesPanel } from './forex-strategies-panel';
import { IndiaAutoTradePanel } from './india-auto-trade-panel';
import { useOwnerAccess } from '@/lib/owner-access';
import { IndiaFusionPanel } from './india-fusion-panel';
import { IndiaPositionsPanel } from './india-positions-panel';
import { IndiaStocksPanel } from './india-stocks-panel';
import { IndiaStrategiesPanel } from './india-strategies-panel';
import { NotificationsPanel } from './notifications-panel';
import { StrategyPerformancePanel } from './strategy-performance-panel';
import { RiskTicker } from './risk-ticker';
import { ProfileMenu } from './profile-menu';
import { ProfilePage } from './profile-page';
import { UserAvatar, useLiveProfile } from './user-avatar';
import { PushNotificationBootstrap } from './push-notification-bootstrap';
import { fetchNotificationFeed } from '@/lib/notifications';

type DashboardView =
  | 'overview'
  | 'positions'
  | 'trade'
  | 'accounts'
  | 'forex-strategies'
  | 'chart'
  | 'auto-trade'
  | 'reports'
  | 'trade-history'
  | 'backtest'
  | 'settings'
  | 'profile'
  | 'billing'
  | 'admin'
  | 'owner'
  | 'telegram-auto-trade'
  | 'fusion-agent'
  | 'india-strategies'
  | 'india-stocks'
  | 'india-auto-trade'
  | 'india-positions'
  | 'india-fusion'
  | 'news';
type ApiStatus = 'checking' | 'online' | 'offline';

const SIDEBAR_STORAGE_KEY = 'tradeai-sidebar-open';

const viewMeta: Record<DashboardView, { crumb: string; eyebrow: string; title: string; subtitle: string; footer: string; phase: string }> = {
  overview: { crumb: 'Dashboard', eyebrow: 'DASHBOARD', title: 'Dashboard', subtitle: '', footer: 'DASHBOARD', phase: 'RESULTS' },
  positions: { crumb: 'Positions', eyebrow: 'OPEN POSITIONS', title: 'Live MT5 positions', subtitle: 'All tickets, floating P&L, and stops across connected terminals.', footer: 'POSITIONS', phase: 'LIVE' },
  trade: {
    crumb: 'Multi trade',
    eyebrow: 'MANUAL EXECUTION',
    title: 'Multi-account manual trade',
    subtitle: 'One form — place the same market order on every connected MT5 account (up to 5).',
    footer: 'MANUAL TRADE',
    phase: 'LIVE',
  },
  accounts: { crumb: 'Broker accounts', eyebrow: 'BROKER CONNECTIONS', title: 'Broker accounts', subtitle: 'Connect and monitor your MetaTrader terminal accounts.', footer: 'TERMINAL CONNECTIONS', phase: 'PHASE 02' },
  'forex-strategies': { crumb: 'Forex Strategies', eyebrow: 'FOREX · GOLD', title: 'Forex Strategies', subtitle: 'Every forex and gold strategy: candlestick alerts, engine backtests and saved profiles.', footer: 'FOREX STRATEGIES', phase: 'STRATEGIES' },
  chart: { crumb: 'Chart', eyebrow: 'PRO CHART', title: 'Live strategy chart', subtitle: 'Strategy, symbol, timeframe, ticks, and signals in one view.', footer: 'PRO CHART', phase: 'CHART' },
  'auto-trade': { crumb: 'Forex Auto Trade', eyebrow: 'AUTO EXECUTION', title: 'Forex Auto Trade', subtitle: 'Live MT5 execution with SL, target, and strategy signals.', footer: 'AUTO EXECUTION', phase: 'PHASE 04' },
  reports: { crumb: 'Reports', eyebrow: 'TRADE REPORTS', title: 'Daily & weekly P&L', subtitle: 'Pips: XAUUSD 0.1 · JPY 0.01 · other 0.0001. INR uses your USD rate.', footer: 'TRADE REPORTS', phase: 'PHASE 05' },
  'trade-history': {
    crumb: 'Trade history',
    eyebrow: 'CLOSED TRADES',
    title: 'All accounts trade history',
    subtitle: 'Journal + MT5 closed deals · filter by IST date and account.',
    footer: 'TRADE HISTORY',
    phase: 'JOURNAL',
  },
  backtest: { crumb: 'Backtest', eyebrow: 'STRATEGY BACKTEST', title: 'Strategy backtest', subtitle: 'Historical signals, stops, targets, and P&L for each strategy.', footer: 'HISTORICAL SIMULATION', phase: 'PHASE 06' },
  settings: { crumb: 'Settings', eyebrow: 'SETTINGS', title: 'Workspace settings', subtitle: 'Profile, display, and local UI preferences.', footer: 'PREFERENCES', phase: 'SYSTEM' },
  profile: { crumb: 'Profile', eyebrow: 'ACCOUNT', title: 'Your profile', subtitle: 'Photo, personal details and password.', footer: 'PROFILE', phase: 'ACCOUNT' },
  billing: { crumb: 'Billing', eyebrow: 'SUBSCRIPTION', title: 'Plans & entitlements', subtitle: 'Choose Starter, Pro, or Nexus AI capacity tiers.', footer: 'BILLING', phase: 'COMMERCE' },
  owner: { crumb: 'Owner console', eyebrow: 'OWNER', title: 'Owner console', subtitle: 'Customers, plans, payments, MRPC cost and operations.', footer: 'OWNER CONSOLE', phase: 'OWNER' },
  admin: { crumb: 'Admin', eyebrow: 'ADMIN', title: 'Platform overview', subtitle: 'User, broker, and automation totals across the tenant.', footer: 'ADMIN CONSOLE', phase: 'OPS' },
  'telegram-auto-trade': {
    crumb: 'Telegram auto trade',
    eyebrow: 'TELEGRAM AUTO TRADE',
    title: 'Telegram auto trade',
    subtitle: 'Connect your Telegram account, pick signal groups, and copy their signals to MT5.',
    footer: 'TELEGRAM INGEST',
    phase: 'ALERTS',
  },
  'fusion-agent': {
    crumb: 'Fusion agent',
    eyebrow: 'FUSION AI',
    title: '',
    subtitle: '',
    footer: 'FUSION AGENT',
    phase: 'INTEL',
  },
  'india-strategies': {
    crumb: 'India Index Strategies',
    eyebrow: 'NIFTY · BANKNIFTY · SENSEX',
    title: 'India Index Strategies',
    subtitle: 'Every India index strategy, with Telegram alerts for setup, entry, TP1 and exit.',
    footer: 'INDIA STRATEGIES',
    phase: 'ALERTS',
  },
  'india-stocks': {
    crumb: 'Nifty 500 watch',
    eyebrow: 'NSE STOCKS · ICHIMOKU CLOUD',
    title: 'Nifty 500 watch',
    subtitle: 'All 500 stocks against their Ichimoku cloud, with Telegram alerts. Nothing is bought or sold.',
    footer: 'NIFTY 500 WATCH',
    phase: 'ALERTS',
  },
  'india-auto-trade': {
    crumb: 'India auto trade',
    eyebrow: 'NSE · BSE OPTIONS',
    title: 'India auto trade',
    subtitle: 'Index setups traded with ATM options.',
    footer: 'INDIA AUTO TRADE',
    phase: 'PAPER',
  },
  'india-positions': {
    crumb: 'India positions',
    eyebrow: 'NSE · BSE OPTIONS',
    title: 'India positions',
    subtitle: 'Every open India trade with its profit or loss now. Close the profitable or the losing ones in one click.',
    footer: 'INDIA POSITIONS',
    phase: 'LIVE',
  },
  'india-fusion': {
    crumb: 'India Fusion AI',
    eyebrow: 'NIFTY · BANKNIFTY · SENSEX',
    title: 'India Fusion AI',
    subtitle: 'Candles, option chain and news scored into one BUY CE / BUY PE / WAIT call, with Telegram alerts.',
    footer: 'INDIA FUSION AI',
    phase: 'TEST',
  },
  news: {
    crumb: 'Economic news',
    eyebrow: 'USD CALENDAR',
    title: 'Economic news calendar',
    subtitle: 'US macro releases, news risk windows, and auto-trade protection for XAUUSD.',
    footer: 'NEWS RISK',
    phase: 'PHASE 10',
  },
};

const OWNER_TITLES: Record<OwnerSection, { crumb: string; title: string; subtitle: string }> = {
  overview: { crumb: 'Owner dashboard', title: 'Owner dashboard', subtitle: 'Customers, revenue, MRPC cost and what needs attention.' },
  customers: { crumb: 'Customers', title: 'Customers', subtitle: 'Plans, end dates, add-ons, limits and account status.' },
  plans: { crumb: 'Plans & access', title: 'Plans & access', subtitle: 'Prices, limits, add-ons and which features each plan gives.' },
  payments: { crumb: 'Payments', title: 'UPI payments', subtitle: 'Approve or reject customer payments (plans and add-ons).' },
  invoices: { crumb: 'Invoices', title: 'Invoices', subtitle: 'Every invoice and receipt issued, monthly totals, Excel export and seller details.' },
  symbols: { crumb: 'Symbols', title: 'Symbols', subtitle: 'Which symbols customers can see and trade.' },
  brokers: { crumb: 'India brokers', title: 'India brokers', subtitle: 'Brokers customers can connect for India auto trade, and their API keys.' },
  strategies: { crumb: 'Strategies', title: 'Strategies', subtitle: 'Which strategies customers can see and use.' },
  mrpc: { crumb: 'MRPC cost', title: 'MRPC cost', subtitle: 'Terminal-hours, provider wallet, recharges and monthly reconciliation.' },
  operations: { crumb: 'Operations', title: 'Operations', subtitle: 'Automated orders that need a check and every MT5 terminal.' },
  audit: { crumb: 'Audit', title: 'Audit log', subtitle: 'Owner actions and customer trading actions.' },
};

export function Dashboard({ user, view = 'overview', ownerSection = 'overview' }: { user: SessionUser; view?: DashboardView; ownerSection?: OwnerSection }) {
  const [apiStatus, setApiStatus] = useState<ApiStatus>('checking');
  const [autoTradeLive, setAutoTradeLive] = useState(false);
  const [overviewSummary, setOverviewSummary] = useState<OpenPositionsSnapshot | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [notificationUnread, setNotificationUnread] = useState(0);
  const handleOverviewSummary = useCallback((summary: OpenPositionsSnapshot) => {
    setOverviewSummary(summary);
  }, []);
  const isSuper = user.role === 'super_admin';
  const isOwnerView = view === 'owner' && isSuper;
  const meta = view === 'owner' ? { ...viewMeta.owner, ...OWNER_TITLES[ownerSection] } : viewMeta[view];
  const access = usePlanAccess(user.role);
  const staff = user.role === 'admin' || user.role === 'super_admin';
  /** India Fusion AI is sold with India: locked until a paid plan or add-on has it (staff never). */
  const fusionLocked = !staff && access.loaded && !access.indiaFusion;
  /** The platform owner can switch India Fusion AI off for customers. */
  const fusionShown = useOwnerAccess().allows('INDIA', 'FUSION_AI');
  const lockedFeature = VIEW_FEATURE[view] && !access.allows(VIEW_FEATURE[view]) ? VIEW_FEATURE[view] : undefined;
  /** Trading nav item: shows a lock and opens Billing when the plan does not include the page. */
  const navClass = (v: DashboardView) => `nav-item ${view === v ? 'active' : ''}${access.allows(VIEW_FEATURE[v]) ? '' : ' nav-locked'}`;
  const navHref = (v: DashboardView, href: string) => (access.allows(VIEW_FEATURE[v]) ? href : `/billing?feature=${VIEW_FEATURE[v]}`);
  /** Forex Strategies has candlestick alerts (candlestick) and engine profiles (auto trade): locked only without both. */
  const forexLocked = !access.allows('candlestick') && !access.allows('auto_trade');
  const lockMark = (v: DashboardView) => (access.allows(VIEW_FEATURE[v]) ? null : <Lock size={13} className="nav-lock" aria-label="Not in your plan" />);
  const ownerNav = (s: OwnerSection) => `nav-item ${view === 'owner' && ownerSection === s ? 'active' : ''}`;

  useEffect(() => {
    if (typeof window === 'undefined' || window.location.hash !== '#positions') return;
    window.location.replace('/forex/positions');
  }, []);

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
    let active = true;
    const pull = () => {
      fetchNotificationFeed(30)
        .then((feed) => {
          if (active) setNotificationUnread(feed.unreadCount);
        })
        .catch(() => undefined);
    };
    pull();
    const timer = window.setInterval(pull, 90_000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(SIDEBAR_STORAGE_KEY);
      const mobile = window.matchMedia('(max-width: 760px)').matches;
      if (mobile) setSidebarOpen(false);
      else if (saved === '0') setSidebarOpen(false);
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

  const sidebarProfile = useLiveProfile({ name: user.name, avatarVersion: user.avatarVersion });

  async function signOut() {
    await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' });
    window.location.assign('/login');
  }

  const connected = overviewSummary?.connectedAccounts ?? 0;
  const openCount = overviewSummary?.totalPositions ?? 0;
  const hasLiveAccount = connected > 0 || openCount > 0;

  return (
    <div className={`workspace has-mobile-nav${view === 'chart' ? ' chart-page' : ''}${sidebarOpen ? '' : ' sidebar-collapsed'}`}>
      <PushNotificationBootstrap />
      <aside className="sidebar" aria-hidden={!sidebarOpen}>
        <Link className="brand-lockup" href="/"><span className="brand-mark"><TrendingUp size={19} /></span><span>TRADE <b>NEXUS AI</b></span></Link>
        <div className="workspace-label">
          WORKSPACE
          <button type="button" onClick={toggleSidebar} aria-label="Hide navigation" aria-expanded={sidebarOpen}>
            <PanelLeftClose size={15} />
          </button>
        </div>
        <nav className="side-nav" aria-label="Main navigation">
          {isSuper && (
            <div className="owner-mode-switch" role="tablist" aria-label="Workspace mode">
              <Link role="tab" aria-selected={isOwnerView} className={isOwnerView ? 'active' : ''} href="/owner"><Store size={14} /> Owner</Link>
              <Link role="tab" aria-selected={!isOwnerView} className={!isOwnerView ? 'active' : ''} href="/"><TrendingUp size={14} /> Trading</Link>
            </div>
          )}
          {isOwnerView ? (
            <>
              <span className="nav-section">OWNER CONSOLE</span>
              <Link className={ownerNav('overview')} href="/owner"><LayoutDashboard size={17} /> Dashboard</Link>
              <Link className={ownerNav('customers')} href="/owner/customers"><Users size={17} /> Customers</Link>
              <Link className={ownerNav('plans')} href="/owner/plans"><Layers size={17} /> Plans &amp; access</Link>
              <Link className={ownerNav('payments')} href="/owner/payments"><Receipt size={17} /> Payments</Link>
              <Link className={ownerNav('invoices')} href="/owner/invoices"><FileText size={17} /> Invoices</Link>
              <Link className={ownerNav('symbols')} href="/owner/symbols"><ListChecks size={17} /> Symbols</Link>
              <Link className={ownerNav('strategies')} href="/owner/strategies"><ListTree size={17} /> Strategies</Link>
              <Link className={ownerNav('brokers')} href="/owner/brokers"><Plug size={17} /> India brokers</Link>
              <Link className={ownerNav('mrpc')} href="/owner/mrpc"><Server size={17} /> MRPC cost</Link>
              <Link className={ownerNav('operations')} href="/owner/operations"><Activity size={17} /> Operations</Link>
              <Link className={ownerNav('audit')} href="/owner/audit"><ScrollText size={17} /> Audit</Link>
            </>
          ) : (
          <>
          <Link className={`nav-item ${view === 'overview' ? 'active' : ''}`} href="/"><LayoutDashboard size={17} /> Dashboard</Link>
          <Link className={`nav-item ${view === 'news' ? 'active' : ''}`} href="/news"><Newspaper size={17} /> Economic news</Link>
          <span className="nav-section">INDIAN MARKET</span>
          <Link className={navClass('india-strategies')} href={navHref('india-strategies', '/indian/strategies')}><CandlestickChart size={17} /> Index Strategies{lockMark('india-strategies')}</Link>
          <Link className={navClass('india-stocks')} href={navHref('india-stocks', '/indian/stocks')}><ListChecks size={17} /> Nifty 500 watch{lockMark('india-stocks')}</Link>
          {(access.indiaOpen || user.role === 'admin' || user.role === 'super_admin') && (
            // Opens also when locked: after a plan ends the open trades must stay visible. The page shows the plan notice.
            <Link className={`nav-item ${view === 'india-auto-trade' ? 'active' : ''}${access.indiaLocked ? ' nav-locked' : ''}`} href="/indian/auto-trade">
              <CandlestickChart size={17} /> Auto trade
              {access.indiaLocked && <Lock size={13} className="nav-lock" aria-label="Not in your plan" />}
            </Link>
          )}
          {(access.indiaOpen || user.role === 'admin' || user.role === 'super_admin') && (
            // Like Auto trade: open trades stay visible and closable after a plan ends.
            <Link className={`nav-item ${view === 'india-positions' ? 'active' : ''}`} href="/indian/positions">
              <ListChecks size={17} /> Positions
            </Link>
          )}
          {fusionShown && (access.indiaOpen || user.role === 'admin' || user.role === 'super_admin') && (
            // Sold with the India plan and add-on; staff always have it.
            <Link className={`nav-item ${view === 'india-fusion' ? 'active' : ''}${fusionLocked ? ' nav-locked' : ''}`} href="/indian/fusion-agent">
              <BrainCircuit size={17} /> India Fusion AI
              {fusionLocked && <Lock size={13} className="nav-lock" aria-label="Not in your plan" />}
            </Link>
          )}
          <span className="nav-section">FOREX MARKET</span>
          <Link className={`nav-item ${view === 'accounts' ? 'active' : ''}`} href="/brokers/accounts"><WalletCards size={17} /> Broker accounts</Link>
          <Link className={navClass('fusion-agent')} href={navHref('fusion-agent', '/forex/fusion-agent')}><Sparkles size={17} /> Fusion AI Agent{lockMark('fusion-agent')}</Link>
          <Link className={`nav-item ${view === 'forex-strategies' ? 'active' : ''}${forexLocked ? ' nav-locked' : ''}`} href="/forex/strategies">
            <Gauge size={17} /> Forex Strategies{forexLocked && <Lock size={13} className="nav-lock" aria-label="Not in your plan" />}
          </Link>
          <Link className={navClass('auto-trade')} href={navHref('auto-trade', '/forex/auto-trade')}>
            <Sparkles size={17} /> Forex Auto Trade
            {autoTradeLive && <span className="nav-run-dot" title="Auto trade running" />}
          {lockMark('auto-trade')}</Link>
          <Link className={navClass('telegram-auto-trade')} href={navHref('telegram-auto-trade', '/forex/telegram-auto-trade')}><Radio size={17} /> Telegram auto trade{lockMark('telegram-auto-trade')}</Link>
          <Link className={navClass('trade')} href={navHref('trade', '/forex/trade')}><ArrowLeftRight size={17} /> Multi trade{lockMark('trade')}</Link>
          <Link className={`nav-item ${view === 'positions' ? 'active' : ''}`} href="/forex/positions"><Activity size={17} /> Positions</Link>
          <Link className={`nav-item ${view === 'chart' ? 'active' : ''}`} href="/forex/chart"><CandlestickChart size={17} /> Chart</Link>
          <Link className={navClass('backtest')} href={navHref('backtest', '/forex/backtest')}><FlaskConical size={17} /> Backtest{lockMark('backtest')}</Link>
          <Link className={navClass('reports')} href={navHref('reports', '/forex/reports')}><Activity size={17} /> Reports{lockMark('reports')}</Link>
          <Link className={`nav-item ${view === 'trade-history' ? 'active' : ''}`} href="/forex/trade-history"><History size={17} /> Trade history</Link>
          <span className="nav-section">SYSTEM</span>
          <Link className={`nav-item ${view === 'billing' ? 'active' : ''}`} href="/billing"><CreditCard size={17} /> Billing</Link>
          <Link className={`nav-item ${view === 'settings' ? 'active' : ''}`} href="/settings"><Settings2 size={17} /> Settings</Link>
          {(user.role === 'admin' || user.role === 'super_admin') && (
            <Link className={`nav-item ${view === 'admin' ? 'active' : ''}`} href="/admin"><ShieldCheck size={17} /> Admin</Link>
          )}
          </>
          )}
        </nav>
        <div className="sidebar-bottom">
          <Link href="/billing" className="mode-card mode-card-link">
            <div><Crown size={15} /><span>SUBSCRIPTION</span></div>
            <strong>{subscriptionTitle(access)}</strong>
            <small>{subscriptionHint(access)}</small>
          </Link>
          <div className="mode-card">
            <div><ShieldCheck size={15} /><span>TRADING MODE</span></div>
            <strong><i className={autoTradeLive ? 'pulse-live' : ''} /> {autoTradeLive ? 'LIVE AUTO' : hasLiveAccount ? 'CONNECTED' : 'STANDBY'}</strong>
            <small>{autoTradeLive ? 'Auto-trade on MT5' : hasLiveAccount ? 'Ready for execution' : 'Connect MT5'}</small>
          </div>
          <div className="user-row"><UserAvatar email={user.email} name={sidebarProfile.name} avatarVersion={sidebarProfile.avatarVersion} className="avatar" /><div className="user-meta"><strong>{sidebarProfile.name || user.email}</strong><span>Personal workspace</span></div><button type="button" onClick={() => void signOut()} aria-label="Sign out" title="Sign out"><LogOut size={15} /></button></div>
        </div>
      </aside>

      <main className="main-panel" id="overview">
        <RiskTicker />
        <header className={`topbar${view === 'chart' ? ' topbar-chart-hidden' : ''}`}>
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
          <div className="topbar-actions"><div className="api-indicator"><i className={`status-dot ${apiStatus}`} /> API {apiStatus === 'checking' ? 'CHECKING' : apiStatus === 'online' ? 'CONNECTED' : 'OFFLINE'}</div><button className="icon-button" aria-label="Search"><Search size={17} /></button><button type="button" className={`icon-button notifications-bell${notificationUnread > 0 ? ' has-unread' : ''}`} aria-label="Notifications" title="Notifications" onClick={() => setNotificationsOpen(true)}>{notificationUnread > 0 ? <span className="notif-badge" aria-hidden>{notificationUnread > 9 ? '9+' : notificationUnread}</span> : null}<Bell size={17} /></button><ProfileMenu email={user.email} name={user.name} avatarVersion={user.avatarVersion} role={user.role} onSignOut={() => void signOut()} /></div>
        </header>

        <span className="mobile-brand-strip" aria-hidden>
          TRADE <b>NEXUS AI</b>
        </span>
        <div className="page-content">
          {view !== 'chart' && <PwaInstallHint />}
          {lockedFeature && (
            <section className="section-panel plan-lock-banner">
              <Lock size={16} /> <b>{PLAN_FEATURE_LABELS[lockedFeature]}</b> is not included in your plan{access.planName ? ` (${access.planName})` : ''}. You can view this page, but starting or enabling things here needs an upgrade or add-on.{' '}
              <Link href={`/billing?feature=${lockedFeature}`}>Open Billing</Link>
            </section>
          )}
          {view !== 'chart' && view !== 'overview' && <section className="page-heading">
            <div><span className="eyebrow">TRADE NEXUS AI <span className="heading-separator">/</span> {meta.eyebrow}</span><h1>{meta.title}</h1><p>{meta.subtitle}</p></div>
            {view === 'accounts' ? (
              <>
                <Link className="connect-button" href="/forex/trade"><ArrowLeftRight size={16} /> Multi trade</Link>
                <a className="connect-button active-connect" href="#account-form"><ArrowDownToLine size={16} /> Add account</a>
              </>
            ) : view === 'trade' ? (
              <Link className="connect-button active-connect" href="/brokers/accounts"><WalletCards size={16} /> Connect MT5</Link>
            ) : view === 'forex-strategies' ? (
              <Link className="connect-button active-connect" href="/forex/chart"><CandlestickChart size={16} /> Full chart</Link>
            ) : view === 'auto-trade' ? (
              <Link className="connect-button active-connect" href="/forex/chart"><CandlestickChart size={16} /> Chart</Link>
            ) : view === 'owner' || view === 'india-auto-trade' || view === 'india-fusion' ? null : view === 'india-positions' ? (
              <Link className="connect-button active-connect" href="/indian/auto-trade"><CandlestickChart size={16} /> Auto trade</Link>
            ) : (
              <Link className="connect-button active-connect" href="/brokers/accounts"><ArrowDownToLine size={16} /> Connect account</Link>
            )}
          </section>}

          {view === 'overview' && (
            <>
              <ResultsDashboard showIndia={staff || (access.loaded && access.indiaOpen)} onSummary={handleOverviewSummary} />
              <StrategyPerformancePanel
                links={{
                  india: { href: navHref('india-strategies', '/indian/strategies'), locked: !access.allows(VIEW_FEATURE['india-strategies']) },
                  forex: { href: '/forex/strategies', locked: !access.allows('candlestick') },
                  gold: { href: '/forex/strategies', locked: !access.allows('auto_trade') },
                }}
              />
            </>
          )}

          {view === 'positions' && (
            <>
              <SuitePageStrip
                title="Live positions"
                subtitle="MT5 floating P/L and pending orders across all connected terminals."
                actions={
                  <>
                    <Link className="submit-button compact-submit" href="/brokers/accounts">
                      <WalletCards size={16} /> Broker accounts
                    </Link>
                    <Link className="connect-button" href="/forex/auto-trade">
                      Auto-trade <ArrowUpRight size={14} />
                    </Link>
                  </>
                }
              />
              <PositionsPage onSummary={handleOverviewSummary} />
            </>
          )}

          {view === 'trade' && <MultiTradePage />}

          {view === 'accounts' && (
            <>
              <SuitePageStrip
                oneLine
                title="Broker terminals"
                subtitle="Connect MT4/MT5, live balance, and manual orders."
              />
              <PlanUsageBanner />
              <BrokerAccounts />
            </>
          )}

          {view === 'billing' && (
            <>
              <PlanUsageBanner />
              <BillingPanel />
            </>
          )}

          {view === 'chart' && (
            <div className="chart-page-body">
              <ChartPage
                apiStatus={apiStatus}
                userInitial={user.email.slice(0, 1).toUpperCase()}
                onToggleSidebar={toggleSidebar}
                sidebarOpen={sidebarOpen}
              />
            </div>
          )}

          {view === 'forex-strategies' && (
            <>
              <SuitePageStrip
                title="Forex Strategies"
                subtitle="Pick a strategy to set it up: alerts, MT5, backtest and profile."
                actions={
                  <Link className="connect-button" href="/forex/backtest">
                    <FlaskConical size={14} /> Backtest
                  </Link>
                }
              />
              <ForexStrategiesPanel />
            </>
          )}

          {view === 'auto-trade' && (
            <>
              <SuitePageStrip
                title="Smart execution"
                subtitle="Live MT5 auto-trade with SL and targets. Telegram alerts are on Forex Strategies."
                actions={
                  <Link className="connect-button" href="/forex/strategies">
                    Telegram alerts <ArrowUpRight size={14} />
                  </Link>
                }
              />
              <AutoTradeConsole />
            </>
          )}

          {view === 'telegram-auto-trade' && (
            <>
              <SuitePageStrip title="Telegram auto trade" subtitle="Reads your Telegram signal groups and copies their signals to MT5." />
              <TelegramGroupSignalsPanel />
            </>
          )}

          {view === 'reports' && (
            <>
              <SuitePageStrip title="Performance analytics" subtitle="Daily and weekly journal from your auto-trade history." />
              <TradeReports />
            </>
          )}

          {view === 'trade-history' && (
            <>
              <SuitePageStrip title="Trade history" subtitle="All terminals — closed trades with date range (IST)." />
              <TradeHistoryPage />
            </>
          )}

          {view === 'backtest' && (
            <>
              <SuitePageStrip title="Historical simulation" subtitle="Strategy backtest with stops, targets, and export." />
              <BacktestScreen />
            </>
          )}

          {view === 'news' && (
            <>
              <SuitePageStrip title="Macro calendar" subtitle="USD releases in IST — risk filter applies before auto XAUUSD orders." />
              <EconomicNewsPanel isAdmin={user.role === 'admin' || user.role === 'super_admin'} />
            </>
          )}
          {view === 'india-auto-trade' && <IndiaAutoTradePanel />}
          {view === 'india-positions' && <IndiaPositionsPanel />}
          {view === 'india-fusion' && !fusionShown && <p className="ia-empty">India Fusion AI is switched off by the platform owner.</p>}
          {view === 'india-fusion' && fusionShown && (fusionLocked ? (
            <div className="ia-upsell">
              <BrainCircuit size={18} />
              <div>
                <strong>Your plan does not include India Fusion AI</strong>
                <span>It scores NIFTY, BANKNIFTY and SENSEX from candles, the option chain and news, and sends BUY CE / BUY PE alerts. It comes with the India plan and add-on.</span>
              </div>
              <Link className="ia-btn ia-btn-primary" href="/billing?feature=india_fusion">See plans</Link>
            </div>
          ) : <IndiaFusionPanel />)}
          {view === 'india-strategies' && <IndiaStrategiesPanel />}
          {view === 'india-stocks' && <IndiaStocksPanel />}

          {view === 'fusion-agent' && (
            <>
              {/* <SuitePageStrip
                compact
                oneLine
                title="Fusion AI Agent"
                subtitle="Multi-source intelligence · per-user alerts & journal study"
              /> */}
              <FusionAgentPanel />
            </>
          )}
          {view === 'settings' && (
            <>
              <SuitePageStrip title="Workspace settings" subtitle="Profile and local display preferences." />
              <SettingsPanel user={user} />
            </>
          )}
          {view === 'profile' && <ProfilePage />}
          {view === 'owner' && (isSuper ? <OwnerConsole section={ownerSection} /> : <p className="form-error">Super admin access is required.</p>)}
          {view === 'admin' && (user.role === 'admin' || user.role === 'super_admin') && (
            <>
              <SuitePageStrip title="Admin console" subtitle="Platform-wide usage totals." />
              <AdminDashboard user={user} />
            </>
          )}
          {view !== 'chart' && (
            <footer className="page-footer"><span><Command size={13} /> TRADE NEXUS AI <b>·</b> {meta.phase}</span><span><CircleHelp size={13} /> {meta.footer}</span></footer>
          )}
        </div>
      </main>
      <MobileNav />
      <NotificationsPanel
        open={notificationsOpen}
        onUnreadChange={setNotificationUnread}
        onClose={() => {
          setNotificationsOpen(false);
          void fetchNotificationFeed(30)
            .then((feed) => setNotificationUnread(feed.unreadCount))
            .catch(() => undefined);
        }}
      />
    </div>
  );
}
/** Sidebar subscription card: the customer's real plan, never a fixed label. */
function subscriptionTitle(access: { loaded: boolean; planName?: string; planStatus?: string }) {
  if (!access.loaded) return 'Loading…';
  if (!access.planName) return 'No plan';
  if (access.planStatus === 'trialing') return `${access.planName} · Free trial`;
  return `${access.planName} plan`;
}

function subscriptionHint(access: { loaded: boolean; planStatus?: string; trialDaysLeft?: number }) {
  if (!access.loaded) return 'Manage plan & limits';
  if (access.planStatus === 'past_due') return 'Expired · renew in Billing';
  if (access.planStatus === 'canceled') return 'Canceled · choose a plan';
  if (access.planStatus === 'trialing' && access.trialDaysLeft != null) {
    return `${access.trialDaysLeft} market day${access.trialDaysLeft === 1 ? '' : 's'} left`;
  }
  return 'Manage plan & limits';
}

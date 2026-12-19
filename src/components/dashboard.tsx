'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import {
  Activity, ArrowDownToLine, ArrowLeftRight, ArrowUpRight, Bell, CandlestickChart, CreditCard, Crown, FlaskConical,
  CircleHelp, Command, Gauge, History, LayoutDashboard, LogOut, PanelLeftClose, PanelLeftOpen,
  Radio, Newspaper, Search, Settings2, ShieldCheck, Sparkles, TrendingUp, WalletCards,
  Lock, Users, Layers, ListChecks, Receipt, Server, ScrollText, Store, FileText,
 Plug,
} from 'lucide-react';
import { OwnerConsole, type OwnerSection } from './owner/owner-console';
import { PLAN_FEATURE_LABELS, usePlanAccess, VIEW_FEATURE } from '@/lib/plan-access';
import type { SessionUser } from '@/lib/session';
import { AutoTradeConsole } from './auto-trade-console';
import { BrokerAccounts } from './broker-accounts';
import type { OpenPositionsSnapshot } from './open-positions-panel';
import { BacktestScreen } from './backtest-screen';
import { ChartPage } from './chart-page';
import { StrategyLab } from './strategy-lab';
import { TradeReports } from './trade-reports';
import { TradeHistoryPage } from './trade-history-page';
import { MobileNav } from './mobile-nav';
import { PwaInstallHint } from './pwa-install-hint';
import { NexusOverviewDashboard } from './nexus-overview-dashboard';
import { PositionsPage } from './positions-page';
import { MarketWatchPanel } from './market-watch-panel';
import { AiAnalysisPanel } from './ai-analysis-panel';
import { SettingsPanel } from './settings-panel';
import { BillingPanel } from './billing-panel';
import { AdminDashboard } from './admin-dashboard';
import { PlanUsageBanner } from './plan-usage-banner';
import { MultiTradePage } from './multi-trade-page';
import { SuitePageStrip } from './suite-page-strip';
import { TelegramGroupSignalsPanel } from './telegram-group-signals-panel';
import { TelegramAlertsWatch } from './telegram-alerts-watch';
import { EconomicNewsPanel } from './economic-news-panel';
import { FusionAgentPanel } from './fusion-agent-panel';
import { CandlestickStrategiesPanel } from './candlestick-strategies-panel';
import { IndiaAutoTradePanel } from './india-auto-trade-panel';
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
  | 'strategies'
  | 'chart'
  | 'auto-trade'
  | 'reports'
  | 'trade-history'
  | 'backtest'
  | 'market-watch'
  | 'ai-analysis'
  | 'settings'
  | 'profile'
  | 'billing'
  | 'admin'
  | 'owner'
  | 'telegram-signals'
  | 'telegram-alerts'
  | 'fusion-agent'
  | 'candlestick-strategies'
  | 'india-strategies'
  | 'india-auto-trade'
  | 'news';
type ApiStatus = 'checking' | 'online' | 'offline';

const SIDEBAR_STORAGE_KEY = 'tradeai-sidebar-open';

const viewMeta: Record<DashboardView, { crumb: string; eyebrow: string; title: string; subtitle: string; footer: string; phase: string }> = {
  overview: { crumb: 'Dashboard', eyebrow: 'PRO SUITE', title: 'Pro AI Trading Suite', subtitle: 'Advanced institutional-grade trading algorithms.', footer: 'FOUNDATION BUILD', phase: 'PHASE 01' },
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
  strategies: { crumb: 'Strategies', eyebrow: 'STRATEGY LAB', title: 'Strategy setup & research', subtitle: 'Profiles, parameters, forward test, and backtest — live chart on Chart page.', footer: 'STRATEGY LAB', phase: 'PHASE 03' },
  chart: { crumb: 'Chart', eyebrow: 'PRO CHART', title: 'Live strategy chart', subtitle: 'Strategy, symbol, timeframe, ticks, and signals in one view.', footer: 'PRO CHART', phase: 'CHART' },
  'auto-trade': { crumb: 'AI auto trade', eyebrow: 'AUTO EXECUTION', title: 'AI auto trade', subtitle: 'Live MT5 execution with SL, target, and strategy signals.', footer: 'AUTO EXECUTION', phase: 'PHASE 04' },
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
  'market-watch': { crumb: 'Market watch', eyebrow: 'MARKET WATCH', title: 'Multi-instrument watchlist', subtitle: 'Symbols from your auto-trade sessions and default majors.', footer: 'MARKET DATA', phase: 'PHASE 08' },
  'ai-analysis': { crumb: 'AI analysis', eyebrow: 'AI ANALYSIS', title: 'Rule + momentum scanner', subtitle: 'Forward-test the latest bar with your chosen strategy engine.', footer: 'DECISION ENGINE', phase: 'PHASE 09' },
  settings: { crumb: 'Settings', eyebrow: 'SETTINGS', title: 'Workspace settings', subtitle: 'Profile, display, and local UI preferences.', footer: 'PREFERENCES', phase: 'SYSTEM' },
  profile: { crumb: 'Profile', eyebrow: 'ACCOUNT', title: 'Your profile', subtitle: 'Photo, personal details and password.', footer: 'PROFILE', phase: 'ACCOUNT' },
  billing: { crumb: 'Billing', eyebrow: 'SUBSCRIPTION', title: 'Plans & entitlements', subtitle: 'Choose Starter, Pro, or Nexus AI capacity tiers.', footer: 'BILLING', phase: 'COMMERCE' },
  owner: { crumb: 'Owner console', eyebrow: 'OWNER', title: 'Owner console', subtitle: 'Customers, plans, payments, MRPC cost and operations.', footer: 'OWNER CONSOLE', phase: 'OWNER' },
  admin: { crumb: 'Admin', eyebrow: 'ADMIN', title: 'Platform overview', subtitle: 'User, broker, and automation totals across the tenant.', footer: 'ADMIN CONSOLE', phase: 'OPS' },
  'telegram-signals': {
    crumb: 'TG signals',
    eyebrow: 'GROUP READER',
    title: 'Telegram group signals',
    subtitle: 'Connect your Telegram account, pick groups, and read parsed trade signals (no auto-trade).',
    footer: 'TELEGRAM INGEST',
    phase: 'ALERTS',
  },
  'telegram-alerts': {
    crumb: 'TG alerts',
    eyebrow: 'BOT ALERTS',
    title: 'Telegram alerts watch',
    subtitle: 'Strategy-wise lanes and every signal sent to your Telegram group (IST).',
    footer: 'TELEGRAM OUT',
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
  'candlestick-strategies': {
    crumb: 'Candlestick',
    eyebrow: 'PATTERN ENGINES',
    title: 'Candlestick strategies',
    subtitle: 'Six independent pattern scanners — alerts, SL buffer, swing / RR targets.',
    footer: 'CANDLESTICK',
    phase: 'PATTERNS',
  },
  'india-strategies': {
    crumb: 'India Index Strategies',
    eyebrow: 'NIFTY · BANKNIFTY · SENSEX',
    title: 'India Index Strategies',
    subtitle: 'Every India index strategy, with Telegram alerts for setup, entry, TP1 and exit.',
    footer: 'INDIA STRATEGIES',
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
  const lockedFeature = VIEW_FEATURE[view] && !access.allows(VIEW_FEATURE[view]) ? VIEW_FEATURE[view] : undefined;
  /** Trading nav item: shows a lock and opens Billing when the plan does not include the page. */
  const navClass = (v: DashboardView) => `nav-item ${view === v ? 'active' : ''}${access.allows(VIEW_FEATURE[v]) ? '' : ' nav-locked'}`;
  const navHref = (v: DashboardView, href: string) => (access.allows(VIEW_FEATURE[v]) ? href : `/billing?feature=${VIEW_FEATURE[v]}`);
  const lockMark = (v: DashboardView) => (access.allows(VIEW_FEATURE[v]) ? null : <Lock size={13} className="nav-lock" aria-label="Not in your plan" />);
  const ownerNav = (s: OwnerSection) => `nav-item ${view === 'owner' && ownerSection === s ? 'active' : ''}`;

  useEffect(() => {
    if (typeof window === 'undefined' || window.location.hash !== '#positions') return;
    window.location.replace('/positions');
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
              <Link className={ownerNav('brokers')} href="/owner/brokers"><Plug size={17} /> India brokers</Link>
              <Link className={ownerNav('mrpc')} href="/owner/mrpc"><Server size={17} /> MRPC cost</Link>
              <Link className={ownerNav('operations')} href="/owner/operations"><Activity size={17} /> Operations</Link>
              <Link className={ownerNav('audit')} href="/owner/audit"><ScrollText size={17} /> Audit</Link>
            </>
          ) : (
          <>
          <Link className={`nav-item ${view === 'overview' ? 'active' : ''}`} href="/"><LayoutDashboard size={17} /> Dashboard</Link>
          <span className="nav-section">MARKETS</span>
          <Link className={`nav-item ${view === 'market-watch' ? 'active' : ''}`} href="/market-watch"><CandlestickChart size={17} /> Market watch</Link>
          <Link className={`nav-item ${view === 'news' ? 'active' : ''}`} href="/news"><Newspaper size={17} /> Economic news</Link>
          <Link className={`nav-item ${view === 'ai-analysis' ? 'active' : ''}`} href="/ai-analysis"><Sparkles size={17} /> AI analysis</Link>
          <Link className={navClass('fusion-agent')} href={navHref('fusion-agent', '/fusion-agent')}><Sparkles size={17} /> Fusion AI Agent{lockMark('fusion-agent')}</Link>
          <span className="nav-section">TRADING</span>
          <Link className={`nav-item ${view === 'accounts' ? 'active' : ''}`} href="/brokers/accounts"><WalletCards size={17} /> Broker accounts</Link>
          <Link className={navClass('trade')} href={navHref('trade', '/trade')}><ArrowLeftRight size={17} /> Multi trade{lockMark('trade')}</Link>
          <Link className={`nav-item ${view === 'positions' ? 'active' : ''}`} href="/positions"><Activity size={17} /> Positions</Link>
          <Link className={`nav-item ${view === 'chart' ? 'active' : ''}`} href="/chart"><CandlestickChart size={17} /> Chart</Link>
          <Link className={navClass('strategies')} href={navHref('strategies', '/strategies')}><Gauge size={17} /> Strategies{lockMark('strategies')}</Link>
          <Link className={navClass('candlestick-strategies')} href={navHref('candlestick-strategies', '/candlestick-strategies')}><CandlestickChart size={17} /> Candlestick{lockMark('candlestick-strategies')}</Link>
          <Link className={navClass('india-strategies')} href={navHref('india-strategies', '/india-strategies')}><CandlestickChart size={17} /> India Index Strategies{lockMark('india-strategies')}</Link>
          {(access.indiaOpen || user.role === 'admin' || user.role === 'super_admin') && (
            // Opens also when locked: after a plan ends the open trades must stay visible. The page shows the plan notice.
            <Link className={`nav-item ${view === 'india-auto-trade' ? 'active' : ''}${access.indiaLocked ? ' nav-locked' : ''}`} href="/india-auto-trade">
              <CandlestickChart size={17} /> India auto trade
              {access.indiaLocked && <Lock size={13} className="nav-lock" aria-label="Not in your plan" />}
            </Link>
          )}
          <Link className={navClass('auto-trade')} href={navHref('auto-trade', '/auto-trade')}>
            <Sparkles size={17} /> AI auto trade
            {autoTradeLive && <span className="nav-run-dot" title="Auto trade running" />}
          {lockMark('auto-trade')}</Link>
          <Link className={`nav-item ${view === 'telegram-alerts' ? 'active' : ''}`} href="/telegram-alerts"><Bell size={17} /> TG alerts watch</Link>
          <Link className={navClass('telegram-signals')} href={navHref('telegram-signals', '/telegram-signals')}><Radio size={17} /> TG group signals{lockMark('telegram-signals')}</Link>
          <Link className={navClass('reports')} href={navHref('reports', '/reports')}><Activity size={17} /> Reports{lockMark('reports')}</Link>
          <Link className={`nav-item ${view === 'trade-history' ? 'active' : ''}`} href="/trade-history"><History size={17} /> Trade history</Link>
          <Link className={navClass('backtest')} href={navHref('backtest', '/backtest')}><FlaskConical size={17} /> Backtest{lockMark('backtest')}</Link>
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
        {view !== 'chart' && <PwaInstallHint />}
        <div className="page-content">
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
                <Link className="connect-button" href="/trade"><ArrowLeftRight size={16} /> Multi trade</Link>
                <a className="connect-button active-connect" href="#account-form"><ArrowDownToLine size={16} /> Add account</a>
              </>
            ) : view === 'trade' ? (
              <Link className="connect-button active-connect" href="/brokers/accounts"><WalletCards size={16} /> Connect MT5</Link>
            ) : view === 'strategies' ? (
              <Link className="connect-button active-connect" href="/chart"><CandlestickChart size={16} /> Full chart</Link>
            ) : view === 'auto-trade' ? (
              <Link className="connect-button active-connect" href="/chart"><CandlestickChart size={16} /> Chart</Link>
            ) : view === 'telegram-alerts' ? (
              <Link className="connect-button active-connect" href="/auto-trade"><Sparkles size={16} /> Auto-trade</Link>
            ) : view === 'ai-analysis' && hasLiveAccount ? (
              <span className="connect-button muted-connect" aria-live="polite">
                <ShieldCheck size={16} /> MT5 session ready
              </span>
            ) : view === 'ai-analysis' ? (
              <Link className="connect-button active-connect" href="/brokers/accounts"><ArrowDownToLine size={16} /> Connect MT5</Link>
            ) : view === 'owner' || view === 'india-auto-trade' ? null : (
              <Link className="connect-button active-connect" href="/brokers/accounts"><ArrowDownToLine size={16} /> Connect account</Link>
            )}
          </section>}

          {view === 'overview' && (
            <>
              <NexusOverviewDashboard user={user} autoTradeLive={autoTradeLive} onSummary={handleOverviewSummary} />
              <StrategyPerformancePanel
                links={{
                  india: { href: navHref('india-strategies', '/india-strategies'), locked: !access.allows(VIEW_FEATURE['india-strategies']) },
                  forex: { href: navHref('candlestick-strategies', '/candlestick-strategies'), locked: !access.allows(VIEW_FEATURE['candlestick-strategies']) },
                  gold: { href: navHref('strategies', '/strategies'), locked: !access.allows(VIEW_FEATURE.strategies) },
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
                    <Link className="connect-button" href="/auto-trade">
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

          {view === 'strategies' && (
            <>
              <SuitePageStrip
                title="AI strategies"
                subtitle="Backtest, tune parameters, and save profiles."
                actions={
                  <Link className="connect-button" href="/candlestick-strategies">
                    Candlestick strategies (6)
                  </Link>
                }
              />
              <StrategyLab />
            </>
          )}

          {view === 'auto-trade' && (
            <>
              <SuitePageStrip
                title="Smart execution"
                subtitle="Live MT5 auto-trade with SL, targets, and Telegram alerts."
                actions={
                  <Link className="connect-button" href="/telegram-alerts">
                    TG alerts watch <ArrowUpRight size={14} />
                  </Link>
                }
              />
              <AutoTradeConsole />
            </>
          )}

          {view === 'telegram-alerts' && (
            <>
              <SuitePageStrip
                title="Bot signal watch"
                subtitle="Filter by strategy — primary lane and add-ons from AI auto trade."
              />
              <TelegramAlertsWatch />
            </>
          )}

          {view === 'telegram-signals' && (
            <>
              <SuitePageStrip title="Intraday alerts" subtitle="Read signal groups with your Telegram user account — saved to the API." />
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

          {view === 'market-watch' && (
            <>
              <SuitePageStrip title="Market watch" subtitle="Symbols from auto-trade and default majors." />
              <MarketWatchPanel />
            </>
          )}
          {view === 'news' && (
            <>
              <SuitePageStrip title="Macro calendar" subtitle="USD releases in IST — risk filter applies before auto XAUUSD orders." />
              <EconomicNewsPanel isAdmin={user.role === 'admin' || user.role === 'super_admin'} />
            </>
          )}
          {view === 'ai-analysis' && (
            <>
              <SuitePageStrip title="AI scanner" subtitle="Forward-test latest bar with your strategy engine." />
              <AiAnalysisPanel />
            </>
          )}
          {view === 'candlestick-strategies' && (
            <>
              <SuitePageStrip
                title="Candlestick suite"
                subtitle="Six pattern engines · independent Telegram groups · timeframe SL buffer."
                actions={
                  <Link className="connect-button" href="/backtest">
                    <FlaskConical size={14} /> Backtest
                  </Link>
                }
              />
              <CandlestickStrategiesPanel />
            </>
          )}
          {view === 'india-auto-trade' && <IndiaAutoTradePanel />}
          {view === 'india-strategies' && <IndiaStrategiesPanel />}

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

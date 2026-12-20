'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import {
  ChevronDown,
  CircleAlert,
  LineChart,
  LoaderCircle,
  PanelLeftClose,
  PanelLeftOpen,
  Radio,
  Search,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import { TradingChart } from './trading-chart';
import { ChallengePlanPanel } from './challenge-plan-panel';
import { useStrategyChart, type StrategyId } from '@/hooks/use-strategy-chart';
import { brokerAccountLabel } from '@/lib/broker-account-label';
import { TRADING_TIMEFRAME_OPTIONS } from '@/lib/trading-timeframes';
import type { ChallengeLiveSnapshot } from '@/lib/challenge-plan';
import { SymbolInput } from './symbol-input';

type ChartState = ReturnType<typeof useStrategyChart>;

type ApiStatus = 'checking' | 'online' | 'offline';

type Props = {
  chart: ChartState;
  fillViewport?: boolean;
  showAccountInToolbar?: boolean;
  apiStatus?: ApiStatus;
  userInitial?: string;
  onToggleSidebar?: () => void;
  sidebarOpen?: boolean;
};

export function ChartWorkspace({
  chart,
  fillViewport,
  showAccountInToolbar,
  apiStatus = 'checking',
  userInitial,
  onToggleSidebar,
  sidebarOpen = true,
}: Props) {
  const publicMode = chart.connected.length === 0 || chart.chartData?.dataSource === 'public';
  const [strategyOpen, setStrategyOpen] = useState(false);
  const [challengeLive, setChallengeLive] = useState<ChallengeLiveSnapshot | null>(null);
  const strategyMenuRef = useRef<HTMLDivElement>(null);
  const showChallenge = chart.strategyId === 'SMC_GOLD_CHALLENGE';

  useEffect(() => {
    if (!showChallenge) {
      setChallengeLive(null);
      return;
    }
    let active = true;
    const sync = async () => {
      try {
        const response = await fetch('/api/auto-trade', { cache: 'no-store' });
        const rows = (await response.json()) as Array<{
          accountId?: string;
          strategyId?: string;
          challengePlan?: ChallengeLiveSnapshot;
        }>;
        if (!active || !Array.isArray(rows)) return;
        const match =
          rows.find((row) => row.accountId === chart.activeAccountId && row.strategyId === 'SMC_GOLD_CHALLENGE')
          ?? rows.find((row) => row.strategyId === 'SMC_GOLD_CHALLENGE');
        setChallengeLive(match?.challengePlan ?? null);
      } catch {
        if (active) setChallengeLive(null);
      }
    };
    void sync();
    const timer = window.setInterval(() => void sync(), 12_000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [showChallenge, chart.activeAccountId]);

  useEffect(() => {
    if (!strategyOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      if (strategyMenuRef.current && !strategyMenuRef.current.contains(event.target as Node)) {
        setStrategyOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointerDown);
    return () => document.removeEventListener('mousedown', onPointerDown);
  }, [strategyOpen]);

  return (
    <div className={`chart-workspace${fillViewport ? ' chart-workspace-fill' : ''}`}>
      <section className="tv-terminal strategy-chart-panel">
        <header className="tv-topbar">
          <div className="tv-topbar-chrome">
            {onToggleSidebar && (
              <button
                type="button"
                className="tv-chrome-btn"
                onClick={onToggleSidebar}
                aria-label={sidebarOpen ? 'Hide navigation' : 'Show navigation'}
                title={sidebarOpen ? 'Hide navigation' : 'Show navigation'}
              >
                {sidebarOpen ? <PanelLeftClose size={16} /> : <PanelLeftOpen size={16} />}
              </button>
            )}
            <span className="tv-crumb">
              <span className="tv-crumb-quiet">Nexus</span> / Chart
            </span>
            <span className="tv-api-pill" title="API reachability">
              <i className={`status-dot ${apiStatus}`} />
              API {apiStatus === 'checking' ? '…' : apiStatus === 'online' ? 'OK' : 'OFF'}
            </span>
            {publicMode && (
              <span className="tv-public-chip" role="status">
                <CircleAlert size={13} />
                Delayed ·{' '}
                <Link href="/brokers/accounts">Connect MT5</Link>
              </span>
            )}
            {userInitial && <span className="tv-top-avatar" aria-hidden>{userInitial}</span>}
          </div>
          <div className="tv-topbar-row">
          <div className="tv-topbar-left">
            <label className="tv-symbol-search">
              <Search size={15} />
              <SymbolInput
                value={chart.symbol}
                onValueChange={chart.setSymbol}
                maxLength={32}
                aria-label="Symbol"
                placeholder="Symbol"
                showNote={false}
              />
            </label>
            <div className="tv-tf-strip" role="tablist" aria-label="Timeframe">
              {TRADING_TIMEFRAME_OPTIONS.map((item) => (
                <button
                  key={item.value}
                  type="button"
                  role="tab"
                  aria-selected={chart.timeframe === item.value}
                  className={`tv-tf-pill${chart.timeframe === item.value ? ' active' : ''}`}
                  onClick={() => chart.setTimeframe(item.value)}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div className="tv-topbar-mid">
            <div className="tv-strategy-menu" ref={strategyMenuRef}>
              <button
                type="button"
                className="tv-strategy-trigger"
                aria-expanded={strategyOpen}
                aria-haspopup="listbox"
                onClick={() => setStrategyOpen((open) => !open)}
              >
                <SlidersHorizontal size={14} />
                <span className="tv-strategy-trigger-label">{chart.strategyLabel}</span>
                <ChevronDown size={14} className={strategyOpen ? 'open' : ''} />
              </button>
              {strategyOpen && (
                <ul className="tv-strategy-list" role="listbox" aria-label="Strategy">
                  {chart.catalog.map((item) => (
                    <li key={item.id}>
                      <button
                        type="button"
                        role="option"
                        aria-selected={chart.strategyId === item.id}
                        className={chart.strategyId === item.id ? 'active' : ''}
                        onClick={() => {
                          chart.setStrategyId(item.id as StrategyId);
                          setStrategyOpen(false);
                        }}
                      >
                        {item.name}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
            <div className="tv-params-strip" role="group" aria-label="Parameter source">
              <button
                type="button"
                className={`tv-tf-pill${chart.paramsMode === 'setup' ? ' active' : ''}`}
                onClick={() => chart.setParamsMode('setup')}
              >
                My setup
              </button>
              <button
                type="button"
                className={`tv-tf-pill${chart.paramsMode === 'builtin' ? ' active' : ''}`}
                onClick={() => chart.setParamsMode('builtin')}
              >
                Defaults
              </button>
            </div>
            {showAccountInToolbar && chart.connected.length > 0 && (
              <label className="tv-topbar-select compact">
                <select
                  value={chart.activeAccountId}
                  onChange={(e) => chart.setAccountId(e.target.value)}
                  aria-label="Broker account"
                >
                  {chart.connected.map((account) => (
                    <option key={account.id} value={account.id}>
                      {brokerAccountLabel(account)}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>

          <div className="tv-topbar-right">
            {chart.chartLoadModeControl ? (
              <div className="tv-params-strip" role="group" aria-label="Chart load mode">
                <button
                  type="button"
                  className={`tv-tf-pill${chart.chartLoadMode === 'auto' ? ' active' : ''}`}
                  title="Load chart automatically when you open the page or change settings"
                  onClick={() => chart.setChartLoadMode('auto')}
                >
                  Auto load
                </button>
                <button
                  type="button"
                  className={`tv-tf-pill${chart.chartLoadMode === 'manual' ? ' active' : ''}`}
                  title="Load chart only when you press Load chart"
                  onClick={() => chart.setChartLoadMode('manual')}
                >
                  Manual
                </button>
              </div>
            ) : null}
            <button
              type="button"
              className={`tv-topbar-btn${chart.liveChart ? ' live' : ''}`}
              onClick={() => chart.setLiveChart((c) => !c)}
            >
              <Radio size={14} /> {chart.liveChart ? 'Live' : 'Paused'}
            </button>
            <button
              type="button"
              className={`tv-topbar-btn${chart.chartSessionActive || chart.chartLoadMode === 'auto' ? '' : ' accent'}`}
              disabled={!!chart.busy}
              onClick={() => void chart.loadChart()}
              title={
                chart.chartSessionActive
                  ? 'Reload chart from API'
                  : chart.chartLoadMode === 'manual'
                    ? 'Load chart data (manual mode — no fetch until you click)'
                    : 'Load chart now'
              }
            >
              {chart.busy === 'chart' ? <LoaderCircle size={14} className="spin" /> : <LineChart size={14} />}
              {chart.chartSessionActive ? 'Refresh' : 'Load chart'}
            </button>
            <Link className="tv-topbar-btn accent" href="/forex/auto-trade">
              <Sparkles size={14} /> Trade
            </Link>
          </div>
          </div>
        </header>

        {chart.error && <p className="form-error chart-inline-error">{chart.error}</p>}

        {showChallenge ? (
          <ChallengePlanPanel variant="chart" live={challengeLive} showTable showStartDate />
        ) : null}

        {!chart.chartSessionActive && !chart.busy && chart.chartLoadMode === 'manual' && (
          <div className="chart-load-hint" role="status">
            <p>Chart data is not loaded yet (manual mode).</p>
            <p className="chart-load-hint-quiet">
              Pick strategy, symbol, and account, then press <strong>Load chart</strong>. Switch to <strong>Auto load</strong> in the toolbar to fetch on page open.
            </p>
            <button type="button" className="tv-topbar-btn accent" onClick={() => void chart.loadChart()}>
              <LineChart size={14} /> Load chart
            </button>
          </div>
        )}

        <TradingChart
          key={chart.selectionKey}
          ref={chart.chartRef}
          size="pro"
          fillParent={fillViewport}
          data={chart.chartData}
          live={chart.liveChart && chart.chartSessionActive}
          updatedAt={chart.lastChartUpdate}
          refreshing={chart.chartRefreshing}
          liveTick={chart.liveTick}
          tickStreamConnected={chart.tickStreamConnected}
          onChartViewLockChange={chart.setChartViewLocked}
        />
      </section>
    </div>
  );
}
'use client';

import Link from 'next/link';
import { CircleAlert, LineChart, LoaderCircle, Radio } from 'lucide-react';
import { TradingChart } from './trading-chart';
import { timeframeLabel, useStrategyChart, type StrategyId } from '@/hooks/use-strategy-chart';
import { TRADING_TIMEFRAME_OPTIONS } from '@/lib/trading-timeframes';

type ChartState = ReturnType<typeof useStrategyChart>;

type Props = {
  chart: ChartState;
  fillViewport?: boolean;
  showAccountInToolbar?: boolean;
};

export function ChartWorkspace({ chart, fillViewport, showAccountInToolbar }: Props) {

  return (
    <div className={`chart-workspace${fillViewport ? ' chart-workspace-fill' : ''}`}>
      {chart.connected.length === 0 && (
        <div className="strategy-top-alert chart-top-alert" role="alert">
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
            <h2>
              {chart.symbol.trim() || 'Instrument'} · {timeframeLabel(chart.chartData?.timeframe ?? chart.timeframe)} · {chart.strategyLabel}
            </h2>
          </div>
          <div className="tv-chart-controls">
            <label className="tv-inline-control">
              Strategy
              <select value={chart.strategyId} onChange={(e) => chart.setStrategyId(e.target.value as StrategyId)}>
                {chart.catalog.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </label>
            <label className="tv-inline-control">
              Symbol
              <input value={chart.symbol} onChange={(e) => chart.setSymbol(e.target.value)} maxLength={32} />
            </label>
            <label className="tv-inline-control">
              Timeframe
              <select value={chart.timeframe} onChange={(e) => chart.setTimeframe(e.target.value)}>
                {TRADING_TIMEFRAME_OPTIONS.map((item) => (
                  <option key={item.value} value={item.value}>{item.label}</option>
                ))}
              </select>
            </label>
            {showAccountInToolbar && (
              <label className="tv-inline-control">
                Account
                <select
                  value={chart.activeAccountId}
                  onChange={(e) => chart.setAccountId(e.target.value)}
                  disabled={chart.connected.length === 0}
                >
                  {chart.connected.map((account) => (
                    <option key={account.id} value={account.id}>{account.brokerName} · {account.accountLogin}</option>
                  ))}
                </select>
              </label>
            )}
            <button
              type="button"
              className={`row-connect ${chart.liveChart ? 'live-toggle-on' : ''}`}
              onClick={() => chart.setLiveChart((c) => !c)}
            >
              <Radio size={14} /> {chart.liveChart ? 'Live' : 'Paused'}
            </button>
            <button type="button" className="row-connect" disabled={!!chart.busy || !chart.activeAccountId} onClick={() => void chart.loadChart()}>
              {chart.busy === 'chart' ? <LoaderCircle size={14} className="spin" /> : <LineChart size={14} />} Refresh
            </button>
          </div>
        </div>
        <div className="strategy-chart-meta">
          <span className="chart-params-toggle" role="group" aria-label="Chart parameter source">
            <button
              type="button"
              className={`strategy-sync-chip chart-mode-btn${chart.paramsMode === 'setup' ? ' live' : ''}`}
              onClick={() => chart.setParamsMode('setup')}
              title="Uses Strategy setup (saved configuration)"
            >
              My setup
            </button>
            <button
              type="button"
              className={`strategy-sync-chip chart-mode-btn${chart.paramsMode === 'builtin' ? ' live' : ''}`}
              onClick={() => chart.setParamsMode('builtin')}
              title="Uses built-in strategy defaults (catalog)"
            >
              Strategy defaults
            </button>
          </span>
          <span className="strategy-sync-chip">{chart.strategyLabel}</span>
          {chart.paramsMode === 'setup' && chart.params.stopLossPoints && (
            <span className="strategy-sync-chip muted">
              SL {chart.params.stopLossPoints} · TP1 {chart.params.takeProfitPoints ?? '—'} · TP2 {chart.params.takeProfit2Points ?? '—'}
            </span>
          )}
          {chart.paramsMode === 'builtin' && chart.selected && (
            <span className="strategy-sync-chip muted">
              Defaults · SL {chart.selected.defaults.stopLossPoints ?? '—'}
            </span>
          )}
          {chart.activeAccount && (
            <span className="strategy-sync-chip muted">{chart.activeAccount.brokerName} · {chart.activeAccount.accountLogin}</span>
          )}
          {chart.tickStreamConnected && <span className="strategy-sync-chip live">Tick stream</span>}
          {chart.chartViewLocked && <span className="strategy-sync-chip muted">History view · click Latest on chart</span>}
          <Link className="strategy-sync-chip live strategy-go-auto" href="/auto-trade">Auto trade →</Link>
          {!fillViewport && <Link className="strategy-sync-chip" href="/strategies">Research ↗</Link>}
        </div>
        {chart.error && <p className="form-error chart-inline-error">{chart.error}</p>}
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

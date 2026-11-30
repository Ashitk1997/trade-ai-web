'use client';

import { FormEvent, Fragment, useEffect, useState } from 'react';
import { FileDown, ImageDown, LoaderCircle } from 'lucide-react';
import { downloadBacktestImage, downloadBacktestPdf } from '@/lib/backtest-report-download';
import {
  formatBacktestTradeStatus,
  formatTradePipsFromPoints,
  formatTradePoints,
} from '@/lib/backtest-trade-display';
import type { StrategyId } from '@/hooks/use-strategy-chart';
import {
  effectiveNumericParamsForStrategy,
  readChartParamsMode,
  readStrategySetup,
  subscribeStrategySetup,
} from '@/lib/strategy-config-store';
import { TRADING_TIMEFRAME_OPTIONS } from '@/lib/trading-timeframes';
import { ChallengePlanPanel } from '@/components/challenge-plan-panel';
import {
  readChallengeStartDateIst,
  readChallengeTier,
  subscribeChallengePrefs,
  challengeTierLabel,
  writeChallengePrefs,
  type ChallengeCapitalTier,
} from '@/lib/challenge-plan';

type StrategyDefinition = { id: StrategyId; name: string; description: string; defaults: Record<string, number> };

type BacktestTfChoice = (typeof TRADING_TIMEFRAME_OPTIONS)[number]['value'] | 'both';

/** Backtest uses one ladder sheet (TP touches + P/L), not three separate TP1/TP2/TP3 reports. */
const BACKTEST_EXIT_MODE = 'ALL' as const;

const BACKTEST_LOT_OPTIONS = ['0.01', '0.02', '0.05', '0.1', '0.2', '0.5', '1'] as const;

type TargetResult = {
  label: string;
  price: number;
  result: 'HIT' | 'STOP_LOSS' | 'OPEN';
  points: number;
};

type TradeRow = {
  time?: number;
  timeIst: string;
  timeGold?: string;
  timeframe: string;
  side: 'BUY' | 'SELL';
  entry: number;
  stopLoss: number;
  tp1: number;
  tp2: number;
  tp3: number;
  targets?: TargetResult[];
  exit: string;
  exitPrice?: number;
  stopGap?: boolean;
  grossPoints: number;
  netPoints: number;
  pnlUsd: number;
  pnlInr: number;
  tp1Hit?: boolean;
  tp2Hit?: boolean;
  tp3Hit?: boolean;
  challengeDay?: number;
  challengeLots?: number;
};

type Report = {
  presetId: string;
  strategyName: string;
  description: string;
  symbol: string;
  lots: number;
  usdInr: number;
  rateSource: 'live' | 'manual';
  spread: number;
  slippage: number;
  exitMode: string;
  profitProtection?: { mode: 'AUTO' | 'TELEGRAM' };
  exitResults?: Array<{ exitMode: string; summary: Report['summary']; trades: TradeRow[] }>;
  historyNote: string;
  challengePlan?: {
    tier?: ChallengeCapitalTier;
    tierLabel?: string;
    startDateIst: string;
    startBalanceUsd: number;
    endPlanBalanceUsd: number;
    netPlanPnlUsd: number;
    targetReached: boolean;
    tradesTaken: number;
    maxTradesPerDay: number;
    stopLossPips: number;
    note: string;
    dailyBreakdown: Array<{
      dayIndex: number;
      dateIst: string;
      dailyProfitTargetUsd: number;
      planBalanceTargetUsd: number;
      lotSize: number;
      trades: number;
      realizedUsd: number;
      metDailyTarget: boolean;
    }>;
  };
  dataHealth: {
    status: 'ok' | 'empty';
    provider: string;
    lastSuccess: string;
    lastClosedCandle: string;
    stale: boolean;
    bars: number;
  };
  summary: {
    signals: number;
    wins: number;
    losses: number;
    breakeven: number;
    winRate: number;
    profitFactor: number | null;
    grossPoints: number;
    netPoints: number;
    winPoints: number;
    lossPoints: number;
    pnlUsd: number;
    pnlInr: number;
    maxDrawdownUsd: number;
    maxDrawdownInr: number;
    tp1Hits: number;
    tp2Hits: number;
    tp3Hits: number;
    targetLabels?: string[];
    targetHits?: number[];
  };
  trades: TradeRow[];
};

function istDate(offsetDays: number) {
  const date = new Date(Date.now() + offsetDays * 86_400_000);
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(date);
}

function errorMessage(message: string | string[] | undefined, fallback: string) {
  return Array.isArray(message) ? message.join(' ') : message ?? fallback;
}

function points(value: number) {
  return `${value > 0 ? '+' : ''}${value.toFixed(2)}`;
}

const XAU_OZ_PER_LOT = 100;

function splitTimeIst(timeIst: string) {
  const match = timeIst.match(/^(\d{4}-\d{2}-\d{2})\s+(.+)$/);
  if (!match) return { dateKey: timeIst, clockIst: timeIst };
  return { dateKey: match[1], clockIst: match[2] };
}

function formatIstClock(trade: TradeRow) {
  const { clockIst } = splitTimeIst(trade.timeIst);
  return clockIst;
}

function formatGoldClock(trade: TradeRow) {
  if (trade.timeGold) return trade.timeGold;
  if (typeof trade.time !== 'number') return '—';
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/London',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(new Date(trade.time * 1000));
}

function formatSheetDay(dateKey: string) {
  const [year, month, day] = dateKey.split('-').map(Number);
  const noon = new Date(Date.UTC(year, month - 1, day, 6, 30, 0));
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    day: '2-digit',
    month: 'long',
    weekday: 'long',
  }).formatToParts(noon);
  const pick = (type: string) => parts.find((part) => part.type === type)?.value ?? '';
  return `${pick('day')}-${pick('month')} ${pick('weekday')}`;
}

function formatUsdPnl(value: number) {
  const sign = value < 0 ? '-' : '';
  return `${sign}$${Math.abs(value).toFixed(2)}`;
}

function formatInrPnl(value: number) {
  const sign = value < 0 ? '-' : '';
  const formatted = Math.abs(value).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return `${sign}₹${formatted}`;
}

function groupTradesByDay(trades: TradeRow[]) {
  const sorted = [...trades].sort((a, b) => a.timeIst.localeCompare(b.timeIst));
  const groups = new Map<string, TradeRow[]>();
  for (const trade of sorted) {
    const { dateKey } = splitTimeIst(trade.timeIst);
    const bucket = groups.get(dateKey) ?? [];
    bucket.push(trade);
    groups.set(dateKey, bucket);
  }
  return [...groups.entries()].sort(([a], [b]) => a.localeCompare(b));
}

export function BacktestScreen() {
  const [strategyId, setStrategyId] = useState<StrategyId>('GOLD_SCALP');
  const [symbol, setSymbol] = useState('XAUUSD');
  const [fromDate, setFromDate] = useState(istDate(-30));
  const [toDate, setToDate] = useState(istDate(0));
  const [tradingDays, setTradingDays] = useState<'ALL' | 'MON_WED'>('ALL');
  const [timeframe, setTimeframe] = useState<BacktestTfChoice>('5');
  const [lots, setLots] = useState<string>('0.01');
  const [stopLoss, setStopLoss] = useState('');
  const [protectionMode, setProtectionMode] = useState<'OFF' | 'AUTO' | 'TELEGRAM'>('OFF');
  const [minRiskPct, setMinRiskPct] = useState('50');
  const [minPeakPoints, setMinPeakPoints] = useState('0');
  const [retracePct, setRetracePct] = useState('50');
  const [bookPct, setBookPct] = useState('50');
  const [fullCloseRetracePct, setFullCloseRetracePct] = useState('40');
  const [reEntryEnabled, setReEntryEnabled] = useState(true);
  const [reEntrySlPoints, setReEntrySlPoints] = useState('5');
  const [maxCycles, setMaxCycles] = useState('0');
  const [reportStopLoss, setReportStopLoss] = useState<number | null>(null);
  const [report, setReport] = useState<Report | null>(null);
  const [busy, setBusy] = useState(false);
  const [exporting, setExporting] = useState<'pdf' | 'image' | ''>('');
  const [error, setError] = useState('');
  const [catalog, setCatalog] = useState<StrategyDefinition[]>([]);
  const [paramsMode, setParamsMode] = useState<'setup' | 'builtin'>('setup');
  const [challengeTier, setChallengeTier] = useState<ChallengeCapitalTier>(() => readChallengeTier());

  const selected = catalog.find((item) => item.id === strategyId);
  useEffect(() => {
    void fetch('/api/strategies/catalog')
      .then((response) => response.json())
      .then((catalogRows) => {
        if (!Array.isArray(catalogRows) || catalogRows.length === 0) return;
        setCatalog(catalogRows);
        const stored = readStrategySetup();
        const fromStore = stored?.strategyId as StrategyId | undefined;
        if (fromStore && catalogRows.some((row: StrategyDefinition) => row.id === fromStore)) {
          setStrategyId(fromStore);
        } else {
          setStrategyId(catalogRows[0].id);
        }
      })
      .catch(() => setError('Strategies could not be loaded.'));
  }, []);

  useEffect(() => {
    setParamsMode(readChartParamsMode());
    const stored = readStrategySetup();
    if (stored?.volume && BACKTEST_LOT_OPTIONS.includes(stored.volume as (typeof BACKTEST_LOT_OPTIONS)[number])) {
      setLots(stored.volume);
    }
    return subscribeStrategySetup(() => {
      setParamsMode(readChartParamsMode());
      const next = readStrategySetup();
      if (next?.volume && BACKTEST_LOT_OPTIONS.includes(next.volume as (typeof BACKTEST_LOT_OPTIONS)[number])) {
        setLots(next.volume);
      }
    });
  }, []);

  useEffect(() => subscribeChallengePrefs(() => {
    setChallengeTier(readChallengeTier());
    if (strategyId === 'SMC_GOLD_CHALLENGE') setFromDate(readChallengeStartDateIst());
  }), [strategyId]);

  useEffect(() => {
    if (strategyId !== 'SMC_GOLD_CHALLENGE' || !fromDate) return;
    writeChallengePrefs({ startDateIst: fromDate });
  }, [strategyId, fromDate]);

  useEffect(() => {
    const stored = readStrategySetup();
    if (stored?.timeframe && stored.strategyId === strategyId) {
      const match = TRADING_TIMEFRAME_OPTIONS.find((item) => item.value === stored.timeframe);
      if (match) {
        setTimeframe(match.value);
        return;
      }
    }
    if (strategyId === 'SMC_GOLD_PRO' || strategyId === 'SMC_GOLD_CHALLENGE') setTimeframe('15');
    else if (strategyId === 'MSM_SCALP') setTimeframe('1');
    else if (strategyId === 'GOLD_SCALP' || strategyId === 'GOLD_SCALP_SWEEP') setTimeframe('16388');
    else if (strategyId === 'GOLD_SCALP_H1' || strategyId === 'XAUUSD_MRPC_SWING') setTimeframe('16385');
    else if (strategyId === 'XAUUSD_MRPC_SWING_H4') setTimeframe('16388');
    else if (strategyId === 'GOLD_SCALP_M5' || strategyId === 'XAUUSD_MRPC_SCALP') setTimeframe('5');
    else setTimeframe('5');
    if (strategyId === 'SMC_GOLD_CHALLENGE') {
      setFromDate(readChallengeStartDateIst());
      setToDate(istDate(0));
    }
  }, [strategyId]);

  async function run(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const definition = catalog.find((item) => item.id === strategyId);
      const params = definition ? effectiveNumericParamsForStrategy(strategyId, definition.defaults) : {};
      const stopLossNum = Number(stopLoss);
      if (strategyId !== 'SMC_GOLD_CHALLENGE' && stopLoss.trim() &&
          (!Number.isFinite(stopLossNum) || stopLossNum < 0.1 || stopLossNum > 5000)) {
        setError('Stop loss must be between 0.1 and 5000 price points.');
        return;
      }
      if (strategyId !== 'SMC_GOLD_CHALLENGE' && stopLoss.trim()) {
        params.stopLossPoints = stopLossNum;
      }
      const storedAccountId = readStrategySetup()?.accountId;
      const lotsNum = Number(lots);
      if (!Number.isFinite(lotsNum) || lotsNum < 0.01) {
        setError('Lot size must be at least 0.01.');
        setBusy(false);
        return;
      }
      if (protectionMode === 'TELEGRAM' && Number(fullCloseRetracePct) > 0
        && Number(fullCloseRetracePct) <= Number(retracePct)) {
        setError('Full close retrace must be greater than first retrace, or 0 to disable.');
        return;
      }
      const response = await fetch('/api/strategies/backtest-report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          strategyId,
          symbol: symbol.trim(),
          fromDate,
          toDate,
          lots: lotsNum,
          exitMode: BACKTEST_EXIT_MODE,
          tradingDays,
          ...(timeframe === 'both' ? { bothTimeframes: true } : { timeframe: Number(timeframe) }),
          ...(Object.keys(params).length > 0 ? { params } : {}),
          ...(storedAccountId ? { accountId: storedAccountId } : {}),
          ...(strategyId === 'SMC_GOLD_CHALLENGE' ? { challengeTier } : {}),
          ...(protectionMode === 'OFF' ? {} : {
            profitProtection: {
              mode: protectionMode,
              minRiskPct: protectionMode === 'AUTO' ? Number(minRiskPct) : 50,
              minPeakPoints: protectionMode === 'TELEGRAM' ? Number(minPeakPoints) : 0,
              retracePct: Number(retracePct),
              bookPct: Number(bookPct),
              fullCloseRetracePct: protectionMode === 'TELEGRAM' ? Number(fullCloseRetracePct) : 0,
              reEntryEnabled: protectionMode === 'TELEGRAM' && reEntryEnabled,
              reEntrySlPoints: protectionMode === 'TELEGRAM' && reEntryEnabled ? Number(reEntrySlPoints) : 5,
              reEntryUseLastBookVolume: true,
              maxCycles: protectionMode === 'TELEGRAM' && reEntryEnabled ? Number(maxCycles) : 0,
            },
          }),
        }),
      });
      const payload = await response.json();
      if (!response.ok) {
        setError(errorMessage(payload.message, 'Backtest failed.'));
        return;
      }
      setReport(payload as Report);
      setReportStopLoss(strategyId === 'SMC_GOLD_CHALLENGE' ? null : params.stopLossPoints ?? null);
      if (strategyId === 'EMA_200_CROSS') {
        sessionStorage.setItem('tradeai.backtest.strategyId', strategyId);
        sessionStorage.setItem('tradeai.backtest.symbol', symbol.trim());
        sessionStorage.setItem('tradeai.backtest.fromDate', fromDate);
        sessionStorage.setItem('tradeai.backtest.toDate', toDate);
        window.dispatchEvent(new Event('tradeai-backtest-sync'));
      }
    } catch {
      setError('Backtest request timed out or failed.');
    } finally {
      setBusy(false);
    }
  }

  async function downloadReport(kind: 'pdf' | 'image') {
    if (!report) return;
    setExporting(kind);
    setError('');
    try {
      const model = {
        strategyName: report.strategyName,
        symbol: report.symbol,
        rangeLabel: `${fromDate.split('-').reverse().join('/')} — ${toDate.split('-').reverse().join('/')} (IST)`,
        exitLabel: report.profitProtection
          ? `${report.profitProtection.mode} profit protection (estimated)`
          : strategyId === 'EMA_200_CROSS'
            ? 'TP1 → TP2 → EMA 200 (one report)'
            : 'TP1 → TP2 → TP3 (one report)',
        historyNote: report.profitProtection
          ? `${report.historyNote}${report.usdInr <= 1 ? ' INR P/L unavailable: no USD/INR exchange rate was supplied.' : ''}`
          : `${report.historyNote} One report: TP touches logged; P/L uses the highest target reached (else SL).`,
        usdInr: report.usdInr,
        suppressInr: Boolean(report.profitProtection && report.usdInr <= 1),
        lots: report.lots,
        ema200: strategyId === 'EMA_200_CROSS',
        sections: views.map((view) => ({
          exitMode: view.exitMode,
          summary: view.summary,
          trades: view.trades,
        })),
      };
      if (kind === 'pdf') await downloadBacktestPdf(model);
      else await downloadBacktestImage(model);
    } catch {
      setError('The report could not be downloaded.');
    } finally {
      setExporting('');
    }
  }

  const views = !report
    ? []
    : report.exitResults?.length
      ? report.exitResults
      : [{ exitMode: report.exitMode, summary: report.summary, trades: report.trades }];
  const inrPnl = (value: number) => report?.profitProtection && report.usdInr <= 1 ? '—' : formatInrPnl(value);

  return (
    <section className="section-panel backtest-screen">
      <div className="bt-health">
        <strong>Data health</strong>
        <span>Status: {report ? report.dataHealth.status : 'waiting'}</span>
        <span>Provider: {report?.dataHealth.provider ?? 'MT5'}</span>
        <span>Last closed candle: {report?.dataHealth.lastClosedCandle ?? '—'}</span>
        <span>Stale: {report ? String(report.dataHealth.stale) : '—'}</span>
        <span>Bars: {report?.dataHealth.bars ?? '—'}</span>
      </div>

      <header className="bt-title">
        <h2>GOLD backtest {symbol.trim() || 'XAUUSD'}</h2>
        <p>Choose a strategy and timeframe. Results use historical candles only.</p>
      </header>

      <form onSubmit={run}>
        <label className="bt-strategy">
          Strategy
          <select
            value={strategyId}
            onChange={(event) => {
              const id = event.target.value as StrategyId;
              setStrategyId(id);
            }}
          >
            {catalog.map((item) => (
              <option key={item.id} value={item.id}>{item.name}</option>
            ))}
          </select>
        </label>
        <p className="bt-desc">{strategyId === 'SMC_GOLD_CHALLENGE' ? selected?.description.replace('100-pip SL', '1-point (10-pip) SL') : selected?.description}</p>
        <p className="bt-note">
          Parameters: {paramsMode === 'setup' ? 'My setup (Strategies / Chart)' : 'Strategy catalog defaults'} — SL, targets, trail, and logic fields match your saved configuration.
          {strategyId === 'SMC_GOLD_CHALLENGE'
            ? ` From date = IST day 1 (${challengeTierLabel(challengeTier)}): 1-point (10-pip) SL, daily cap, plan lots. M15 exits.`
            : strategyId === 'SMC_GOLD_PRO'
              ? ' SMC reads H4/H1/5M structure; the timeframe you pick is where exits are simulated (M15 recommended).'
              : strategyId === 'RANGE_TRADING'
                ? ' M5 range trading with 40-bar S/R zones — run a long date span here for spread/commission in the report.'
                : null}
        </p>

        {strategyId === 'SMC_GOLD_CHALLENGE' ? (
          <ChallengePlanPanel
            variant="compact"
            showTable={false}
            showStartDate={false}
            stopLossLabel="1-point (10-pip) SL"
            startDateIst={fromDate}
            onTierChange={setChallengeTier}
          />
        ) : null}
        <div className="bt-form-grid">
          <label>Symbol<input value={symbol} onChange={(event) => setSymbol(event.target.value)} required /></label>
          <label>
            Timeframe
            <select
              value={timeframe}
              onChange={(event) => setTimeframe(event.target.value as BacktestTfChoice)}
            >
              {strategyId === 'EMA_200_CROSS' ? <option value="both">M5 + M15 (both)</option> : null}
              {TRADING_TIMEFRAME_OPTIONS.map((item) => (
                <option key={item.value} value={item.value}>{item.label}</option>
              ))}
            </select>
          </label>
          <label>From (IST)<input type="date" value={fromDate} onChange={(event) => setFromDate(event.target.value)} required /></label>
          <label>To (IST)<input type="date" value={toDate} onChange={(event) => setToDate(event.target.value)} required /></label>
          <label>
            Exit
            <input
              value={
                protectionMode !== 'OFF'
                  ? 'Profit protection + TP3 / SL (estimated)'
                  : strategyId === 'EMA_200_CROSS'
                  ? 'TP1 → TP2 → EMA 200 (one report)'
                  : 'TP1 → TP2 → TP3 (one report)'
              }
              readOnly
            />
          </label>
          <label>Days
            <select value={tradingDays} onChange={(event) => setTradingDays(event.target.value as 'ALL' | 'MON_WED')}>
              <option value="ALL">Mon–Fri (Sat–Sun excluded)</option>
              <option value="MON_WED">Mon–Wed only</option>
            </select>
          </label>
          <label>Lots (size)
            <select value={lots} onChange={(event) => setLots(event.target.value)}>
              {BACKTEST_LOT_OPTIONS.map((value) => (
                <option key={value} value={value}>{value} lot{value === '1' ? '' : 's'}</option>
              ))}
            </select>
          </label>
          <label>Stop loss / max SL (price points)
            <input
              type="number"
              min="0.1"
              max="5000"
              step="any"
              value={stopLoss}
              onChange={(event) => setStopLoss(event.target.value)}
              placeholder="Use strategy setup"
              disabled={strategyId === 'SMC_GOLD_CHALLENGE'}
            />
          </label>
        </div>
        <div className="bt-form-grid">
          <label>Profit protection
            <select value={protectionMode} onChange={(event) => {
              const mode = event.target.value as 'OFF' | 'AUTO' | 'TELEGRAM';
              setProtectionMode(mode);
              setRetracePct(mode === 'TELEGRAM' ? '20' : '50');
              setBookPct(mode === 'TELEGRAM' ? '100' : '50');
            }}>
              <option value="OFF">Off (existing backtest)</option>
              <option value="AUTO">Auto Trade protection</option>
              <option value="TELEGRAM">Telegram protection on strategy trades</option>
            </select>
          </label>
          {protectionMode === 'AUTO' ? (
            <label>Minimum peak (% of initial SL risk)<input type="number" min="1" max="99" step="1" value={minRiskPct} onChange={(e) => setMinRiskPct(e.target.value)} required /></label>
          ) : null}
          {protectionMode === 'TELEGRAM' ? (
            <label>Minimum peak (price points)<input type="number" min="0" max="5000" step="any" value={minPeakPoints} onChange={(e) => setMinPeakPoints(e.target.value)} required /></label>
          ) : null}
          {protectionMode !== 'OFF' ? (
            <>
              <label>First retrace %<input type="number" min="1" max="99" step="1" value={retracePct} onChange={(e) => setRetracePct(e.target.value)} required /></label>
              <label>Close lots %<input type="number" min="1" max={protectionMode === 'AUTO' ? '99' : '100'} step="1" value={bookPct} onChange={(e) => setBookPct(e.target.value)} required /></label>
            </>
          ) : null}
          {protectionMode === 'TELEGRAM' ? (
            <>
              <label>Full close retrace % (0 = off)<input type="number" min="0" max="99" step="1" value={fullCloseRetracePct} onChange={(e) => setFullCloseRetracePct(e.target.value)} required /></label>
              <label>Re-entry
                <select value={reEntryEnabled ? 'yes' : 'no'} onChange={(e) => setReEntryEnabled(e.target.value === 'yes')}>
                  <option value="yes">On</option><option value="no">Off</option>
                </select>
              </label>
              {reEntryEnabled ? (
                <>
                  <label>Re-entry SL (price points)<input type="number" min="0.01" max="5000" step="any" value={reEntrySlPoints} onChange={(e) => setReEntrySlPoints(e.target.value)} required /></label>
                  <label>Max re-entry cycles (0 = unlimited)<input type="number" min="0" max="100" step="1" value={maxCycles} onChange={(e) => setMaxCycles(e.target.value)} required /></label>
                </>
              ) : null}
            </>
          ) : null}
        </div>
        {protectionMode !== 'OFF' ? (
          <p className="bt-note">XAUUSD only; P/L assumes 100 oz per lot. Strategy entries only; TP3 and SL with adverse wick first. Partial lots follow the live 1–99% and 0.01-lot rounding rule, even for 100%; too-small partials close fully. Telegram re-entry uses last booked lots, before TP3 or original SL. Auto Trade re-entry and opposite-signal exits are not simulated. This candle estimate does not change live settings.</p>
        ) : null}
        <p className="bt-note">
          {strategyId === 'SMC_GOLD_CHALLENGE'
            ? 'Challenge backtest ignores the lot picker — each trade uses the plan lot for its IST day.'
            : 'Profit / loss in the sheet scales with lots (XAUUSD: net points × lots × 100 ≈ USD per closed trade).'}
        </p>
        <p className="bt-note">
          Stop loss is a price distance (XAUUSD: 10 = $10.00); some strategies use it as a maximum for their structural stop.
          Leave blank to use the strategy setup. Challenge uses its fixed plan stop. Backtest changes do not update auto-trade.
          Past results do not guarantee future profit.
        </p>
        <p className="bt-note">Backtest pip convention: 1 price point = 10 pips. Price, stop-loss distance and USD P/L are unchanged.</p>

        {error && <p className="form-error">{error}</p>}
        <div className="bt-actions">
          <button type="submit" className="submit-button" disabled={busy}>
            {busy ? <LoaderCircle size={14} className="spin" /> : null} Run backtest
          </button>
        </div>
      </form>

      {report && views.length > 0 && (
        <>
          <p className="bt-note">
            {report.historyNote}
            {report.profitProtection ? '' : report.exitMode === 'LADDER'
              ? strategyId === 'EMA_200_CROSS'
                ? ' One report: TP touches are logged; P/L is exit to trail SL or EMA 200 (TP3).'
                : ' One report: TP touches are logged; P/L is the highest TP reached, otherwise SL.'
              : ` Exit ${report.exitMode}.`}
          </p>
          {reportStopLoss !== null ? <p className="bt-note">Stop loss / max SL tested: {reportStopLoss} price points.</p> : null}
          {report.profitProtection && report.usdInr <= 1 ? <p className="bt-note">INR P/L unavailable: no USD/INR exchange rate was supplied.</p> : null}
          {report.challengePlan ? (
            <p className="bt-note">{report.challengePlan.note}</p>
          ) : null}
          <div className="bt-download">
            <button type="button" onClick={() => void downloadReport('pdf')} disabled={exporting !== ''}>
              {exporting === 'pdf' ? <LoaderCircle size={14} className="spin" /> : <FileDown size={14} />} Download PDF
            </button>
            <button type="button" onClick={() => void downloadReport('image')} disabled={exporting !== ''}>
              {exporting === 'image' ? <LoaderCircle size={14} className="spin" /> : <ImageDown size={14} />} Download image
            </button>
          </div>
          {views.map((view) => {
            const summary = view.summary;
            const performanceGroups = groupTradesByDay(view.trades);
            const grandTotalUsd = summary.pnlUsd;
            const grandTotalInr = summary.pnlInr;
            return (
          <Fragment key={view.exitMode}>
          {views.length > 1 ? <h3 className="bt-note">Exit {view.exitMode}</h3> : null}
          <div className="bt-metrics">
            <article><span>Points</span><strong className={summary.grossPoints >= 0 ? 'pos' : 'neg'}>{points(summary.grossPoints)}</strong></article>
            <article><span>Win pts / loss pts</span><strong>{points(summary.winPoints)} / {points(summary.lossPoints)}</strong></article>
            <article><span>Max drawdown (points)</span><strong className="neg">{summary.maxDrawdownUsd.toFixed(2)}</strong></article>
          </div>
          <div className="bt-stats">
            {report.challengePlan ? (
              <>
                <article>
                  <span>Plan balance (from $100)</span>
                  <strong className={report.challengePlan.targetReached ? 'pos' : ''}>
                    ${report.challengePlan.startBalanceUsd} → ${report.challengePlan.endPlanBalanceUsd.toFixed(2)}
                    {report.challengePlan.targetReached ? ' ✓' : ''}
                  </strong>
                </article>
                <article>
                  <span>Plan net P/L</span>
                  <strong className={report.challengePlan.netPlanPnlUsd >= 0 ? 'pos' : 'neg'}>
                    {formatUsdPnl(report.challengePlan.netPlanPnlUsd)}
                  </strong>
                </article>
              </>
            ) : (
              <article>
                <span>Total P/L</span>
                <strong className={grandTotalUsd >= 0 ? 'pos' : 'neg'}>
                  {formatUsdPnl(grandTotalUsd)} · {inrPnl(grandTotalInr)}
                </strong>
              </article>
            )}
            <article><span>Lots</span><strong>{report.challengePlan ? 'Plan table' : report.lots.toFixed(2)}</strong></article>
            {!report.challengePlan ? (
            <article>
              <span>Total P/L (₹)</span>
              <strong className={grandTotalInr >= 0 ? 'pos' : 'neg'}>{inrPnl(grandTotalInr)}</strong>
            </article>
            ) : null}
            <article><span>Signals</span><strong>{summary.signals}</strong></article>
            <article><span>Wins / Losses / BE</span><strong>{summary.wins} / {summary.losses} / {summary.breakeven}</strong></article>
            <article><span>Win rate</span><strong>{summary.winRate.toFixed(1)}%</strong></article>
            <article><span>Profit factor</span><strong>{summary.profitFactor === null ? '—' : summary.profitFactor.toFixed(2)}</strong></article>
            {(summary.targetLabels ?? ['TP1', 'TP2', 'TP3']).map((label, index) => (
              <article key={label}>
                <span>{label} hits</span>
                <strong>{summary.targetHits?.[index] ?? (index === 0 ? summary.tp1Hits : index === 1 ? summary.tp2Hits : summary.tp3Hits)}</strong>
              </article>
            ))}
          </div>
          {report.challengePlan && report.challengePlan.dailyBreakdown.length > 0 ? (
            <div className="bt-sheet-table-wrap" style={{ marginBottom: '1rem' }}>
              <h3 className="bt-note">
                {report.challengePlan.tierLabel ?? challengeTierLabel(challengeTier)} plan — daily sheet (IST)
              </h3>
              <table className="bt-sheet-table">
                <thead>
                  <tr>
                    <th>Day</th>
                    <th>Date (IST)</th>
                    <th>Lot</th>
                    <th>Daily target ($)</th>
                    <th>Plan balance ($)</th>
                    <th>Trades</th>
                    <th>Closed P/L ($)</th>
                    <th>Target met?</th>
                  </tr>
                </thead>
                <tbody>
                  {report.challengePlan.dailyBreakdown.map((row) => (
                    <tr key={row.dayIndex}>
                      <td>{row.dayIndex}</td>
                      <td>{row.dateIst}</td>
                      <td>{row.lotSize}</td>
                      <td>{row.dailyProfitTargetUsd}</td>
                      <td>{row.planBalanceTargetUsd}</td>
                      <td>{row.trades}</td>
                      <td className={row.realizedUsd >= 0 ? 'pos' : 'neg'}>{formatUsdPnl(row.realizedUsd)}</td>
                      <td>{row.trades === 0 ? '—' : row.metDailyTarget ? 'Yes' : 'No'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
          <div className="bt-sheet">
            <div className="bt-sheet-banner">Backtest performance sheet</div>
            <div className="bt-sheet-meta">
              <strong>{report.strategyName}</strong>
              <span>{report.symbol}</span>
              <span>
                {fromDate.split('-').reverse().join('/')} — {toDate.split('-').reverse().join('/')} (IST)
              </span>
              <span className="bt-sheet-tz-hint">Indian time = IST · Gold time = London (XAU)</span>
            </div>
            <div className="bt-sheet-section">
              {report.strategyName.toUpperCase()} ({view.trades.length})
            </div>
            <div className="bt-sheet-table-wrap">
              <table className="bt-sheet-table">
                <thead>
                  <tr>
                    <th>Date (IST)</th>
                    <th>Indian time</th>
                    <th>Gold time</th>
                    <th>Script</th>
                    <th>Strategy</th>
                    {report.challengePlan ? <th>Ch. day</th> : null}
                    <th>Entry</th>
                    <th>Exit</th>
                    <th>Contract size (oz/lot)</th>
                    <th>Lots</th>
                    <th>SL</th>
                    <th>Points</th>
                    <th>Pips</th>
                    <th>P&L ($)</th>
                    <th>P&L (₹)</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {view.trades.length === 0 && (
                    <tr><td colSpan={15} className="bt-sheet-empty">No signals in this date range.</td></tr>
                  )}
                  {performanceGroups.map(([dateKey, dayTrades]) => {
                    const dayUsd = dayTrades.reduce((sum, row) => sum + row.pnlUsd, 0);
                    const dayInr = dayTrades.reduce((sum, row) => sum + row.pnlInr, 0);
                    const sheetDay = formatSheetDay(dateKey);
                    return (
                      <Fragment key={dateKey}>
                        {dayTrades.map((trade, index) => {
                          const exitPx = trade.exitPrice ?? trade.entry;
                          const usdClass = trade.pnlUsd > 0 ? 'pos' : trade.pnlUsd < 0 ? 'neg' : '';
                          const inrClass = trade.pnlInr > 0 ? 'pos' : trade.pnlInr < 0 ? 'neg' : '';
                          const ptsClass = trade.grossPoints > 0 ? 'pos' : trade.grossPoints < 0 ? 'neg' : '';
                          const script = `${report.symbol} ${trade.side} · ${trade.timeframe}`;
                          return (
                            <tr key={`${trade.timeIst}-${index}`}>
                              <td>{sheetDay}</td>
                              <td>{formatIstClock(trade)}</td>
                              <td title="London (XAU spot)">{formatGoldClock(trade)}</td>
                              <td>{script}</td>
                              <td>{report.strategyName}</td>
                              {report.challengePlan ? <td>{trade.challengeDay ?? '—'}</td> : null}
                              <td>{trade.entry.toFixed(2)}</td>
                              <td>{exitPx.toFixed(2)}</td>
                              <td>{XAU_OZ_PER_LOT}</td>
                              <td>{trade.challengeLots ?? report.lots}</td>
                              <td>{trade.stopLoss.toFixed(2)}</td>
                              <td className={ptsClass}>{formatTradePoints(trade.grossPoints)}</td>
                              <td className={ptsClass}>{formatTradePipsFromPoints(trade.grossPoints)}</td>
                              <td className={usdClass}>{formatUsdPnl(trade.pnlUsd)}</td>
                              <td className={inrClass}>{inrPnl(trade.pnlInr)}</td>
                              <td>{formatBacktestTradeStatus(trade.exit, trade)}</td>
                            </tr>
                          );
                        })}
                        <tr className="bt-sheet-day-total">
                          <td colSpan={12}>{sheetDay} day total</td>
                          <td className={dayUsd > 0 ? 'pos' : dayUsd < 0 ? 'neg' : ''}>{formatUsdPnl(dayUsd)}</td>
                          <td className={dayInr > 0 ? 'pos' : dayInr < 0 ? 'neg' : ''}>{inrPnl(dayInr)}</td>
                          <td />
                        </tr>
                      </Fragment>
                    );
                  })}
                  <tr className="bt-sheet-strategy-total">
                    <td colSpan={12}>{report.strategyName} total</td>
                    <td className={grandTotalUsd > 0 ? 'pos' : grandTotalUsd < 0 ? 'neg' : ''}>
                      {formatUsdPnl(grandTotalUsd)}
                    </td>
                    <td className={grandTotalInr > 0 ? 'pos' : grandTotalInr < 0 ? 'neg' : ''}>
                      {inrPnl(grandTotalInr)}
                    </td>
                    <td />
                  </tr>
                  <tr className="bt-sheet-grand-total">
                    <td colSpan={12}>Grand total</td>
                    <td className={grandTotalUsd > 0 ? 'pos' : grandTotalUsd < 0 ? 'neg' : ''}>
                      {formatUsdPnl(grandTotalUsd)}
                    </td>
                    <td className={grandTotalInr > 0 ? 'pos' : grandTotalInr < 0 ? 'neg' : ''}>
                      {inrPnl(grandTotalInr)}
                    </td>
                    <td />
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
          </Fragment>
            );
          })}
        </>
      )}
    </section>
  );
}

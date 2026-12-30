'use client';

import { FormEvent, Fragment, useEffect, useMemo, useState } from 'react';
import { FileDown, ImageDown, LoaderCircle } from 'lucide-react';
import { DataWarning, RealisticResult, type RealisticSummary } from './realistic-result';
import { downloadBacktestImage, downloadBacktestPdf } from '@/lib/backtest-report-download';
import {
  buildCandlestickSheetModel,
  candlestickToBacktestDownload,
  type CandlestickBacktestReportMetrics,
  type CandlestickBacktestTradeRow,
} from '@/lib/candlestick-backtest-report';
import {
  buildBacktestProfitProtection,
  autoTradeSessionToProfitProtectUi,
} from '@/lib/backtest-profit-protection';
import { type ProfitProtectPresetId } from '@/lib/profit-protect-presets';
import { ICHIMOKU_DEFAULT, ICHIMOKU_ID, toParams, type IchimokuInput } from '@/lib/ichimoku-options';
import { SlTrailSelect, slTrailBuiltIn } from '@/components/sl-trail-select';
import { IchimokuFields } from '@/components/ichimoku-fields';
import { GOLD_EMA_ID, GOLD_EMA_STOP_DEFAULT, GOLD_EMA_STOP_ERROR, GOLD_EMA_STOP_KEY, goldEmaStopNote, goldEmaStopValid } from '@/lib/gold-ema-options';
import { FVG_DEFAULT, FVG_ID, fvgToParams, type FvgInput } from '@/lib/fvg-options';
import { FvgFields } from '@/components/fvg-fields';
import { ProfitProtectionConfigPanel } from '@/components/profit-protection-config-panel';
import {
  EMPTY_PROFIT_PROTECT_FORM,
  type ProfitProtectForm,
} from '@/lib/profit-protect-types';
import {
  formatBacktestTradeStatus,
  formatMaxFavorable,
  formatTradePipsFromPoints,
  formatTradePoints,
  formatTradePrice,
} from '@/lib/backtest-trade-display';
import type { StrategyId } from '@/hooks/use-strategy-chart';
import {
  effectiveNumericParamsForStrategy,
  readChartParamsMode,
  readStrategySetup,
  subscribeStrategySetup,
} from '@/lib/strategy-config-store';
import { backtestTimeframeForStrategy, hasFixedLiveTimeframe, timeframeLabel as labelOfTimeframe, TRADING_TIMEFRAME_OPTIONS } from '@/lib/trading-timeframes';
import { ChallengePlanPanel } from '@/components/challenge-plan-panel';
import {
  readChallengeStartDateIst,
  readChallengeTier,
  subscribeChallengePrefs,
  challengeTierLabel,
  writeChallengePrefs,
  type ChallengeCapitalTier,
} from '@/lib/challenge-plan';
import {
  chartMinutesToCandlestickTf,
  isCandlestickCatalogEntry,
} from '@/lib/candlestick-strategies';
import { SymbolInput } from './symbol-input';

type StrategyDefinition = {
  id: string;
  name: string;
  description: string;
  defaults: Record<string, number>;
  engine?: string;
};

type CandlestickBacktestTrade = {
  side: 'BUY' | 'SELL';
  entryPrice: number;
  exitPrice?: number;
  entryTime: number;
  exitTime?: number;
  outcome?: string;
  grossPoints: number;
  stopLoss: number;
  takeProfit: number;
};

type CandlestickBacktestSummary = {
  market?: string;
  dataSource?: string;
  instrumentKey?: string;
  symbol?: string;
  fromDate?: string;
  toDate?: string;
  barsUsed?: number;
  realistic?: RealisticSummary;
  realisticNote?: string;
  dataWarning?: string;
  report: {
    totalTrades: number;
    wins: number;
    losses: number;
    winRate: number;
    netProfit: number;
    profitFactor: number | null;
    tpHitRate: number;
    slHitRate: number;
    averageSlPips: number;
    maxDrawdown?: number;
    grossProfit?: number;
    grossLoss?: number;
  };
  trades: CandlestickBacktestTrade[];
};

type BacktestTfChoice = (typeof TRADING_TIMEFRAME_OPTIONS)[number]['value'] | 'both';
/** TP4 is offered only for the PDH/PDL + FVG strategies (TP1–TP4). */
type BacktestExitChoice = 'TP1' | 'TP2' | 'TP3' | 'TP4' | 'ALL';

function backtestExitSectionTitle(exitMode: string): string {
  if (exitMode === 'ALL') return 'All TP (ladder — touches logged, P/L to highest TP or SL)';
  if (exitMode === 'TP1') return 'TP1 only — each trade exits at TP1 or SL';
  if (exitMode === 'TP2') return 'TP2 only — each trade exits at TP2 or SL';
  if (exitMode === 'TP3') return 'TP3 only — each trade exits at TP3 or SL';
  if (exitMode === 'TP4') return 'TP4 only — each trade exits at TP4 or SL';
  return `Exit ${exitMode}`;
}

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
  tp4?: number;
  targets?: TargetResult[];
  exit: string;
  exitPrice?: number;
  stopGap?: boolean;
  grossPoints: number;
  netPoints: number;
  pnlUsd: number;
  pnlInr: number;
  maxFavorablePrice?: number;
  maxFavorablePoints?: number;
  targetsTouched?: number;
  tp1Hit?: boolean;
  tp2Hit?: boolean;
  tp3Hit?: boolean;
  challengeDay?: number;
  challengeLots?: number;
  realistic?: { exit: string; exitPrice: number; netPoints: number; pnlUsd: number; pnlInr: number };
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
  realisticNote?: string;
  dataWarning?: string;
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
    tpHitsAny?: number;
    slHits?: number;
    targetLabels?: string[];
    targetHits?: number[];
    realistic?: RealisticSummary;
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

type PerformanceSheetTrade = Pick<
  TradeRow,
  | 'timeIst'
  | 'time'
  | 'timeGold'
  | 'timeframe'
  | 'side'
  | 'entry'
  | 'stopLoss'
  | 'exit'
  | 'exitPrice'
  | 'grossPoints'
  | 'pnlUsd'
  | 'pnlInr'
  | 'challengeDay'
  | 'challengeLots'
  | 'tp1Hit'
  | 'tp2Hit'
  | 'tp3Hit'
  | 'stopGap'
> & Partial<Pick<TradeRow, 'tp1' | 'tp2' | 'tp3' | 'tp4' | 'maxFavorablePrice' | 'maxFavorablePoints' | 'targetsTouched' | 'realistic'>>;

function normalizeCandlestickOutcome(
  outcome?: string,
): CandlestickBacktestTradeRow['outcome'] {
  if (outcome === 'TP_HIT' || outcome === 'SL_HIT' || outcome === 'OPEN' || outcome === 'AMBIGUOUS' || outcome === 'BREAKEVEN') {
    return outcome;
  }
  return undefined;
}

function toCandlestickReportMetrics(
  report: CandlestickBacktestSummary['report'],
): CandlestickBacktestReportMetrics {
  return {
    totalTrades: report.totalTrades,
    wins: report.wins,
    losses: report.losses,
    winRate: report.winRate,
    netProfit: report.netProfit,
    profitFactor: report.profitFactor,
    tpHitRate: report.tpHitRate,
    slHitRate: report.slHitRate,
    averageSlPips: report.averageSlPips,
    grossProfit: report.grossProfit ?? 0,
    grossLoss: report.grossLoss ?? 0,
    maxDrawdown: report.maxDrawdown ?? 0,
  };
}

function toCandlestickTradeRows(trades: CandlestickBacktestTrade[]): CandlestickBacktestTradeRow[] {
  return trades.map((trade) => ({
    side: trade.side,
    entryPrice: trade.entryPrice,
    exitPrice: trade.exitPrice,
    entryTime: trade.entryTime,
    outcome: normalizeCandlestickOutcome(trade.outcome),
    grossPoints: trade.grossPoints,
    stopLoss: trade.stopLoss,
    takeProfit: trade.takeProfit,
  }));
}

function groupTradesByDay(trades: PerformanceSheetTrade[]) {
  const sorted = [...trades].sort((a, b) => a.timeIst.localeCompare(b.timeIst));
  const groups = new Map<string, PerformanceSheetTrade[]>();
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
  const [ichimoku, setIchimoku] = useState<IchimokuInput>(ICHIMOKU_DEFAULT);
  const [fvg, setFvg] = useState<FvgInput>(FVG_DEFAULT);
  const [goldEmaStop, setGoldEmaStop] = useState(GOLD_EMA_STOP_DEFAULT);
  const [slTrail, setSlTrail] = useState(false);
  const [protectPresetId, setProtectPresetId] = useState<ProfitProtectPresetId>('off');
  const [protectCustomForm, setProtectCustomForm] = useState<ProfitProtectForm>({ ...EMPTY_PROFIT_PROTECT_FORM });
  const [reportStopLoss, setReportStopLoss] = useState<number | null>(null);
  const [backtestExitMode, setBacktestExitMode] = useState<BacktestExitChoice>('ALL');
  /** When exit = ALL, which TP sheet to show (API returns four; UI shows one at a time). */
  const [reportSheet, setReportSheet] = useState<BacktestExitChoice>('ALL');
  const [report, setReport] = useState<Report | null>(null);
  const [backtestUsdInr, setBacktestUsdInr] = useState(84);
  const [candlestickSummary, setCandlestickSummary] = useState<CandlestickBacktestSummary | null>(null);
  const [busy, setBusy] = useState(false);
  const [exporting, setExporting] = useState<'pdf' | 'image' | ''>('');
  const [error, setError] = useState('');
  const [catalog, setCatalog] = useState<StrategyDefinition[]>([]);
  const [paramsMode, setParamsMode] = useState<'setup' | 'builtin'>('setup');
  const [challengeTier, setChallengeTier] = useState<ChallengeCapitalTier>(() => readChallengeTier());

  const selected = catalog.find((item) => item.id === strategyId);
  const isForexCandlestick = isCandlestickCatalogEntry(selected);
  const profitProtectionPayload = useMemo(
    () => buildBacktestProfitProtection(protectPresetId, protectCustomForm),
    [protectCustomForm, protectPresetId],
  );
  const profitProtectionOn = profitProtectionPayload !== undefined;

  function applyProtectPreset(id: ProfitProtectPresetId, form: ProfitProtectForm) {
    setProtectPresetId(id);
    setProtectCustomForm(form);
  }

  async function syncProfitProtectFromAutoTrade() {
    try {
      const response = await fetch('/api/auto-trade', { cache: 'no-store' });
      const session = await response.json();
      if (!response.ok) return;
      const synced = autoTradeSessionToProfitProtectUi(session);
      applyProtectPreset(synced.presetId, synced.customForm);
    } catch {
      // ignore — user can pick preset manually
    }
  }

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
    const ownTimeframe = backtestTimeframeForStrategy(strategyId) as BacktestTfChoice;
    if (stored?.timeframe && stored.strategyId === strategyId && !hasFixedLiveTimeframe(strategyId)) {
      const match = TRADING_TIMEFRAME_OPTIONS.find((item) => item.value === stored.timeframe);
      if (match) {
        setTimeframe(match.value);
        return;
      }
    }
    setTimeframe(ownTimeframe);
    if (strategyId === 'PDH_PDL_FVG_FIB') setBacktestExitMode('TP3');
    if (strategyId === 'PDH_PDL_BREAKOUT_FVG') setBacktestExitMode('TP2');
    if (strategyId === 'SMC_GOLD_CHALLENGE') {
      setFromDate(readChallengeStartDateIst());
      setToDate(istDate(0));
    }
  }, [strategyId]);

  async function run(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError('');
    setCandlestickSummary(null);
    setReport(null);
    try {
      const definition = catalog.find((item) => item.id === strategyId);
      const storedAccountId = readStrategySetup()?.accountId;

      const stopLossNum = Number(stopLoss);
      const useMaxStop = strategyId !== 'SMC_GOLD_CHALLENGE' && strategyId !== GOLD_EMA_ID && stopLoss.trim() !== '';
      if (useMaxStop && (!Number.isFinite(stopLossNum) || stopLossNum < 0.1 || stopLossNum > 5000)) {
        setError('Stop loss must be between 0.1 and 5000 price points.');
        return;
      }
      if (strategyId === GOLD_EMA_ID && !goldEmaStopValid(goldEmaStop)) {
        setError(GOLD_EMA_STOP_ERROR);
        return;
      }
      setReportStopLoss(useMaxStop ? stopLossNum : null);

      if (isForexCandlestick) {
        const tfMinutes = timeframe === 'both' ? 15 : Number(timeframe);
        const lotsNumCs = Number(lots);
        const csResponse = await fetch(`/api/candlestick-strategies/${strategyId}/backtest`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ...(storedAccountId ? { accountId: storedAccountId } : {}),
            symbol: symbol.trim(),
            fromDate,
            toDate,
            timeframe: chartMinutesToCandlestickTf(tfMinutes),
            lots: Number.isFinite(lotsNumCs) && lotsNumCs >= 0.01 ? lotsNumCs : 0.01,
            ...(useMaxStop ? { maxStopLossPoints: stopLossNum } : {}),
            ...(slTrail ? { slTrail: true } : {}),
            ...(profitProtectionPayload ? { profitProtection: profitProtectionPayload } : {}),
          }),
        });
        const csPayload = await csResponse.json();
        if (!csResponse.ok) {
          setError(errorMessage(csPayload.message, 'Candlestick backtest failed.'));
          return;
        }
        setCandlestickSummary(csPayload as CandlestickBacktestSummary);
        return;
      }

      const params = definition ? effectiveNumericParamsForStrategy(strategyId as StrategyId, definition.defaults) : {};
      if (strategyId === ICHIMOKU_ID) Object.assign(params, toParams(ichimoku));
      if (strategyId === FVG_ID) Object.assign(params, fvgToParams(fvg));
      if (strategyId === GOLD_EMA_ID) params[GOLD_EMA_STOP_KEY] = Number(goldEmaStop);
      if (slTrail && !slTrailBuiltIn(strategyId)) params.slTrail = 1;
      if (strategyId === 'XAUUSD_SESSION_BREAKOUT' && (params.stopLossPoints ?? 10) > 30) {
        // Older saves used 100 for “100 pips”; max SL cap is in price points (default 10).
        params.stopLossPoints = 10;
      }
      const lotsNum = Number(lots);
      if (!Number.isFinite(lotsNum) || lotsNum < 0.01) {
        setError('Lot size must be at least 0.01.');
        setBusy(false);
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
          exitMode: backtestExitMode,
          ...(useMaxStop ? { maxStopLossPoints: stopLossNum } : {}),
          tradingDays,
          ...(timeframe === 'both' ? { bothTimeframes: true } : { timeframe: Number(timeframe) }),
          ...(Object.keys(params).length > 0 ? { params } : {}),
          ...(storedAccountId ? { accountId: storedAccountId } : {}),
          ...(strategyId === 'SMC_GOLD_CHALLENGE' ? { challengeTier } : {}),
          ...(profitProtectionPayload ? { profitProtection: profitProtectionPayload } : {}),
        }),
      });
      const payload = await response.json();
      if (!response.ok) {
        setError(errorMessage(payload.message, 'Backtest failed.'));
        return;
      }
      const nextReport = payload as Report;
      setReport(nextReport);
      if (nextReport.usdInr > 1) setBacktestUsdInr(nextReport.usdInr);
      const sheets = nextReport.exitResults?.map((row) => row.exitMode) ?? [];
      if (backtestExitMode === 'ALL' && sheets.length > 1) {
        setReportSheet('ALL');
      } else {
        setReportSheet(backtestExitMode);
      }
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

  const candlestickStrategyName = selected?.name ?? strategyId.replaceAll('_', ' ');

  const timeframeLabel =
    TRADING_TIMEFRAME_OPTIONS.find((item) => item.value === timeframe)?.label
    ?? (timeframe === 'both' ? 'M5+M15' : `TF${timeframe}`);

  const candlestickSheet = useMemo(() => {
    if (!candlestickSummary) return null;
    const lotsNum = Number(lots);
    return buildCandlestickSheetModel({
      strategyName: candlestickStrategyName,
      symbol: candlestickSummary.symbol ?? symbol.trim(),
      timeframe: timeframeLabel,
      lots: Number.isFinite(lotsNum) && lotsNum > 0 ? lotsNum : 0.01,
      usdInr: backtestUsdInr,
      market: candlestickSummary.market === 'INDIA' ? 'INDIA' : 'FOREX',
      dataSource: candlestickSummary.dataSource ?? 'MT5',
      barsUsed: candlestickSummary.barsUsed,
      fromDate: candlestickSummary.fromDate ?? fromDate,
      toDate: candlestickSummary.toDate ?? toDate,
      report: toCandlestickReportMetrics(candlestickSummary.report),
      trades: toCandlestickTradeRows(candlestickSummary.trades),
    });
  }, [
    backtestUsdInr,
    candlestickStrategyName,
    candlestickSummary,
    fromDate,
    lots,
    symbol,
    timeframeLabel,
    toDate,
  ]);

  async function downloadReport(kind: 'pdf' | 'image') {
    if (candlestickSheet && !report) {
      const rangeFrom = candlestickSummary?.fromDate ?? fromDate;
      const rangeTo = candlestickSummary?.toDate ?? toDate;
      const rangeLabel = `${rangeFrom.split('-').reverse().join('/')} — ${rangeTo.split('-').reverse().join('/')} (IST)`;
      const sheet = candlestickToBacktestDownload(candlestickSheet, rangeLabel);
      const model = {
        ...sheet,
        realisticNote: candlestickSummary?.realisticNote,
        dataWarning: candlestickSummary?.dataWarning,
        sections: sheet.sections.map((section) => ({ ...section, summary: { ...section.summary, realistic: candlestickSummary?.realistic } })),
      };
      setExporting(kind);
      setError('');
      try {
        if (kind === 'pdf') await downloadBacktestPdf(model);
        else await downloadBacktestImage(model);
      } catch {
        setError('The report could not be downloaded.');
      } finally {
        setExporting('');
      }
      return;
    }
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
          : backtestExitMode === 'ALL'
            ? (strategyId === 'EMA_200_CROSS'
              ? 'TP1 / TP2 / TP3 / ladder (EMA 200)'
              : 'TP1 / TP2 / TP3 / ladder (all TP)')
            : `${backtestExitMode} only`,
        historyNote: report.profitProtection
          ? `${report.historyNote}${report.usdInr <= 1 ? ' INR P/L unavailable: no USD/INR exchange rate was supplied.' : ''}`
          : `${report.historyNote} One report: TP touches logged; P/L uses the highest target reached (else SL).`,
        realisticNote: report.realisticNote,
        dataWarning: report.dataWarning,
        usdInr: report.usdInr,
        suppressInr: Boolean(report.profitProtection && report.usdInr <= 1),
        lots: report.lots,
        ema200: strategyId === 'EMA_200_CROSS',
        sections: reportSections.map((view) => ({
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

  const reportSections = !report
    ? []
    : report.exitResults?.length
      ? report.exitResults
      : [{ exitMode: report.exitMode, summary: report.summary, trades: report.trades }];
  const views =
    reportSections.length > 1
      ? reportSections.filter((row) => row.exitMode === reportSheet).length
        ? reportSections.filter((row) => row.exitMode === reportSheet)
        : [reportSections[0]]
      : reportSections;

  const activeViews = report ? views : (candlestickSheet?.views ?? []);
  const activeReport: Pick<
    Report,
    'strategyName' | 'symbol' | 'lots' | 'usdInr' | 'historyNote' | 'exitMode' | 'profitProtection' | 'challengePlan'
  > | null = report ?? (candlestickSheet
    ? {
        strategyName: candlestickSheet.strategyName,
        symbol: candlestickSheet.symbol,
        lots: candlestickSheet.lots,
        usdInr: candlestickSheet.usdInr,
        historyNote: profitProtectionPayload
          ? `${candlestickSheet.historyNote} Profit protection (${profitProtectionPayload.mode}) estimated on each pattern trade.`
          : candlestickSheet.historyNote,
        exitMode: 'TP',
        profitProtection: profitProtectionPayload
          ? { mode: profitProtectionPayload.mode }
          : undefined,
      }
    : null);
  const contractOzPerLot = candlestickSheet?.contractOzPerLot ?? String(XAU_OZ_PER_LOT);
  const suppressInrPnl = Boolean(
    (report?.profitProtection && report.usdInr <= 1) || candlestickSheet?.suppressInr,
  );
  const inrPnl = (value: number) => (suppressInrPnl ? '—' : formatInrPnl(value));

  return (
    <section className="section-panel backtest-screen">
      <div className="bt-health">
        <strong>Data health</strong>
        <span>Status: {report ? report.dataHealth.status : 'waiting'}</span>
        <span>Provider: {report ? (report.dataHealth.provider === 'public' ? 'Free (Yahoo)' : report.dataHealth.provider) : candlestickSummary?.dataSource ?? 'MT5, else free'}</span>
        <span>Last closed candle: {report?.dataHealth.lastClosedCandle ?? '—'}</span>
        <span>Stale: {report ? String(report.dataHealth.stale) : '—'}</span>
        <span>Bars: {report?.dataHealth.bars ?? '—'}</span>
      </div>

      <header className="bt-title">
        <h2>GOLD backtest {symbol.trim() || 'XAUUSD'}</h2>
        <p>Choose a strategy and timeframe. Results use historical candles only: your MT5 account&apos;s when it is connected, else free Yahoo data.</p>
      </header>

      <form onSubmit={run}>
        <label className="bt-strategy">
          Strategy
          <select
            value={strategyId}
            onChange={(event) => {
              setStrategyId(event.target.value as StrategyId);
            }}
          >
            {catalog
              .filter((item) => !isCandlestickCatalogEntry(item))
              .map((item) => (
                <option key={item.id} value={item.id}>{item.name}</option>
              ))}
            <optgroup label="Forex candlestick (MT5)">
              {catalog
                .filter((item) => isCandlestickCatalogEntry(item))
                .map((item) => (
                  <option key={item.id} value={item.id}>{item.name}</option>
                ))}
            </optgroup>
          </select>
        </label>
        <p className="bt-desc">{strategyId === 'SMC_GOLD_CHALLENGE' ? selected?.description.replace('100-pip SL', '10.00 price (100-pip) SL') : selected?.description}</p>
        {isForexCandlestick ? (
          <p className="bt-note">
            Candlestick engine: timeframe SL buffer + RR 1:2 or swing TP. Configure live alerts on{' '}
            <a href={`/forex/strategies/${strategyId}`}>Forex Strategies</a>.
          </p>
        ) : null}
        <p className="bt-note">
          Parameters: {paramsMode === 'setup' ? 'My setup (Strategies / Chart)' : 'Strategy catalog defaults'} — SL, targets, trail, and logic fields match your saved configuration.
          {strategyId === 'SMC_GOLD_CHALLENGE'
            ? ` From date = IST day 1 (${challengeTierLabel(challengeTier)}): 10.00 price (100-pip) SL, daily cap, plan lots. M15 exits.`
            : strategyId === 'SMC_GOLD_PRO'
              ? ' SMC reads H4/H1/5M structure; the timeframe you pick is where exits are simulated (M15 recommended).'
              : strategyId === 'RANGE_TRADING'
                ? ' M5 range trading with 40-bar S/R zones — run a long date span here for spread/commission in the report.'
                : null}
        </p>

        {timeframe === '1' && !isForexCandlestick ? (
          <p className="bt-note">M1: only about the last 14 trading days of the chosen dates are tested, and it can take up to a minute.</p>
        ) : null}
        {!isForexCandlestick && hasFixedLiveTimeframe(strategyId) && timeframe !== backtestTimeframeForStrategy(strategyId) ? (
          <p className="bt-note">
            Live alerts and auto trade run this strategy on {labelOfTimeframe(backtestTimeframeForStrategy(strategyId))} only. This timeframe is for the backtest.
          </p>
        ) : null}

        {strategyId === 'SMC_GOLD_CHALLENGE' ? (
          <ChallengePlanPanel
            variant="compact"
            showTable={false}
            showStartDate={false}
            stopLossLabel="10.00 price (100-pip) SL"
            startDateIst={fromDate}
            onTierChange={setChallengeTier}
          />
        ) : null}
        <div className="bt-form-grid">
          <label>Symbol<SymbolInput value={symbol} onValueChange={setSymbol} required /></label>
          <label>
            Timeframe
            <select
              value={timeframe}
              onChange={(event) => setTimeframe(event.target.value as BacktestTfChoice)}
            >
              {strategyId === 'EMA_200_CROSS' ? <option value="both">M5 + M15 (both)</option> : null}
              {TRADING_TIMEFRAME_OPTIONS.map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}{!isForexCandlestick && item.value === backtestTimeframeForStrategy(strategyId) ? ' (default)' : ''}
                </option>
              ))}
            </select>
          </label>
          <label>From (IST)<input type="date" value={fromDate} onChange={(event) => setFromDate(event.target.value)} required /></label>
          <label>To (IST)<input type="date" value={toDate} onChange={(event) => setToDate(event.target.value)} required /></label>
          <label>
            Exit / TP report
            {profitProtectionOn ? (
              <input value="Profit protection + TP / SL (estimated)" readOnly />
            ) : strategyId === 'ICHIMOKU_CLOUD' ? (
              <input value="Opposite cloud cross or SL" readOnly />
            ) : strategyId === GOLD_EMA_ID ? (
              <input value="Opposite EMA cross or SL" readOnly />
            ) : (
              <select
                value={backtestExitMode}
                onChange={(event) => setBacktestExitMode(event.target.value as BacktestExitChoice)}
              >
                <option value="ALL">Compare all — TP1, TP2, TP3 &amp; ladder</option>
                <option value="TP1">TP1 only (exit at TP1 or SL)</option>
                <option value="TP2">TP2 only (exit at TP2 or SL)</option>
                <option value="TP3">TP3 only (exit at TP3 or SL)</option>
                {strategyId === 'PDH_PDL_FVG_FIB' || strategyId === 'PDH_PDL_BREAKOUT_FVG' ? <option value="TP4">TP4 only (exit at TP4 or SL)</option> : null}
              </select>
            )}
          </label>
          {strategyId === ICHIMOKU_ID ? <IchimokuFields value={ichimoku} onChange={setIchimoku} /> : null}
          {strategyId === FVG_ID ? <FvgFields value={fvg} onChange={setFvg} /> : null}
          {strategyId === GOLD_EMA_ID ? (
            <label title={goldEmaStopNote(goldEmaStop)}>
              SL (points, 5 to 500)
              <input type="number" min={5} max={500} step="any" required value={goldEmaStop} onChange={(event) => setGoldEmaStop(event.target.value)} />
            </label>
          ) : null}
          <SlTrailSelect
            value={slTrail} onChange={setSlTrail} minLot="0.01 lot" builtIn={slTrailBuiltIn(strategyId)}
            note={profitProtectionOn ? 'Profit protection is not used with it.' : 'With one target, TP1 is halfway to it. All TP ends at TP3.'}
          />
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
          <label>
            Max stop loss (price points)
            <input
              type="number"
              min="0.1"
              max="5000"
              step="any"
              value={stopLoss}
              onChange={(event) => setStopLoss(event.target.value)}
              placeholder="Empty = strategy SL"
              disabled={strategyId === 'SMC_GOLD_CHALLENGE' || strategyId === GOLD_EMA_ID}
            />
          </label>
        </div>
        <div className="bt-form-grid" style={{ gridColumn: '1 / -1' }}>
          <div>
            <ProfitProtectionConfigPanel
              presetId={protectPresetId}
              onSelectPreset={applyProtectPreset}
              customForm={protectCustomForm}
              onCustomFormChange={setProtectCustomForm}
              headerNote="Same profiles as Auto Trade / Telegram manual protection (XAUUSD). Pick a preset or sync from your running Auto Trade session."
              syncFromAutoTrade={() => void syncProfitProtectFromAutoTrade()}
            />
          </div>
        </div>
        {profitProtectionOn ? (
          <p className="bt-note">XAUUSD only; 100 oz/lot. Telegram standard uses peak lock → retrace mapping (75% lock ≈ 25% retrace) like live Telegram. Partial closes, full retrace exit, and re-entry are simulated; opposite-signal exits are not. Does not change live Auto Trade settings.</p>
        ) : null}
        <p className="bt-note">
          {strategyId === 'SMC_GOLD_CHALLENGE'
            ? 'Challenge backtest ignores the lot picker — each trade uses the plan lot for its IST day.'
            : 'Profit / loss in the sheet scales with lots (XAUUSD: net points × lots × 100 ≈ USD per closed trade).'}
        </p>
        <p className="bt-note">
          Stop loss is a price distance (XAUUSD: 10 = $10.00); the strategy’s own SL is used, but never wider than this. Example with 10: an SL of 14 becomes 10, an SL of 6 stays 6.
          Leave blank to use the strategy setup. Challenge uses its fixed plan stop. Backtest changes do not update auto-trade.
          Past results do not guarantee future profit.
        </p>
        <p className="bt-note">Pips follow symbol grid: XAUUSD 0.1 · JPY 0.01 · other 0.0001 per pip. USD P/L logic unchanged.</p>

        {error && <p className="form-error">{error}</p>}
        <div className="bt-actions">
          <button type="submit" className="submit-button" disabled={busy}>
            {busy ? <LoaderCircle size={14} className="spin" /> : null} Run backtest
          </button>
        </div>
      </form>

      {activeReport && activeViews.length > 0 && (
        <>
          <p className="bt-note">
            {activeReport.historyNote}
            {report && !report.profitProtection
              ? report.exitMode === 'LADDER'
                ? strategyId === 'EMA_200_CROSS'
                  ? ' One report: TP touches are logged; P/L is exit to trail SL or EMA 200 (TP3).'
                  : ' One report: TP touches are logged; P/L is the highest TP reached, otherwise SL.'
                : report.presetId === 'ICHIMOKU_CLOUD' || report.presetId === GOLD_EMA_ID ? '' : ` Exit ${report.exitMode}.`
              : ''}
          </p>
          {reportStopLoss !== null ? (
            <p className="bt-note">
              {`Max SL tested: strategy SL, at most ${reportStopLoss} price points from entry.`}
            </p>
          ) : null}
          {suppressInrPnl && report?.profitProtection ? (
            <p className="bt-note">INR P/L unavailable: no USD/INR exchange rate was supplied.</p>
          ) : null}
          {report?.profitProtection && reportSections.length > 1 ? (
            <p className="bt-note">
              TP1 / TP2 / TP3 tabs assume a fixed exit at that target or SL (no profit protection). The &quot;All TP&quot; tab uses your protection settings.
            </p>
          ) : null}
          {report?.challengePlan ? (
            <p className="bt-note">{report.challengePlan.note}</p>
          ) : null}
          {reportSections.length > 1 ? (
            <div className="bt-download" style={{ marginBottom: '0.5rem', gap: '0.35rem', flexWrap: 'wrap' }}>
              {(['TP1', 'TP2', 'TP3', 'ALL'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  className={reportSheet === mode ? '' : 'secondary'}
                  onClick={() => setReportSheet(mode)}
                >
                  {mode === 'ALL' ? 'All TP (ladder)' : `${mode} only`}
                </button>
              ))}
            </div>
          ) : null}
          <div className="bt-download">
            <button type="button" onClick={() => void downloadReport('pdf')} disabled={exporting !== ''}>
              {exporting === 'pdf' ? <LoaderCircle size={14} className="spin" /> : <FileDown size={14} />} Download PDF
            </button>
            <button type="button" onClick={() => void downloadReport('image')} disabled={exporting !== ''}>
              {exporting === 'image' ? <LoaderCircle size={14} className="spin" /> : <ImageDown size={14} />} Download image
            </button>
          </div>
          {activeViews.map((view) => {
            const summary = view.summary;
            const performanceGroups = groupTradesByDay(view.trades);
            const grandTotalUsd = summary.pnlUsd;
            const grandTotalInr = summary.pnlInr;
            const realistic = report ? (view.summary as Report['summary']).realistic : candlestickSummary?.realistic;
            const realColumn = view.trades.some((trade) => (trade as TradeRow).realistic);
            return (
          <Fragment key={view.exitMode}>
          {reportSections.length > 1 ? <h3 className="bt-note">{backtestExitSectionTitle(view.exitMode)}</h3> : null}
          <DataWarning text={report ? report.dataWarning : candlestickSummary?.dataWarning} />
          <RealisticResult result={realistic} original={summary} note={report ? report.realisticNote : candlestickSummary?.realisticNote} />
          {realistic ? <h3 className="bt-note">Original backtest</h3> : null}
          <div className="bt-metrics">
            <article><span>Points</span><strong className={summary.grossPoints >= 0 ? 'pos' : 'neg'}>{points(summary.grossPoints)}</strong></article>
            <article><span>Win pts / loss pts</span><strong>{points(summary.winPoints)} / {points(summary.lossPoints)}</strong></article>
            <article><span>Max drawdown (points)</span><strong className="neg">{summary.maxDrawdownUsd.toFixed(2)}</strong></article>
          </div>
          <div className="bt-stats">
            {report?.challengePlan ? (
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
            <article><span>Lots</span><strong>{report?.challengePlan ? 'Plan table' : activeReport.lots.toFixed(2)}</strong></article>
            {!report?.challengePlan ? (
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
            {view.exitMode === 'ALL' || activeViews.length === 1 ? (
              <>
                <article>
                  <span>All TP hits (any)</span>
                  <strong>{summary.tpHitsAny ?? (summary.tp1Hits + summary.tp2Hits + summary.tp3Hits)}</strong>
                </article>
                <article>
                  <span>SL hits</span>
                  <strong>{summary.slHits ?? '—'}</strong>
                </article>
              </>
            ) : null}
          </div>
          {report?.challengePlan && report.challengePlan.dailyBreakdown.length > 0 ? (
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
              <strong>{activeReport.strategyName}</strong>
              <span>{activeReport.symbol}</span>
              <span>
                {fromDate.split('-').reverse().join('/')} — {toDate.split('-').reverse().join('/')} (IST)
              </span>
              <span className="bt-sheet-tz-hint">Indian time = IST · Gold time = London (XAU)</span>
            </div>
            <div className="bt-sheet-section">
              {activeReport.strategyName.toUpperCase()} ({view.trades.length})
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
                    {report?.challengePlan ? <th>Ch. day</th> : null}
                    <th>Entry</th>
                    <th>Exit</th>
                    <th>Contract size (oz/lot)</th>
                    <th>Lots</th>
                    <th>SL</th>
                    <th>TP1</th>
                    <th>TP2</th>
                    <th>TP3</th>
                    <th>TP4</th>
                    <th>Points</th>
                    <th>Pips</th>
                    <th>P&L ($)</th>
                    <th>P&L (₹)</th>
                    {realColumn ? <th>Realistic P&L ($)</th> : null}
                    <th>Max profit (before exit)</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {view.trades.length === 0 && (
                    <tr><td colSpan={20} className="bt-sheet-empty">No signals in this date range.</td></tr>
                  )}
                  {performanceGroups.map(([dateKey, dayTrades]) => {
                    // Open trades are not closed yet: their P/L is unrealized and stays out of totals (as in the summary).
                    const closedTrades = dayTrades.filter((row) => row.exit !== 'OPEN');
                    const dayUsd = closedTrades.reduce((sum, row) => sum + row.pnlUsd, 0);
                    const dayInr = closedTrades.reduce((sum, row) => sum + row.pnlInr, 0);
                    const sheetDay = formatSheetDay(dateKey);
                    return (
                      <Fragment key={dateKey}>
                        {dayTrades.map((trade, index) => {
                          const exitPx = trade.exitPrice ?? trade.entry;
                          const usdClass = trade.pnlUsd > 0 ? 'pos' : trade.pnlUsd < 0 ? 'neg' : '';
                          const inrClass = trade.pnlInr > 0 ? 'pos' : trade.pnlInr < 0 ? 'neg' : '';
                          const ptsClass = trade.grossPoints > 0 ? 'pos' : trade.grossPoints < 0 ? 'neg' : '';
                          const script = `${activeReport.symbol} ${trade.side} · ${trade.timeframe}`;
                          return (
                            <tr key={`${trade.timeIst}-${index}`}>
                              <td>{sheetDay}</td>
                              <td>{formatIstClock(trade as TradeRow)}</td>
                              <td title="London (XAU spot)">{formatGoldClock(trade as TradeRow)}</td>
                              <td>{script}</td>
                              <td>{activeReport.strategyName}</td>
                              {report?.challengePlan ? <td>{trade.challengeDay ?? '—'}</td> : null}
                              <td>{formatTradePrice(trade.entry)}</td>
                              <td title={trade.exit === 'OPEN' ? 'Trade still running: last price, not an exit' : undefined}>
                                {trade.exit === 'OPEN' ? `Running · now ${formatTradePrice(exitPx)}` : formatTradePrice(exitPx)}
                              </td>
                              <td>{contractOzPerLot}</td>
                              <td>{trade.challengeLots ?? activeReport.lots}</td>
                              <td>{formatTradePrice(trade.stopLoss)}</td>
                              <td>{trade.tp1 === undefined ? '—' : formatTradePrice(trade.tp1)}</td>
                              <td>{trade.tp2 === undefined ? '—' : formatTradePrice(trade.tp2)}</td>
                              <td>{trade.tp3 === undefined ? '—' : formatTradePrice(trade.tp3)}</td>
                              <td>{trade.tp4?.toFixed(2) ?? '—'}</td>
                              <td className={ptsClass}>{formatTradePoints(trade.grossPoints, trade.entry)}</td>
                              <td className={ptsClass}>{formatTradePipsFromPoints(trade.grossPoints, activeReport.symbol)}</td>
                              <td className={usdClass}>{formatUsdPnl(trade.pnlUsd)}</td>
                              <td className={inrClass}>{inrPnl(trade.pnlInr)}</td>
                              {realColumn ? (
                                <td className={(trade.realistic?.pnlUsd ?? 0) > 0 ? 'pos' : (trade.realistic?.pnlUsd ?? 0) < 0 ? 'neg' : ''} title={trade.realistic ? `Exit at ${formatTradePrice(trade.realistic.exitPrice)}` : undefined}>
                                  {!trade.realistic ? '—' : trade.realistic.exit === 'OPEN' ? 'Running' : formatUsdPnl(trade.realistic.pnlUsd)}
                                </td>
                              ) : null}
                              <td>{formatMaxFavorable(trade)}</td>
                              <td>{formatBacktestTradeStatus(trade.exit, trade)}</td>
                            </tr>
                          );
                        })}
                        <tr className="bt-sheet-day-total">
                          <td colSpan={16}>{sheetDay} day total</td>
                          <td className={dayUsd > 0 ? 'pos' : dayUsd < 0 ? 'neg' : ''}>{formatUsdPnl(dayUsd)}</td>
                          <td className={dayInr > 0 ? 'pos' : dayInr < 0 ? 'neg' : ''}>{inrPnl(dayInr)}</td>
                          {realColumn ? <td>{formatUsdPnl(dayTrades.reduce((sum, row) => sum + (row.realistic && row.realistic.exit !== 'OPEN' ? row.realistic.pnlUsd : 0), 0))}</td> : null}
                          <td />
                          <td />
                        </tr>
                      </Fragment>
                    );
                  })}
                  <tr className="bt-sheet-strategy-total">
                    <td colSpan={16}>{activeReport.strategyName} total</td>
                    <td className={grandTotalUsd > 0 ? 'pos' : grandTotalUsd < 0 ? 'neg' : ''}>
                      {formatUsdPnl(grandTotalUsd)}
                    </td>
                    <td className={grandTotalInr > 0 ? 'pos' : grandTotalInr < 0 ? 'neg' : ''}>
                      {inrPnl(grandTotalInr)}
                    </td>
                    {realColumn ? <td>{realistic ? formatUsdPnl(realistic.pnlUsd) : '—'}</td> : null}
                    <td />
                    <td />
                  </tr>
                  <tr className="bt-sheet-grand-total">
                    <td colSpan={16}>Grand total</td>
                    <td className={grandTotalUsd > 0 ? 'pos' : grandTotalUsd < 0 ? 'neg' : ''}>
                      {formatUsdPnl(grandTotalUsd)}
                    </td>
                    <td className={grandTotalInr > 0 ? 'pos' : grandTotalInr < 0 ? 'neg' : ''}>
                      {inrPnl(grandTotalInr)}
                    </td>
                    {realColumn ? <td>{realistic ? formatUsdPnl(realistic.pnlUsd) : '—'}</td> : null}
                    <td />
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

import type { BacktestDownload } from '@/lib/backtest-report-download';

export type CandlestickBacktestTradeRow = {
  side: 'BUY' | 'SELL';
  entryPrice: number;
  exitPrice?: number;
  entryTime: number;
  outcome?: 'TP_HIT' | 'SL_HIT' | 'OPEN' | 'AMBIGUOUS' | 'BREAKEVEN';
  grossPoints: number;
  stopLoss: number;
  takeProfit: number;
};

export type CandlestickBacktestReportMetrics = {
  totalTrades: number;
  wins: number;
  losses: number;
  winRate: number;
  profitFactor: number | null;
  netProfit: number;
  grossProfit: number;
  grossLoss: number;
  maxDrawdown: number;
  tpHitRate: number;
  slHitRate: number;
  averageSlPips: number;
};

export type CandlestickSheetTrade = BacktestDownload['sections'][number]['trades'][number];

export type CandlestickSheetSummary = BacktestDownload['sections'][number]['summary'];

export type CandlestickSheetModel = {
  strategyName: string;
  symbol: string;
  historyNote: string;
  lots: number;
  usdInr: number;
  suppressInr: boolean;
  contractOzPerLot: string;
  timeframe: string;
  views: Array<{ exitMode: string; summary: CandlestickSheetSummary; trades: CandlestickSheetTrade[] }>;
};

function formatIstUnix(unixSec: number): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).formatToParts(new Date(unixSec * 1000));
  const pick = (type: string) => parts.find((part) => part.type === type)?.value ?? '';
  return `${pick('year')}-${pick('month')}-${pick('day')} ${pick('hour')}:${pick('minute')} ${pick('dayPeriod').toUpperCase()}`;
}

function formatGoldUnix(unixSec: number): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/London',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).formatToParts(new Date(unixSec * 1000));
  const pick = (type: string) => parts.find((part) => part.type === type)?.value ?? '';
  return `${pick('hour')}:${pick('minute')} ${pick('dayPeriod').toUpperCase()}`;
}

function mapExit(outcome?: CandlestickBacktestTradeRow['outcome']): string {
  if (outcome === 'TP_HIT') return 'TARGET_1';
  if (outcome === 'SL_HIT') return 'STOP_LOSS';
  if (outcome === 'AMBIGUOUS') return 'STOP_LOSS';
  if (outcome === 'BREAKEVEN') return 'BREAKEVEN';
  if (outcome === 'OPEN') return 'OPEN';
  return 'OPEN';
}

function round2(value: number) {
  return Math.round(value * 100) / 100;
}

function pnlUsdForTrade(
  market: 'INDIA' | 'FOREX' | undefined,
  symbol: string,
  grossPoints: number,
  lots: number,
): number {
  if (market === 'INDIA') return round2(grossPoints * lots);
  const xauLike = symbol.toUpperCase().includes('XAU') || symbol.toUpperCase().includes('GOLD');
  const multiplier = xauLike ? 100 : 100;
  return round2(grossPoints * lots * multiplier);
}

export function buildCandlestickSheetModel(input: {
  strategyName: string;
  symbol: string;
  timeframe: string;
  lots: number;
  usdInr: number;
  market?: 'INDIA' | 'FOREX';
  dataSource?: string;
  barsUsed?: number;
  fromDate?: string;
  toDate?: string;
  report: CandlestickBacktestReportMetrics;
  trades: CandlestickBacktestTradeRow[];
}): CandlestickSheetModel {
  const closed = input.trades.filter((t) => t.outcome && t.outcome !== 'OPEN');
  const wins = closed.filter((t) => t.grossPoints > 0);
  const losses = closed.filter((t) => t.grossPoints < 0);
  const winPoints = round2(wins.reduce((sum, t) => sum + t.grossPoints, 0));
  const lossPoints = round2(losses.reduce((sum, t) => sum + t.grossPoints, 0));
  const tpHits = closed.filter((t) => t.outcome === 'TP_HIT').length;
  const slHits = closed.filter((t) => t.outcome === 'SL_HIT' || t.outcome === 'AMBIGUOUS').length;

  const trades: CandlestickSheetTrade[] = input.trades.map((trade) => {
    const grossPoints = round2(trade.grossPoints);
    const pnlUsd = pnlUsdForTrade(input.market, input.symbol, grossPoints, input.lots);
    const pnlInr = input.usdInr > 1 ? round2(pnlUsd * input.usdInr) : 0;
    const tp = trade.takeProfit;
    return {
      time: trade.entryTime,
      timeIst: formatIstUnix(trade.entryTime),
      timeGold: formatGoldUnix(trade.entryTime),
      timeframe: input.timeframe,
      side: trade.side,
      entry: trade.entryPrice,
      stopLoss: trade.stopLoss,
      tp1: tp,
      tp2: tp,
      tp3: tp,
      exit: mapExit(trade.outcome),
      exitPrice: trade.exitPrice,
      stopGap: trade.outcome === 'AMBIGUOUS',
      grossPoints,
      netPoints: grossPoints,
      pnlUsd,
      pnlInr,
      tp1Hit: trade.outcome === 'TP_HIT',
      tp2Hit: false,
      tp3Hit: false,
    };
  });

  const pnlUsd = round2(trades.reduce((sum, t) => sum + t.pnlUsd, 0));
  const pnlInr = input.usdInr > 1 ? round2(pnlUsd * input.usdInr) : 0;

  const summary: CandlestickSheetSummary = {
    signals: input.report.totalTrades,
    wins: input.report.wins,
    losses: input.report.losses,
    breakeven: Math.max(0, input.report.totalTrades - input.report.wins - input.report.losses),
    winRate: round2(input.report.winRate * 100),
    profitFactor: input.report.profitFactor,
    grossPoints: round2(input.report.netProfit),
    netPoints: round2(input.report.netProfit),
    winPoints,
    lossPoints,
    pnlUsd,
    pnlInr,
    maxDrawdownUsd: round2(input.report.maxDrawdown),
    tp1Hits: tpHits,
    tp2Hits: 0,
    tp3Hits: 0,
    tpHitsAny: tpHits,
    slHits,
    targetLabels: ['TP'],
    targetHits: [tpHits],
  };

  const range =
    input.fromDate && input.toDate ? `${input.fromDate} → ${input.toDate} (IST)` : '';
  const historyNote = [
    input.market === 'INDIA'
      ? 'India candlestick backtest (Upstox). P/L scales with lots × index points (not option premium).'
      : 'Candlestick pattern backtest on MT5 history. P/L = net points × lots × contract size (XAUUSD: 100 oz/lot).',
    input.dataSource ? `Source: ${input.dataSource}.` : '',
    input.barsUsed ? `${input.barsUsed} bars loaded.` : '',
    range,
    `Avg SL buffer ${input.report.averageSlPips.toFixed(0)} pips.`,
    'Single dynamic TP per signal (not TP1/TP2/TP3 ladder).',
  ]
    .filter(Boolean)
    .join(' ');

  return {
    strategyName: input.strategyName,
    symbol: input.symbol,
    historyNote,
    lots: input.lots,
    usdInr: input.usdInr,
    suppressInr: input.usdInr <= 1,
    contractOzPerLot: input.market === 'INDIA' ? '1' : '100',
    timeframe: input.timeframe,
    views: [{ exitMode: 'TP', summary, trades: trades.slice().reverse() }],
  };
}

export function candlestickToBacktestDownload(
  sheet: CandlestickSheetModel,
  rangeLabel: string,
): BacktestDownload {
  return {
    strategyName: sheet.strategyName,
    symbol: sheet.symbol,
    rangeLabel,
    exitLabel: 'TP / SL (candlestick engine)',
    historyNote: sheet.historyNote,
    usdInr: sheet.usdInr,
    suppressInr: sheet.suppressInr,
    lots: sheet.lots,
    ema200: false,
    sections: sheet.views.map((view) => ({
      exitMode: view.exitMode,
      summary: view.summary,
      trades: view.trades,
    })),
  };
}
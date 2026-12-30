/** One day or week: its first day (a week begins on Monday), the net result and the number of trades. */
export type PeriodCell = [day: string, net: number, trades: number];
/** Backtest results of every strategy (API /strategy-performance): India and candlestick over a year, gold strategies over three months. */
export type IndiaPerformanceRow = {
  strategyId: string; name: string; side: string; underlying: string; timeframe: number;
  trades: number; wins: number; winRate: number; profitFactor: number | null;
  netPoints: number; maxDrawdownPoints: number; estimateInr?: number; lotSize?: number; cells?: PeriodCell[];
};
export type ForexPerformanceRow = {
  strategyId: string; name: string; side: 'BUY' | 'SELL' | 'BOTH'; symbol: string; timeframe: string;
  trades: number; wins: number; winRate: number; profitFactor: number | null; netPips: number; maxDrawdownPips: number;
  /** The same trades followed on smaller candles, after the spread. Missing in older results. */
  realistic?: { trades: number; wins: number; winRate: number; profitFactor: number | null; netPips: number; maxDrawdownPips: number; cells?: PeriodCell[] };
  /** Not shown on the website. */
  dashboardOnly?: boolean;
  cells?: PeriodCell[];
};
/** Only when dates were asked. `stored`: all the days there are. `ready` false: the dates work after the next daily backtest. */
type AskedDates = { stored?: { from: string; to: string }; ready?: boolean; cell?: 'DAY' | 'WEEK' };
export type StrategyPerformance = {
  india?: { from: string; to: string; lots: number; rows: IndiaPerformanceRow[] } & AskedDates | null;
  forex: { from: string; to: string; timeframe: string; rows: ForexPerformanceRow[] } & AskedDates | null;
  /** The backtest strategies (not candlestick) on gold, over three months. */
  forexEngine?: { from: string; to: string; symbol: string; rows: ForexPerformanceRow[] } & AskedDates | null;
  note: string;
};

/** How a forex result is counted: as the backtest always did, or as a broker would fill it. */
export type ResultKind = 'original' | 'realistic';
export const resultAs = <T extends ForexPerformanceRow>(row: T, kind: ResultKind): T => (kind === 'realistic' && row.realistic ? { ...row, ...row.realistic } : row);

/** Best first: profit factor, then win rate. A strategy without losses counts as best. */
export const byResult = <T extends { profitFactor: number | null; winRate: number; trades: number }>(a: T, b: T) =>
  (b.trades ? (b.profitFactor ?? 99) : -1) - (a.trades ? (a.profitFactor ?? 99) : -1) || b.winRate - a.winRate;

/** Highest win rate first, then profit factor. Strategies without trades come last. */
export const byWinRate = <T extends { profitFactor: number | null; winRate: number; trades: number }>(a: T, b: T) =>
  Number(b.trades > 0) - Number(a.trades > 0) || b.winRate - a.winRate || byResult(a, b);

/**
 * Dollars for 0.01 lot: one pip is $0.10 on gold (1 oz, pip 0.1) and on pairs priced in dollars (1,000 units, pip
 * 0.0001). Other pairs need an exchange rate, so they have no value here.
 */
export const usdAtMicroLot = (symbol: string, pips: number) => (symbol.toUpperCase().endsWith('USD') ? pips * 0.1 : undefined);
export const usdText = (value: number | undefined) =>
  (value === undefined ? '—' : `${value < 0 ? '−' : '+'}$${Math.abs(value).toLocaleString('en-US', { maximumFractionDigits: 0 })}`);

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** 2025-12-18 → 18 Dec 2025 */
export const dayText = (day: string) => `${Number(day.slice(8, 10))} ${MONTHS[Number(day.slice(5, 7)) - 1] ?? ''} ${day.slice(0, 4)}`;

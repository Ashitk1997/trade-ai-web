/** Backtest results of every strategy (API /strategy-performance): India and candlestick over a year, gold strategies over three months. */
export type IndiaPerformanceRow = {
  strategyId: string; name: string; side: string; underlying: string; timeframe: number;
  trades: number; wins: number; winRate: number; profitFactor: number | null;
  netPoints: number; maxDrawdownPoints: number; estimateInr?: number; lotSize?: number;
};
export type ForexPerformanceRow = {
  strategyId: string; name: string; side: 'BUY' | 'SELL' | 'BOTH'; symbol: string; timeframe: string;
  trades: number; wins: number; winRate: number; profitFactor: number | null; netPips: number; maxDrawdownPips: number;
  /** Not shown on the website. */
  dashboardOnly?: boolean;
};
export type StrategyPerformance = {
  india?: { from: string; to: string; lots: number; rows: IndiaPerformanceRow[] } | null;
  forex: { from: string; to: string; timeframe: string; rows: ForexPerformanceRow[] } | null;
  /** The backtest strategies (not candlestick) on gold, over three months. */
  forexEngine?: { from: string; to: string; symbol: string; rows: ForexPerformanceRow[] } | null;
  note: string;
};

/** Best first: profit factor, then win rate. A strategy without losses counts as best. */
export const byResult = <T extends { profitFactor: number | null; winRate: number; trades: number }>(a: T, b: T) =>
  (b.trades ? (b.profitFactor ?? 99) : -1) - (a.trades ? (a.profitFactor ?? 99) : -1) || b.winRate - a.winRate;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** 2025-12-18 → 18 Dec 2025 */
export const dayText = (day: string) => `${Number(day.slice(8, 10))} ${MONTHS[Number(day.slice(5, 7)) - 1] ?? ''} ${day.slice(0, 4)}`;

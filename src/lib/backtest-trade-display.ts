import { priceDifferenceToPips } from './pip-calculation';

type Side = 'BUY' | 'SELL';

export function pricePointsToPips(points: number, symbol = 'XAUUSD'): number {
  return Math.round(priceDifferenceToPips(symbol, points));
}

/** Prices such as EURUSD 1.08512 need five decimals; gold, JPY pairs and crypto two. */
export function formatTradePrice(price: number): string {
  return price.toFixed(Math.abs(price) < 20 ? 5 : 2);
}

/** `price` (e.g. the entry) picks the decimals. */
export function formatTradePoints(points: number, price = 100): string {
  return `${points > 0 ? '+' : ''}${points.toFixed(Math.abs(price) < 20 ? 5 : 2)}`;
}

export function formatTradePipsFromPoints(points: number, symbol = 'XAUUSD'): string {
  const pips = pricePointsToPips(points, symbol);
  return `${pips > 0 ? '+' : ''}${pips}`;
}

export function formatBacktestTradeStatus(
  exit: string,
  trade?: { tp1Hit?: boolean; tp2Hit?: boolean; tp3Hit?: boolean; stopGap?: boolean },
): string {
  if (exit === 'OPEN') return 'OPEN';
  if (exit === 'PROFIT_PROTECT') return 'PROFIT PROTECT';
  if (exit === 'LINE_EXIT') return 'LINE EXIT';
  if (exit === 'BREAKEVEN') return 'TP1 · SL AT ENTRY';
  if (exit === 'STOP_LOSS' && trade?.stopGap) return 'SL HIT · GAP';
  if (trade?.tp3Hit || exit === 'TARGET_3') return 'ALL TARGET HIT';
  if (trade?.tp2Hit) return 'TP1 HIT · TP2 HIT';
  if (trade?.tp1Hit) return 'TP1 HIT';
  if (exit === 'STOP_LOSS') return 'SL HIT';
  if (exit === 'TARGET_2') return 'TARGET 2 HIT';
  if (exit === 'TARGET_1') return 'TARGET 1 HIT';
  return exit.replaceAll('_', ' ');
}

export function targetPrice(tp: 1 | 2 | 3, trade: { tp1: number; tp2: number; tp3: number }): number {
  if (tp === 1) return trade.tp1;
  if (tp === 2) return trade.tp2;
  return trade.tp3;
}

/** Net points from entry to a target price (before spread/slippage). */
export function targetProfitPoints(entry: number, side: Side, tpPrice: number): number {
  const gross = side === 'BUY' ? tpPrice - entry : entry - tpPrice;
  return Math.round(gross * 100) / 100;
}

export function targetProfitUsd(points: number, lots: number, positionFraction = 1): number {
  return Math.round(points * lots * 100 * positionFraction * 100) / 100;
}

export function targetHitPositionFraction(_exitMode?: string): number {
  return 1;
}

export function formatTargetMoney(usd: number, usdInr: number): string {
  if (usdInr > 1.5) {
    const inr = usd * usdInr;
    return `+₹${inr.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }
  return `+$${usd.toFixed(2)}`;
}

export function targetHitCellLabel(input: {
  entry: number;
  side: Side;
  tp: 1 | 2 | 3;
  tp1: number;
  tp2: number;
  tp3: number;
  hit: boolean | undefined;
  lots: number;
  usdInr: number;
  exitMode?: string;
}): { text: string; sign?: number } {
  const price = targetPrice(input.tp, input);
  if (!input.hit) return { text: price.toFixed(2) };
  const pts = targetProfitPoints(input.entry, input.side, price);
  const usd = targetProfitUsd(pts, input.lots, targetHitPositionFraction(input.exitMode ?? ''));
  return { text: `${price.toFixed(2)}\n${formatTargetMoney(usd, input.usdInr)}`, sign: 1 };
}
/** "Max profit" cell: best price reached before the exit and the TPs touched (shows a stopped trade's run-up). */
export function formatMaxFavorable(trade: {
  exit?: string;
  maxFavorablePrice?: number;
  maxFavorablePoints?: number;
  targetsTouched?: number;
}): string {
  if (trade.maxFavorablePrice === undefined) return '—';
  const pts = trade.maxFavorablePoints ?? 0;
  // TP touches are in price order; Ichimoku has no fixed targets.
  const touched = trade.exit !== 'LINE_EXIT' && trade.targetsTouched ? ` · TP1${trade.targetsTouched > 1 ? `–TP${trade.targetsTouched}` : ''} touched` : '';
  return `${formatTradePoints(pts, trade.maxFavorablePrice)} @ ${formatTradePrice(trade.maxFavorablePrice)}${touched}`;
}

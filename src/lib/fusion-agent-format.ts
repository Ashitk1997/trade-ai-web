import { formatPriceString, getPipSize, priceDifferenceToPips } from './pip-calculation';

export function formatFusionPrice(symbol: string | undefined, value: number | undefined): string {
  if (value == null || !Number.isFinite(value)) return '—';
  const sym = symbol?.trim() || 'XAUUSD';
  return formatPriceString(sym, value);
}

export function fusionLevelPips(
  symbol: string | undefined,
  from?: number,
  to?: number,
): string | undefined {
  if (from == null || to == null || !Number.isFinite(from) || !Number.isFinite(to)) return undefined;
  const sym = symbol?.trim() || 'XAUUSD';
  const pips = priceDifferenceToPips(sym, Math.abs(from - to));
  return `${pips.toFixed(1)} pips`;
}

export function fusionPointsToPipsLabel(symbol: string | undefined, points?: number): string {
  if (points == null || !Number.isFinite(points)) return '—';
  const sym = symbol?.trim() || 'XAUUSD';
  const sign = points > 0 ? '+' : '';
  return `${sign}${priceDifferenceToPips(sym, points).toFixed(1)} pips`;
}

export function fusionSymbolEmoji(symbol: string | undefined): string {
  if (symbol === 'XAUUSD') return '🥇';
  if (symbol === 'BTCUSD') return '₿';
  return '📊';
}

export { getPipSize, pipRuleCaption } from './pip-calculation';
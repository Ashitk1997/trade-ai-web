export function formatFusionPrice(symbol: string | undefined, value: number | undefined): string {
  if (value == null || !Number.isFinite(value)) return '—';
  const digits = symbol === 'XAUUSD' ? 2 : symbol === 'BTCUSD' ? 2 : 5;
  return value.toFixed(digits);
}

export function fusionSymbolEmoji(symbol: string | undefined): string {
  if (symbol === 'XAUUSD') return '🥇';
  if (symbol === 'BTCUSD') return '₿';
  return '📊';
}
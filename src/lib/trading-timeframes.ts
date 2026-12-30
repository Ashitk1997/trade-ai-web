/** MT5 minute counts or timeframe enum values (H1=16385, H4=16388, D1=16408; 16390 is H6). */
export const TRADING_TIMEFRAME_OPTIONS = [
  { value: '1', label: 'M1' },
  { value: '5', label: 'M5' },
  { value: '15', label: 'M15' },
  { value: '16385', label: 'H1' },
  { value: '16388', label: 'H4' },
  { value: '16408', label: 'D1' },
] as const;

/** The strategy's own timeframe, with which a backtest starts. */
export function backtestTimeframeForStrategy(id: string): string {
  if (id === 'GOLD_SCALP' || id === 'GOLD_SCALP_SWEEP' || id === 'GOLD_SCALP_2H4' || id === 'XAUUSD_MRPC_SWING_H4') return '16388';
  if (id === 'GOLD_SCALP_H1' || id === 'XAUUSD_MRPC_SWING') return '16385';
  if (id === 'MSM_SCALP') return '1';
  if (['SMC_GOLD_PRO', 'SMC_GOLD_CHALLENGE', 'BREAKOUT_RETEST_FIB', 'XAUUSD_SESSION_BREAKOUT', 'SMART_SR_BREAKOUT', 'ICHIMOKU_CLOUD', 'FVG_IFVG', 'GOLD_EMA_40_75'].includes(id) || id.startsWith('PDH_PDL_')) return '15';
  return '5';
}

/** Live these run only on their own timeframe; a backtest may use any. */
export function hasFixedLiveTimeframe(id: string): boolean {
  return id.startsWith('GOLD_SCALP') || id.startsWith('XAUUSD_MRPC_') || id.startsWith('PDH_PDL_') || id.startsWith('SMC_GOLD_') || id === 'MTF_TREND_FOLLOWING' || id === 'GOLD_EMA_40_75';
}

export type TradingTimeframeValue = (typeof TRADING_TIMEFRAME_OPTIONS)[number]['value'];

const LABEL_BY_VALUE: Record<string, string> = {
  ...Object.fromEntries(TRADING_TIMEFRAME_OPTIONS.map((item) => [item.value, item.label])),
  '16390': 'H6',
};

/** The picker used to save 16390 (H6) as "D1" and never offered H6, so a saved 16390 means daily. */
export function normalizeSavedTimeframe(value: string | number): string {
  const key = String(value);
  return key === '16390' ? '16408' : key;
}

export function timeframeLabel(value: string | number): string {
  const key = String(value);
  return LABEL_BY_VALUE[key] ?? `TF ${key}`;
}

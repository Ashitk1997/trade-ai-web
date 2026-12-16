/** MT5 minute counts or timeframe enum values (H1=16385, H4=16388, D1=16408; 16390 is H6). */
export const TRADING_TIMEFRAME_OPTIONS = [
  { value: '1', label: 'M1' },
  { value: '5', label: 'M5' },
  { value: '15', label: 'M15' },
  { value: '16385', label: 'H1' },
  { value: '16388', label: 'H4' },
  { value: '16408', label: 'D1' },
] as const;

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

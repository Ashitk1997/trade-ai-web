/** MT5 minute counts or timeframe enum values (H1=16385, H4=16388, D1=16390). */
export const TRADING_TIMEFRAME_OPTIONS = [
  { value: '1', label: 'M1' },
  { value: '5', label: 'M5' },
  { value: '15', label: 'M15' },
  { value: '16385', label: 'H1' },
  { value: '16388', label: 'H4' },
  { value: '16390', label: 'D1' },
] as const;

export type TradingTimeframeValue = (typeof TRADING_TIMEFRAME_OPTIONS)[number]['value'];

const LABEL_BY_VALUE: Record<string, string> = Object.fromEntries(
  TRADING_TIMEFRAME_OPTIONS.map((item) => [item.value, item.label]),
);

export function timeframeLabel(value: string | number): string {
  const key = String(value);
  return LABEL_BY_VALUE[key] ?? `TF ${key}`;
}

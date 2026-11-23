export type ForwardTestResult = {
  strategyId?: string;
  symbol?: string;
  signal: string;
  ask?: number;
  bid?: number;
  note?: string;
  entryPrice?: number;
  stopLoss?: number;
  takeProfit?: number;
  message?: string;
};

export function apiErrorMessage(message: string | string[] | undefined, fallback: string): string {
  return Array.isArray(message) ? message.join(' ') : message?.trim() || fallback;
}

export function isForwardTestResult(payload: unknown): payload is ForwardTestResult {
  if (!payload || typeof payload !== 'object') return false;
  const signal = (payload as ForwardTestResult).signal;
  return typeof signal === 'string' && signal.length > 0;
}
/** Client for the API's /india routes, through /api/india. */

type Stats = { trades: number; wins: number; pnl: number };
/** Trailing stop settings of a strategy; off when `trailDistanceR` is missing. */
export type TrailSettings = { trailStartR?: number; trailDistanceR?: number; trailRemoveTarget?: boolean };
/** For lists: "Off", or when it starts, how far behind, and whether the target was removed. */
export const trailText = (t: TrailSettings) => (t.trailDistanceR === undefined ? 'Off'
  : `from ${t.trailStartR ?? 0}R profit, ${t.trailDistanceR}R behind${t.trailRemoveTarget ? ', no target' : ''}`);
type Deployment = TrailSettings & {
  _id: string; strategyId: string; underlying: string; timeframe: number; lots: number;
  slBufferPoints: number; enabled: boolean; lastError?: string; stats: Stats;
};
export type Trade = TrailSettings & {
  /** Where the trailing stop is now (index level), once it has moved. */
  trailStop?: number;
  _id: string; strategyId: string; underlying: string; timeframe: number; side: 'BUY' | 'SELL'; status: string;
  spotEntry: number; spotStop: number; spotTarget: number; optionSymbol?: string; quantity?: number;
  entryPrice?: number; lastPrice?: number; exitPrice?: number; exitReason?: string; pnl?: number;
  entryAt?: string; exitAt?: string; exitRequested?: boolean;
  /** Only for strategies that sell half at a first target; `quantity` stays the bought total. */
  spotTarget1?: number; target1Done?: boolean; target1Quantity?: number; target1Price?: number;
};
export type Overview = {
  planAllowed: boolean;
  engineRunning: boolean;
  options: {
    /** login: the broker's own login page. 'client' needs the client ID first; null = only a pasted token. */
    brokers: { id: string; name: string; tokenSteps?: string[]; login: 'client' | 'direct' | null; /** false: paper trading goes on after the login has ended. */ needsLogin?: boolean }[];
    strategies: {
      id: string; name: string; side: string;
      /** Limits and suggested values of this strategy; missing = no limit. */
      timeframes?: number[]; evenLots?: boolean; defaultSlBuffer?: number;
      /** Indices on which it trades only on expiry day. */
      expiryDayOnly?: string[];
    }[];
    underlyings: string[];
    timeframes: number[];
  };
  account: { brokerId: string; clientId: string; tokenExpiresAt: string; optionHistory?: boolean; lastError?: string } | null;
  deployments: Deployment[];
  active: Trade[];
  history: Trade[];
  totals: Stats;
};

const EXIT_LABEL: Record<string, string> = {
  TARGET: 'Target', STOP_LOSS: 'Stop loss', BREAKEVEN: 'Breakeven', TRAILING_STOP: 'Trailing SL', SQUARE_OFF: '3:15 square-off', MANUAL: 'Closed by you',
  LATE_SQUARE_OFF: 'Late square-off', EXPIRED_NO_PRICE: 'Expired, no price',
};
/** `half`: half was sold at the first target before this exit. */
export const exitText = (reason?: string, half = false) => {
  const label = EXIT_LABEL[reason ?? ''] ?? reason ?? '—';
  return half ? `TP1, then ${reason === 'TARGET' ? 'TP2' : label.toLowerCase()}` : label;
};
/** Result of an open trade so far, with the half that was already sold. */
export const openPnl = (t: Trade) => {
  if (t.status !== 'OPEN') return 0;
  const sold = t.target1Quantity ?? 0;
  const entry = t.entryPrice ?? 0;
  return ((t.lastPrice ?? 0) - entry) * ((t.quantity ?? 0) - sold) + ((t.target1Price ?? 0) - entry) * sold;
};
export const rupees = (value: number) =>
  `${value < 0 ? '−' : ''}₹${Math.abs(value).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
export const istTime = (value?: string) => (value
  ? new Date(value).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
  : '—');
export const tone = (value: number) => ({ color: value > 0 ? 'var(--mint)' : value < 0 ? 'var(--red)' : undefined });

export async function indiaApi<T>(path: string, method = 'GET', body?: unknown): Promise<T> {
  const response = await fetch(`/api/india/${path}`, {
    method,
    cache: 'no-store',
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const payload = (await response.json().catch(() => ({}))) as { message?: string | string[] };
  if (!response.ok) {
    const { message } = payload;
    throw new Error((Array.isArray(message) ? message.join(' ') : message) || `Request failed (${response.status}).`);
  }
  return payload as T;
}

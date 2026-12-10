/** Shared SSE tick payload from API /strategies/tick-stream */

export type TickSsePayload = {
  type?: string;
  bid?: number;
  ask?: number;
  source?: string;
  message?: string;
};

export const TICK_STREAM_RETRY_MS = 2_000;
export const TICK_SSE_IDLE_MS = 12_000;
export const TICK_SSE_MAX_SESSION_MS = 300_000;

export function parseTickSseData(raw: string): TickSsePayload | undefined {
  try {
    return JSON.parse(raw) as TickSsePayload;
  } catch {
    return undefined;
  }
}
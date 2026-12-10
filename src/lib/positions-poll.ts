/** UI: no profit/hydrate activity for this long ⇒ live mark indicator dims. */
export const POSITIONS_WS_STALE_MS = 8_000;

/** @deprecated Positions use WebSocket only; kept for legacy imports. */
export const POSITIONS_FALLBACK_POLL_MS = 60_000;

/** @deprecated WebSocket-only; no periodic REST structure poll. */
export const POSITIONS_STRUCTURE_POLL_MS = 60_000;

/** @deprecated WebSocket-only. */
export const POSITIONS_POLL_MS = 60_000;

/** @deprecated Positions open one SSE per unique account+symbol (no cap). Kept for legacy imports. */
export const MAX_TICK_STREAMS = 512;
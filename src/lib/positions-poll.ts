/** Full position list from MetaRPC (tickets, SL/TP, broker profit). */
export const POSITIONS_STRUCTURE_POLL_MS = 5_000;

/** @deprecated Use POSITIONS_STRUCTURE_POLL_MS + tick stream hybrid. */
export const POSITIONS_POLL_MS = POSITIONS_STRUCTURE_POLL_MS;
'use client';

import { useEffect, useState } from 'react';

/** One row of the signed-in user's symbol list (owner master list + the user's own switches). */
export type SymbolAccessRow = { symbol: string; ownerEnabled: boolean; enabled: boolean };
export type SymbolAccess = { symbols: SymbolAccessRow[]; enabled: string[] };

const EMPTY: SymbolAccess = { symbols: [], enabled: [] };
const CACHE_MS = 30_000;

let cache: { data: SymbolAccess; at: number } | null = null;
let inflight: Promise<SymbolAccess> | null = null;
const listeners = new Set<(data: SymbolAccess) => void>();

async function fetchSymbols(): Promise<SymbolAccess> {
  const response = await fetch('/api/v1/symbols', { cache: 'no-store' });
  if (!response.ok) throw new Error(`Symbols request failed (${response.status}).`);
  const body = (await response.json()) as Partial<SymbolAccess>;
  return { symbols: body.symbols ?? [], enabled: body.enabled ?? [] };
}

/** Shared, cached load of /api/v1/symbols. */
export function loadSymbols(force = false): Promise<SymbolAccess> {
  if (!force && cache && Date.now() - cache.at < CACHE_MS) return Promise.resolve(cache.data);
  if (!inflight) {
    inflight = fetchSymbols()
      .then((data) => {
        publishSymbols(data);
        return data;
      })
      .finally(() => {
        inflight = null;
      });
  }
  return inflight;
}

/** Store a fresh list (e.g. after a toggle) and update every mounted hook. */
export function publishSymbols(data: SymbolAccess) {
  cache = { data, at: Date.now() };
  for (const listener of listeners) listener(data);
}

export function useSymbolAccess() {
  const [data, setData] = useState<SymbolAccess>(cache?.data ?? EMPTY);
  const [loaded, setLoaded] = useState(Boolean(cache));
  useEffect(() => {
    const listener = (next: SymbolAccess) => {
      setData(next);
      setLoaded(true);
    };
    listeners.add(listener);
    void loadSymbols().then(listener).catch(() => setLoaded(true));
    return () => {
      listeners.delete(listener);
    };
  }, []);
  return { ...data, loaded };
}

/** Upper-case, letters and digits only (matches the API rule). */
export function symbolKey(symbol: string): string {
  return symbol.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

const ALIASES: ReadonlyArray<[string, string]> = [
  ['GOLD', 'XAUUSD'],
  ['SILVER', 'XAGUSD'],
];

/** The list row a typed symbol belongs to (XAUUSDm → XAUUSD), or null when it is not listed. */
export function matchListedSymbol(input: string, rows: readonly SymbolAccessRow[]): SymbolAccessRow | null {
  const key = symbolKey(input);
  if (!key) return null;
  let best: SymbolAccessRow | null = null;
  for (const row of rows) {
    const rowKey = symbolKey(row.symbol);
    if (!rowKey) continue;
    if (rowKey === key) return row;
    if (key.startsWith(rowKey) && rowKey.length > (best ? symbolKey(best.symbol).length : 0)) best = row;
  }
  if (best) return best;
  for (const [prefix, target] of ALIASES) {
    if (key.startsWith(prefix)) return rows.find((row) => symbolKey(row.symbol) === target) ?? null;
  }
  return null;
}

/** Message when the typed symbol is switched off, else null (unlisted symbols are allowed). */
export function symbolDisabledNote(input: string, rows: readonly SymbolAccessRow[]): string | null {
  const row = matchListedSymbol(input, rows);
  if (!row || row.enabled) return null;
  return row.ownerEnabled
    ? `${row.symbol} is turned off in Settings → My symbols. New trades will be refused.`
    : `${row.symbol} is disabled by the platform owner. New trades will be refused.`;
}

/** Keep only symbols that are on for this user. Before the list loads, keep everything. */
export function filterEnabledSymbols<T extends string>(symbols: readonly T[], access: { symbols: SymbolAccessRow[]; loaded: boolean }): T[] {
  if (!access.loaded || access.symbols.length === 0) return [...symbols];
  return symbols.filter((symbol) => {
    const row = matchListedSymbol(symbol, access.symbols);
    return !row || row.enabled;
  });
}

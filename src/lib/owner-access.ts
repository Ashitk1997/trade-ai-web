'use client';

import { useEffect, useMemo, useState } from 'react';

/** What the platform owner opened for the signed-in user. Strategy keys look like "FOREX:GOLD_SCALP". */
type OwnerAccess = { owner: boolean; telegramSettings: boolean; hiddenStrategies: string[] };
export type StrategyMarket = 'FOREX' | 'INDIA';

const CACHE_MS = 30_000;

let cache: { data: OwnerAccess; at: number } | null = null;
let inflight: Promise<OwnerAccess> | null = null;

function loadOwnerAccess(): Promise<OwnerAccess> {
  if (cache && Date.now() - cache.at < CACHE_MS) return Promise.resolve(cache.data);
  inflight ??= fetch('/api/v1/access', { cache: 'no-store' })
    .then(async (response) => {
      if (!response.ok) throw new Error(`Access request failed (${response.status}).`);
      const data = (await response.json()) as OwnerAccess;
      cache = { data, at: Date.now() };
      return data;
    })
    .finally(() => { inflight = null; });
  return inflight;
}

/**
 * `telegram`: may this user see and change Telegram group settings (closed until the answer is known).
 * `allows`: is the strategy open for this user (the server refuses closed ones as well).
 */
export function useOwnerAccess() {
  const [data, setData] = useState<OwnerAccess | null>(cache?.data ?? null);
  useEffect(() => {
    let live = true;
    void loadOwnerAccess().then((next) => { if (live) setData(next); }).catch(() => undefined);
    return () => { live = false; };
  }, []);
  return useMemo(() => {
    const hidden = new Set(data?.hiddenStrategies ?? []);
    return {
      telegram: data?.telegramSettings ?? false,
      allows: (market: StrategyMarket, id: string) => !hidden.has(`${market}:${id}`),
    };
  }, [data]);
}

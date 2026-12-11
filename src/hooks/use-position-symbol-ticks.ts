'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  parseTickSseData,
  TICK_STREAM_RETRY_MS,
  TICK_SSE_IDLE_MS,
  TICK_SSE_MAX_SESSION_MS,
} from '@/lib/live-tick-sse';
import { dedupeTickStreamTargets } from '@/lib/dedupe-tick-stream-targets';

export type PositionTickTarget = { accountId: string; symbol: string };

export type SymbolTick = {
  bid: number;
  ask: number;
  receivedAt: number;
  source?: 'stream' | 'poll';
};

export function positionTickKey(accountId: string, symbol: string) {
  return `${accountId}:${symbol.trim().toUpperCase()}`;
}

const UI_THROTTLE_MS = 150;
const TICK_LIVE_MS = 5_000;
const TICK_POLL_MS = 3_000;
const TICK_POLL_STALE_MS = 4_000;

async function pollSymbolQuote(accountId: string, symbol: string): Promise<{ bid: number; ask: number } | undefined> {
  try {
    const qs = new URLSearchParams({ symbol });
    const response = await fetch(
      `/api/brokers/accounts/${encodeURIComponent(accountId)}/symbol-quote?${qs.toString()}`,
      { cache: 'no-store' },
    );
    if (!response.ok) return undefined;
    const payload = (await response.json()) as { bid?: number; ask?: number };
    if (typeof payload.bid !== 'number' || typeof payload.ask !== 'number') return undefined;
    return { bid: payload.bid, ask: payload.ask };
  } catch {
    return undefined;
  }
}

export function usePositionSymbolTicks(targets: PositionTickTarget[], enabled: boolean) {
  const [ticks, setTicks] = useState<Record<string, SymbolTick>>({});
  const ticksRef = useRef<Record<string, SymbolTick>>({});
  const [tickRevision, setTickRevision] = useState(0);

  const streamTargets = useMemo(() => dedupeTickStreamTargets(targets), [targets]);

  const targetKey = useMemo(
    () =>
      JSON.stringify(
        streamTargets.map((t) => positionTickKey(t.accountId, t.symbol)).sort(),
      ),
    [streamTargets],
  );

  useEffect(() => {
    if (!enabled || streamTargets.length === 0) {
      ticksRef.current = {};
      setTicks({});
      return;
    }

    let uiTimer: ReturnType<typeof setTimeout> | undefined;
    const scheduleFlush = () => {
      if (uiTimer) return;
      uiTimer = setTimeout(() => {
        uiTimer = undefined;
        setTicks({ ...ticksRef.current });
        setTickRevision((n) => n + 1);
      }, UI_THROTTLE_MS);
    };

    const cleanups = streamTargets.map((target) => {
      const key = positionTickKey(target.accountId, target.symbol);
      let source: EventSource | undefined;
      let retry: ReturnType<typeof setTimeout> | undefined;
      let stopped = false;
      let lastMessage = Date.now();
      let startedAt = Date.now();
      let retryDelay = TICK_STREAM_RETRY_MS;

      const reconnect = () => {
        if (stopped || retry) return;
        source?.close();
        source = undefined;
        retry = setTimeout(() => {
          retry = undefined;
          connect();
        }, retryDelay);
        retryDelay = Math.min(retryDelay * 2, 15_000);
      };

      const connect = () => {
        if (stopped) return;
        lastMessage = Date.now();
        startedAt = lastMessage;
        const qs = new URLSearchParams({
          accountId: target.accountId,
          symbol: target.symbol,
        });
        source = new EventSource(`/api/strategies/tick-stream?${qs.toString()}`);
        source.onmessage = (event) => {
          if (!event.data) return;
          const payload = parseTickSseData(event.data);
          if (!payload) return;
          if (payload.type === 'ready') return;
          if (payload.type === 'error') {
            const next = { ...ticksRef.current };
            delete next[key];
            ticksRef.current = next;
            scheduleFlush();
            reconnect();
            return;
          }
          lastMessage = Date.now();
          if (typeof payload.bid !== 'number' || typeof payload.ask !== 'number') return;
          retryDelay = TICK_STREAM_RETRY_MS;
          const src = payload.source === 'stream' || payload.source === 'poll' ? payload.source : 'poll';
          ticksRef.current = {
            ...ticksRef.current,
            [key]: { bid: payload.bid, ask: payload.ask, receivedAt: Date.now(), source: src },
          };
          scheduleFlush();
        };
        source.onerror = reconnect;
      };

      connect();

      const watchdog = setInterval(() => {
        if (Date.now() - lastMessage >= TICK_SSE_IDLE_MS || Date.now() - startedAt >= TICK_SSE_MAX_SESSION_MS) {
          reconnect();
        }
      }, 1_000);

      return () => {
        stopped = true;
        clearInterval(watchdog);
        if (retry) clearTimeout(retry);
        source?.close();
      };
    });

    const expiry = setInterval(() => {
      const now = Date.now();
      let changed = false;
      const next = { ...ticksRef.current };
      for (const [k, tick] of Object.entries(next)) {
        if (now - tick.receivedAt >= TICK_SSE_IDLE_MS) {
          delete next[k];
          changed = true;
        }
      }
      if (changed) {
        ticksRef.current = next;
        scheduleFlush();
      }
    }, 1_000);

    let pollCursor = 0;
    const pollTimer = setInterval(() => {
      if (streamTargets.length === 0) return;
      const now = Date.now();
      let staleTarget: (typeof streamTargets)[number] | undefined;
      for (let i = 0; i < streamTargets.length; i += 1) {
        const target = streamTargets[(pollCursor + i) % streamTargets.length]!;
        const key = positionTickKey(target.accountId, target.symbol);
        const tick = ticksRef.current[key];
        if (!tick || now - tick.receivedAt >= TICK_POLL_STALE_MS) {
          staleTarget = target;
          pollCursor = (pollCursor + i + 1) % streamTargets.length;
          break;
        }
      }
      if (!staleTarget) return;
      const key = positionTickKey(staleTarget.accountId, staleTarget.symbol);
      void pollSymbolQuote(staleTarget.accountId, staleTarget.symbol).then((quote) => {
        if (!quote) return;
        ticksRef.current = {
          ...ticksRef.current,
          [key]: { bid: quote.bid, ask: quote.ask, receivedAt: Date.now(), source: 'poll' },
        };
        scheduleFlush();
      });
    }, TICK_POLL_MS);

    return () => {
      if (uiTimer) clearTimeout(uiTimer);
      clearInterval(expiry);
      clearInterval(pollTimer);
      cleanups.forEach((fn) => fn());
      ticksRef.current = {};
      setTicks({});
    };
  }, [enabled, targetKey, streamTargets]);

  const sseLive = useMemo(() => {
    const now = Date.now();
    return Object.values(ticks).some((t) => now - t.receivedAt < TICK_LIVE_MS);
  }, [ticks, tickRevision]);

  return { ticks, sseLive, tickRevision };
}
'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { OpenPositionRow, OpenPositionsSnapshot } from '@/components/open-positions-panel';

type OpenPositionsResponse = {
  positions?: OpenPositionRow[];
  summary?: OpenPositionsSnapshot;
  message?: string;
};
import { estimatePositionProfit, type ProfitAnchor } from '@/lib/position-profit-estimate';
import { POSITIONS_STRUCTURE_POLL_MS } from '@/lib/positions-poll';

// HTTP/1.1 allows only 6 connections per origin; keep SSE streams low so navigation/API calls are never starved.
const MAX_TICK_STREAMS = 3;
const TICK_UI_THROTTLE_MS = 150;

type StreamKey = string;

function streamKey(accountId: string, symbol: string): StreamKey {
  return `${accountId}::${symbol.trim()}`;
}

export function useHybridOpenPositions(opts?: {
  accountId?: string;
  filterAccountIds?: string[];
  onSummary?: (summary: OpenPositionsSnapshot, rows: OpenPositionRow[]) => void;
  pollMs?: number;
}) {
  const accountId = opts?.accountId;
  const filterSet = useMemo(
    () => (opts?.filterAccountIds?.length ? new Set(opts.filterAccountIds) : null),
    [opts?.filterAccountIds],
  );
  const pollMs = opts?.pollMs ?? POSITIONS_STRUCTURE_POLL_MS;

  const [rows, setRows] = useState<OpenPositionRow[]>([]);
  const [summary, setSummary] = useState<OpenPositionsSnapshot>({ totalPositions: 0, totalFloatingProfit: 0 });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const [tickLive, setTickLive] = useState(false);
  const [ownerEmail, setOwnerEmail] = useState('');

  const brokerRowsRef = useRef<OpenPositionRow[]>([]);
  const anchorsRef = useRef<Map<string, ProfitAnchor>>(new Map());
  const lastTickRef = useRef<Map<StreamKey, { bid: number; ask: number; receivedAt: number }>>(new Map());
  const onSummaryRef = useRef(opts?.onSummary);
  onSummaryRef.current = opts?.onSummary;
  const hadRowsRef = useRef(false);

  const applyTicksToRows = useCallback((base: OpenPositionRow[]) => {
    const next = base.map((row) => {
      const tick = lastTickRef.current.get(streamKey(row.accountId, row.symbol));
      if (!tick || Date.now() - tick.receivedAt >= 8_000) return row;
      const anchorKey = `${row.accountId}:${row.ticket}`;
      const anchor = anchorsRef.current.get(anchorKey);
      if (!anchor) return row;
      const profit = estimatePositionProfit(row, anchor, tick);
      const liveMark = row.side === 'BUY' ? tick.bid : tick.ask;
      return { ...row, profit, liveMark, liveBid: tick.bid, liveAsk: tick.ask };
    });
    return next;
  }, []);

  const load = useCallback(
    async (background = false) => {
      if (background && hadRowsRef.current) setRefreshing(true);
      else if (!background && !hadRowsRef.current) setLoading(true);
      try {
        const path = accountId
          ? `/api/brokers/accounts/${encodeURIComponent(accountId)}/positions`
          : '/api/brokers/accounts/open-positions';
        const response = await fetch(path, { cache: 'no-store' });
        const payload = (await response.json()) as OpenPositionsResponse & { message?: string };
        if (!response.ok) {
          if (!background) {
            setError(typeof payload.message === 'string' ? payload.message : 'Could not load positions.');
            onSummaryRef.current?.({ totalPositions: 0, totalFloatingProfit: 0 }, []);
          }
          return;
        }
        let nextRows = Array.isArray(payload.positions) ? payload.positions : [];
        if (filterSet) nextRows = nextRows.filter((r: OpenPositionRow) => filterSet.has(r.accountId));
        if (nextRows.length > 0) hadRowsRef.current = true;

        for (const row of nextRows) {
          const anchorKey = `${row.accountId}:${row.ticket}`;
          const tick = lastTickRef.current.get(streamKey(row.accountId, row.symbol));
          const mark = tick && Date.now() - tick.receivedAt < 8_000
            ? row.side === 'BUY'
              ? tick.bid
              : tick.ask
            : row.priceOpen;
          anchorsRef.current.set(anchorKey, {
            mark,
            profit: row.profit ?? 0,
          });
        }

        brokerRowsRef.current = nextRows;
        nextRows = applyTicksToRows(nextRows);
        const floatSum = nextRows.reduce((s: number, r: OpenPositionRow) => s + (r.profit ?? 0), 0);
        const nextSummary: OpenPositionsSnapshot = {
          ...(payload.summary ?? { totalPositions: 0, totalFloatingProfit: 0 }),
          totalPositions: nextRows.length,
          totalFloatingProfit: floatSum,
        };
        setRows(nextRows);
        setSummary(nextSummary);
        setOwnerEmail(payload.summary?.ownerEmail ?? '');
        onSummaryRef.current?.(nextSummary, nextRows);
        setError('');
        setUpdatedAt(new Date());
      } catch {
        if (!background) {
          setError('Position sync failed.');
          onSummaryRef.current?.({ totalPositions: 0, totalFloatingProfit: 0 }, []);
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [accountId, applyTicksToRows, filterSet],
  );

  const streamConfig = useMemo(() => {
    const keys = new Map<StreamKey, { accountId: string; symbol: string }>();
    for (const row of rows) {
      const k = streamKey(row.accountId, row.symbol);
      if (!keys.has(k)) keys.set(k, { accountId: row.accountId, symbol: row.symbol.trim() });
    }
    return {
      key: JSON.stringify([...keys.values()].slice(0, MAX_TICK_STREAMS)),
      allTargetsFit: keys.size <= MAX_TICK_STREAMS,
    };
  }, [rows]);
  const streamTargets = useMemo(
    () => JSON.parse(streamConfig.key) as Array<{ accountId: string; symbol: string }>,
    [streamConfig.key],
  );

  useEffect(() => {
    void load(false);
    const timer = window.setInterval(() => void load(true), pollMs);
    return () => window.clearInterval(timer);
  }, [load, pollMs]);

  useEffect(() => {
    if (streamTargets.length === 0) {
      setTickLive(false);
      return;
    }

    setTickLive(false);
    const sources = new Map<StreamKey, EventSource>();
    const streamTicks = new Map<StreamKey, number>();
    const updateStreamStatus = () => {
      setTickLive(streamConfig.allTargetsFit && streamTicks.size === streamTargets.length
        && [...streamTicks.values()].every((time) => Date.now() - time < 5_000));
    };
    let uiTimer: ReturnType<typeof setTimeout> | null = null;
    const flushUi = () => {
      const base = brokerRowsRef.current;
      const next = applyTicksToRows(base);
      const floatSum = next.reduce((s, r) => s + (r.profit ?? 0), 0);
      setRows(next);
      setSummary((prev) => ({ ...prev, totalPositions: next.length, totalFloatingProfit: floatSum }));
      setUpdatedAt(new Date());
    };

    const scheduleFlush = () => {
      if (uiTimer) return;
      uiTimer = setTimeout(() => {
        uiTimer = null;
        flushUi();
      }, TICK_UI_THROTTLE_MS);
    };
    const statusTimer = setInterval(() => {
      let expired = false;
      for (const [key, tick] of lastTickRef.current) {
        if (Date.now() - tick.receivedAt >= 8_000) {
          lastTickRef.current.delete(key);
          expired = true;
        }
      }
      if (expired) scheduleFlush();
      updateStreamStatus();
    }, 1_000);

    for (const target of streamTargets) {
      const key = streamKey(target.accountId, target.symbol);
      const qs = new URLSearchParams({ accountId: target.accountId, symbol: target.symbol });
      const source = new EventSource(`/api/strategies/tick-stream?${qs.toString()}`);
      sources.set(key, source);

      source.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data) as {
            type?: string;
            bid?: number;
            ask?: number;
            source?: string;
            message?: string;
          };
          if (payload.type === 'ready') {
            return;
          }
          if (payload.type === 'error') {
            streamTicks.delete(key);
            lastTickRef.current.delete(key);
            scheduleFlush();
            updateStreamStatus();
            return;
          }
          if (typeof payload.bid === 'number' && typeof payload.ask === 'number') {
            lastTickRef.current.set(key, { bid: payload.bid, ask: payload.ask, receivedAt: Date.now() });
            if (payload.source === 'stream') streamTicks.set(key, Date.now());
            else streamTicks.delete(key);
            updateStreamStatus();
            scheduleFlush();
          }
        } catch {
          /* ignore */
        }
      };
      source.onerror = () => {
        streamTicks.delete(key);
        lastTickRef.current.delete(key);
        scheduleFlush();
        updateStreamStatus();
      };
    }

    return () => {
      if (uiTimer) clearTimeout(uiTimer);
      clearInterval(statusTimer);
      for (const source of sources.values()) source.close();
    };
  }, [streamTargets, streamConfig.allTargetsFit, applyTicksToRows]);

  return {
    rows,
    summary,
    loading,
    refreshing,
    error,
    updatedAt,
    tickLive,
    hasTickEstimates: rows.some((row) => row.liveMark !== undefined),
    ownerEmail,
    reload: (background = false) => load(background),
  };
}
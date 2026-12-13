'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { OpenPositionRow, OpenPositionsSnapshot } from '@/components/open-positions-panel';
import { POSITIONS_WS_STALE_MS } from '@/lib/positions-poll';
import {
  mergePositionRows,
  patchPositionProfit,
  positionAccountConnected,
  removePositionRow,
  replacePositionRowsForAccount,
  upsertPositionRow,
} from '@/lib/positions-merge';
import { connectPositionsRealtime, type PositionsRealtimeConnection } from '@/lib/positions-realtime';
import { isPlausibleLiveMarkForPosition } from '@/lib/position-profit-estimate';
import { positionTickKey, usePositionSymbolTicks } from '@/hooks/use-position-symbol-ticks';
import {
  POSITIONS_REFRESH_EVENT,
  syncPositionsConnection,
  type PositionsRefreshDetail,
} from '@/lib/positions-refresh-bus';
import { parsePositionProfitPayload } from '@/lib/positions-profit-payload';
import { extrapolateMt5FloatingProfit } from '@/lib/position-profit-estimate';

function withBrokerLiveMark(row: OpenPositionRow): OpenPositionRow {
  if (row.liveMark !== undefined) return row;
  const mark = row.priceCurrent;
  if (mark !== undefined && Number.isFinite(mark) && mark > 0) {
    return { ...row, liveMark: mark };
  }
  return row;
}

export function useHybridOpenPositions(opts?: {
  accountId?: string;
  filterAccountIds?: string[];
  onSummary?: (summary: OpenPositionsSnapshot, rows: OpenPositionRow[]) => void;
}) {
  const accountId = opts?.accountId;
  const filterSet = useMemo(
    () => (opts?.filterAccountIds?.length ? new Set(opts.filterAccountIds) : null),
    [opts?.filterAccountIds],
  );

  const [rows, setRows] = useState<OpenPositionRow[]>([]);
  const [summary, setSummary] = useState<OpenPositionsSnapshot>({ totalPositions: 0, totalFloatingProfit: 0 });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const [wsTickLive, setWsTickLive] = useState(false);
  const [positionsWsLive, setPositionsWsLive] = useState(false);

  const brokerRowsRef = useRef<OpenPositionRow[]>([]);
  const onSummaryRef = useRef(opts?.onSummary);
  onSummaryRef.current = opts?.onSummary;
  const hadHydrateRef = useRef(false);
  const lastWsActivityRef = useRef(0);
  const realtimeRef = useRef<PositionsRealtimeConnection | undefined>(undefined);
  const subscribedAccountsRef = useRef<Set<string>>(new Set());
  const missingProfitSyncRef = useRef<Set<string>>(new Set());
  const summaryRef = useRef(summary);
  summaryRef.current = summary;

  const commitRows = useCallback(
    (base: OpenPositionRow[], nextSummary?: Partial<OpenPositionsSnapshot>) => {
      let nextRows = base;
      if (filterSet) nextRows = nextRows.filter((r) => filterSet.has(r.accountId));
      if (nextRows.length > 0) hadHydrateRef.current = true;

      brokerRowsRef.current = nextRows;
      nextRows = nextRows.map(withBrokerLiveMark);
      const floatSum = nextRows.reduce((s, r) => s + (r.profit ?? 0), 0);
      const mergedSummary: OpenPositionsSnapshot = {
        ...(nextSummary ?? summaryRef.current),
        totalPositions: nextRows.length,
        totalFloatingProfit: floatSum,
      };
      summaryRef.current = mergedSummary;
      setRows(nextRows);
      setSummary(mergedSummary);
      onSummaryRef.current?.(mergedSummary, nextRows);
      setUpdatedAt(new Date());
    },
    [filterSet],
  );

  const commitRowsRef = useRef(commitRows);
  commitRowsRef.current = commitRows;

  const applyHydrate = useCallback(
    (
      positions: unknown[],
      hydrateSummary?: Partial<OpenPositionsSnapshot>,
      hydrateForAccountId?: string | null,
    ) => {
      const list = Array.isArray(positions) ? (positions as OpenPositionRow[]) : [];
      hadHydrateRef.current = true;
      setLoading(false);
      setRefreshing(false);
      setError('');
      const scope = hydrateForAccountId?.trim() || null;
      if (scope && !accountId) {
        const withoutAccount = brokerRowsRef.current.filter((row) => row.accountId !== scope);
        commitRows(mergePositionRows(withoutAccount, list), hydrateSummary);
        return;
      }
      commitRows(list, hydrateSummary);
    },
    [accountId, commitRows],
  );

  const loadRestSnapshot = useCallback(async () => {
    try {
      const query = accountId ? `?accountId=${encodeURIComponent(accountId)}` : '';
      const response = await fetch(`/api/positions/snapshot${query}`, { cache: 'no-store' });
      if (!response.ok) return;
      const payload = (await response.json()) as {
        positions?: unknown[];
        summary?: Partial<OpenPositionsSnapshot>;
      };
      applyHydrate(payload.positions ?? [], payload.summary, accountId ?? null);
    } catch {
      /* WS hydrate remains primary */
    }
  }, [accountId, applyHydrate]);

  const tickTargets = useMemo(
    // No tick stream for a disconnected account: the API refuses it and the page would retry forever.
    () => rows.filter(positionAccountConnected).map((row) => ({ accountId: row.accountId, symbol: row.symbol })),
    [rows],
  );
  const { ticks, sseLive, tickRevision } = usePositionSymbolTicks(
    tickTargets,
    rows.length > 0 && !loading,
  );

  const displayRows = useMemo(() => {
    void tickRevision;
    return rows.map((row) => {
      const base = withBrokerLiveMark(row);
      const tick = ticks[positionTickKey(row.accountId, row.symbol)];
      if (!tick) return base;
      const liveMark = row.side === 'BUY' ? tick.bid : tick.ask;
      const tickOnly = { liveBid: tick.bid, liveAsk: tick.ask };
      if (
        !isPlausibleLiveMarkForPosition(
          {
            priceOpen: row.priceOpen,
            priceCurrent: row.priceCurrent,
            stopLoss: row.stopLoss,
            takeProfit: row.takeProfit,
          },
          liveMark,
        )
      ) {
        return { ...base, ...tickOnly };
      }
      const liveProfit = extrapolateMt5FloatingProfit(
        {
          priceOpen: row.priceOpen,
          profit: row.profit,
          priceCurrent: row.priceCurrent ?? base.priceCurrent,
        },
        liveMark,
      );
      return {
        ...base,
        profit: row.profit,
        liveMark,
        liveBid: tick.bid,
        liveAsk: tick.ask,
        ...(liveProfit !== undefined ? { profit: liveProfit } : {}),
      };
    });
  }, [rows, ticks, tickRevision]);

  const tickLive = wsTickLive || sseLive;

  const viewSummary = useMemo((): OpenPositionsSnapshot => {
    const floatSum = displayRows.reduce((s, r) => s + (r.profit ?? 0), 0);
    return {
      ...summary,
      totalPositions: displayRows.length,
      totalFloatingProfit: floatSum,
    };
  }, [summary, displayRows]);

  useEffect(() => {
    hadHydrateRef.current = false;
    setLoading(true);
    setError('');
    let closed = false;

    const hydrateTimeout = window.setTimeout(() => {
      if (!closed && !hadHydrateRef.current) {
        setLoading(false);
        setError('Position stream timed out. Check MT5 connection and refresh.');
      }
    }, 25_000);

    void connectPositionsRealtime({
      onActivity: () => {
        lastWsActivityRef.current = Date.now();
        setWsTickLive(true);
      },
      onConnectionChange: (connected) => {
        setPositionsWsLive(connected);
        if (!connected) {
          setWsTickLive(false);
          if (hadHydrateRef.current) setError('Position WebSocket disconnected.');
        }
      },
      onHydrate: (payload) => {
        const hydrateForAccountId =
          payload.accountId != null && String(payload.accountId).trim() !== ''
            ? String(payload.accountId)
            : null;
        applyHydrate(payload.positions ?? [], payload.summary, hydrateForAccountId);
      },
      onError: (payload) => {
        const message = typeof payload.message === 'string' ? payload.message : 'Position stream error.';
        setError(message);
        setLoading(false);
        setRefreshing(false);
      },
      onPositionsSnapshot: (payload) => {
        if (!Array.isArray(payload.positions)) return;
        const aid = payload.accountId != null ? String(payload.accountId).trim() : '';
        const merged = aid
          ? replacePositionRowsForAccount(brokerRowsRef.current, aid, payload.positions)
          : mergePositionRows([], payload.positions);
        commitRowsRef.current(merged);
      },
      onPositionOpened: (payload) => {
        commitRowsRef.current(upsertPositionRow(brokerRowsRef.current, payload));
      },
      onPositionUpdated: (payload) => {
        commitRowsRef.current(upsertPositionRow(brokerRowsRef.current, payload));
      },
      onPositionClosed: (payload) => {
        const aid = String(payload.accountId ?? '');
        const ticket = Number(payload.ticket ?? 0);
        if (!aid || !ticket) return;
        commitRowsRef.current(removePositionRow(brokerRowsRef.current, aid, ticket));
      },
      onPendingUpdated: () => {
        /* Structure updates arrive via pending-orders:snapshot / positions:snapshot (MRPC → API WS). */
      },
      onPositionsSync: () => {
        lastWsActivityRef.current = Date.now();
        setWsTickLive(true);
      },
      onPositionProfit: (payload) => {
        const record = payload as Record<string, unknown>;
        const aid = String(record.accountId ?? '');
        const ticket = Number(record.ticket ?? 0);
        const profit = parsePositionProfitPayload(record);
        const priceCurrent =
          record.priceCurrent !== undefined && record.priceCurrent !== null
            ? Number(record.priceCurrent)
            : Number.NaN;
        if (!aid || !ticket) return;
        const hasProfit = profit !== undefined;
        const hasPrice = Number.isFinite(priceCurrent) && priceCurrent > 0;
        if (!hasProfit && !hasPrice) return;
        if (!brokerRowsRef.current.some((row) => row.accountId === aid && row.ticket === ticket)) {
          const missKey = `${aid}:${ticket}`;
          if (!missingProfitSyncRef.current.has(missKey)) {
            missingProfitSyncRef.current.add(missKey);
            realtimeRef.current?.requestSync(aid);
            window.setTimeout(() => missingProfitSyncRef.current.delete(missKey), 8_000);
          }
        }
        commitRowsRef.current(
          patchPositionProfit(brokerRowsRef.current, aid, ticket, {
            ...(hasProfit ? { profit } : {}),
            ...(hasPrice ? { priceCurrent, liveMark: priceCurrent } : {}),
          }),
        );
      },
    })
      .then((conn) => {
        if (closed) {
          conn.close();
          return;
        }
        realtimeRef.current = conn;
        lastWsActivityRef.current = Date.now();
        void loadRestSnapshot();
        if (accountId) {
          conn.subscribeAccount(accountId);
          conn.requestSync(accountId);
          conn.requestHydrate(accountId);
        } else {
          conn.requestSync();
          conn.requestHydrate();
        }
      })
      .catch(() => {
        setLoading(false);
        setError('Could not connect to the position WebSocket.');
        setPositionsWsLive(false);
      });

    const profitIdleTimer = window.setInterval(() => {
      const fresh = lastWsActivityRef.current > 0 && Date.now() - lastWsActivityRef.current < POSITIONS_WS_STALE_MS;
      setWsTickLive(fresh && realtimeRef.current?.socket.connected === true);
    }, 1_000);

    return () => {
      closed = true;
      window.clearTimeout(hydrateTimeout);
      window.clearInterval(profitIdleTimer);
      realtimeRef.current?.close();
      realtimeRef.current = undefined;
      subscribedAccountsRef.current.clear();
    };
  }, [accountId, filterSet, applyHydrate, loadRestSnapshot]);

  useEffect(() => {
    const conn = realtimeRef.current;
    if (!conn || !positionsWsLive || !accountId) return;
    if (subscribedAccountsRef.current.has(accountId)) return;
    conn.subscribeAccount(accountId);
    subscribedAccountsRef.current.add(accountId);
  }, [accountId, positionsWsLive]);

  useEffect(() => {
    const onRefresh = (event: Event) => {
      const detail = (event as CustomEvent<PositionsRefreshDetail>).detail;
      syncPositionsConnection(realtimeRef.current, detail?.accountIds);
      void loadRestSnapshot();
    };
    window.addEventListener(POSITIONS_REFRESH_EVENT, onRefresh);
    return () => window.removeEventListener(POSITIONS_REFRESH_EVENT, onRefresh);
  }, [loadRestSnapshot]);

  const reload = useCallback(
    (background = false) => {
      const conn = realtimeRef.current;
      if (!conn) return;
      if (!background) setRefreshing(true);
      if (accountId) {
        conn.requestSync(accountId);
        conn.requestHydrate(accountId);
      } else {
        conn.requestSync();
        conn.requestHydrate();
        void loadRestSnapshot();
      }
      window.setTimeout(() => setRefreshing(false), 2_000);
    },
    [accountId, loadRestSnapshot],
  );

  return {
    rows: displayRows,
    summary: viewSummary,
    loading,
    refreshing,
    error,
    updatedAt,
    tickLive,
    positionsWsLive,
    usingRestFallback: false,
    hasTickEstimates: sseLive,
    ownerEmail: '',
    reload,
  };
}
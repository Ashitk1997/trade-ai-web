'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { connectPositionsRealtime } from '@/lib/positions-realtime';
import {
  mergePendingRowsForAccount,
  replacePendingRows,
  type PendingOrderRow,
} from '@/lib/positions-merge';
import {
  notifyPositionsRefresh,
  POSITIONS_REFRESH_EVENT,
  syncPositionsConnection,
  type PositionsRefreshDetail,
} from '@/lib/positions-refresh-bus';
import { LoaderCircle, RefreshCw, Trash2 } from 'lucide-react';
import { brokerAccountTitle } from '@/lib/broker-account-label';
import { shortAccountId } from '@/lib/account-id';
import { ConfirmActionDialog } from './confirm-action-dialog';
import { ModifyOrderDialog, type ModifyOrderTarget } from './modify-order-dialog';

type PendingRow = ModifyOrderTarget & {
  volume: number;
  orderType?: string;
};

type HistoryRow = {
  accountId: string;
  displayName?: string;
  brokerName: string;
  accountLogin: string;
  ticket: number;
  symbol: string;
  side: 'BUY' | 'SELL';
  volume: number;
  priceOpen: number;
  profit?: number;
  closedAt?: number;
  orderType?: string;
};

type AccountPnl = {
  accountId: string;
  brokerName: string;
  accountLogin: string;
  displayName?: string;
  tradeCount: number;
  realizedProfit: number;
};

function formatPrice(value: number) {
  if (value >= 100) return value.toFixed(2);
  if (value >= 1) return value.toFixed(3);
  return value.toFixed(5);
}

function formatClosedAt(sec?: number) {
  if (!sec) return '—';
  return new Date(sec * 1000).toLocaleString();
}

export function BrokerPendingHistory({
  accountIds,
  showTradeHistory = false,
}: {
  accountIds: string[];
  /** Closed trades table (broker accounts page keeps this off — use Trade history nav). */
  showTradeHistory?: boolean;
}) {
  const [pending, setPending] = useState<PendingRow[]>([]);
  const [history, setHistory] = useState<HistoryRow[]>([]);
  const [byAccount, setByAccount] = useState<AccountPnl[]>([]);
  const [currency, setCurrency] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionMsg, setActionMsg] = useState('');
  const [modifyTarget, setModifyTarget] = useState<ModifyOrderTarget | null>(null);
  const [deletingTicket, setDeletingTicket] = useState<number | null>(null);
  const [cancelingBulk, setCancelingBulk] = useState(false);
  const [pendingConfirm, setPendingConfirm] = useState<
    | { kind: 'one'; row: PendingRow }
    | { kind: 'account'; accountId: string; count: number; title: string }
    | { kind: 'all'; count: number }
    | null
  >(null);

  const filterSet = useMemo(() => (accountIds.length > 0 ? new Set(accountIds) : null), [accountIds]);

  const realtimeRef = useRef<Awaited<ReturnType<typeof connectPositionsRealtime>> | undefined>(undefined);
  const pendingRef = useRef<PendingRow[]>([]);

  const commitPending = useCallback((next: PendingRow[]) => {
    pendingRef.current = next;
    setPending(next);
    setLoading(false);
  }, []);

  const applyPendingList = useCallback(
    (list: unknown, hydrateForAccountId?: string | null) => {
      const incoming = Array.isArray(list) ? (list as PendingOrderRow[]) : [];
      const scope = hydrateForAccountId?.trim() || null;
      const base = pendingRef.current as PendingOrderRow[];
      const merged = scope
        ? mergePendingRowsForAccount(base, scope, incoming)
        : replacePendingRows(base, incoming);
      commitPending(merged as PendingRow[]);
    },
    [commitPending],
  );

  const loadPendingSnapshot = useCallback(async () => {
    try {
      const response = await fetch('/api/positions/snapshot', { cache: 'no-store' });
      if (!response.ok) return;
      const payload = (await response.json()) as { pendingOrders?: unknown[] };
      applyPendingList(payload.pendingOrders ?? [], null);
    } catch {
      /* WS primary */
    }
  }, [applyPendingList]);

  useEffect(() => {
    let closed = false;
    void connectPositionsRealtime({
      onHydrate: (payload) => {
        const hydrateForAccountId =
          payload.accountId != null && String(payload.accountId).trim() !== ''
            ? String(payload.accountId)
            : null;
        applyPendingList(payload.pendingOrders ?? [], hydrateForAccountId);
        setError('');
      },
      onPendingSnapshot: (payload) => {
        const aid = payload.accountId != null ? String(payload.accountId) : '';
        if (!Array.isArray(payload.orders)) return;
        if (aid) applyPendingList(payload.orders, aid);
        else applyPendingList(payload.orders, null);
      },
      onPendingUpdated: () => {
        /* pending-orders:snapshot follows from API after MRPC OnTrade */
      },
      onError: (payload) => {
        const message = typeof payload.message === 'string' ? payload.message : 'Pending stream error.';
        setError(message);
        setLoading(false);
      },
    })
      .then((conn) => {
        if (closed) {
          conn.close();
          return;
        }
        realtimeRef.current = conn;
        void loadPendingSnapshot();
        conn.requestSync();
        conn.requestHydrate();
      })
      .catch(() => {
        setError('Could not connect to the position WebSocket.');
        setLoading(false);
      });
    return () => {
      closed = true;
      realtimeRef.current?.close();
      realtimeRef.current = undefined;
    };
  }, [applyPendingList, loadPendingSnapshot]);

  useEffect(() => {
    const onRefresh = (event: Event) => {
      const detail = (event as CustomEvent<PositionsRefreshDetail>).detail;
      syncPositionsConnection(realtimeRef.current, detail?.accountIds);
      void loadPendingSnapshot();
    };
    window.addEventListener(POSITIONS_REFRESH_EVENT, onRefresh);
    return () => window.removeEventListener(POSITIONS_REFRESH_EVENT, onRefresh);
  }, [loadPendingSnapshot]);

  const load = useCallback(async () => {
    setError('');
    realtimeRef.current?.requestSync();
    realtimeRef.current?.requestHydrate();
    void loadPendingSnapshot();
    if (!showTradeHistory) {
      setHistory([]);
      setByAccount([]);
      setCurrency('');
      return;
    }
    try {
      const historyRes = await fetch('/api/brokers/accounts/trade-history?pageSize=80', { cache: 'no-store' });
      const historyPayload = (await historyRes.json()) as {
        trades?: HistoryRow[];
        summary?: { byAccount?: AccountPnl[]; currency?: string };
        message?: string;
      };
      if (!historyRes.ok) {
        setError(typeof historyPayload.message === 'string' ? historyPayload.message : 'Could not load trade history.');
        return;
      }
      setHistory(Array.isArray(historyPayload.trades) ? historyPayload.trades : []);
      setByAccount(historyPayload.summary?.byAccount ?? []);
      setCurrency(historyPayload.summary?.currency ?? '');
    } catch {
      setError('Broker ledger sync failed.');
    }
  }, [showTradeHistory, loadPendingSnapshot]);

  useEffect(() => {
    void load();
  }, [load]);

  const visiblePending = useMemo(() => {
    if (!filterSet) return pending;
    return pending.filter((r) => filterSet.has(r.accountId));
  }, [pending, filterSet]);

  const pendingByAccount = useMemo(() => {
    const map = new Map<string, PendingRow[]>();
    for (const row of visiblePending) {
      const list = map.get(row.accountId) ?? [];
      list.push(row);
      map.set(row.accountId, list);
    }
    return [...map.entries()].sort((a, b) =>
      brokerAccountTitle(a[1][0]!).localeCompare(brokerAccountTitle(b[1][0]!)),
    );
  }, [visiblePending]);

  async function cancelPendingBulk(accountIds?: string[]) {
    setCancelingBulk(true);
    setActionMsg('');
    try {
      const response = await fetch('/api/brokers/accounts/cancel-pending/bulk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(accountIds?.length ? { accountIds } : {}),
      });
      const payload = (await response.json()) as { message?: string; canceled?: number; requested?: number };
      if (!response.ok) {
        setActionMsg(typeof payload.message === 'string' ? payload.message : 'Could not delete pending orders.');
        return;
      }
      setActionMsg(`Deleted ${payload.canceled ?? 0}/${payload.requested ?? 0} pending order(s).`);
      notifyPositionsRefresh(accountIds);
      await load();
    } catch {
      setActionMsg('Bulk delete failed.');
    } finally {
      setCancelingBulk(false);
    }
  }

  async function deletePending(row: PendingRow) {
    setDeletingTicket(row.ticket);
    setActionMsg('');
    try {
      const response = await fetch(
        `/api/brokers/accounts/${encodeURIComponent(row.accountId)}/close-position`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ticket: row.ticket, volume: 0 }),
        },
      );
      const payload = (await response.json()) as { message?: string };
      if (!response.ok) {
        setActionMsg(typeof payload.message === 'string' ? payload.message : 'Could not delete order.');
        return;
      }
      setActionMsg(`Deleted pending #${row.ticket} (${row.symbol}).`);
      notifyPositionsRefresh([row.accountId]);
      await load();
    } catch {
      setActionMsg('Delete request failed.');
    } finally {
      setDeletingTicket(null);
    }
  }

  const visibleHistory = useMemo(() => {
    if (!filterSet) return history;
    return history.filter((r) => filterSet.has(r.accountId));
  }, [history, filterSet]);

  const visiblePnl = useMemo(() => {
    if (!filterSet) return byAccount;
    return byAccount.filter((r) => filterSet.has(r.accountId));
  }, [byAccount, filterSet]);

  return (
    <>
      <section className="section-panel manual-trade-panel manual-trade-positions-panel">
        <div className="panel-heading broker-form-heading">
          <div>
            <span className="eyebrow">PENDING ORDERS</span>
            <h2>Limit &amp; stop queue</h2>
          </div>
          <button type="button" className="refresh-button" onClick={() => void load()} disabled={loading} title="Refresh">
            <RefreshCw size={14} />
          </button>
        </div>
        {actionMsg ? <p className="trade-success" role="status">{actionMsg}</p> : null}
        {error ? <p className="broker-alert" role="alert">{error}</p> : null}
        {loading && visiblePending.length === 0 ? (
          <p className="manual-trade-target-hint">
            <LoaderCircle size={14} className="spin" /> Syncing pending…
          </p>
        ) : null}
        {visiblePending.length === 0 && !loading ? (
          <p className="manual-trade-target-hint">No pending orders on targeted accounts.</p>
        ) : (
          <>
            <div className="open-positions-actions" style={{ display: 'flex', gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
              <button
                type="button"
                className="tv-chart-btn tv-chart-btn-danger"
                disabled={cancelingBulk || deletingTicket !== null}
                onClick={() => setPendingConfirm({ kind: 'all', count: visiblePending.length })}
              >
                {cancelingBulk ? <LoaderCircle size={12} className="spin" /> : null}
                Delete all pending ({visiblePending.length})
              </button>
            </div>
            {pendingByAccount.map(([accountId, rows]) => (
              <div key={accountId} className="open-positions-group" style={{ marginBottom: 16 }}>
                <div className="open-positions-group-head" style={{ marginBottom: 8 }}>
                  <h3 className="open-positions-group-title">
                    {brokerAccountTitle(rows[0]!)} · {rows.length} pending
                  </h3>
                  <button
                    type="button"
                    className="tv-chart-btn tv-chart-btn-danger"
                    disabled={cancelingBulk || deletingTicket !== null}
                    onClick={() =>
                      setPendingConfirm({
                        kind: 'account',
                        accountId,
                        count: rows.length,
                        title: brokerAccountTitle(rows[0]!),
                      })
                    }
                  >
                    Delete all on account
                  </button>
                </div>
                <ul className="manual-trade-position-list">
                  {rows.map((row) => (
                    <li key={`${row.accountId}:${row.ticket}`} className="manual-trade-position-row">
                      <div>
                        <strong>
                          {row.symbol}{' '}
                          <span className={row.side === 'BUY' ? 'manual-trade-result-ok' : 'manual-trade-result-fail'}>
                            {row.side}
                          </span>
                        </strong>
                        <span className="manual-trade-target-hint">
                          #{row.ticket} · {row.volume} lots @ {formatPrice(row.priceOpen)}
                          {row.orderType ? ` · ${row.orderType}` : ''}
                        </span>
                        <span className="manual-trade-position-meta">
                          SL {row.stopLoss ? formatPrice(row.stopLoss) : '—'} · TP {row.takeProfit ? formatPrice(row.takeProfit) : '—'}
                        </span>
                      </div>
                      <div className="open-positions-actions" style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          className="refresh-button"
                          disabled={deletingTicket !== null || cancelingBulk}
                          onClick={() => setModifyTarget({ ...row, pending: true })}
                        >
                          Modify
                        </button>
                        <button
                          type="button"
                          className="open-positions-exit-btn"
                          disabled={deletingTicket !== null || cancelingBulk}
                          aria-busy={deletingTicket === row.ticket}
                          onClick={() => setPendingConfirm({ kind: 'one', row })}
                        >
                          {deletingTicket === row.ticket ? (
                            <LoaderCircle size={12} className="spin" />
                          ) : (
                            'Delete'
                          )}
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </>
        )}
      </section>

      {showTradeHistory ? (
        <section className="section-panel manual-trade-panel manual-trade-positions-panel">
          <div className="panel-heading broker-form-heading">
            <div>
              <span className="eyebrow">TRADE HISTORY · P&amp;L</span>
              <h2>Closed trades by account</h2>
            </div>
            <button type="button" className="refresh-button" onClick={() => void load()} disabled={loading} title="Refresh">
              <RefreshCw size={14} />
            </button>
          </div>
          {visiblePnl.length > 0 ? (
            <ul className="manual-trade-results" style={{ marginBottom: 12 }}>
              {visiblePnl.map((row) => (
                <li key={row.accountId} className={row.realizedProfit >= 0 ? 'manual-trade-result-ok' : 'manual-trade-result-fail'}>
                  <strong>
                    {row.displayName ? `${row.displayName} · ` : ''}
                    {row.brokerName} {row.accountLogin}
                  </strong>
                  <span>
                    {row.tradeCount} trade{row.tradeCount === 1 ? '' : 's'} · realized {row.realizedProfit >= 0 ? '+' : ''}
                    {row.realizedProfit.toFixed(2)}
                    {currency ? ` ${currency}` : ''} · ID {shortAccountId(row.accountId)}
                  </span>
                </li>
              ))}
            </ul>
          ) : null}
          {visibleHistory.length === 0 && !loading ? (
            <p className="manual-trade-target-hint">No recent closed trades from broker history.</p>
          ) : (
            <div className="open-positions-wrap">
              <table className="open-positions-table">
                <thead>
                  <tr>
                    <th>Account</th>
                    <th>Closed</th>
                    <th>Symbol</th>
                    <th>Side</th>
                    <th>Vol</th>
                    <th>Entry</th>
                    <th>P/L</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleHistory.map((row) => (
                    <tr key={`${row.accountId}-${row.ticket}-${row.closedAt ?? 0}`}>
                      <td>{brokerAccountTitle(row)}</td>
                      <td>{formatClosedAt(row.closedAt)}</td>
                      <td>
                        <strong>{row.symbol}</strong>
                      </td>
                      <td className={row.side === 'BUY' ? 'pos' : 'neg'}>{row.side}</td>
                      <td>{row.volume}</td>
                      <td>{formatPrice(row.priceOpen)}</td>
                      <td className={(row.profit ?? 0) >= 0 ? 'pos' : 'neg'}>
                        {row.profit !== undefined ? row.profit.toFixed(2) : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      ) : null}

      <ModifyOrderDialog
        target={modifyTarget}
        onClose={() => setModifyTarget(null)}
        onSaved={(msg) => {
          setActionMsg(msg);
          void load();
        }}
      />

      <ConfirmActionDialog
        open={pendingConfirm?.kind === 'one'}
        busy={deletingTicket !== null}
        eyebrow="CANCEL PENDING"
        title={
          pendingConfirm?.kind === 'one'
            ? `Cancel #${pendingConfirm.row.ticket} ${pendingConfirm.row.symbol}?`
            : ''
        }
        subtitle={
          pendingConfirm?.kind === 'one'
            ? `${pendingConfirm.row.side} · ${pendingConfirm.row.volume} lots · ${brokerAccountTitle(pendingConfirm.row)}`
            : undefined
        }
        confirmLabel="Delete order"
        cancelLabel="Keep order"
        confirmIcon={<Trash2 size={16} />}
        onCancel={() => {
          if (deletingTicket === null) setPendingConfirm(null);
        }}
        onConfirm={async () => {
          if (pendingConfirm?.kind !== 'one') return;
          await deletePending(pendingConfirm.row);
          setPendingConfirm(null);
        }}
      />

      <ConfirmActionDialog
        open={pendingConfirm?.kind === 'account'}
        busy={cancelingBulk}
        eyebrow="CANCEL PENDING"
        title={
          pendingConfirm?.kind === 'account'
            ? `Delete all ${pendingConfirm.count} pending on this account?`
            : ''
        }
        subtitle={pendingConfirm?.kind === 'account' ? pendingConfirm.title : undefined}
        confirmLabel="Delete all on account"
        cancelLabel="Keep orders"
        confirmIcon={<Trash2 size={16} />}
        onCancel={() => {
          if (!cancelingBulk) setPendingConfirm(null);
        }}
        onConfirm={async () => {
          if (pendingConfirm?.kind !== 'account') return;
          await cancelPendingBulk([pendingConfirm.accountId]);
          setPendingConfirm(null);
        }}
      />

      <ConfirmActionDialog
        open={pendingConfirm?.kind === 'all'}
        busy={cancelingBulk}
        eyebrow="CANCEL PENDING"
        title={
          pendingConfirm?.kind === 'all'
            ? `Delete all ${pendingConfirm.count} pending orders?`
            : ''
        }
        subtitle="Cancels every limit and stop order on the targeted accounts."
        confirmLabel="Delete all pending"
        cancelLabel="Keep orders"
        confirmIcon={<Trash2 size={16} />}
        onCancel={() => {
          if (!cancelingBulk) setPendingConfirm(null);
        }}
        onConfirm={async () => {
          if (pendingConfirm?.kind !== 'all') return;
          await cancelPendingBulk(filterSet ? [...filterSet] : undefined);
          setPendingConfirm(null);
        }}
      />
    </>
  );
}
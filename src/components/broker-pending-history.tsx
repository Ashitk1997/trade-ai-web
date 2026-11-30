'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { LoaderCircle, RefreshCw } from 'lucide-react';
import { brokerAccountTitle } from '@/lib/broker-account-label';
import { shortAccountId } from '@/lib/account-id';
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

  const filterSet = useMemo(() => (accountIds.length > 0 ? new Set(accountIds) : null), [accountIds]);

  const load = useCallback(async () => {
    setError('');
    try {
      const pendingRes = await fetch('/api/brokers/accounts/pending-orders', { cache: 'no-store' });
      const pendingPayload = (await pendingRes.json()) as { orders?: PendingRow[]; message?: string };
      if (!pendingRes.ok) {
        setError(typeof pendingPayload.message === 'string' ? pendingPayload.message : 'Could not load pending orders.');
        return;
      }
      setPending(Array.isArray(pendingPayload.orders) ? pendingPayload.orders : []);

      if (!showTradeHistory) {
        setHistory([]);
        setByAccount([]);
        setCurrency('');
        return;
      }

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
    } finally {
      setLoading(false);
    }
  }, [showTradeHistory]);

  useEffect(() => {
    void load();
    const t = window.setInterval(() => void load(), 15_000);
    return () => window.clearInterval(t);
  }, [load]);

  const visiblePending = useMemo(() => {
    if (!filterSet) return pending;
    return pending.filter((r) => filterSet.has(r.accountId));
  }, [pending, filterSet]);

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
          <ul className="manual-trade-position-list">
            {visiblePending.map((row) => (
              <li key={`${row.accountId}:${row.ticket}`} className="manual-trade-position-row">
                <div>
                  <strong>
                    {brokerAccountTitle(row)} · {row.symbol}{' '}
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
                <button
                  type="button"
                  className="refresh-button"
                  onClick={() => setModifyTarget({ ...row, pending: true })}
                >
                  Modify
                </button>
              </li>
            ))}
          </ul>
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
    </>
  );
}
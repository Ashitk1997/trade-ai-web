'use client';

import { useCallback, useEffect, useState } from 'react';
import { LoaderCircle, RefreshCw } from 'lucide-react';
import { brokerAccountTitle } from '@/lib/broker-account-label';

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

export function BrokerTradeHistoryPanel({
  pageSize = 60,
  /** Auto-trade sidebar: capped height + vertical scroll */
  variant = 'default',
}: {
  pageSize?: number;
  variant?: 'default' | 'sidebar';
}) {
  const [history, setHistory] = useState<HistoryRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setError('');
    try {
      const response = await fetch(`/api/brokers/accounts/trade-history?pageSize=${pageSize}`, { cache: 'no-store' });
      const payload = (await response.json()) as { trades?: HistoryRow[]; message?: string };
      if (!response.ok) {
        setError(typeof payload.message === 'string' ? payload.message : 'Could not load trade history.');
        return;
      }
      setHistory(Array.isArray(payload.trades) ? payload.trades : []);
    } catch {
      setError('Broker history sync failed.');
    } finally {
      setLoading(false);
    }
  }, [pageSize]);

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => void load(), 20_000);
    return () => window.clearInterval(timer);
  }, [load]);

  return (
    <section
      className={`section-panel broker-trade-history-panel${variant === 'sidebar' ? ' auto-trade-broker-history-panel' : ''}`}
    >
      <div className="panel-heading broker-form-heading">
        <div>
          <span className="eyebrow">MT5 HISTORY</span>
          <h2>Closed broker trades</h2>
        </div>
        <button type="button" className="refresh-button" onClick={() => void load()} disabled={loading} title="Refresh">
          <RefreshCw size={14} />
        </button>
      </div>
      {error ? <p className="broker-alert" role="alert">{error}</p> : null}
      {loading && history.length === 0 ? (
        <p className="manual-trade-target-hint">
          <LoaderCircle size={14} className="spin" /> Loading history…
        </p>
      ) : null}
      {history.length === 0 && !loading ? (
        <p className="manual-trade-target-hint">No recent closed trades from connected terminals.</p>
      ) : (
        <div
          className={`open-positions-table-wrap${variant === 'sidebar' ? ' auto-trade-broker-history-scroll' : ''}`}
        >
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
              {history.map((row) => (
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
  );
}
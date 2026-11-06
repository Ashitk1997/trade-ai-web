'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { CandlestickChart, LoaderCircle, RefreshCw } from 'lucide-react';

export type OpenPositionRow = {
  accountId: string;
  brokerName: string;
  accountLogin: string;
  ticket: number;
  symbol: string;
  side: 'BUY' | 'SELL';
  volume: number;
  priceOpen: number;
  stopLoss?: number;
  takeProfit?: number;
  profit?: number;
};

type OpenPositionsResponse = {
  positions: OpenPositionRow[];
  summary: {
    totalPositions: number;
    totalFloatingProfit: number;
    totalBalance?: number;
    totalEquity?: number;
    connectedAccounts?: number;
    currency?: string;
  };
};

export type OpenPositionsSnapshot = OpenPositionsResponse['summary'];

function formatPrice(value: number) {
  if (value >= 100) return value.toFixed(2);
  if (value >= 1) return value.toFixed(3);
  return value.toFixed(5);
}

export function OpenPositionsPanel({
  accountId,
  pollMs = 15_000,
  compact = false,
  title = 'Open positions',
  onSummary,
}: {
  accountId?: string;
  pollMs?: number;
  compact?: boolean;
  title?: string;
  onSummary?: (summary: OpenPositionsSnapshot, rows: OpenPositionRow[]) => void;
}) {
  const [rows, setRows] = useState<OpenPositionRow[]>([]);
  const [summary, setSummary] = useState({ totalPositions: 0, totalFloatingProfit: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const rowsRef = useRef(rows);
  rowsRef.current = rows;
  const onSummaryRef = useRef(onSummary);
  onSummaryRef.current = onSummary;

  const load = useCallback(async (background = false) => {
    if (!background && rowsRef.current.length === 0) setLoading(true);
    try {
      const path = accountId
        ? `/api/brokers/accounts/${encodeURIComponent(accountId)}/positions`
        : '/api/brokers/accounts/open-positions';
      const response = await fetch(path, { cache: 'no-store' });
      const payload = (await response.json()) as OpenPositionsResponse & { message?: string };
      if (!response.ok) {
        setError(typeof payload.message === 'string' ? payload.message : 'Could not load positions.');
        onSummaryRef.current?.({ totalPositions: 0, totalFloatingProfit: 0 }, []);
        return;
      }
      const nextRows = Array.isArray(payload.positions) ? payload.positions : [];
      const nextSummary = payload.summary ?? { totalPositions: 0, totalFloatingProfit: 0 };
      setRows(nextRows);
      setSummary(nextSummary);
      onSummaryRef.current?.(nextSummary, nextRows);
      setError('');
      setUpdatedAt(new Date());
    } catch {
      setError('Position sync failed.');
      onSummaryRef.current?.({ totalPositions: 0, totalFloatingProfit: 0 }, []);
    } finally {
      setLoading(false);
    }
  }, [accountId]);

  useEffect(() => {
    void load(false);
    if (pollMs <= 0) return;
    const timer = window.setInterval(() => { void load(true); }, pollMs);
    return () => window.clearInterval(timer);
  }, [load, pollMs]);

  if (loading && rows.length === 0 && !error) {
    return (
      <div className="open-positions-loading">
        <LoaderCircle size={16} className="spin" /> Syncing MT5 positions…
      </div>
    );
  }

  if (error && rows.length === 0) {
    return <p className="broker-alert" role="status">{error}</p>;
  }

  if (rows.length === 0) {
    return (
      <div className="empty-positions">
        <span className="positions-icon"><CandlestickChart size={18} /></span>
        <div>
          <strong>No open positions</strong>
          <p>Manual or auto trades on connected MT5 accounts appear here in real time.</p>
        </div>
        <span className="position-count">0 POSITIONS</span>
      </div>
    );
  }

  return (
    <div className={`open-positions-wrap${compact ? ' compact' : ''}`}>
      <div className="open-positions-meta">
        <span className="position-count">{summary.totalPositions} POSITION{summary.totalPositions === 1 ? '' : 'S'}</span>
        <span className={`open-positions-pnl ${summary.totalFloatingProfit >= 0 ? 'pos' : 'neg'}`}>
          Floating P/L {summary.totalFloatingProfit >= 0 ? '+' : ''}{summary.totalFloatingProfit.toFixed(2)}
        </span>
        <button type="button" className="tv-chart-btn" onClick={() => void load(true)} title="Refresh positions">
          <RefreshCw size={12} /> Refresh
        </button>
        {updatedAt && <span className="open-positions-time">Updated {updatedAt.toLocaleTimeString()}</span>}
      </div>
      <div className="open-positions-table-wrap">
        <table className="open-positions-table">
          <thead>
            <tr>
              <th>Account</th>
              <th>Ticket</th>
              <th>Symbol</th>
              <th>Side</th>
              <th>Vol</th>
              <th>Entry</th>
              <th>SL</th>
              <th>TP</th>
              <th>P/L</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={`${row.accountId}-${row.ticket}`}>
                <td>{compact ? row.accountLogin : `${row.brokerName} · ${row.accountLogin}`}</td>
                <td>{row.ticket}</td>
                <td><strong>{row.symbol}</strong></td>
                <td className={row.side === 'BUY' ? 'pos' : 'neg'}>{row.side}</td>
                <td>{row.volume}</td>
                <td>{formatPrice(row.priceOpen)}</td>
                <td>{row.stopLoss ? formatPrice(row.stopLoss) : '—'}</td>
                <td>{row.takeProfit ? formatPrice(row.takeProfit) : '—'}</td>
                <td className={(row.profit ?? 0) >= 0 ? 'pos' : 'neg'}>
                  {row.profit !== undefined ? row.profit.toFixed(2) : '—'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!compact && (
        <p className="open-positions-hint">
          Includes <strong>manual MT5 trades</strong> and auto-trade — not only app-placed orders.
        </p>
      )}
    </div>
  );
}

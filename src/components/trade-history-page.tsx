'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CalendarRange, LoaderCircle, RefreshCw } from 'lucide-react';
import { brokerAccountLabel, brokerAccountTitle } from '@/lib/broker-account-label';
import { istDateKey, istDateKeyDaysAgo } from '@/lib/ist-date';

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
  priceClose?: number;
  profit?: number;
  closedAt?: number;
  strategyId?: string;
  exitReason?: string;
  source: 'journal' | 'broker';
};

type BrokerAccount = {
  id: string;
  displayName?: string;
  brokerName: string;
  accountLogin: string;
};

function formatPrice(value: number) {
  if (value >= 100) return value.toFixed(2);
  if (value >= 1) return value.toFixed(3);
  return value.toFixed(5);
}

function formatClosedAt(sec?: number) {
  if (!sec) return '—';
  const d = new Date(sec * 1000);
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

function formatClosedTime(sec?: number) {
  if (!sec) return '—';
  return new Date(sec * 1000).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
}

function strategyLabel(id?: string) {
  if (!id) return '—';
  return id.replaceAll('_', ' ');
}

function PnlChip({ value, size = 'lg' }: { value: number; size?: 'lg' | 'md' }) {
  const tone = value >= 0 ? 'pos' : 'neg';
  const amount = `${value >= 0 ? '+' : ''}${value.toFixed(2)}`;
  return (
    <span className={`open-positions-pnl-chip open-positions-pnl-chip-${size} ${tone}`}>
      <span className="open-positions-pnl-chip-label">Realized P/L</span>
      <strong>{amount}</strong>
    </span>
  );
}

export function TradeHistoryPage() {
  const [fromDate, setFromDate] = useState(() => istDateKeyDaysAgo(6));
  const [toDate, setToDate] = useState(() => istDateKey());
  const [accountId, setAccountId] = useState('');
  const [presetDays, setPresetDays] = useState<0 | 1 | 7 | 30>(7);
  const [rows, setRows] = useState<HistoryRow[]>([]);
  const [accounts, setAccounts] = useState<BrokerAccount[]>([]);
  const [totalProfit, setTotalProfit] = useState(0);
  const [currency, setCurrency] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [accountError, setAccountError] = useState('');
  const [warnings, setWarnings] = useState<string[]>([]);
  const requestId = useRef(0);

  useEffect(() => {
    void fetch('/api/brokers/accounts?refresh=false', { cache: 'no-store' })
      .then(async (r) => {
        const payload: unknown = await r.json();
        if (!r.ok || !Array.isArray(payload)) throw new Error('Could not load accounts for the filter.');
        return payload as BrokerAccount[];
      })
      .then((payload) => {
        setAccounts(payload);
      })
      .catch(() => setAccountError('Could not load accounts for the filter. Refresh the page to retry.'));
  }, []);

  const load = useCallback(async () => {
    const currentRequest = ++requestId.current;
    setLoading(true);
    setError('');
    setWarnings([]);
    setRows([]);
    setTotalProfit(0);
    setCurrency('');
    try {
      if (!fromDate || !toDate || fromDate > toDate) {
        setError('Select a valid date range.');
        return;
      }
      const params = new URLSearchParams({
        from: fromDate,
        to: toDate,
        pageSize: '200',
      });
      if (accountId) params.set('accountId', accountId);
      const response = await fetch(`/api/brokers/accounts/trade-history?${params.toString()}`, { cache: 'no-store' });
      const payload = (await response.json()) as {
        trades?: HistoryRow[];
        summary?: { totalProfit?: number; currency?: string; totalTrades?: number };
        warnings?: string[];
        message?: string;
      };
      if (currentRequest !== requestId.current) return;
      if (!response.ok) {
        setError(typeof payload.message === 'string' ? payload.message : 'Could not load trade history.');
        return;
      }
      setRows(Array.isArray(payload.trades) ? payload.trades : []);
      setTotalProfit(payload.summary?.totalProfit ?? 0);
      setCurrency(payload.summary?.currency ?? '');
      setWarnings(Array.isArray(payload.warnings) ? payload.warnings : []);
    } catch {
      if (currentRequest === requestId.current) setError('Trade history sync failed.');
    } finally {
      if (currentRequest === requestId.current) setLoading(false);
    }
  }, [accountId, fromDate, toDate]);

  useEffect(() => {
    void load();
    return () => { requestId.current += 1; };
  }, [load]);

  const presetApply = (days: 1 | 7 | 30) => {
    setPresetDays(days);
    setFromDate(istDateKeyDaysAgo(days - 1));
    setToDate(istDateKey());
  };

  const accountOptions = useMemo(
    () => accounts.filter((a) => a.id),
    [accounts],
  );
  const selectedAccount = accountOptions.find((account) => account.id === accountId);

  const wins = useMemo(() => rows.filter((r) => (r.profit ?? 0) > 0).length, [rows]);
  const losses = useMemo(() => rows.filter((r) => (r.profit ?? 0) <= 0).length, [rows]);

  return (
    <div className="trade-history-layout">
      <section className="section-panel trade-history-hero">
        <div className="trade-history-hero-top">
          <div>
            <span className="eyebrow">TRADE HISTORY</span>
            <h2 className="trade-history-hero-title">
              Closed trades · {accountId ? (selectedAccount ? brokerAccountLabel(selectedAccount) : 'selected account') : 'all accounts'}
            </h2>
            <p className="trade-history-hero-sub">
              Journal + MT5 deals · IST dates · {fromDate} → {toDate}
            </p>
          </div>
          <div className="trade-history-hero-stats">
            <div className="trade-history-stat">
              <span>Trades</span>
              <strong>{rows.length}</strong>
            </div>
            <div className="trade-history-stat">
              <span>Wins</span>
              <strong className="pos">{wins}</strong>
            </div>
            <div className="trade-history-stat">
              <span>Losses</span>
              <strong className="neg">{losses}</strong>
            </div>
            {currency ? (
              <div className="trade-history-stat">
                <span>Currency</span>
                <strong>{currency}</strong>
              </div>
            ) : null}
            <PnlChip value={totalProfit} />
          </div>
        </div>
      </section>

      <section className="section-panel trade-history-filters">
        <div className="trade-history-filter-head">
          <CalendarRange size={16} />
          <span className="eyebrow">Filters (IST)</span>
        </div>
        <div className="trade-history-filter-row">
          <label className="trade-history-filter-field">
            From
            <input type="date" value={fromDate} onChange={(e) => { setFromDate(e.target.value); setPresetDays(0); }} />
          </label>
          <label className="trade-history-filter-field">
            To
            <input type="date" value={toDate} onChange={(e) => { setToDate(e.target.value); setPresetDays(0); }} />
          </label>
          <label className="trade-history-filter-field trade-history-filter-account">
            Account
            <select className="trade-history-select" value={accountId} onChange={(e) => setAccountId(e.target.value)}>
              <option value="">All accounts</option>
              {accountOptions.map((acc) => (
                <option key={acc.id} value={acc.id}>
                  {brokerAccountLabel(acc)}
                </option>
              ))}
            </select>
          </label>
          <div className="trade-history-filter-actions">
            <div className="trade-history-preset-group" role="group" aria-label="Date presets">
              {([1, 7, 30] as const).map((d) => (
                <button
                  key={d}
                  type="button"
                  className={`trade-history-preset${presetDays === d ? ' active' : ''}`}
                  onClick={() => presetApply(d)}
                >
                  {d === 1 ? 'Today' : `${d} days`}
                </button>
              ))}
            </div>
            <button
              type="button"
              className={`tv-chart-btn trade-history-refresh${loading ? ' is-refreshing' : ''}`}
              disabled={loading}
              onClick={() => void load()}
            >
              {loading ? <LoaderCircle size={12} className="spin" /> : <RefreshCw size={12} />}
              Refresh
            </button>
          </div>
        </div>
      </section>

      <section className="section-panel trade-history-table-panel">
        {accountError ? <p className="broker-alert trade-history-alert" role="alert">{accountError}</p> : null}
        {error ? <p className="broker-alert trade-history-alert" role="alert">{error}</p> : null}
        {warnings.map((warning) => <p key={warning} className="broker-alert trade-history-alert" role="alert">{warning}</p>)}
        {loading && rows.length === 0 ? (
          <div className="open-positions-loading trade-history-loading">
            <LoaderCircle size={16} className="spin" /> Syncing trade history…
          </div>
        ) : null}
        {!loading && !error && rows.length === 0 && warnings.length === 0 ? (
          <p className="trade-history-empty">No closed trades in this date range.</p>
        ) : null}
        {rows.length > 0 ? (
          <div className="trade-history-table-scroll">
            <table className="trade-history-table">
              <thead>
                <tr>
                  <th>Closed</th>
                  <th>Account</th>
                  <th>Strategy</th>
                  <th>Ticket</th>
                  <th>Symbol</th>
                  <th>Side</th>
                  <th>Vol</th>
                  <th>Entry</th>
                  <th>Exit</th>
                  <th>Reason</th>
                  <th>P/L</th>
                  <th>Src</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const profit = row.profit ?? 0;
                  return (
                    <tr key={`${row.accountId}-${row.ticket}-${row.closedAt ?? 0}`}>
                      <td className="trade-history-when">
                        <span className="trade-history-date">{formatClosedAt(row.closedAt)}</span>
                        <span className="trade-history-time">{formatClosedTime(row.closedAt)}</span>
                      </td>
                      <td className="trade-history-account">{brokerAccountTitle(row)}</td>
                      <td>
                        <span className="trade-history-strategy">{strategyLabel(row.strategyId)}</span>
                      </td>
                      <td className="trade-history-mono">{row.ticket}</td>
                      <td className="trade-history-symbol">{row.symbol}</td>
                      <td>
                        <span className={`trade-history-side ${row.side === 'BUY' ? 'buy' : 'sell'}`}>{row.side}</span>
                      </td>
                      <td className="trade-history-mono">{row.volume}</td>
                      <td className="trade-history-mono">{formatPrice(row.priceOpen)}</td>
                      <td className="trade-history-mono">
                        {row.priceClose !== undefined ? formatPrice(row.priceClose) : '—'}
                      </td>
                      <td>
                        {row.exitReason ? (
                          <span className={`trade-history-reason reason-${row.exitReason.toLowerCase()}`}>
                            {row.exitReason}
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td>
                        {row.profit !== undefined ? (
                          <span className={`trade-history-pl ${profit >= 0 ? 'pos' : 'neg'}`}>
                            {profit >= 0 ? '+' : ''}
                            {profit.toFixed(2)}
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td>
                        <span className={`trade-history-src ${row.source}`}>
                          {row.source === 'journal' ? 'App' : 'MT5'}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : null}
      </section>
    </div>
  );
}
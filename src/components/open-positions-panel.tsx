'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { CandlestickChart, LoaderCircle, LogOut, RefreshCw, SlidersHorizontal } from 'lucide-react';
import { BulkModifySlDialog } from './bulk-modify-sl-dialog';
import { ModifyOrderDialog, type ModifyOrderTarget } from './modify-order-dialog';
import { brokerAccountLabel, brokerAccountTitle } from '@/lib/broker-account-label';
import { parseCloseLotsInput, partialPercentOf } from '@/lib/close-volume';
import { POSITIONS_STRUCTURE_POLL_MS } from '@/lib/positions-poll';
import { useHybridOpenPositions } from '@/hooks/use-hybrid-open-positions';

export type OpenPositionRow = {
  accountId: string;
  displayName?: string;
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
    ownerId?: string;
    ownerEmail?: string;
  };
};

export type OpenPositionsSnapshot = OpenPositionsResponse['summary'];

export type PositionsGroupBy = 'flat' | 'account' | 'strategy';

type AutoTradeSessionRow = {
  accountId: string;
  strategyId: string;
  enabled?: boolean;
};

function formatPrice(value: number) {
  if (value >= 100) return value.toFixed(2);
  if (value >= 1) return value.toFixed(3);
  return value.toFixed(5);
}

function strategyLabel(id: string) {
  return id.replaceAll('_', ' ');
}

function PositionTable({
  rows,
  compact,
  showStrategy,
  strategyForAccount,
  allowManualClose,
  closingTicket,
  onRequestClose,
  onRequestModify,
}: {
  rows: OpenPositionRow[];
  compact: boolean;
  showStrategy: boolean;
  strategyForAccount: Record<string, string | undefined>;
  allowManualClose: boolean;
  closingTicket: number | null;
  onRequestClose: (row: OpenPositionRow) => void;
  onRequestModify: (row: OpenPositionRow) => void;
}) {
  return (
    <table className="open-positions-table">
      <thead>
        <tr>
          {showStrategy && <th>Strategy</th>}
          <th>Account</th>
          <th>Ticket</th>
          <th>Symbol</th>
          <th>Side</th>
          <th>Vol</th>
          <th>Entry</th>
          <th>SL</th>
          <th>TP</th>
          <th>P/L</th>
          {allowManualClose && <th aria-label="Actions"> </th>}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={`${row.accountId}-${row.ticket}`}>
            {showStrategy && (
              <td>{strategyForAccount[row.accountId] ? strategyLabel(strategyForAccount[row.accountId]!) : '—'}</td>
            )}
            <td>{compact ? row.accountLogin : brokerAccountLabel(row)}</td>
            <td>{row.ticket}</td>
            <td>
              <strong>{row.symbol}</strong>
            </td>
            <td className={row.side === 'BUY' ? 'pos' : 'neg'}>{row.side}</td>
            <td>{row.volume}</td>
            <td>{formatPrice(row.priceOpen)}</td>
            <td>{row.stopLoss ? formatPrice(row.stopLoss) : '—'}</td>
            <td>{row.takeProfit ? formatPrice(row.takeProfit) : '—'}</td>
            <td className={(row.profit ?? 0) >= 0 ? 'pos' : 'neg'}>
              {row.profit !== undefined ? row.profit.toFixed(2) : '—'}
            </td>
            {allowManualClose && (
              <td>
                <div className="open-positions-actions" style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="open-positions-exit-btn"
                  disabled={closingTicket !== null}
                  onClick={() => onRequestModify(row)}
                >
                  <SlidersHorizontal size={12} /> Modify
                </button>
                <button
                  type="button"
                  className="open-positions-exit-btn"
                  disabled={closingTicket !== null}
                  aria-busy={closingTicket === row.ticket}
                  onClick={() => onRequestClose(row)}
                >
                  {closingTicket === row.ticket ? (
                    <LoaderCircle size={12} className="spin" />
                  ) : (
                    <>
                      <LogOut size={12} /> Exit
                    </>
                  )}
                </button>
                </div>
              </td>
            )}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function OpenPositionsPanel({
  accountId,
  pollMs = POSITIONS_STRUCTURE_POLL_MS,
  compact = false,
  title = 'Open positions',
  groupBy = 'flat',
  allowManualClose = true,
  onSummary,
}: {
  accountId?: string;
  pollMs?: number;
  compact?: boolean;
  title?: string;
  groupBy?: PositionsGroupBy;
  allowManualClose?: boolean;
  onSummary?: (summary: OpenPositionsSnapshot, rows: OpenPositionRow[]) => void;
}) {
  const { rows, summary, loading, error, updatedAt, tickLive, reload } = useHybridOpenPositions({
    accountId,
    pollMs,
    onSummary,
  });
  const [actionMsg, setActionMsg] = useState('');
  const [strategyForAccount, setStrategyForAccount] = useState<Record<string, string>>({});
  const [closeTarget, setCloseTarget] = useState<OpenPositionRow | null>(null);
  const [closeLots, setCloseLots] = useState('');
  const [confirmCloseAll, setConfirmCloseAll] = useState(false);
  const [closingAll, setClosingAll] = useState(false);
  const [closingTicket, setClosingTicket] = useState<number | null>(null);
  const [modifyTarget, setModifyTarget] = useState<ModifyOrderTarget | null>(null);
  const [bulkModifyOpen, setBulkModifyOpen] = useState(false);

  const loadSessions = useCallback(async () => {
    try {
      const response = await fetch('/api/auto-trade', { cache: 'no-store' });
      const payload = (await response.json()) as AutoTradeSessionRow[] | { message?: string };
      if (!response.ok || !Array.isArray(payload)) return;
      const map: Record<string, string> = {};
      for (const row of payload) {
        if (row.accountId && row.strategyId) map[row.accountId] = row.strategyId;
      }
      setStrategyForAccount(map);
    } catch {
      /* optional */
    }
  }, []);

  const requestClose = useCallback((row: OpenPositionRow) => {
    setCloseTarget(row);
    setCloseLots(String(row.volume));
  }, []);

  const requestModify = useCallback((row: OpenPositionRow) => {
    setModifyTarget({
      accountId: row.accountId,
      displayName: row.displayName,
      brokerName: row.brokerName,
      accountLogin: row.accountLogin,
      ticket: row.ticket,
      symbol: row.symbol,
      side: row.side,
      priceOpen: row.priceOpen,
      stopLoss: row.stopLoss,
      takeProfit: row.takeProfit,
      pending: false,
    });
  }, []);

  const confirmClosePosition = useCallback(async () => {
    if (!closeTarget) return;
    const row = closeTarget;
    const volume = parseCloseLotsInput(closeLots, row.volume);
    if (volume === null) {
      setActionMsg('Enter valid lots (0.01 up to open size, or full).');
      return;
    }
    setClosingTicket(row.ticket);
    setActionMsg('');
    try {
      const response = await fetch(`/api/brokers/accounts/${encodeURIComponent(row.accountId)}/close-position`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ticket: row.ticket, volume }),
      });
      const payload = (await response.json()) as { message?: string };
      if (!response.ok) {
        setActionMsg(typeof payload.message === 'string' ? payload.message : 'Could not close position.');
        return;
      }
      setCloseTarget(null);
      setActionMsg(
        volume === 0 ? `Position #${row.ticket} fully closed at market.` : `Closed ${volume} lots on #${row.ticket}.`,
      );
      await reload(true);
    } catch {
      setActionMsg('Close request failed.');
    } finally {
      setClosingTicket(null);
    }
  }, [closeLots, closeTarget, reload]);

  const confirmCloseAllPositions = useCallback(async () => {
    if (rows.length === 0) return;
    setClosingAll(true);
    setActionMsg('');
    try {
      const body: Record<string, unknown> = {};
      if (accountId) body.accountIds = [accountId];
      const response = await fetch('/api/brokers/accounts/close-positions/bulk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const payload = (await response.json()) as { message?: string; outcomes?: { ok: boolean }[]; elapsedMs?: number };
      if (!response.ok) {
        setActionMsg(typeof payload.message === 'string' ? payload.message : 'Could not close all positions.');
        return;
      }
      const ok = payload.outcomes?.filter((o) => o.ok).length ?? 0;
      setConfirmCloseAll(false);
      setActionMsg(`Closed ${ok} position${ok === 1 ? '' : 's'} at market.`);
      await reload(true);
    } catch {
      setActionMsg('Bulk close request failed.');
    } finally {
      setClosingAll(false);
    }
  }, [accountId, reload, rows.length]);

  useEffect(() => {
    void loadSessions();
    const timer = window.setInterval(() => void loadSessions(), pollMs);
    return () => window.clearInterval(timer);
  }, [loadSessions, pollMs]);

  const groups = useMemo(() => {
    if (groupBy === 'flat') {
      return [{ id: 'all', title: '', rows }];
    }
    const map = new Map<string, { id: string; title: string; rows: OpenPositionRow[] }>();
    for (const row of rows) {
      let id: string;
      let title: string;
      if (groupBy === 'account') {
        id = row.accountId;
        title = brokerAccountLabel(row);
      } else {
        const sid = strategyForAccount[row.accountId];
        id = sid ?? '__manual__';
        title = sid ? strategyLabel(sid) : 'Manual / other';
      }
      const bucket = map.get(id) ?? { id, title, rows: [] };
      bucket.rows.push(row);
      map.set(id, bucket);
    }
    return [...map.values()].sort((a, b) => a.title.localeCompare(b.title));
  }, [groupBy, rows, strategyForAccount]);

  const showStrategyColumn = !compact && groupBy !== 'strategy' && Object.keys(strategyForAccount).length > 0;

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
        <span className="positions-icon">
          <CandlestickChart size={18} />
        </span>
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
      {!compact && title && (
        <header className="open-positions-title-row">
          <h2 className="open-positions-title">{title}</h2>
        </header>
      )}
      <div className="open-positions-meta">
        <span className="position-count">
          {summary.totalPositions} POSITION{summary.totalPositions === 1 ? '' : 'S'}
        </span>
        <span className={`open-positions-pnl ${summary.totalFloatingProfit >= 0 ? 'pos' : 'neg'}`}>
          Floating P/L {summary.totalFloatingProfit >= 0 ? '+' : ''}
          {summary.totalFloatingProfit.toFixed(2)}
        </span>
        {tickLive ? (
          <span className="open-positions-time" title="P/L updates from live ticks between MetaRPC syncs">
            Live P/L
          </span>
        ) : null}
        <button type="button" className="tv-chart-btn" onClick={() => void reload(true)} title="Refresh positions">
          <RefreshCw size={12} /> Refresh
        </button>
        {allowManualClose && rows.length > 0 ? (
          <>
            <button
              type="button"
              className="tv-chart-btn"
              disabled={closingAll || closingTicket !== null}
              onClick={() => setBulkModifyOpen(true)}
              title="Set the same SL/TP on every open position"
            >
              <SlidersHorizontal size={12} /> Set all SL
            </button>
            <button
              type="button"
              className="tv-chart-btn tv-chart-btn-danger"
              disabled={closingAll || closingTicket !== null}
              onClick={() => setConfirmCloseAll(true)}
              title="Close every open position at market"
            >
              <LogOut size={12} /> Close all
            </button>
          </>
        ) : null}
        {updatedAt && <span className="open-positions-time">Updated {updatedAt.toLocaleTimeString()}</span>}
        {actionMsg && (
          <span className="broker-alert inline-alert" role="status">
            {actionMsg}
          </span>
        )}
      </div>
      {groups.map((group) => (
        <div key={group.id} className="open-positions-group">
          {groupBy !== 'flat' && (
            <h3 className="open-positions-group-title">
              {group.title} · {group.rows.length} position{group.rows.length === 1 ? '' : 's'}
            </h3>
          )}
          <div className="open-positions-table-wrap">
            <PositionTable
              rows={group.rows}
              compact={compact}
              showStrategy={showStrategyColumn}
              strategyForAccount={strategyForAccount}
              allowManualClose={allowManualClose}
              closingTicket={closingTicket}
              onRequestClose={requestClose}
              onRequestModify={requestModify}
            />
          </div>
        </div>
      ))}
      {!compact && (
        <p className="open-positions-hint">
          Positions resync every few seconds; P/L between syncs is estimated from live ticks. Strategy column reflects the{' '}
          <strong>auto-trade session</strong> on each account. Use <strong>Modify</strong> per row or <strong>Set all SL</strong> for bulk changes.
        </p>
      )}
      {closeTarget && (
        <div
          className="confirm-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="close-position-title"
          onClick={() => {
            if (closingTicket === null) setCloseTarget(null);
          }}
        >
          <div className="confirm-dialog confirm-dialog-premium" onClick={(e) => e.stopPropagation()}>
            <div className="confirm-dialog-icon" aria-hidden="true">
              <LogOut size={22} strokeWidth={1.75} />
            </div>
            <header className="confirm-dialog-head">
              <span className="eyebrow">MANUAL EXIT</span>
              <h2 id="close-position-title">Close position at market?</h2>
              <p className="confirm-dialog-subtitle">Sends a market close to your connected MT5 terminal via MetaRPC.</p>
            </header>
            <article className="confirm-dialog-account-card">
              <div className="confirm-dialog-account-meta">
                <strong>
                  #{closeTarget.ticket} {closeTarget.symbol}{' '}
                  <span className={closeTarget.side === 'BUY' ? 'pos' : 'neg'}>{closeTarget.side}</span>
                </strong>
                <span>
                  {brokerAccountLabel(closeTarget)}
                </span>
                <small>
                  {closeTarget.volume} lots @ {formatPrice(closeTarget.priceOpen)}
                  {closeTarget.profit !== undefined
                    ? ` · floating ${closeTarget.profit >= 0 ? '+' : ''}${closeTarget.profit.toFixed(2)}`
                    : ''}
                </small>
              </div>
            </article>
            <label className="close-volume-field">
              Lots to close
              <input
                value={closeLots}
                onChange={(event) => setCloseLots(event.target.value)}
                inputMode="decimal"
                placeholder={`Max ${closeTarget.volume}`}
              />
              <span className="close-volume-chips">
                {([['25%', 0.25], ['50%', 0.5], ['100%', 1]] as const).map(([label, pct]) => (
                  <button
                    key={label}
                    type="button"
                    className="refresh-button"
                    onClick={() => setCloseLots(partialPercentOf(closeTarget.volume, pct))}
                  >
                    {label}
                  </button>
                ))}
                <button type="button" className="refresh-button" onClick={() => setCloseLots(String(closeTarget.volume))}>
                  Full
                </button>
              </span>
              <span className="manual-trade-target-hint">Open size {closeTarget.volume} lots · 0 / Full = entire position</span>
            </label>
            <div className="confirm-dialog-actions">
              <button
                type="button"
                className="confirm-btn-secondary"
                disabled={closingTicket !== null}
                onClick={() => setCloseTarget(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="confirm-btn-danger"
                disabled={closingTicket !== null || parseCloseLotsInput(closeLots, closeTarget.volume) === null}
                onClick={() => void confirmClosePosition()}
              >
                {closingTicket !== null ? <LoaderCircle size={16} className="spin" /> : <LogOut size={16} />}
                <span>{closingTicket !== null ? 'Closing…' : 'Close at market'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
      <ModifyOrderDialog
        target={modifyTarget}
        onClose={() => setModifyTarget(null)}
        onSaved={(msg) => {
          setActionMsg(msg);
          void reload(true);
        }}
      />
      <BulkModifySlDialog
        open={bulkModifyOpen}
        positionCount={rows.length}
        accountIds={accountId ? [accountId] : undefined}
        onClose={() => setBulkModifyOpen(false)}
        onDone={(msg) => {
          setActionMsg(msg);
          void reload(true);
        }}
      />
      {confirmCloseAll && (
        <div
          className="confirm-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="close-all-title"
          onClick={() => {
            if (!closingAll) setConfirmCloseAll(false);
          }}
        >
          <div className="confirm-dialog confirm-dialog-premium" onClick={(e) => e.stopPropagation()}>
            <header className="confirm-dialog-head">
              <span className="eyebrow">CLOSE ALL</span>
              <h2 id="close-all-title">
                Close all {rows.length} {rows.length === 1 ? 'position' : 'positions'}?
              </h2>
              <p className="confirm-dialog-subtitle">Parallel market exit on every listed MT5 ticket.</p>
            </header>
            <div className="confirm-dialog-actions">
              <button type="button" className="confirm-btn-secondary" disabled={closingAll} onClick={() => setConfirmCloseAll(false)}>
                Cancel
              </button>
              <button type="button" className="confirm-btn-danger" disabled={closingAll} onClick={() => void confirmCloseAllPositions()}>
                {closingAll ? <LoaderCircle size={16} className="spin" /> : <LogOut size={16} />}
                <span>{closingAll ? 'Closing…' : 'Close all at market'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
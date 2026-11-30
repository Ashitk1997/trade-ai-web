'use client';

import { useCallback, useMemo, useState } from 'react';
import { LoaderCircle, LogOut, RefreshCw, SlidersHorizontal } from 'lucide-react';
import { BulkModifySlDialog } from './bulk-modify-sl-dialog';
import { shortAccountId } from '@/lib/account-id';
import { brokerAccountTitle } from '@/lib/broker-account-label';
import { parseCloseLotsInput, partialPercentOf } from '@/lib/close-volume';
import { useHybridOpenPositions } from '@/hooks/use-hybrid-open-positions';
import type { OpenPositionRow } from './open-positions-panel';
import { ModifyOrderDialog, type ModifyOrderTarget } from './modify-order-dialog';

type BulkCloseOutcome = {
  accountId: string;
  displayName?: string;
  brokerName: string;
  accountLogin: string;
  ticket: number;
  symbol: string;
  side: string;
  ok: boolean;
  message?: string;
};

type BulkCloseResponse = {
  elapsedMs: number;
  outcomes: BulkCloseOutcome[];
  message?: string | string[];
};

function errorMessage(message: string | string[] | undefined, fallback: string) {
  return Array.isArray(message) ? message.join(' ') : message ?? fallback;
}

export function MultiTradePositions({
  accountIds,
  label = 'Open positions',
}: {
  /** Empty = show all open positions from connected accounts. */
  accountIds: string[];
  label?: string;
}) {
  const {
    rows,
    summary,
    loading,
    error,
    updatedAt,
    tickLive,
    hasTickEstimates,
    ownerEmail,
    reload,
  } = useHybridOpenPositions({
    filterAccountIds: accountIds.length > 0 ? accountIds : undefined,
  });
  const [actionMsg, setActionMsg] = useState('');
  const [closingTicket, setClosingTicket] = useState<number | null>(null);
  const [closeTarget, setCloseTarget] = useState<OpenPositionRow | null>(null);
  const [closeLots, setCloseLots] = useState('');
  const [closeAllBusy, setCloseAllBusy] = useState(false);
  const [confirmAll, setConfirmAll] = useState(false);
  const [modifyTarget, setModifyTarget] = useState<ModifyOrderTarget | null>(null);
  const [bulkModifyOpen, setBulkModifyOpen] = useState(false);

  const visible = rows;
  const totalFloating = summary.totalFloatingProfit;

  async function confirmCloseOne() {
    if (!closeTarget) return;
    const row = closeTarget;
    const volume = parseCloseLotsInput(closeLots, row.volume);
    if (volume === null) {
      setActionMsg('Enter valid lots to close.');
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
      setActionMsg(
        volume === 0
          ? `Closed full #${row.ticket} on ${brokerAccountTitle(row)}.`
          : `Closed ${volume} lots on #${row.ticket}.`,
      );
      setCloseTarget(null);
      await reload(true);
    } catch {
      setActionMsg('Close request failed.');
    } finally {
      setClosingTicket(null);
    }
  }

  async function closeAll() {
    setCloseAllBusy(true);
    setActionMsg('');
    try {
      const body: Record<string, unknown> = {};
      if (accountIds.length > 0) body.accountIds = accountIds;
      const response = await fetch('/api/brokers/accounts/close-positions/bulk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const payload = (await response.json()) as BulkCloseResponse;
      if (!response.ok) {
        setActionMsg(errorMessage(payload.message, 'Could not close all positions.'));
        return;
      }
      const ok = payload.outcomes.filter((o) => o.ok).length;
      const failed = payload.outcomes.length - ok;
      setActionMsg(
        failed > 0
          ? `Closed ${ok} in ${(payload.elapsedMs / 1000).toFixed(2)}s · ${failed} failed`
          : `Closed ${ok} position${ok === 1 ? '' : 's'} in ${(payload.elapsedMs / 1000).toFixed(2)}s`,
      );
      setConfirmAll(false);
      await reload(true);
    } catch {
      setActionMsg('Bulk close request failed.');
    } finally {
      setCloseAllBusy(false);
    }
  }

  return (
    <section className="section-panel manual-trade-panel manual-trade-positions-panel">
      <div className="panel-heading broker-form-heading">
        <div>
          <span className="eyebrow">MANUAL EXIT</span>
          <h2>{label}</h2>
        </div>
        <button type="button" className="refresh-button" onClick={() => void reload(true)} disabled={loading} title="Refresh">
          <RefreshCw size={14} />
        </button>
      </div>
      {loading && visible.length === 0 ? (
        <p className="manual-trade-target-hint">
          <LoaderCircle size={14} className="spin" /> Syncing…
        </p>
      ) : null}
      {error ? <p className="broker-alert" role="alert">{error}</p> : null}
      {actionMsg ? <p className="trade-success" role="status">{actionMsg}</p> : null}
      {visible.length > 0 ? (
        <p className="open-positions-meta" style={{ marginBottom: 8 }}>
          <span className="position-count">
            {visible.length} LIVE POSITION{visible.length === 1 ? '' : 'S'}
          </span>
          <span className={`open-positions-pnl ${totalFloating >= 0 ? 'pos' : 'neg'}`}>
            Floating P/L {totalFloating >= 0 ? '+' : ''}
            {totalFloating.toFixed(2)}
          </span>
          {hasTickEstimates ? <span className="open-positions-time">{tickLive ? 'Est. live P/L' : 'Est. P/L'}</span> : null}
          {updatedAt ? (
            <span className="open-positions-time">Updated {updatedAt.toLocaleTimeString()}</span>
          ) : null}
        </p>
      ) : null}
      {ownerEmail ? (
        <p className="manual-trade-target-hint">Workspace · {ownerEmail}</p>
      ) : null}

      {visible.length === 0 && !loading ? (
        <p className="manual-trade-target-hint">No open positions on targeted accounts.</p>
      ) : (
        <>
          <ul className="manual-trade-position-list">
            {visible.map((row) => (
              <li key={`${row.accountId}:${row.ticket}`} className="manual-trade-position-row">
                <div>
                  <strong>
                    {brokerAccountTitle(row)} · {row.symbol}{' '}
                    <span className={row.side === 'BUY' ? 'manual-trade-result-ok' : 'manual-trade-result-fail'}>
                      {row.side}
                    </span>
                  </strong>
                  <span className="manual-trade-position-meta" title={row.accountId}>
                    MT5 login {row.accountLogin} · Account ID {shortAccountId(row.accountId)}
                    {ownerEmail ? ` · ${ownerEmail}` : ''}
                  </span>
                  <span className="manual-trade-target-hint">
                    #{row.ticket} · {row.volume} lots · float {(row.profit ?? 0).toFixed(2)}
                  </span>
                </div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                  <button
                    type="button"
                    className="refresh-button"
                    disabled={closingTicket === row.ticket || closeAllBusy}
                    onClick={() =>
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
                      })
                    }
                  >
                    Modify
                  </button>
                  <button
                    type="button"
                    className="refresh-button"
                    disabled={closingTicket === row.ticket || closeAllBusy}
                    onClick={() => {
                      setCloseTarget(row);
                      setCloseLots(String(row.volume));
                    }}
                  >
                    {closingTicket === row.ticket ? <LoaderCircle size={14} className="spin" /> : 'Exit'}
                  </button>
                </div>
              </li>
            ))}
          </ul>
          {visible.length > 0 ? (
            <div className="manual-trade-actions">
              <button
                type="button"
                className="submit-button manual-trade-submit"
                disabled={closeAllBusy || closingTicket !== null}
                onClick={() => setBulkModifyOpen(true)}
              >
                <SlidersHorizontal size={15} />
                Set all SL ({visible.length})
              </button>
              <button
                type="button"
                className="submit-button trade-sell manual-trade-submit"
                disabled={closeAllBusy || closingTicket !== null}
                onClick={() => setConfirmAll(true)}
              >
                {closeAllBusy ? <LoaderCircle size={15} className="spin" /> : <LogOut size={15} />}
                Close all ({visible.length})
              </button>
            </div>
          ) : null}
        </>
      )}

      {closeTarget ? (
        <div
          className="confirm-overlay"
          role="dialog"
          aria-modal="true"
          onClick={() => {
            if (closingTicket === null) setCloseTarget(null);
          }}
        >
          <div className="confirm-dialog confirm-dialog-premium" onClick={(e) => e.stopPropagation()}>
            <header className="confirm-dialog-head">
              <h2>Close #{closeTarget.ticket} at market?</h2>
              <p className="confirm-dialog-subtitle">
                {closeTarget.symbol} {closeTarget.side} · open {closeTarget.volume} lots
              </p>
            </header>
            <label className="close-volume-field">
              Lots to close
              <input value={closeLots} onChange={(e) => setCloseLots(e.target.value)} inputMode="decimal" />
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
                onClick={() => void confirmCloseOne()}
              >
                <span>{closingTicket !== null ? 'Closing…' : 'Close at market'}</span>
              </button>
            </div>
          </div>
        </div>
      ) : null}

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
        positionCount={visible.length}
        accountIds={accountIds.length > 0 ? accountIds : undefined}
        onClose={() => setBulkModifyOpen(false)}
        onDone={(msg) => {
          setActionMsg(msg);
          void reload(true);
        }}
      />

      {confirmAll ? (
        <div
          className="confirm-overlay"
          role="dialog"
          aria-modal="true"
          onClick={() => {
            if (!closeAllBusy) setConfirmAll(false);
          }}
        >
          <div className="confirm-dialog confirm-dialog-premium" onClick={(e) => e.stopPropagation()}>
            <header className="confirm-dialog-head">
              <h2>
                Close all {visible.length}{' '}
                {visible.length === 1 ? 'position' : 'positions'}?
              </h2>
              <p className="confirm-dialog-subtitle">Market close on every targeted MT5 account in parallel.</p>
            </header>
            <div className="confirm-dialog-actions">
              <button
                type="button"
                className="confirm-btn-secondary"
                disabled={closeAllBusy}
                onClick={() => setConfirmAll(false)}
              >
                Cancel
              </button>
              <button type="button" className="confirm-btn-danger" disabled={closeAllBusy} onClick={() => void closeAll()}>
                <span>{closeAllBusy ? 'Closing…' : 'Yes, close all'}</span>
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
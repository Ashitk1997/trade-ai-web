'use client';

import { FormEvent, useState } from 'react';
import { LoaderCircle } from 'lucide-react';

function parseOptional(raw: string): number | undefined {
  const t = raw.trim();
  if (!t) return undefined;
  const n = Number(t);
  if (!Number.isFinite(n) || n <= 0) return undefined;
  return n;
}

type BulkModifyResponse = {
  outcomes: { ok: boolean; ticket: number; message?: string }[];
  elapsedMs: number;
  requested: number;
};

export function BulkModifySlDialog({
  open,
  positionCount,
  accountIds,
  onClose,
  onDone,
}: {
  open: boolean;
  positionCount: number;
  accountIds?: string[];
  onClose: () => void;
  onDone: (message: string) => void;
}) {
  const [stopLoss, setStopLoss] = useState('');
  const [takeProfit, setTakeProfit] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  if (!open) return null;

  async function submit(event: FormEvent) {
    event.preventDefault();
    const sl = parseOptional(stopLoss);
    const tp = parseOptional(takeProfit);
    if (sl === undefined && tp === undefined) {
      setError('Enter stop loss and/or take profit.');
      return;
    }
    setError('');
    setBusy(true);
    try {
      const body: Record<string, unknown> = {};
      if (accountIds?.length) body.accountIds = accountIds;
      if (sl !== undefined) body.stopLoss = sl;
      if (tp !== undefined) body.takeProfit = tp;
      const response = await fetch('/api/brokers/accounts/modify-positions/bulk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const payload = (await response.json()) as BulkModifyResponse & { message?: string };
      if (!response.ok) {
        setError(typeof payload.message === 'string' ? payload.message : 'Bulk modify failed.');
        return;
      }
      const ok = payload.outcomes.filter((o) => o.ok).length;
      const failed = payload.outcomes.length - ok;
      onDone(
        failed > 0
          ? `Modified SL/TP on ${ok}/${payload.requested} positions in ${(payload.elapsedMs / 1000).toFixed(2)}s · ${failed} failed`
          : `Updated SL/TP on all ${ok} position${ok === 1 ? '' : 's'}.`,
      );
      onClose();
    } catch {
      setError('Bulk modify request failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="confirm-overlay"
      role="dialog"
      aria-modal="true"
      onClick={() => {
        if (!busy) onClose();
      }}
    >
      <form className="confirm-dialog confirm-dialog-premium" onClick={(e) => e.stopPropagation()} onSubmit={(e) => void submit(e)}>
        <header className="confirm-dialog-head">
          <h2>Set SL on all positions</h2>
          <p className="confirm-dialog-subtitle">
            Applies the same stop loss (and optional TP) to {positionCount} open position{positionCount === 1 ? '' : 's'} in parallel.
          </p>
        </header>
        <label className="close-volume-field">
          Stop loss (all)
          <input value={stopLoss} onChange={(e) => setStopLoss(e.target.value)} inputMode="decimal" disabled={busy} placeholder="e.g. 2605.50" />
        </label>
        <label className="close-volume-field">
          Take profit (all, optional)
          <input value={takeProfit} onChange={(e) => setTakeProfit(e.target.value)} inputMode="decimal" disabled={busy} placeholder="Leave blank to keep existing TP" />
        </label>
        {error ? <p className="broker-alert" role="alert">{error}</p> : null}
        <div className="confirm-dialog-actions">
          <button type="button" className="confirm-btn-secondary" disabled={busy} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="confirm-btn-danger" disabled={busy}>
            <span>{busy ? 'Updating…' : 'Apply to all'}</span>
            {busy ? <LoaderCircle size={14} className="spin" /> : null}
          </button>
        </div>
      </form>
    </div>
  );
}
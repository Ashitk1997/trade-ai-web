'use client';

import { FormEvent, useEffect, useState } from 'react';
import { LoaderCircle } from 'lucide-react';
import { brokerAccountTitle } from '@/lib/broker-account-label';

export type ModifyOrderTarget = {
  accountId: string;
  displayName?: string;
  brokerName: string;
  accountLogin: string;
  ticket: number;
  symbol: string;
  side: string;
  priceOpen: number;
  stopLoss?: number;
  takeProfit?: number;
  orderType?: string;
  pending?: boolean;
};

function formatPrice(value: number) {
  if (value >= 100) return value.toFixed(2);
  if (value >= 1) return value.toFixed(3);
  return value.toFixed(5);
}

function parseOptional(raw: string): number | undefined {
  const t = raw.trim();
  if (!t) return undefined;
  const n = Number(t);
  if (!Number.isFinite(n) || n <= 0) return undefined;
  return n;
}

export function ModifyOrderDialog({
  target,
  onClose,
  onSaved,
}: {
  target: ModifyOrderTarget | null;
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const [price, setPrice] = useState('');
  const [stopLoss, setStopLoss] = useState('');
  const [takeProfit, setTakeProfit] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!target) return;
    setPrice(formatPrice(target.priceOpen));
    setStopLoss(target.stopLoss ? formatPrice(target.stopLoss) : '');
    setTakeProfit(target.takeProfit ? formatPrice(target.takeProfit) : '');
    setError('');
  }, [target]);

  if (!target) return null;

  async function submit(event: FormEvent) {
    event.preventDefault();
    const body: Record<string, number> = { ticket: target!.ticket };
    const p = parseOptional(price);
    const sl = parseOptional(stopLoss);
    const tp = parseOptional(takeProfit);
    if (target!.pending && p !== undefined && p !== target!.priceOpen) body.price = p;
    if (sl !== undefined) body.stopLoss = sl;
    if (tp !== undefined) body.takeProfit = tp;
    if (Object.keys(body).length === 1) {
      setError('Change at least SL, TP, or entry price.');
      return;
    }

    setError('');
    setBusy(true);
    try {
      const response = await fetch(
        `/api/brokers/accounts/${encodeURIComponent(target!.accountId)}/modify-order`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        },
      );
      const payload = (await response.json()) as { message?: string };
      if (!response.ok) {
        setError(typeof payload.message === 'string' ? payload.message : 'Modify failed.');
        return;
      }
      onSaved(`Modified #${target!.ticket} on ${brokerAccountTitle(target!)}.`);
      onClose();
    } catch {
      setError('Modify request failed.');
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
          <h2>Modify #{target.ticket}</h2>
          <p className="confirm-dialog-subtitle">
            {brokerAccountTitle(target)} · {target.symbol} {target.side}
            {target.orderType ? ` · ${target.orderType}` : ''}
          </p>
        </header>
        {target.pending ? (
          <label className="close-volume-field">
            Entry / trigger price
            <input value={price} onChange={(e) => setPrice(e.target.value)} inputMode="decimal" disabled={busy} />
          </label>
        ) : null}
        <label className="close-volume-field">
          Stop loss
          <input value={stopLoss} onChange={(e) => setStopLoss(e.target.value)} inputMode="decimal" disabled={busy} placeholder="Optional" />
        </label>
        <label className="close-volume-field">
          Take profit
          <input value={takeProfit} onChange={(e) => setTakeProfit(e.target.value)} inputMode="decimal" disabled={busy} placeholder="Optional" />
        </label>
        {error ? <p className="broker-alert" role="alert">{error}</p> : null}
        <div className="confirm-dialog-actions">
          <button type="button" className="confirm-btn-secondary" disabled={busy} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="confirm-btn-danger" disabled={busy}>
            <span>{busy ? 'Saving…' : 'Save modify'}</span>
            {busy ? <LoaderCircle size={14} className="spin" /> : null}
          </button>
        </div>
      </form>
    </div>
  );
}
'use client';

import { useState, type FormEvent } from 'react';
import { ConfirmActionDialog } from './confirm-action-dialog';
import { TRAIL_OFF, TrailFields, type TrailInput } from './india-strategy-fields';

/** One setting of every strategy in the list: how many have it on, and buttons that change all of them at once. */
export function BulkLine({ label, note, on, total, startable = total - on, busy, onText = 'All on', offText = 'All off', confirmOff, onSet }: {
  label: string; note?: string; on: number; total: number;
  /** How many "All on" would change. */
  startable?: number;
  busy: boolean; onText?: string; offText?: string;
  /** Asked before switching everything off. */
  confirmOff?: string; onSet: (on: boolean) => void;
}) {
  const [asking, setAsking] = useState(false);
  return (
    <div className="ia-bulk-line">
      <div><strong>{label}</strong><span>{on} of {total} on{note ? ` · ${note}` : ''}</span></div>
      <button type="button" className="ia-btn ia-btn-sm" disabled={busy || startable === 0} aria-label={`${label}: ${onText}`} onClick={() => onSet(true)}>{onText}</button>
      <button type="button" className="ia-btn ia-btn-sm" disabled={busy || on === 0} aria-label={`${label}: ${offText}`} onClick={() => (confirmOff ? setAsking(true) : onSet(false))}>{offText}</button>
      <ConfirmActionDialog
        open={asking} title={`${label}: ${offText.toLowerCase()}?`} subtitle={confirmOff} confirmLabel={offText}
        onCancel={() => setAsking(false)} onConfirm={() => { setAsking(false); onSet(false); }}
      />
    </div>
  );
}

/** The same Trailing SL (R) for every strategy that can have one. */
export function BulkTrail({ on, total, busy, onApply }: { on: number; total: number; busy: boolean; onApply: (trail: TrailInput) => void }) {
  const [open, setOpen] = useState(false);
  const [trail, setTrail] = useState<TrailInput>({ ...TRAIL_OFF, on: true });
  function submit(event: FormEvent) {
    event.preventDefault();
    setOpen(false);
    onApply(trail);
  }
  return (
    <>
      <div className="ia-bulk-line">
        <div><strong>Trailing SL (R)</strong><span>{on} of {total} on · the SL follows the price, nothing is closed early</span></div>
        <button type="button" className="ia-btn ia-btn-sm" disabled={busy} aria-expanded={open} onClick={() => setOpen(!open)}>Set for all…</button>
        <button type="button" className="ia-btn ia-btn-sm" disabled={busy || on === 0} aria-label="Trailing SL (R): All off" onClick={() => onApply(TRAIL_OFF)}>All off</button>
      </div>
      {open ? (
        <form className="ia-srow-config" onSubmit={submit}>
          <div className="cs-config-grid ia-bt-grid"><TrailFields value={trail} onChange={setTrail} /></div>
          <div className="ia-bt-run">
            <span className="ia-muted">Replaces the trailing SL (R) of all {total} strategies, from their next trade.</span>
            <button type="button" className="ia-btn ia-btn-sm" onClick={() => setOpen(false)}>Cancel</button>
            <button type="submit" className="submit-button compact-submit" disabled={busy}>Apply to all</button>
          </div>
        </form>
      ) : null}
    </>
  );
}

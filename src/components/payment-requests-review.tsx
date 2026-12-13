'use client';

import { useCallback, useEffect, useState } from 'react';
import { Check, Copy, Inbox, Loader2, Maximize2, RefreshCw, X } from 'lucide-react';

type PaymentRequest = {
  id: string;
  userEmail: string;
  planId: string;
  amountInr: number;
  payerName: string;
  utr: string;
  status: string;
  kind?: 'plan' | 'addon';
  reviewNote?: string;
  screenshotDataUrl: string;
  createdAt?: string;
  reviewedAt?: string;
};

type StatusFilter = 'pending' | 'approved' | 'rejected' | 'all';
const FILTERS: { id: StatusFilter; label: string }[] = [
  { id: 'pending', label: 'Pending' },
  { id: 'approved', label: 'Approved' },
  { id: 'rejected', label: 'Rejected' },
  { id: 'all', label: 'All' },
];
const STATUS_LABEL: Record<string, string> = { pending: 'Pending', approved: 'Approved', rejected: 'Rejected' };

export function PaymentRequestsReview() {
  const [rows, setRows] = useState<PaymentRequest[]>([]);
  const [busyId, setBusyId] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState<StatusFilter>('pending');
  const [preview, setPreview] = useState('');
  const [copied, setCopied] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await fetch(`/api/admin/payment-requests?status=${status}&limit=${status === 'pending' ? 50 : 30}`, { cache: 'no-store' });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(body.message ?? 'Could not load payment queue.');
      }
      setRows((await response.json()) as PaymentRequest[]);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Load failed.');
    } finally {
      setLoading(false);
    }
  }, [status]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!preview) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setPreview(''); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [preview]);

  async function review(id: string, action: 'approve' | 'reject') {
    const note =
      action === 'reject'
        ? window.prompt('Rejection reason (optional)', 'Payment could not be verified') ?? ''
        : '';
    setBusyId(id);
    try {
      const response = await fetch(`/api/admin/payment-requests/${id}/${action}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ note }),
      });
      if (!response.ok) {
        const body = await response.json().catch(() => ({}));
        throw new Error(body.message ?? 'Review failed.');
      }
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Review failed.');
    } finally {
      setBusyId('');
    }
  }

  const total = rows.reduce((sum, r) => sum + (Number(r.amountInr) || 0), 0);

  async function copyUtr(utr: string) {
    try {
      await navigator.clipboard.writeText(utr);
      setCopied(utr);
      window.setTimeout(() => setCopied((c) => (c === utr ? '' : c)), 1500);
    } catch {
      /* clipboard blocked: ignore */
    }
  }

  return (
    <section className="section-panel upr">
      <div className="upr-head">
        <div>
          <span className="eyebrow">OWNER REVIEW</span>
          <h2>UPI payments</h2>
          <p className="zone-copy">Check the UTR and screenshot, then approve to assign the plan instantly. Approved payments get an invoice automatically.</p>
        </div>
        <button type="button" className="upr-refresh" onClick={() => void load()} disabled={loading} aria-label="Refresh">
          <RefreshCw size={14} className={loading ? 'spin' : undefined} /> Refresh
        </button>
      </div>

      <div className="upr-bar">
        <div className="upr-tabs" role="tablist" aria-label="Payment status">
          {FILTERS.map((f) => (
            <button key={f.id} type="button" role="tab" aria-selected={status === f.id} className={status === f.id ? 'active' : ''} onClick={() => setStatus(f.id)}>
              {f.label}
            </button>
          ))}
        </div>
        {!loading && rows.length > 0 && (
          <div className="upr-summary">
            <span><b>{rows.length}</b> {rows.length === 1 ? 'payment' : 'payments'}</span>
            <span className="upr-summary-sep" />
            <span>Total <b>₹{total.toLocaleString('en-IN')}</b></span>
          </div>
        )}
      </div>

      {error && <p className="ocd-alert ocd-alert-bad">{error}</p>}

      {loading ? (
        <p className="zone-copy"><Loader2 className="spin" size={14} /> Loading queue…</p>
      ) : rows.length === 0 ? (
        <div className="upr-empty">
          <Inbox size={28} />
          <strong>{status === 'pending' ? 'All caught up' : 'Nothing here'}</strong>
          <span>{status === 'pending' ? 'No pending payment requests.' : 'No payments with this status.'}</span>
        </div>
      ) : (
        <div className="upr-grid">
          {rows.map((row) => {
            const tone = row.status === 'approved' ? 'ok' : row.status === 'rejected' ? 'bad' : 'warn';
            return (
              <article key={row.id} className={`upr-card upr-card-${tone}`}>
                <header className="upr-card-head">
                  <span className="upr-avatar" aria-hidden>{row.userEmail ? row.userEmail[0].toUpperCase() : '?'}</span>
                  <div className="upr-who">
                    <strong title={row.userEmail}>{row.userEmail}</strong>
                    {row.createdAt ? <small>{new Date(row.createdAt).toLocaleString()}</small> : null}
                  </div>
                  <span className={`ocd-chip ocd-chip-${tone}`}>{STATUS_LABEL[row.status] ?? row.status}</span>
                </header>

                <div className="upr-amount-row">
                  <span className="upr-amount">₹{Number(row.amountInr).toLocaleString('en-IN')}</span>
                  <span className="upr-plan">
                    {row.planId.replace(/_/g, ' ')}
                    {row.kind === 'addon' ? <em>Add-on</em> : <em>Plan</em>}
                  </span>
                </div>

                <dl className="upr-facts">
                  <div><dt>Payer</dt><dd>{row.payerName}</dd></div>
                  <div>
                    <dt>UTR</dt>
                    <dd className="upr-utr">
                      <span>{row.utr}</span>
                      <button type="button" onClick={() => void copyUtr(row.utr)} aria-label="Copy UTR" title="Copy UTR">
                        {copied === row.utr ? <Check size={13} /> : <Copy size={13} />}
                      </button>
                    </dd>
                  </div>
                  {row.reviewedAt ? <div><dt>Reviewed</dt><dd>{new Date(row.reviewedAt).toLocaleString()}</dd></div> : null}
                  {row.status !== 'pending' && row.reviewNote ? <div><dt>Note</dt><dd>{row.reviewNote}</dd></div> : null}
                </dl>

                <button type="button" className="upr-shot" onClick={() => setPreview(row.screenshotDataUrl)} aria-label="View payment screenshot">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={row.screenshotDataUrl} alt="Payment screenshot" />
                  <span className="upr-shot-label"><Maximize2 size={13} /> View screenshot</span>
                </button>

                {row.status === 'pending' ? (
                  <div className="upr-actions">
                    <button type="button" className="ocd-btn ocd-btn-primary" disabled={busyId === row.id} onClick={() => void review(row.id, 'approve')}>
                      {busyId === row.id ? <Loader2 className="spin" size={14} /> : <Check size={14} />}
                      Approve &amp; assign
                    </button>
                    <button type="button" className="ocd-btn ocd-btn-bad" disabled={busyId === row.id} onClick={() => void review(row.id, 'reject')}>
                      <X size={14} /> Reject
                    </button>
                  </div>
                ) : null}
              </article>
            );
          })}
        </div>
      )}

      {preview && (
        <div className="upr-lightbox" role="dialog" aria-modal="true" aria-label="Payment screenshot" onClick={() => setPreview('')}>
          <button type="button" className="upr-lightbox-close" onClick={() => setPreview('')} aria-label="Close"><X size={18} /></button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={preview} alt="Payment screenshot" onClick={(e) => e.stopPropagation()} />
        </div>
      )}
    </section>
  );
}

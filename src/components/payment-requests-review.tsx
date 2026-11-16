'use client';

import { useCallback, useEffect, useState } from 'react';
import { Check, Loader2, X } from 'lucide-react';

type PaymentRequest = {
  id: string;
  userEmail: string;
  planId: string;
  amountInr: number;
  payerName: string;
  utr: string;
  status: string;
  screenshotDataUrl: string;
  createdAt?: string;
};

export function PaymentRequestsReview() {
  const [rows, setRows] = useState<PaymentRequest[]>([]);
  const [busyId, setBusyId] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await fetch('/api/admin/payment-requests?status=pending&limit=50', { cache: 'no-store' });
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
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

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

  return (
    <section className="section-panel payment-review">
      <span className="eyebrow">OWNER REVIEW</span>
      <h2>Pending UPI payments</h2>
      <p className="zone-copy">Verify UTR and screenshot, then approve to assign the plan instantly.</p>
      {error && <p className="form-error">{error}</p>}
      {loading ? (
        <p className="zone-copy">
          <Loader2 className="spin" size={14} /> Loading queue…
        </p>
      ) : rows.length === 0 ? (
        <p className="billing-note">No pending payment requests.</p>
      ) : (
        <div className="payment-review-grid">
          {rows.map((row) => (
            <article key={row.id} className="payment-review-card">
              <header>
                <strong>{row.userEmail}</strong>
                <span>
                  {row.planId.toUpperCase()} · ₹{row.amountInr}
                </span>
              </header>
              <p className="zone-copy">
                Payer: <b>{row.payerName}</b> · UTR: <b>{row.utr}</b>
              </p>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img className="manual-pay-preview" src={row.screenshotDataUrl} alt="Payment screenshot" />
              <div className="payment-review-actions">
                <button
                  type="button"
                  className="submit-button compact-submit"
                  disabled={busyId === row.id}
                  onClick={() => void review(row.id, 'approve')}
                >
                  {busyId === row.id ? <Loader2 className="spin" size={14} /> : <Check size={14} />}
                  Approve &amp; assign plan
                </button>
                <button
                  type="button"
                  className="connect-button"
                  disabled={busyId === row.id}
                  onClick={() => void review(row.id, 'reject')}
                >
                  <X size={14} /> Reject
                </button>
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
'use client';

import { useCallback, useEffect, useState } from 'react';
import { Check, Loader2, X } from 'lucide-react';

type Quote = {
  planId: string;
  planName: string;
  amountUsd: number;
  amountInr: number;
  qrDataUrl: string;
  payeeName: string;
  upiIdMasked: string;
  reference: string;
  steps: string[];
};

type MineRow = {
  id: string;
  planId: string;
  status: string;
  utr: string;
  reviewNote?: string;
};

export function ManualPaymentWizard({
  planId,
  planName,
  open,
  onClose,
  onSubmitted,
}: {
  planId: 'starter' | 'pro' | 'nexus';
  planName: string;
  open: boolean;
  onClose: () => void;
  onSubmitted: () => void;
}) {
  const [quote, setQuote] = useState<Quote | null>(null);
  const [payerName, setPayerName] = useState('');
  const [utr, setUtr] = useState('');
  const [screenshotDataUrl, setScreenshotDataUrl] = useState('');
  const [preview, setPreview] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState<MineRow[]>([]);

  const loadQuote = useCallback(async () => {
    setError('');
    const response = await fetch(`/api/billing/manual-payment/quote?planId=${planId}`, { cache: 'no-store' });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      setError(payload.message ?? 'Could not load payment QR.');
      return;
    }
    setQuote(payload as Quote);
  }, [planId]);

  useEffect(() => {
    if (!open) return;
    void loadQuote();
    void fetch('/api/billing/manual-payment/mine', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : []))
      .then((rows) => setPending(Array.isArray(rows) ? rows : []));
  }, [open, loadQuote]);

  function onFile(file: File | null) {
    if (!file) return;
    if (file.size > 1_500_000) {
      setError('Image must be under 1.5 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result ?? '');
      setScreenshotDataUrl(result);
      setPreview(result);
      setError('');
    };
    reader.readAsDataURL(file);
  }

  async function submit() {
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/billing/manual-payment/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ planId, payerName, utr, screenshotDataUrl }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(payload.message ?? 'Submit failed.');
      }
      onSubmitted();
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Submit failed.');
    } finally {
      setBusy(false);
    }
  }

  if (!open) return null;

  const hasPending = pending.some((p) => p.status === 'pending');

  return (
    <div className="manual-pay-overlay" role="dialog" aria-modal="true" aria-label={`Pay for ${planName}`}>
      <div className="manual-pay-modal section-panel">
        <header className="manual-pay-head">
          <div>
            <span className="eyebrow">MANUAL UPI</span>
            <h2>{planName} plan payment</h2>
          </div>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </header>

        {hasPending && (
          <p className="billing-note">
            You already have a payment under review (UTR: <b>{pending.find((p) => p.status === 'pending')?.utr}</b>).
          </p>
        )}

        {quote && (
          <>
            <ol className="manual-pay-steps">
              {quote.steps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>

            <div className="manual-pay-qr-row">
              <div className="manual-pay-qr">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={quote.qrDataUrl} alt={`UPI QR for ${planName}`} width={280} height={280} />
                <p className="manual-pay-amount">
                  <strong>₹{quote.amountInr.toLocaleString('en-IN')}</strong>
                  <span> (${quote.amountUsd} USD)</span>
                </p>
                <p className="zone-copy">
                  Payee: <b>{quote.payeeName}</b> · <b>{quote.upiIdMasked}</b>
                </p>
              </div>
              <div className="manual-pay-form">
                <label className="text-action">Payer name (as in UPI app)</label>
                <input value={payerName} onChange={(e) => setPayerName(e.target.value)} placeholder="e.g. Ashit Kumar" />

                <label className="text-action">UTR / reference number</label>
                <input value={utr} onChange={(e) => setUtr(e.target.value)} placeholder="12-digit UTR" />

                <label className="text-action">Payment screenshot</label>
                <input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => onFile(e.target.files?.[0] ?? null)} />
                {preview && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img className="manual-pay-preview" src={preview} alt="Payment proof preview" />
                )}

                <button
                  type="button"
                  className="submit-button compact-submit"
                  disabled={busy || hasPending || !payerName || !utr || !screenshotDataUrl}
                  onClick={() => void submit()}
                >
                  {busy ? <Loader2 className="spin" size={16} /> : <Check size={16} />}
                  Submit for owner review
                </button>
              </div>
            </div>
          </>
        )}

        {error && <p className="form-error">{error}</p>}
      </div>
    </div>
  );
}
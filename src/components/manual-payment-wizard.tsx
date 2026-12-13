'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Check, Circle, ImagePlus, Loader2, X } from 'lucide-react';
import { gstBuyerBody, type GstBuyer } from '@/lib/gst';

type Quote = {
  planId: string;
  planName: string;
  amountInr: number;
  priceInr?: number;
  tax?: { ratePercent: number; totalTaxInr: number; taxableInr: number; intraState: boolean } | null;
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

/** The API accepts up to ~1.8 MB; stay well under it. */
const TARGET_BYTES = 1_100_000;
const MAX_SOURCE_BYTES = 15_000_000;
const UTR_RE = /^[A-Za-z0-9]{6,40}$/;

function dataUrlBytes(dataUrl: string): number {
  const base64 = dataUrl.split(',')[1] ?? '';
  return Math.ceil((base64.length * 3) / 4);
}

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('Could not read the image.'));
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('This file is not an image we can read.'));
    img.src = src;
  });
}

/** Phone screenshots are often 2–5 MB: shrink to a JPEG under TARGET_BYTES, keeping it readable. */
async function prepareScreenshot(file: File): Promise<string> {
  const original = await readAsDataUrl(file);
  if (dataUrlBytes(original) <= TARGET_BYTES && /^data:image\/(png|jpeg|jpg|webp);base64,/.test(original)) {
    return original;
  }
  const img = await loadImage(original);
  let maxSide = 1800;
  let quality = 0.85;
  for (let i = 0; i < 8; i += 1) {
    const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) break;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    const out = canvas.toDataURL('image/jpeg', quality);
    if (dataUrlBytes(out) <= TARGET_BYTES) return out;
    if (quality > 0.6) quality -= 0.1;
    else maxSide = Math.round(maxSide * 0.8);
  }
  throw new Error('Could not make the screenshot small enough. Crop it and try again.');
}

export function ManualPaymentWizard({
  planId,
  planName,
  open,
  onClose,
  onSubmitted,
  gstBuyer,
}: {
  gstBuyer?: GstBuyer | null;
  planId: string;
  planName: string;
  open: boolean;
  onClose: () => void;
  onSubmitted: () => void;
}) {
  const [quote, setQuote] = useState<Quote | null>(null);
  const [payerName, setPayerName] = useState('');
  const [utr, setUtr] = useState('');
  const [screenshotDataUrl, setScreenshotDataUrl] = useState('');
  const [fileLabel, setFileLabel] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [reading, setReading] = useState(false);
  const [pending, setPending] = useState<MineRow[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);

  const loadQuote = useCallback(async () => {
    setError('');
    const params = new URLSearchParams({ planId });
    if (gstBuyer?.stateCode) params.set('state', gstBuyer.stateCode);
    if (gstBuyer?.gstin.trim()) params.set('gstin', gstBuyer.gstin.trim().toUpperCase());
    const response = await fetch(`/api/billing/manual-payment/quote?${params.toString()}`, { cache: 'no-store' });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) {
      setError(payload.message ?? 'Could not load payment QR.');
      return;
    }
    setQuote(payload as Quote);
  }, [planId, gstBuyer]);

  useEffect(() => {
    if (!open) return;
    void loadQuote();
    void fetch('/api/billing/manual-payment/mine', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : []))
      .then((rows) => setPending(Array.isArray(rows) ? rows : []))
      .catch(() => setPending([]));
  }, [open, loadQuote]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !busy) onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, busy, onClose]);

  async function onFile(file: File | null) {
    if (!file) return;
    setError('');
    if (!file.type.startsWith('image/')) {
      setError('Choose an image (PNG, JPG or WebP).');
      return;
    }
    if (file.size > MAX_SOURCE_BYTES) {
      setError('This image is very large. Take a normal screenshot and try again.');
      return;
    }
    setReading(true);
    try {
      const dataUrl = await prepareScreenshot(file);
      setScreenshotDataUrl(dataUrl);
      setFileLabel(file.name);
    } catch (e) {
      setScreenshotDataUrl('');
      setFileLabel('');
      setError(e instanceof Error ? e.message : 'Could not use this image.');
    } finally {
      setReading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  async function submit() {
    setBusy(true);
    setError('');
    try {
      const response = await fetch('/api/billing/manual-payment/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          planId,
          payerName: payerName.trim(),
          utr: utr.trim(),
          screenshotDataUrl,
          ...gstBuyerBody(gstBuyer),
        }),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) {
        const m = payload.message;
        throw new Error(Array.isArray(m) ? m.join(' ') : (m ?? 'Submit failed.'));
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

  const pendingRow = pending.find((p) => p.status === 'pending');
  const nameOk = payerName.trim().length >= 2;
  const utrOk = UTR_RE.test(utr.trim());
  const shotOk = Boolean(screenshotDataUrl);
  const ready = nameOk && utrOk && shotOk && !pendingRow;

  const checks: Array<{ ok: boolean; label: string }> = [
    { ok: nameOk, label: 'Payer name' },
    { ok: utrOk, label: 'UTR (6+ letters/digits)' },
    { ok: shotOk, label: 'Screenshot' },
  ];

  return (
    <div
      className="manual-pay-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={`Pay for ${planName}`}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !busy) onClose();
      }}
    >
      <div className="manual-pay-modal section-panel">
        <header className="mp-head">
          <div>
            <span className="eyebrow">MANUAL UPI PAYMENT</span>
            <h2>{planName}</h2>
          </div>
          {quote ? (
            <span className="mp-amount-pill">
              ₹{quote.amountInr.toLocaleString('en-IN')}
              {quote.tax ? (
                <small>
                  {` (₹${quote.tax.taxableInr.toLocaleString('en-IN')} + ${quote.tax.ratePercent}% GST ₹${quote.tax.totalTaxInr.toLocaleString('en-IN')})`}
                </small>
              ) : null}
            </span>
          ) : null}
          <button type="button" className="icon-button" onClick={onClose} aria-label="Close" disabled={busy}>
            <X size={18} />
          </button>
        </header>

        {pendingRow ? (
          <p className="mp-banner warn">
            A payment is already under review (UTR <b>{pendingRow.utr}</b>). You can send a new one after the owner
            approves or rejects it.
          </p>
        ) : null}

        {!quote && !error ? (
          <p className="mp-loading">
            <Loader2 className="spin" size={16} /> Loading payment QR…
          </p>
        ) : null}

        {quote ? (
          <div className="mp-body">
            <div className="mp-left">
              <div className="mp-qr">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={quote.qrDataUrl} alt={`UPI QR for ${planName}`} width={240} height={240} />
                <p className="mp-qr-amount">₹{quote.amountInr.toLocaleString('en-IN')}</p>
                <p className="mp-qr-payee">
                  {quote.payeeName} · {quote.upiIdMasked}
                </p>
              </div>
              <ol className="mp-steps">
                <li>Scan the QR in GPay / PhonePe / Paytm and pay the exact amount.</li>
                <li>Copy the UTR / reference number from the payment details.</li>
                <li>Take a screenshot of the success screen.</li>
                <li>Fill the form and submit. Your plan starts after the owner checks it.</li>
              </ol>
            </div>

            <form
              className="mp-form"
              onSubmit={(e) => {
                e.preventDefault();
                if (ready && !busy) void submit();
              }}
            >
              <label className="mp-field">
                <span>Payer name (as shown in your UPI app)</span>
                <input
                  type="text"
                  value={payerName}
                  maxLength={80}
                  autoComplete="name"
                  placeholder="e.g. Ashit Kumar"
                  onChange={(e) => setPayerName(e.target.value)}
                />
              </label>

              <label className="mp-field">
                <span>UTR / reference number</span>
                <input
                  type="text"
                  inputMode="text"
                  value={utr}
                  maxLength={40}
                  placeholder="e.g. 412345678901"
                  aria-invalid={utr.trim().length > 0 && !utrOk}
                  onChange={(e) => setUtr(e.target.value.replace(/\s+/g, ''))}
                />
                {utr.trim().length > 0 && !utrOk ? (
                  <small className="mp-field-error">Only letters and digits, at least 6.</small>
                ) : null}
              </label>

              <div className="mp-field">
                <span>Payment screenshot</span>
                <input
                  ref={fileRef}
                  id="mp-file"
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  className="mp-file-input"
                  onChange={(e) => void onFile(e.target.files?.[0] ?? null)}
                />
                <label htmlFor="mp-file" className={shotOk ? 'mp-drop has-file' : 'mp-drop'}>
                  {reading ? (
                    <>
                      <Loader2 className="spin" size={18} /> Preparing image…
                    </>
                  ) : shotOk ? (
                    <>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={screenshotDataUrl} alt="Payment proof preview" />
                      <span className="mp-drop-meta">
                        <b>{fileLabel || 'Screenshot'}</b>
                        <small>Click to change</small>
                      </span>
                    </>
                  ) : (
                    <>
                      <ImagePlus size={20} />
                      <span>Click to upload the success screenshot</span>
                      <small>PNG / JPG · large images are shrunk automatically</small>
                    </>
                  )}
                </label>
              </div>

              {error ? (
                <p className="mp-banner error" role="alert">
                  {error}
                </p>
              ) : null}

              <div className="mp-submit-row">
                <ul className="mp-checks" aria-label="Still needed">
                  {checks.map((c) => (
                    <li key={c.label} className={c.ok ? 'ok' : ''}>
                      {c.ok ? <Check size={12} /> : <Circle size={10} />} {c.label}
                    </li>
                  ))}
                </ul>
                <button type="submit" className="submit-button compact-submit" disabled={busy || reading || !ready}>
                  {busy ? <Loader2 className="spin" size={16} /> : <Check size={16} />}
                  Submit for owner review
                </button>
              </div>
            </form>
          </div>
        ) : null}

        {!quote && error ? (
          <p className="mp-banner error" role="alert">
            {error}
          </p>
        ) : null}
      </div>
    </div>
  );
}

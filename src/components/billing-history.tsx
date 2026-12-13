'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { Download, FileText, Receipt } from 'lucide-react';
import { downloadText, formatDate, formatInr, invoicesToCsv, methodLabel, periodLabel, type Invoice, type PaymentHistoryRow } from '@/lib/invoices';

const STATUS_LABEL: Record<string, string> = { pending: 'Under review', approved: 'Approved', rejected: 'Rejected' };

/** Customer billing: issued invoices and every UPI payment submitted (any status). */
export function BillingHistory({ payments, refreshKey }: { payments: PaymentHistoryRow[]; refreshKey?: number }) {
  const [invoices, setInvoices] = useState<Invoice[] | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let alive = true;
    fetch('/api/billing/invoices', { cache: 'no-store' })
      .then(async (r) => {
        if (!r.ok) throw new Error('load');
        const rows = (await r.json()) as Invoice[];
        if (alive) setInvoices(Array.isArray(rows) ? rows : []);
      })
      .catch(() => alive && setError('Could not load invoices.'));
    return () => {
      alive = false;
    };
  }, [refreshKey]);

  return (
    <>
      <section className="section-panel billing-history">
        <div className="billing-history-head">
          <div>
            <span className="eyebrow">INVOICES</span>
            <h2>
              <Receipt size={17} /> Invoices &amp; receipts
            </h2>
          </div>
          {invoices && invoices.length > 0 ? (
            <button
              type="button"
              className="lab-secondary-btn"
              onClick={() => downloadText(`invoices-${new Date().toISOString().slice(0, 10)}.csv`, invoicesToCsv(invoices))}
            >
              <Download size={14} /> Excel (CSV)
            </button>
          ) : null}
        </div>
        {error ? <p className="form-error">{error}</p> : null}
        {invoices === null && !error ? <p className="zone-copy">Loading…</p> : null}
        {invoices && invoices.length === 0 ? (
          <p className="zone-copy">No invoices yet. One is created automatically when a payment is approved.</p>
        ) : null}
        {invoices && invoices.length > 0 ? (
          <div className="admin-table-wrap">
            <table className="admin-user-table billing-history-table">
              <thead>
                <tr>
                  <th>Invoice no</th>
                  <th>Date</th>
                  <th>Item</th>
                  <th>Period</th>
                  <th className="num">Amount</th>
                  <th>Method</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {invoices.map((inv) => (
                  <tr key={inv.id}>
                    <td className="mono">{inv.invoiceNo}</td>
                    <td>{formatDate(inv.issuedAt)}</td>
                    <td>{inv.description}</td>
                    <td>{periodLabel(inv)}</td>
                    <td className="num">{formatInr(inv.amountInr)}</td>
                    <td>
                      <span className={`bh-chip ${inv.method === 'complimentary' ? 'bh-free' : 'bh-paid'}`}>{methodLabel(inv)}</span>
                    </td>
                    <td>
                      <Link className="bh-link" href={`/billing/invoices/${inv.id}`} target="_blank">
                        <FileText size={14} /> View / PDF
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
      </section>

      <section className="section-panel billing-history">
        <span className="eyebrow">PAYMENTS</span>
        <h2>Payment history</h2>
        {payments.length === 0 ? (
          <p className="zone-copy">No UPI payments submitted yet.</p>
        ) : (
          <div className="admin-table-wrap">
            <table className="admin-user-table billing-history-table">
              <thead>
                <tr>
                  <th>Submitted</th>
                  <th>Plan / add-on</th>
                  <th className="num">Amount</th>
                  <th>UTR</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {payments.map((p) => (
                  <tr key={p.id}>
                    <td>{formatDate(p.createdAt)}</td>
                    <td>
                      {p.planId.toUpperCase()}
                      {p.kind === 'addon' ? ' (add-on)' : ''}
                    </td>
                    <td className="num">{p.amountInr ? formatInr(p.amountInr) : '—'}</td>
                    <td className="mono">{p.utr}</td>
                    <td>
                      <span className={`bh-chip bh-${p.status}`}>{STATUS_LABEL[p.status] ?? p.status}</span>
                      {p.status === 'rejected' && p.reviewNote ? <small className="bh-note">{p.reviewNote}</small> : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}

'use client';

import Link from 'next/link';
import { ArrowLeft, Printer } from 'lucide-react';
import { formatDate, formatInr, methodLabel, periodLabel, type Invoice } from '@/lib/invoices';

/** A4-friendly invoice / payment receipt. "Download PDF" uses the browser's Save as PDF. */
export function InvoiceDocument({ invoice, backHref }: { invoice: Invoice; backHref: string }) {
  const s = invoice.seller;
  const complimentary = invoice.method === 'complimentary';
  return (
    <main className="invoice-page">
      <div className="invoice-toolbar no-print">
        <Link href={backHref} className="invoice-back">
          <ArrowLeft size={15} /> Back
        </Link>
        <button type="button" className="lab-primary-btn" onClick={() => window.print()}>
          <Printer size={15} /> Download PDF / Print
        </button>
      </div>

      <article className="invoice-sheet" aria-label={`Invoice ${invoice.invoiceNo}`}>
        <header className="invoice-top">
          <div>
            <h1>{s.name || 'Trade Nexus AI'}</h1>
            {s.address ? <p className="invoice-pre">{s.address}</p> : null}
            <p>
              {[s.email, s.phone].filter(Boolean).join(' · ')}
              {s.pan ? <><br />PAN: {s.pan}</> : null}
            </p>
          </div>
          <div className="invoice-title">
            <span className="invoice-kind">{complimentary ? 'RECEIPT' : 'INVOICE'}</span>
            <span className="invoice-paid">{complimentary ? 'COMPLIMENTARY' : 'PAID'}</span>
          </div>
        </header>

        <section className="invoice-meta">
          <div>
            <small>Billed to</small>
            <strong>{invoice.customerName}</strong>
            <span>{invoice.customerEmail}</span>
          </div>
          <div className="invoice-meta-right">
            <p><small>Invoice no</small><b>{invoice.invoiceNo}</b></p>
            <p><small>Date</small><b>{formatDate(invoice.issuedAt)}</b></p>
            <p><small>Payment</small><b>{methodLabel(invoice)}</b></p>
            {invoice.utr ? <p><small>UTR</small><b>{invoice.utr}</b></p> : null}
          </div>
        </section>

        <table className="invoice-lines">
          <thead>
            <tr>
              <th>Description</th>
              <th>Period</th>
              <th className="num">Amount</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>
                {invoice.description}
                {invoice.note ? <small className="invoice-note">{invoice.note}</small> : null}
              </td>
              <td>{periodLabel(invoice)}</td>
              <td className="num">{formatInr(invoice.amountInr)}</td>
            </tr>
          </tbody>
          <tfoot>
            <tr>
              <td colSpan={2}>Total</td>
              <td className="num">
                {formatInr(invoice.amountInr)}
                {invoice.amountUsd > 0 ? <small> (${invoice.amountUsd} USD)</small> : null}
              </td>
            </tr>
            <tr className="invoice-paid-row">
              <td colSpan={2}>{complimentary ? 'Given free of charge by the owner' : 'Amount paid'}</td>
              <td className="num">{formatInr(complimentary ? 0 : invoice.amountInr)}</td>
            </tr>
          </tfoot>
        </table>

        <footer className="invoice-foot">
          <p>Not registered under GST; no GST is charged.</p>
          {s.footer ? <p className="invoice-pre">{s.footer}</p> : null}
          <p>This is a computer-generated document and needs no signature.</p>
        </footer>
      </article>
    </main>
  );
}

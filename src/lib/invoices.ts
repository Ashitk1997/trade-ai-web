/** Invoice / payment receipt as returned by the API (no GST). */
export type Invoice = {
  id: string;
  invoiceNo: string;
  financialYear: string;
  userId: string;
  customerName: string;
  customerEmail: string;
  kind: 'plan' | 'addon';
  planId: string;
  description: string;
  periodStart?: string;
  periodEnd?: string;
  amountInr: number;
  amountUsd: number;
  method: 'upi' | 'complimentary';
  source: 'payment' | 'owner_grant';
  utr?: string;
  payerName?: string;
  issuedAt: string;
  seller: { name: string; address: string; email: string; phone: string; pan: string; footer: string };
  note?: string;
  status: 'paid';
};

export type InvoiceSeller = Invoice['seller'];

export type PaymentHistoryRow = {
  id: string;
  planId: string;
  kind?: 'plan' | 'addon';
  amountInr: number;
  amountUsd: number;
  payerName?: string;
  utr: string;
  status: 'pending' | 'approved' | 'rejected' | string;
  reviewNote?: string;
  createdAt?: string;
};

export const formatInr = (n: number) =>
  `₹${Number(n ?? 0).toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;

export const formatDate = (d?: string) =>
  d ? new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : '—';

export function periodLabel(inv: Pick<Invoice, 'periodStart' | 'periodEnd'>): string {
  if (!inv.periodStart && !inv.periodEnd) return '—';
  return `${formatDate(inv.periodStart)} → ${formatDate(inv.periodEnd)}`;
}

export function methodLabel(inv: Pick<Invoice, 'method'>): string {
  return inv.method === 'complimentary' ? 'Complimentary (owner)' : 'UPI';
}

/** CSV that Excel opens directly (UTF-8 BOM so ₹ shows correctly). */
export function invoicesToCsv(rows: Invoice[]): string {
  const head = ['Invoice no', 'Date', 'Customer', 'Email', 'Item', 'Period from', 'Period to', 'Amount INR', 'Amount USD', 'Method', 'UTR'];
  const esc = (v: unknown) => {
    const s = v === undefined || v === null ? '' : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = rows.map((r) =>
    [
      r.invoiceNo,
      formatDate(r.issuedAt),
      r.customerName,
      r.customerEmail,
      r.description,
      r.periodStart ? formatDate(r.periodStart) : '',
      r.periodEnd ? formatDate(r.periodEnd) : '',
      r.amountInr,
      r.amountUsd,
      methodLabel(r),
      r.utr ?? '',
    ]
      .map(esc)
      .join(','),
  );
  return `﻿${[head.join(','), ...lines].join('\r\n')}`;
}

export function downloadText(filename: string, text: string, type = 'text/csv;charset=utf-8') {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

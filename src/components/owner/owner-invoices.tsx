'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { Building2, CalendarRange, Download, FileText, Gift, IndianRupee, Loader2, Save, Search } from 'lucide-react';
import { EmptyState, Metric, OwnerHeader, ownerFetch, RefreshButton, SectionHead, useOwnerData } from './owner-shared';
import { downloadText, formatDate, formatInr, invoicesToCsv, methodLabel, periodLabel, type Invoice, type InvoiceSeller } from '@/lib/invoices';

type InvoiceList = {
  rows: Invoice[];
  total: number;
  page: number;
  limit: number;
  totals: {
    count: number;
    paidCount: number;
    amountInr: number;
    amountUsd: number;
    byMonth: { month: string; count: number; amountInr: number; amountUsd: number }[];
  };
};

const PAGE_SIZE = 50;
const BASE = '/api/v1/admin/owner';

function monthLabel(key: string) {
  const [y, m] = key.split('-').map(Number);
  return new Date(y, (m || 1) - 1, 1).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
}

function buildQuery(f: { from: string; to: string; source: string; q: string }, page: number, limit: number) {
  const p = new URLSearchParams({ page: String(page), limit: String(limit) });
  if (f.from) p.set('from', f.from);
  if (f.to) p.set('to', f.to);
  if (f.source) p.set('source', f.source);
  if (f.q.trim()) p.set('q', f.q.trim());
  return p.toString();
}

/** Owner: every invoice issued (paid and complimentary), totals, CSV export and seller details. */
export function OwnerInvoices() {
  const [draft, setDraft] = useState({ from: '', to: '', source: '', q: '' });
  const [filters, setFilters] = useState(draft);
  const [page, setPage] = useState(1);
  const url = `${BASE}/invoices?${buildQuery(filters, page, PAGE_SIZE)}`;
  const { data, error, loading, reload } = useOwnerData<InvoiceList>(url);
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState('');
  const pages = data ? Math.max(1, Math.ceil(data.total / PAGE_SIZE)) : 1;

  function apply() {
    setPage(1);
    setFilters(draft);
  }

  async function exportCsv() {
    setExporting(true);
    setExportError('');
    try {
      const all: Invoice[] = [];
      for (let p = 1; p <= 100; p += 1) {
        const chunk = await ownerFetch<InvoiceList>(`${BASE}/invoices?${buildQuery(filters, p, 200)}`);
        all.push(...chunk.rows);
        if (all.length >= chunk.total || chunk.rows.length === 0) break;
      }
      downloadText(`invoices-${filters.from || 'all'}-${filters.to || new Date().toISOString().slice(0, 10)}.csv`, invoicesToCsv(all));
    } catch (e) {
      setExportError(e instanceof Error ? e.message : 'Export failed.');
    } finally {
      setExporting(false);
    }
  }

  return (
    <div className="owner-console">
      <OwnerHeader
        icon={<FileText size={20} />}
        eyebrow="INVOICES"
        title="Invoices & receipts"
        subtitle="Every paid and complimentary invoice, with totals and CSV export."
        actions={<>
          <button type="button" className="owner-btn" onClick={() => void exportCsv()} disabled={exporting || !data?.total}>
            {exporting ? <Loader2 className="spin" size={14} /> : <Download size={14} />} Excel (CSV)
          </button>
          <RefreshButton loading={loading} onClick={() => void reload()} />
        </>}
      />
      <section className="section-panel">

        <form
          className="inv-filters"
          onSubmit={(e) => {
            e.preventDefault();
            apply();
          }}
        >
          <label>
            From
            <input type="date" value={draft.from} onChange={(e) => setDraft({ ...draft, from: e.target.value })} />
          </label>
          <label>
            To
            <input type="date" value={draft.to} onChange={(e) => setDraft({ ...draft, to: e.target.value })} />
          </label>
          <label>
            Type
            <select value={draft.source} onChange={(e) => setDraft({ ...draft, source: e.target.value })}>
              <option value="">All</option>
              <option value="payment">Paid (UPI)</option>
              <option value="owner_grant">Complimentary</option>
            </select>
          </label>
          <label className="inv-search">
            Search
            <input
              type="search"
              placeholder="Invoice no, email, name, UTR…"
              value={draft.q}
              onChange={(e) => setDraft({ ...draft, q: e.target.value })}
            />
          </label>
          <button type="submit" className="owner-btn owner-btn-primary">
            <Search size={14} /> Apply
          </button>
        </form>

        {error ? <p className="form-error">{error}</p> : null}
        {exportError ? <p className="form-error">{exportError}</p> : null}

        {data ? (
          <div className="metrics-grid inv-metrics">
            <Metric icon={<FileText size={15} />} label="Invoices" value={data.totals.count} hint={`${data.totals.paidCount} paid · ${data.totals.count - data.totals.paidCount} complimentary`} />
            <Metric icon={<IndianRupee size={15} />} tone="ok" label="Collected (INR)" value={formatInr(data.totals.amountInr)} hint="UPI payments in this filter" />
            <Metric icon={<Gift size={15} />} label="Collected (USD list)" value={`$${data.totals.amountUsd.toLocaleString('en-US')}`} />
          </div>
        ) : null}

        {data && data.totals.byMonth.length > 0 ? (
          <div className="inv-months-wrap">
          <span className="owner-group-label"><CalendarRange size={12} /> By month</span>
          <div className="inv-months">
            {data.totals.byMonth.slice(0, 12).map((m) => (
              <div key={m.month} className="inv-month">
                <span>{monthLabel(m.month)}</span>
                <b>{formatInr(m.amountInr)}</b>
                <small>{m.count} invoice{m.count === 1 ? '' : 's'}</small>
              </div>
            ))}
          </div>
          </div>
        ) : null}

        {data && data.rows.length === 0 ? <EmptyState>No invoices match these filters.</EmptyState> : null}
        {data && data.rows.length > 0 ? (
          <div className="admin-table-wrap">
            <div className="owner-scroll">
            <table className="admin-user-table billing-history-table">
              <thead>
                <tr>
                  <th>Invoice no</th>
                  <th>Date</th>
                  <th>Customer</th>
                  <th>Item</th>
                  <th>Period</th>
                  <th className="num">Amount</th>
                  <th>Method / UTR</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {data.rows.map((inv) => (
                  <tr key={inv.id}>
                    <td className="mono">{inv.invoiceNo}</td>
                    <td>{formatDate(inv.issuedAt)}</td>
                    <td>
                      {inv.customerName}
                      <small className="bh-note">{inv.customerEmail}</small>
                    </td>
                    <td>{inv.description}</td>
                    <td>{periodLabel(inv)}</td>
                    <td className="num">{formatInr(inv.amountInr)}</td>
                    <td>
                      <span className={`bh-chip ${inv.method === 'complimentary' ? 'bh-free' : 'bh-paid'}`}>{methodLabel(inv)}</span>
                      {inv.utr ? <small className="bh-note mono">{inv.utr}</small> : null}
                    </td>
                    <td>
                      <Link className="bh-link" href={`/billing/invoices/${inv.id}`} target="_blank">
                        <FileText size={14} /> View
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
          </div>
        ) : null}

        {pages > 1 ? (
          <div className="owner-pager">
            <button type="button" className="owner-btn" disabled={page <= 1} onClick={() => setPage(page - 1)}>
              Prev
            </button>
            <span>
              Page {page} of {pages}
            </span>
            <button type="button" className="owner-btn" disabled={page >= pages} onClick={() => setPage(page + 1)}>
              Next
            </button>
          </div>
        ) : null}
      </section>

      <SellerSettings />
    </div>
  );
}

const EMPTY_SELLER: InvoiceSeller = { name: '', address: '', email: '', phone: '', pan: '', footer: '' };

function SellerSettings() {
  const { data, error, reload } = useOwnerData<InvoiceSeller>(`${BASE}/invoice-settings`);
  const [form, setForm] = useState<InvoiceSeller>(EMPTY_SELLER);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [saveError, setSaveError] = useState('');

  useEffect(() => {
    if (data) setForm({ ...EMPTY_SELLER, ...data });
  }, [data]);

  const dirty = useMemo(() => !!data && JSON.stringify({ ...EMPTY_SELLER, ...data }) !== JSON.stringify(form), [data, form]);

  async function save() {
    setSaving(true);
    setMessage('');
    setSaveError('');
    try {
      await ownerFetch(`${BASE}/invoice-settings`, { method: 'PUT', body: form });
      setMessage('Saved. New invoices will use these details; issued invoices keep their copy.');
      await reload();
    } catch (e) {
      setSaveError(e instanceof Error ? e.message : 'Save failed.');
    } finally {
      setSaving(false);
    }
  }

  const field = (key: keyof InvoiceSeller, label: string, opts?: { area?: boolean; placeholder?: string }) => (
    <label className={opts?.area ? 'inv-wide' : undefined}>
      {label}
      {opts?.area ? (
        <textarea rows={3} value={form[key]} placeholder={opts.placeholder} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
      ) : (
        <input value={form[key]} placeholder={opts?.placeholder} onChange={(e) => setForm({ ...form, [key]: e.target.value })} />
      )}
    </label>
  );

  return (
    <section className="section-panel">
      <SectionHead icon={<Building2 size={16} />} eyebrow="SELLER DETAILS" title="Printed on every new invoice" />
      {error ? <p className="form-error">{error}</p> : null}
      <div className="inv-settings">
        {field('name', 'Business name', { placeholder: 'Trade Nexus AI' })}
        {field('email', 'Email')}
        {field('phone', 'Phone')}
        {field('pan', 'PAN (optional)')}
        {field('address', 'Address', { area: true })}
        {field('footer', 'Footer note (optional)', { area: true, placeholder: 'Thank you for your business.' })}
      </div>
      {saveError ? <p className="form-error">{saveError}</p> : null}
      {message ? <p className="inv-saved">{message}</p> : null}
      <button type="button" className="owner-btn owner-btn-primary" disabled={saving || !dirty} onClick={() => void save()}>
        {saving ? <Loader2 className="spin" size={14} /> : <Save size={14} />} Save details
      </button>
    </section>
  );
}

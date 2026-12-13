'use client';

import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Loader2, RefreshCw } from 'lucide-react';

/** JSON fetch for owner routes. Throws the API message on error. */
export async function ownerFetch<T>(url: string, init?: { method?: string; body?: unknown }): Promise<T> {
  const response = await fetch(url, {
    method: init?.method ?? 'GET',
    cache: 'no-store',
    headers: init?.body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
    body: init?.body !== undefined ? JSON.stringify(init.body) : undefined,
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = (payload as { message?: string | string[] }).message;
    throw new Error(Array.isArray(message) ? message.join(' · ') : message ?? `Request failed (${response.status}).`);
  }
  return payload as T;
}

/** Load data on mount and on demand. */
export function useOwnerData<T>(url: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const reload = useCallback(async () => {
    if (!url) return;
    setLoading(true);
    setError('');
    try {
      setData(await ownerFetch<T>(url));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Load failed.');
    } finally {
      setLoading(false);
    }
  }, [url]);
  useEffect(() => {
    void reload();
  }, [reload]);
  return { data, error, loading, reload, setData };
}

export function RefreshButton({ loading, onClick }: { loading: boolean; onClick: () => void }) {
  return (
    <button type="button" className="owner-btn" onClick={onClick} disabled={loading}>
      {loading ? <Loader2 className="spin" size={14} /> : <RefreshCw size={14} />} Refresh
    </button>
  );
}

export function Metric({ label, value, hint, tone, icon }: { label: string; value: ReactNode; hint?: string; tone?: 'warn' | 'ok'; icon?: ReactNode }) {
  return (
    <article className={`metric-panel owner-metric${tone === 'warn' ? ' owner-metric-warn' : tone === 'ok' ? ' owner-metric-ok' : ''}`}>
      <div className="metric-top">
        <span>{label}</span>
        {icon ? <span className="owner-metric-icon">{icon}</span> : null}
      </div>
      <strong>{value}</strong>
      {hint ? <small>{hint}</small> : null}
    </article>
  );
}

export const inr = (n: number | null | undefined) =>
  n == null ? '—' : `₹${Math.round(n).toLocaleString('en-IN')}`;
export const usd = (n: number | null | undefined, currency = 'USD') =>
  n == null ? '—' : `${currency === 'USD' ? '$' : `${currency} `}${Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
export const when = (d: string | null | undefined) => (d ? new Date(d).toLocaleString() : '—');
export const day = (d: string | null | undefined) => (d ? new Date(d).toLocaleDateString() : '—');

export type Paged<T> = { items: T[]; page: number; limit: number; total: number; pages: number };

export function Pager({ data, onPage }: { data: Paged<unknown> | null; onPage: (page: number) => void }) {
  if (!data || data.pages <= 1) return null;
  return (
    <div className="owner-pager">
      <button type="button" className="owner-btn" disabled={data.page <= 1} onClick={() => onPage(data.page - 1)}>
        Prev
      </button>
      <span>
        Page {data.page} / {data.pages} · {data.total} total
      </span>
      <button type="button" className="owner-btn" disabled={data.page >= data.pages} onClick={() => onPage(data.page + 1)}>
        Next
      </button>
    </div>
  );
}

export type PillTone = 'ok' | 'warn' | 'bad' | 'muted';

/** Map a status word to a colour: green ok, amber in-between, red failure. */
export function toneOf(status: string | null | undefined): PillTone {
  const s = (status ?? '').toLowerCase();
  if (['connected', 'active', 'approved', 'success', 'trialing', 'ok', 'running', 'placed', 'recovered', 'paid', 'yes'].includes(s)) return 'ok';
  if (['disconnected', 'error', 'failed', 'rejected', 'past_due', 'canceled', 'cancelled', 'suspended', 'expired', 'unknown', 'not_found', 'unresolved', 'needs_check'].includes(s)) return 'bad';
  if (!s || s === '—') return 'muted';
  return 'warn';
}

export function Pill({ tone, children }: { tone?: PillTone; children: ReactNode }) {
  return <span className={`ocd-chip ocd-chip-${tone ?? 'muted'}`}>{children}</span>;
}

/** Page header card used by every owner section. */
export function OwnerHeader({ eyebrow, title, subtitle, icon, actions }: { eyebrow: string; title: string; subtitle?: ReactNode; icon?: ReactNode; actions?: ReactNode }) {
  return (
    <section className="section-panel owner-hero">
      <div className="owner-hero-main">
        {icon ? <span className="owner-hero-icon">{icon}</span> : null}
        <div>
          <span className="eyebrow">{eyebrow}</span>
          <h2>{title}</h2>
          {subtitle ? <p className="zone-copy">{subtitle}</p> : null}
        </div>
      </div>
      {actions ? <div className="owner-filters">{actions}</div> : null}
    </section>
  );
}

/** Section title row inside a card. */
export function SectionHead({ eyebrow, title, subtitle, icon, actions }: { eyebrow: string; title?: string; subtitle?: ReactNode; icon?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="owner-section-head">
      <div className="owner-section-title">
        {icon ? <span className="owner-section-icon">{icon}</span> : null}
        <div>
          <span className="eyebrow">{eyebrow}</span>
          {title ? <h3>{title}</h3> : null}
          {subtitle ? <p className="zone-copy">{subtitle}</p> : null}
        </div>
      </div>
      {actions ? <div className="owner-filters">{actions}</div> : null}
    </div>
  );
}

export function EmptyState({ children }: { children: ReactNode }) {
  return <p className="owner-empty">{children}</p>;
}

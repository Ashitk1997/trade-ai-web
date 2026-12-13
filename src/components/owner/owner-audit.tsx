'use client';

import { useState } from 'react';
import { History, ShieldCheck } from 'lucide-react';
import { EmptyState, Pager, Pill, RefreshButton, SectionHead, toneOf, useOwnerData, when, type Paged } from './owner-shared';

type AdminAction = { id: string; action: string; actorEmail: string; targetUserId?: string; details: Record<string, unknown>; createdAt?: string };
type TradingAction = { id: string; actorId: string; actorRole: string | null; action: string; accountId: string | null; outcome: string; statusCode: number | null; error: string | null; createdAt: string };

export function OwnerAudit() {
  const admin = useOwnerData<AdminAction[]>('/api/admin/audit?limit=50');
  const [outcome, setOutcome] = useState('');
  const [page, setPage] = useState(1);
  const trading = useOwnerData<Paged<TradingAction>>(`/api/v1/admin/audit/trading?limit=50&page=${page}${outcome ? `&outcome=${outcome}` : ''}`);

  return (
    <div className="owner-console">
      <section className="section-panel admin-table-wrap">
        <SectionHead
          icon={<ShieldCheck size={16} />}
          eyebrow="OWNER / ADMIN ACTIONS"
          title="Plan, add-on, payment and role changes"
          actions={<RefreshButton loading={admin.loading} onClick={() => void admin.reload()} />}
        />
        {admin.error && <p className="form-error">{admin.error}</p>}
        <div className="owner-scroll">
        <table className="admin-user-table">
          <thead><tr><th>Time</th><th>Action</th><th>By</th><th>Customer</th><th>Details</th></tr></thead>
          <tbody>
            {(admin.data ?? []).map((a) => (
              <tr key={a.id}>
                <td className="owner-mono">{when(a.createdAt)}</td>
                <td><span className="owner-action-tag">{a.action}</span></td>
                <td>{a.actorEmail}</td>
                <td className="owner-mono">{a.targetUserId ? `…${a.targetUserId.slice(-6)}` : '—'}</td>
                <td><code className="owner-code">{summarize(a.details)}</code></td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
        {admin.data && admin.data.length === 0 && <EmptyState>No admin actions yet.</EmptyState>}
      </section>

      <section className="section-panel admin-table-wrap">
        <SectionHead
          icon={<History size={16} />}
          eyebrow="TRADING ACTIONS"
          title="Customer changes to accounts, auto-trade and signals"
          actions={<>
            <select value={outcome} onChange={(e) => { setOutcome(e.target.value); setPage(1); }}>
              <option value="">All</option>
              <option value="error">Errors</option>
              <option value="success">Success</option>
            </select>
            <RefreshButton loading={trading.loading} onClick={() => void trading.reload()} />
          </>}
        />
        {trading.error && <p className="form-error">{trading.error}</p>}
        <div className="owner-scroll">
        <table className="admin-user-table">
          <thead><tr><th>Time</th><th>Action</th><th>Customer</th><th>Outcome</th><th>Error</th></tr></thead>
          <tbody>
            {(trading.data?.items ?? []).map((t) => (
              <tr key={t.id}>
                <td className="owner-mono">{when(t.createdAt)}</td>
                <td><ActionCell action={t.action} /></td>
                <td className="owner-mono">…{t.actorId.slice(-6)}</td>
                <td><Pill tone={toneOf(t.outcome)}>{t.outcome}{t.statusCode ? ` · ${t.statusCode}` : ''}</Pill></td>
                <td className="owner-error-cell">{t.error ?? '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
        {trading.data && trading.data.items.length === 0 && <EmptyState>No trading actions match.</EmptyState>}
        <Pager data={trading.data} onPage={setPage} />
      </section>
    </div>
  );
}

function ActionCell({ action }: { action: string }) {
  const i = action.indexOf(' ');
  if (i <= 0) return <span className="owner-mono">{action}</span>;
  const method = action.slice(0, i);
  return (
    <span className="owner-http">
      <span className={`ocd-method ocd-method-${method.toLowerCase()}`}>{method}</span>
      <span className="owner-mono">{action.slice(i + 1)}</span>
    </span>
  );
}

function summarize(details: Record<string, unknown>) {
  const text = JSON.stringify(details ?? {});
  return text.length > 160 ? `${text.slice(0, 160)}…` : text;
}

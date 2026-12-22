'use client';

import { useCallback, useEffect, useState } from 'react';
import { History, Loader2, RefreshCw, Search, Users } from 'lucide-react';
import { Pill, SectionHead, toneOf } from './owner/owner-shared';
import type { SessionUser } from '@/lib/session';
import { PaymentRequestsReview } from './payment-requests-review';

type ManagedUser = {
  id: string;
  email: string;
  role: 'user' | 'admin' | 'super_admin';
  suspended: boolean;
  planId: string;
  subscriptionStatus: string;
  brokerAccounts: number;
  createdAt?: string;
};

type AuditRow = {
  id: string;
  action: string;
  actorEmail: string;
  targetUserId?: string;
  details?: Record<string, unknown>;
  createdAt?: string;
};

export function SuperAdminConsole({ user }: { user: SessionUser }) {
  const [rows, setRows] = useState<ManagedUser[]>([]);
  const [audit, setAudit] = useState<AuditRow[]>([]);
  const [q, setQ] = useState('');
  const [busyId, setBusyId] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({ limit: '50' });
      if (q.trim()) params.set('q', q.trim());
      const [userRes, auditRes] = await Promise.all([
        fetch(`/api/admin/users?${params}`, { cache: 'no-store' }),
        fetch('/api/admin/audit?limit=30', { cache: 'no-store' }),
      ]);
      if (!userRes.ok) {
        const body = await userRes.json().catch(() => ({}));
        throw new Error(body.message ?? 'User list denied.');
      }
      const userPayload = (await userRes.json()) as { users?: ManagedUser[] };
      setRows(userPayload.users ?? []);
      if (auditRes.ok) {
        setAudit((await auditRes.json()) as AuditRow[]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Load failed.');
    } finally {
      setLoading(false);
    }
  }, [q]);

  useEffect(() => {
    void load();
  }, [load]);

  async function patchUser(
    targetId: string,
    path: 'role' | 'subscription' | 'suspended',
    body: Record<string, unknown>,
  ) {
    setBusyId(targetId);
    try {
      const response = await fetch(`/api/admin/users/${targetId}/${path}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (!response.ok) {
        const payload = await response.json().catch(() => ({}));
        throw new Error(payload.message ?? 'Update failed.');
      }
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Update failed.');
    } finally {
      setBusyId('');
    }
  }

  return (
    <div className="admin-console">
      <PaymentRequestsReview />
      <section className="section-panel admin-console-toolbar owner-hero owner-hero-stack">
        <div className="owner-hero-main">
          <span className="owner-hero-icon"><Users size={20} /></span>
          <div>
            <span className="eyebrow">SUPER ADMIN</span>
            <h2>Platform users</h2>
            <p className="zone-copy">
              Signed in as <b>{user.email}</b> — manage roles, plans, and account access for all tenants.
            </p>
          </div>
        </div>
        <div className="admin-search-row">
          <Search size={16} />
          <input
            type="search"
            placeholder="Filter by email"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void load();
            }}
          />
          <button type="button" className="owner-btn" onClick={() => void load()} disabled={loading}>
            {loading ? <Loader2 className="spin" size={14} /> : <RefreshCw size={14} />} Refresh
          </button>
        </div>
        {error && <p className="ocd-alert ocd-alert-bad">{error}</p>}
      </section>

      <section className="section-panel admin-table-wrap">
        {loading && rows.length === 0 ? (
          <p className="zone-copy">
            <Loader2 className="spin" size={14} /> Loading users…
          </p>
        ) : (
          <div className="owner-scroll">
          <table className="admin-user-table">
            <thead>
              <tr>
                <th>Email</th>
                <th>Role</th>
                <th>Plan</th>
                <th>MT5</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => {
                const isSelf = row.id === user.id;
                return (
                  <tr key={row.id} className={row.suspended ? 'admin-row-suspended' : ''}>
                    <td>
                      <span className="owner-user">
                        <span className="owner-user-avatar" aria-hidden>{row.email ? row.email[0].toUpperCase() : '?'}</span>
                        <span className="owner-cell-stack"><strong>{row.email}</strong>{isSelf && <small className="owner-muted">you</small>}</span>
                      </span>
                    </td>
                    <td>
                      <select
                        value={row.role}
                        disabled={isSelf || busyId === row.id}
                        onChange={(e) =>
                          void patchUser(row.id, 'role', {
                            role: e.target.value,
                          })
                        }
                      >
                        <option value="user">User</option>
                        <option value="admin">Admin</option>
                        <option value="super_admin">Super admin</option>
                      </select>
                    </td>
                    <td>
                      <select
                        value={row.planId}
                        disabled={busyId === row.id}
                        onChange={(e) =>
                          void patchUser(row.id, 'subscription', {
                            planId: e.target.value,
                          })
                        }
                      >
                        <option value="starter">Starter</option>
                        <option value="pro">Pro</option>
                        <option value="nexus">Nexus</option>
                      </select>
                    </td>
                    <td className="owner-mono">{row.brokerAccounts}</td>
                    <td>{row.suspended ? <Pill tone="bad">Banned</Pill> : <Pill tone={toneOf(row.subscriptionStatus)}>{row.subscriptionStatus}</Pill>}</td>
                    <td>
                      {!isSelf && (
                        <button
                          type="button"
                          className={`owner-btn ${row.suspended ? 'owner-btn-primary' : 'owner-btn-bad'}`}
                          disabled={busyId === row.id}
                          onClick={() => {
                            if (!row.suspended && !window.confirm('Ban this user? They are signed out everywhere and everything they run is stopped.')) return;
                            void patchUser(row.id, 'suspended', { suspended: !row.suspended });
                          }}
                        >
                          {row.suspended ? 'Unban' : 'Ban'}
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          </div>
        )}
      </section>

      {audit.length > 0 && (
        <section className="section-panel">
          <SectionHead icon={<History size={16} />} eyebrow="AUDIT LOG" title="Recent admin actions" />
          <ul className="owner-audit-list">
            {audit.map((entry) => (
              <li key={entry.id}>
                <span className="owner-action-tag">{entry.action}</span>
                <span className="owner-audit-by">by {entry.actorEmail}{entry.targetUserId ? ` → user …${entry.targetUserId.slice(-6)}` : ''}</span>
                {entry.createdAt ? <time className="owner-mono owner-muted">{new Date(entry.createdAt).toLocaleString()}</time> : null}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
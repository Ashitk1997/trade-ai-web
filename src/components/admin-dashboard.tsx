'use client';

import { useEffect, useState } from 'react';
import { Activity, Crown, Shield, Users, WalletCards } from 'lucide-react';
import type { SessionUser } from '@/lib/session';
import { SuperAdminConsole } from './super-admin-console';

type Overview = {
  platform?: string;
  totals?: {
    users?: number;
    brokerAccounts?: number;
    activeAutoTradeSessions?: number;
    activeStrategyAssignments?: number;
    paidSubscriptions?: number;
    superAdmins?: number;
  };
};

export function AdminDashboard({ user }: { user: SessionUser }) {
  const isSuper = user.role === 'super_admin';
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    fetch('/api/admin/overview', { cache: 'no-store' })
      .then(async (r) => {
        if (!r.ok) {
          const body = await r.json().catch(() => ({}));
          throw new Error(body.message ?? 'Admin API denied.');
        }
        return r.json();
      })
      .then(setData)
      .catch((err: Error) => setError(err.message));
  }, []);

  if (error) {
    return <p className="form-error">{error}</p>;
  }

  const t = data?.totals ?? {};

  const tiles = [
    { label: 'Users', value: t.users ?? '—', icon: Users },
    { label: 'Broker accounts', value: t.brokerAccounts ?? '—', icon: WalletCards },
    { label: 'Auto sessions', value: t.activeAutoTradeSessions ?? '—', icon: Activity },
    { label: 'Active assignments', value: t.activeStrategyAssignments ?? '—', icon: Shield },
    { label: 'Paid plans', value: t.paidSubscriptions ?? '—', icon: Shield },
    { label: 'Super admins', value: t.superAdmins ?? '—', icon: Crown },
  ];

  return (
    <div className="admin-layout">
      <section className="metrics-grid">
        {tiles.map(({ label, value, icon: Icon }) => (
          <article className="metric-panel" key={label}>
            <div className="metric-top">
              <span>{label}</span>
              <Icon size={16} />
            </div>
            <strong>{value}</strong>
            <small>{data?.platform ?? 'Trade Nexus AI'}</small>
          </article>
        ))}
      </section>
      {isSuper ? <SuperAdminConsole user={user} /> : (
        <p className="billing-note">Read-only overview. Super admin role is required to manage users.</p>
      )}
    </div>
  );
}
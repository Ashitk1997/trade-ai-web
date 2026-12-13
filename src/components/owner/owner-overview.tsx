'use client';

import Link from 'next/link';
import {
  Activity, AlertTriangle, ArrowRight, Bot, CalendarClock, CheckCircle2, IndianRupee, LayoutDashboard, PieChart, Send, Server, ServerCog, TrendingUp, UserCheck, UserX, Users, Wallet,
} from 'lucide-react';
import { day, EmptyState, inr, Metric, OwnerHeader, Pill, RefreshButton, SectionHead, usd, useOwnerData } from './owner-shared';

type Overview = {
  generatedAt: string;
  customers: { total: number; suspended: number; byStatus: Record<string, number>; byPlan: Record<string, number> };
  revenue: {
    currency: string;
    thisMonth: { amountInr: number; payments: number };
    lastMonth: { amountInr: number; payments: number };
    pendingRequests: number;
  };
  mrpc: { month: string; currency: string; totalConnectedHours: number; totalEstimatedCost: number } | null;
  live: { terminals: Record<string, number>; autoTradeSessionsOn: number; telegramConnected: number; telegramAutoTradeOn: number };
  attention: {
    orderIntentsNeedingCheck: number;
    terminalsInError: number;
    pendingPayments: number;
    expiringIn7Days: number;
    expiring: Array<{ customerId: string; email: string | null; kind: string; planId: string; endsAt: string }>;
    telegramSignalsFailed24h: number;
    tradingActionErrors24h: number;
  };
  server: { uptimeSeconds: number; memoryMb: { rss: number; heapUsed: number } };
};

export function OwnerOverview() {
  const { data, error, loading, reload } = useOwnerData<Overview>('/api/v1/admin/owner/overview');
  const a = data?.attention;
  const attention = a
    ? [
        { n: a.orderIntentsNeedingCheck, label: 'automated orders need a manual check', href: '/owner/operations' },
        { n: a.terminalsInError, label: 'MT5 terminals in error', href: '/owner/operations' },
        { n: a.pendingPayments, label: 'UPI payments waiting for approval', href: '/owner/payments' },
        { n: a.expiringIn7Days, label: 'plans / add-ons ending in 7 days', href: '/owner/customers' },
        { n: a.telegramSignalsFailed24h, label: 'Telegram signal executions failed (24 h)', href: '/owner/operations' },
        { n: a.tradingActionErrors24h, label: 'failed trading actions (24 h)', href: '/owner/audit' },
      ].filter((x) => x.n > 0)
    : [];
  const margin = data?.mrpc && data.mrpc.currency === 'INR' ? data.revenue.thisMonth.amountInr - data.mrpc.totalEstimatedCost : null;

  const planEntries = data ? Object.entries(data.customers.byPlan).sort((x, y) => y[1] - x[1]) : [];
  const planTotal = planEntries.reduce((sum, [, n]) => sum + n, 0);

  return (
    <div className="owner-console">
      <OwnerHeader
        icon={<LayoutDashboard size={20} />}
        eyebrow="OWNER DASHBOARD"
        title="Business overview"
        subtitle={data ? `Updated ${new Date(data.generatedAt).toLocaleTimeString()}` : 'Customers, revenue, costs and live trading at a glance.'}
        actions={<RefreshButton loading={loading} onClick={() => void reload()} />}
      />
      {error && <p className="ocd-alert ocd-alert-bad">{error}</p>}
      {data && (
        <>
          <div className="owner-metric-group">
            <span className="owner-group-label">Customers</span>
            <section className="metrics-grid">
              <Metric icon={<Users size={15} />} label="Customers" value={data.customers.total} hint={`${data.customers.suspended} suspended`} />
              <Metric icon={<UserCheck size={15} />} label="Active" value={data.customers.byStatus.active ?? 0} hint={`${data.customers.byStatus.trialing ?? 0} on trial`} tone="ok" />
              <Metric icon={<UserX size={15} />} label="Expired" value={data.customers.byStatus.past_due ?? 0} hint="renewal needed" tone={(data.customers.byStatus.past_due ?? 0) > 0 ? 'warn' : undefined} />
              <Metric icon={<CalendarClock size={15} />} label="Ending in 7 days" value={data.attention.expiringIn7Days} hint="plans and add-ons" tone={data.attention.expiringIn7Days > 0 ? 'warn' : undefined} />
            </section>
          </div>

          <div className="owner-metric-group">
            <span className="owner-group-label">Money</span>
            <section className="metrics-grid">
              <Metric icon={<IndianRupee size={15} />} label="Revenue this month" value={inr(data.revenue.thisMonth.amountInr)} hint={`${data.revenue.thisMonth.payments} UPI payments · last month ${inr(data.revenue.lastMonth.amountInr)}`} tone="ok" />
              <Metric
                icon={<Wallet size={15} />}
                label="MRPC cost (estimate)"
                value={data.mrpc ? usd(data.mrpc.totalEstimatedCost, data.mrpc.currency) : '—'}
                hint={data.mrpc ? `${data.mrpc.totalConnectedHours} terminal-hours · ${data.mrpc.month}` : 'not configured'}
              />
              {margin !== null && <Metric icon={<TrendingUp size={15} />} label="Margin (estimate)" value={inr(margin)} hint="UPI revenue − MRPC estimate" tone={margin >= 0 ? 'ok' : 'warn'} />}
              <Metric icon={<CheckCircle2 size={15} />} label="Payments waiting" value={data.revenue.pendingRequests} hint="UPI approvals" tone={data.revenue.pendingRequests > 0 ? 'warn' : undefined} />
            </section>
          </div>

          <div className="owner-metric-group">
            <span className="owner-group-label">Live trading</span>
            <section className="metrics-grid">
              <Metric icon={<Server size={15} />} label="Terminals connected" value={data.live.terminals.connected ?? 0} hint={`${data.live.terminals.error ?? 0} in error · ${data.live.terminals.reconnecting ?? 0} reconnecting`} tone={(data.live.terminals.error ?? 0) > 0 ? 'warn' : 'ok'} />
              <Metric icon={<Bot size={15} />} label="Auto-trade on" value={data.live.autoTradeSessionsOn} hint="strategy sessions" />
              <Metric icon={<Send size={15} />} label="Telegram auto-trade" value={data.live.telegramAutoTradeOn} hint={`${data.live.telegramConnected} Telegram connected`} />
              <Metric icon={<ServerCog size={15} />} label="Server" value={`${Math.round(data.server.uptimeSeconds / 3600)} h up`} hint={`memory ${data.server.memoryMb.rss} MB`} />
            </section>
          </div>

          <div className="owner-two-col">
            <section className="section-panel">
              <SectionHead icon={<AlertTriangle size={16} />} eyebrow="NEEDS ATTENTION" title={attention.length === 0 ? 'All clear' : `${attention.length} item${attention.length === 1 ? '' : 's'} to check`} />
              {attention.length === 0 ? (
                <div className="owner-all-clear"><CheckCircle2 size={22} /> Nothing needs attention right now.</div>
              ) : (
                <ul className="owner-attention">
                  {attention.map((x) => (
                    <li key={x.label}>
                      <Link href={x.href}>
                        <span className="owner-attention-n">{x.n}</span>
                        <span className="owner-attention-label">{x.label}</span>
                        <ArrowRight size={14} />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="section-panel">
              <SectionHead icon={<PieChart size={16} />} eyebrow="PLANS" title="Customers by plan" />
              {planEntries.length === 0 ? <EmptyState>No subscriptions yet.</EmptyState> : (
                <ul className="owner-bars">
                  {planEntries.map(([plan, n]) => (
                    <li key={plan}>
                      <div className="owner-bar-label"><span>{plan}</span><b>{n}</b></div>
                      <div className="owner-bar-track"><span style={{ width: `${planTotal ? Math.max(4, (n / planTotal) * 100) : 0}%` }} /></div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          {data.attention.expiring.length > 0 && (
            <section className="section-panel admin-table-wrap">
              <SectionHead icon={<Activity size={16} />} eyebrow="ENDING SOON" title="Plans and add-ons ending in 7 days" />
              <div className="owner-scroll">
              <table className="admin-user-table">
                <thead>
                  <tr><th>Customer</th><th>Plan / add-on</th><th>Ends</th></tr>
                </thead>
                <tbody>
                  {data.attention.expiring.map((row) => (
                    <tr key={`${row.customerId}-${row.planId}`}>
                      <td><Link className="owner-link" href={`/owner/customers?customer=${row.customerId}`}>{row.email ?? row.customerId}</Link></td>
                      <td><Pill tone={row.kind === 'addon' ? 'muted' : 'ok'}>{row.planId}{row.kind === 'addon' ? ' · add-on' : ''}</Pill></td>
                      <td className="owner-mono">{day(row.endsAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}

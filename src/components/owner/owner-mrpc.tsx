'use client';

import { useState } from 'react';
import { Activity, Clock, Cpu, Gauge, Loader2, Receipt, Scale, Wallet } from 'lucide-react';
import { day, EmptyState, Metric, OwnerHeader, ownerFetch, Pill, RefreshButton, SectionHead, usd, useOwnerData, type Paged } from './owner-shared';

type Wallet = {
  currency: string;
  providerReportedBalance: number | null;
  providerBalanceAsOf: string | null;
  ratePerTerminalHour: number;
  lowBalanceThreshold: number;
  estimate: { estimatedBalance: number; estimatedUsageCostSinceSnapshot: number; lowBalance: boolean; usageHoursSinceSnapshot: number; note: string };
};
type Usage = {
  month: string;
  currency: string;
  totalConnectedHours: number;
  totalEstimatedCost: number;
  rows: Array<{ customerId: string; customerEmail: string | null; terminals: number; connectedHours: number; estimatedCost: number }>;
};
type Recharge = { id: string; amount: number; currency: string; paidAt: string; reference: string | null; method: string | null; note: string | null };
type Reconciliation = { id: string; month: string; currency: string; estimatedHours: number; estimatedCost: number; providerReportedCost: number; variance: number; withinTolerance: boolean; notes: string | null };

const thisMonth = () => new Date().toISOString().slice(0, 7);

export function OwnerMrpc() {
  const [month, setMonth] = useState(thisMonth());
  const wallet = useOwnerData<Wallet>('/api/v1/billing/company-wallet');
  const usage = useOwnerData<Usage>(`/api/v1/billing/mrpc-usage?groupBy=customer&month=${month}`);
  const recharges = useOwnerData<Paged<Recharge>>('/api/v1/billing/company-wallet/recharges?limit=20');
  const recs = useOwnerData<Paged<Reconciliation>>('/api/v1/billing/mrpc-usage/reconciliations?limit=12');
  const [form, setForm] = useState({ amount: '', paidAt: new Date().toISOString().slice(0, 10), reference: '', method: '', note: '' });
  const [rec, setRec] = useState({ month: '', providerReportedCost: '', providerReportedHours: '', notes: '' });
  const [balance, setBalance] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');

  async function act(label: string, run: () => Promise<unknown>, done: string, after: Array<() => Promise<void>>) {
    setBusy(label);
    setError('');
    setMessage('');
    try {
      await run();
      setMessage(done);
      await Promise.all(after.map((f) => f()));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Action failed.');
    } finally {
      setBusy('');
    }
  }

  const w = wallet.data;
  return (
    <div className="owner-console">
      <OwnerHeader
        icon={<Cpu size={20} />}
        eyebrow="MRPC COST"
        title="Terminal usage and provider wallet"
        subtitle="Recording a recharge here does not pay MRPC: pay at the provider first, then record it."
        actions={<RefreshButton loading={wallet.loading || usage.loading} onClick={() => { void wallet.reload(); void usage.reload(); void recharges.reload(); void recs.reload(); }} />}
      />
      {(error || wallet.error) && <p className="ocd-alert ocd-alert-bad">{error || wallet.error}</p>}
      {message && <p className="ocd-alert ocd-alert-ok">{message}</p>}

      {w && (
        <section className="metrics-grid">
          <Metric icon={<Wallet size={15} />} label="Estimated balance" value={usd(w.estimate.estimatedBalance, w.currency)} hint={w.estimate.lowBalance ? 'LOW BALANCE' : w.estimate.note} tone={w.estimate.lowBalance ? 'warn' : undefined} />
          <Metric icon={<Gauge size={15} />} label="Provider balance (last entered)" value={usd(w.providerReportedBalance, w.currency)} hint={w.providerBalanceAsOf ? `as of ${day(w.providerBalanceAsOf)}` : 'not entered'} />
          <Metric icon={<Activity size={15} />} label="Rate" value={`${usd(w.ratePerTerminalHour, w.currency)} / h`} hint={`low-balance alert at ${usd(w.lowBalanceThreshold, w.currency)}`} />
          <Metric icon={<Clock size={15} />} label="Usage since snapshot" value={`${w.estimate.usageHoursSinceSnapshot} h`} hint={usd(w.estimate.estimatedUsageCostSinceSnapshot, w.currency)} />
        </section>
      )}

      <section className="section-panel">
        <SectionHead icon={<Gauge size={16} />} eyebrow="PROVIDER BALANCE" title="Update the balance from the MRPC dashboard" />
        <div className="owner-action-row">
          <input type="number" step="0.01" placeholder="Balance shown in the MRPC dashboard" value={balance} onChange={(e) => setBalance(e.target.value)} />
          <button type="button" className="owner-btn owner-btn-primary" disabled={balance === '' || busy !== ''}
            onClick={() => void act('balance', () => ownerFetch('/api/v1/billing/company-wallet/provider-balance', { method: 'POST', body: { balance: Number(balance) } }), 'Provider balance saved.', [wallet.reload])}>
            Save balance
          </button>
        </div>
      </section>

      <section className="section-panel admin-table-wrap">
        <SectionHead
          icon={<Activity size={16} />}
          eyebrow="USAGE BY CUSTOMER"
          title="Terminal hours this month"
          subtitle={usage.data ? `${usage.data.totalConnectedHours} terminal-hours · ${usd(usage.data.totalEstimatedCost, usage.data.currency)} estimated` : undefined}
          actions={<input type="month" value={month} onChange={(e) => setMonth(e.target.value)} />}
        />
        {usage.error && <p className="form-error">{usage.error}</p>}
        {usage.data && (
          <>
            <div className="owner-scroll">
            <table className="admin-user-table">
              <thead><tr><th>Customer</th><th>Terminals</th><th>Hours</th><th>Estimated cost</th></tr></thead>
              <tbody>
                {usage.data.rows.map((r) => (
                  <tr key={r.customerId}><td><strong>{r.customerEmail ?? r.customerId}</strong></td><td className="owner-mono">{r.terminals}</td><td className="owner-mono">{r.connectedHours}</td><td className="owner-mono">{usd(r.estimatedCost, usage.data!.currency)}</td></tr>
                ))}
              </tbody>
            </table>
            </div>
          </>
        )}
      </section>

      <section className="section-panel admin-table-wrap">
        <SectionHead icon={<Receipt size={16} />} eyebrow="RECHARGES" title="Paid at the provider" />
        <div className="owner-action-row">
          <input type="number" step="0.01" placeholder="Amount" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
          <input type="date" value={form.paidAt} onChange={(e) => setForm({ ...form, paidAt: e.target.value })} />
          <input placeholder="Reference (unique)" value={form.reference} onChange={(e) => setForm({ ...form, reference: e.target.value })} />
          <input placeholder="Method" value={form.method} onChange={(e) => setForm({ ...form, method: e.target.value })} />
          <button type="button" className="owner-btn owner-btn-primary" disabled={!(Number(form.amount) > 0) || busy !== ''}
            onClick={() => void act('recharge', () => ownerFetch('/api/v1/billing/company-wallet/recharges', {
              method: 'POST',
              body: { amount: Number(form.amount), paidAt: form.paidAt, reference: form.reference || undefined, method: form.method || undefined, note: form.note || undefined },
            }), 'Recharge recorded.', [wallet.reload, recharges.reload])}>
            {busy === 'recharge' ? <Loader2 className="spin" size={14} /> : null} Record recharge
          </button>
        </div>
        <div className="owner-scroll">
        <table className="admin-user-table">
          <thead><tr><th>Paid</th><th>Amount</th><th>Reference</th><th>Method</th></tr></thead>
          <tbody>
            {(recharges.data?.items ?? []).map((r) => (
              <tr key={r.id}><td className="owner-mono">{day(r.paidAt)}</td><td className="owner-mono"><strong>{usd(r.amount, r.currency)}</strong></td><td className="owner-mono">{r.reference ?? '—'}</td><td>{r.method ?? '—'}</td></tr>
            ))}
          </tbody>
        </table>
        </div>
        {recharges.data && recharges.data.items.length === 0 && <EmptyState>No recharges recorded yet.</EmptyState>}
      </section>

      <section className="section-panel admin-table-wrap">
        <SectionHead icon={<Scale size={16} />} eyebrow="MONTHLY RECONCILIATION" title="Compare our estimate with the provider invoice" />
        <div className="owner-action-row">
          <input type="month" value={rec.month} onChange={(e) => setRec({ ...rec, month: e.target.value })} />
          <input type="number" step="0.01" placeholder="Provider invoice cost" value={rec.providerReportedCost} onChange={(e) => setRec({ ...rec, providerReportedCost: e.target.value })} />
          <input type="number" step="0.01" placeholder="Provider hours (optional)" value={rec.providerReportedHours} onChange={(e) => setRec({ ...rec, providerReportedHours: e.target.value })} />
          <button type="button" className="owner-btn owner-btn-primary" disabled={!rec.month || rec.providerReportedCost === '' || busy !== ''}
            onClick={() => {
              if (!window.confirm(`Reconcile ${rec.month}? This is recorded once per month.`)) return;
              void act('reconcile', () => ownerFetch('/api/v1/billing/mrpc-usage/reconciliations', {
                method: 'POST',
                body: {
                  month: rec.month,
                  providerReportedCost: Number(rec.providerReportedCost),
                  ...(rec.providerReportedHours ? { providerReportedHours: Number(rec.providerReportedHours) } : {}),
                  notes: rec.notes || undefined,
                },
              }), 'Month reconciled.', [recs.reload, wallet.reload]);
            }}>
            Reconcile
          </button>
        </div>
        <div className="owner-scroll">
        <table className="admin-user-table">
          <thead><tr><th>Month</th><th>Our estimate</th><th>Provider</th><th>Difference</th><th>OK?</th></tr></thead>
          <tbody>
            {(recs.data?.items ?? []).map((r) => (
              <tr key={r.id}>
                <td className="owner-mono"><strong>{r.month}</strong></td>
                <td className="owner-mono">{r.estimatedHours} h · {usd(r.estimatedCost, r.currency)}</td>
                <td className="owner-mono">{usd(r.providerReportedCost, r.currency)}</td>
                <td className="owner-mono">{usd(r.variance, r.currency)}</td>
                <td>{r.withinTolerance ? <Pill tone="ok">Within tolerance</Pill> : <Pill tone="warn">Check</Pill>}</td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
      </section>
    </div>
  );
}

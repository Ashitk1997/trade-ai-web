'use client';

import { useState } from 'react';
import { Loader2, Package, Plus, Puzzle, ShieldAlert, ShieldCheck } from 'lucide-react';
import { OwnerHeader, ownerFetch, Pill, RefreshButton, SectionHead, useOwnerData } from './owner-shared';

type Feature = { key: string; label: string };
type Plan = {
  id: string;
  kind: 'plan' | 'addon';
  name: string;
  priceMonthlyInr: number;
  mt5Accounts: number;
  strategies: number;
  periodType: 'market_days' | 'calendar_month';
  marketDaysInPeriod: number;
  features: string[];
  featureAccess: string[] | null;
  highlighted?: boolean;
  active: boolean;
  sortOrder: number;
  customers: number;
  defaultForNewCustomers?: boolean;
};
type PlansPayload = { features: Feature[]; featureAccessEnforced: boolean; plans: Plan[] };

export function OwnerPlans() {
  const { data, error, loading, reload } = useOwnerData<PlansPayload>('/api/v1/admin/owner/plans');
  const [editing, setEditing] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  return (
    <div className="owner-console">
      <OwnerHeader
        icon={<Package size={20} />}
        eyebrow="PLANS & ACCESS"
        title="Plans, add-ons and features"
        subtitle={<>Prices in USD per month; UPI amount = price × the server&apos;s USD→INR rate.</>}
        actions={<>
          <button type="button" className="owner-btn owner-btn-primary" onClick={() => { setCreating(true); setEditing(null); }}>
            <Plus size={14} /> New plan / add-on
          </button>
          <RefreshButton loading={loading} onClick={() => void reload()} />
        </>}
      />
      {error && <p className="ocd-alert ocd-alert-bad">{error}</p>}
      {data && (
        <section className={`section-panel owner-banner${data.featureAccessEnforced ? ' owner-banner-on' : ''}`}>
          {data.featureAccessEnforced ? <ShieldCheck size={16} /> : <ShieldAlert size={16} />}
          {data.featureAccessEnforced
            ? ' Plan-based access is ON: customers can use only the features ticked for their plan and active add-ons.'
            : ' Plan-based access is OFF (PLAN_FEATURE_ACCESS): every customer can use every feature. Tick the features below, then set PLAN_FEATURE_ACCESS=true on the server.'}
        </section>
      )}

      {creating && data && (
        <PlanEditor features={data.features} onClose={() => setCreating(false)} onSaved={() => { setCreating(false); void reload(); }} />
      )}

      {data && (['plan', 'addon'] as const).map((kind) => (
        <section className="section-panel admin-table-wrap" key={kind}>
          <SectionHead
            icon={kind === 'plan' ? <Package size={16} /> : <Puzzle size={16} />}
            eyebrow={kind === 'plan' ? 'PLANS' : 'ADD-ONS'}
            title={kind === 'plan' ? 'Subscription plans' : 'Add-ons'}
            subtitle={`${data.plans.filter((p) => p.kind === kind).length} total`}
          />
          <div className="owner-scroll">
          <table className="admin-user-table">
            <thead>
              <tr><th>Name</th><th>Price</th><th>Limits</th><th>Features</th><th>Customers</th><th>Visible</th><th /></tr>
            </thead>
            <tbody>
              {data.plans.filter((p) => p.kind === kind).map((p) => (
                <tr key={p.id} className={p.active ? '' : 'admin-row-suspended'}>
                  <td><span className="owner-cell-stack"><strong>{p.name}{p.highlighted ? <span className="owner-popular">Popular</span> : null}{p.defaultForNewCustomers ? <span className="owner-signup">New customers</span> : null}</strong><small className="owner-mono owner-muted">{p.id}</small></span></td>
                  <td>{p.priceMonthlyInr > 0 ? <span className="owner-price">₹{p.priceMonthlyInr.toLocaleString('en-IN')}<small>/mo</small></span> : <Pill tone="warn">no price</Pill>}</td>
                  <td>{kind === 'plan'
                    ? <span className="owner-cell-stack"><span>{p.mt5Accounts} MT5 · {p.strategies} strategies</span><small className="owner-muted">{p.periodType === 'market_days' ? `${p.marketDaysInPeriod} market days` : 'monthly'}</small></span>
                    : <span className="owner-muted">monthly</span>}</td>
                  <td className="owner-features-cell">
                    {p.featureAccess === null
                      ? <span className="owner-muted">all (not set)</span>
                      : p.featureAccess.length === 0
                        ? <span className="owner-muted">none</span>
                        : p.featureAccess.map((k) => <span key={k} className="owner-feature-cell">{data.features.find((f) => f.key === k)?.label ?? k}</span>)}
                  </td>
                  <td className="owner-mono">{p.customers}</td>
                  <td>{p.defaultForNewCustomers ? <Pill tone="warn">Auto · not sold</Pill> : p.active ? <Pill tone="ok">Visible</Pill> : <Pill tone="muted">Hidden</Pill>}</td>
                  <td><button type="button" className={`owner-btn${editing === p.id ? ' owner-btn-primary' : ''}`} onClick={() => { setEditing(editing === p.id ? null : p.id); setCreating(false); }}>{editing === p.id ? 'Close' : 'Edit'}</button></td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
          {data.plans.filter((p) => p.kind === kind && p.id === editing).map((p) => (
            <PlanEditor key={p.id} plan={p} features={data.features} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); void reload(); }} />
          ))}
        </section>
      ))}
    </div>
  );
}

function PlanEditor({ plan, features, onClose, onSaved }: { plan?: Plan; features: Feature[]; onClose: () => void; onSaved: () => void }) {
  const isNew = !plan;
  const [form, setForm] = useState({
    planId: plan?.id ?? '',
    kind: plan?.kind ?? ('plan' as 'plan' | 'addon'),
    name: plan?.name ?? '',
    priceMonthlyInr: String(plan?.priceMonthlyInr ?? 0),
    mt5Accounts: String(plan?.mt5Accounts ?? 1),
    strategies: String(plan?.strategies ?? 0),
    periodType: plan?.periodType ?? ('calendar_month' as 'market_days' | 'calendar_month'),
    marketDaysInPeriod: String(plan?.marketDaysInPeriod ?? 0),
    sortOrder: String(plan?.sortOrder ?? 50),
    highlighted: Boolean(plan?.highlighted),
    active: plan?.active ?? false,
    defaultForNewCustomers: Boolean(plan?.defaultForNewCustomers),
    featuresText: (plan?.features ?? []).join('\n'),
    featureAccess: new Set(plan?.featureAccess ?? []),
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));

  async function save() {
    setBusy(true);
    setError('');
    const body: Record<string, unknown> = {
      name: form.name.trim(),
      priceMonthlyInr: Number(form.priceMonthlyInr),
      sortOrder: Number(form.sortOrder),
      highlighted: form.highlighted,
      active: form.active,
      features: form.featuresText.split('\n').map((l) => l.trim()).filter(Boolean),
      featureAccess: [...form.featureAccess],
    };
    if (form.kind === 'plan') body.defaultForNewCustomers = form.defaultForNewCustomers;
    if (form.kind === 'plan') {
      body.mt5Accounts = Number(form.mt5Accounts);
      body.strategies = Number(form.strategies);
      body.periodType = form.periodType;
      body.marketDaysInPeriod = Number(form.marketDaysInPeriod);
    }
    if (form.active && !form.defaultForNewCustomers && !(Number(form.priceMonthlyInr) > 0)) {
      setError('Set a price before making it visible to customers.');
      setBusy(false);
      return;
    }
    try {
      if (isNew) await ownerFetch('/api/v1/admin/owner/plans', { method: 'POST', body: { ...body, planId: form.planId.trim(), kind: form.kind } });
      else await ownerFetch(`/api/v1/admin/owner/plans/${plan.id}`, { method: 'PATCH', body });
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Save failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="owner-editor">
      <h3>{isNew ? 'New plan or add-on' : `Edit ${plan.name}`}</h3>
      {error && <p className="form-error">{error}</p>}
      <div className="owner-editor-grid">
        {isNew && (
          <>
            <label className="owner-field">Id (lowercase, e.g. pro_yearly)
              <input value={form.planId} onChange={(e) => set({ planId: e.target.value.toLowerCase() })} maxLength={32} />
            </label>
            <label className="owner-field">Type
              <select value={form.kind} onChange={(e) => set({ kind: e.target.value as 'plan' | 'addon' })}>
                <option value="plan">Plan (customer has one)</option>
                <option value="addon">Add-on (bought on top of a plan)</option>
              </select>
            </label>
          </>
        )}
        <label className="owner-field">Name
          <input value={form.name} onChange={(e) => set({ name: e.target.value })} maxLength={80} />
        </label>
        <label className="owner-field">Price (₹ / month, before GST)
          <input type="number" min={0} step="1" value={form.priceMonthlyInr} onChange={(e) => set({ priceMonthlyInr: e.target.value })} />
        </label>
        {form.kind === 'plan' && (
          <>
            <label className="owner-field">MT5 accounts
              <input type="number" min={0} value={form.mt5Accounts} onChange={(e) => set({ mt5Accounts: e.target.value })} />
            </label>
            <label className="owner-field">Active strategies
              <input type="number" min={0} value={form.strategies} onChange={(e) => set({ strategies: e.target.value })} />
            </label>
            <label className="owner-field">Period
              <select value={form.periodType} onChange={(e) => set({ periodType: e.target.value as 'market_days' | 'calendar_month' })}>
                <option value="calendar_month">1 calendar month</option>
                <option value="market_days">Market-open days</option>
              </select>
            </label>
            {form.periodType === 'market_days' && (
              <label className="owner-field">Market days
                <input type="number" min={1} value={form.marketDaysInPeriod} onChange={(e) => set({ marketDaysInPeriod: e.target.value })} />
              </label>
            )}
          </>
        )}
        <label className="owner-field">Sort order
          <input type="number" value={form.sortOrder} onChange={(e) => set({ sortOrder: e.target.value })} />
        </label>
        <label className="owner-check"><input type="checkbox" checked={form.active} onChange={(e) => set({ active: e.target.checked })} /> Visible to customers</label>
        {form.kind === 'plan' && (
          <label className="owner-check"><input type="checkbox" checked={form.highlighted} onChange={(e) => set({ highlighted: e.target.checked })} /> Show as Popular</label>
        )}
        {form.kind === 'plan' && (
          <label className="owner-check" title="Every new customer starts on this plan. Only one plan can have this. It is not sold on the Billing page; you can still assign it to a customer.">
            <input type="checkbox" checked={form.defaultForNewCustomers} onChange={(e) => set({ defaultForNewCustomers: e.target.checked })} /> Default for new customers (not sold)
          </label>
        )}
      </div>
      <fieldset className="owner-features">
        <legend>Features this {form.kind === 'plan' ? 'plan' : 'add-on'} gives</legend>
        {features.map((f) => (
          <label key={f.key} className="owner-check">
            <input
              type="checkbox"
              checked={form.featureAccess.has(f.key)}
              onChange={(e) => {
                const next = new Set(form.featureAccess);
                if (e.target.checked) next.add(f.key); else next.delete(f.key);
                set({ featureAccess: next });
              }}
            />{' '}
            {f.label}
          </label>
        ))}
        <small>Manual trading, positions, closing and SL/TP changes are always allowed on every plan.</small>
      </fieldset>
      <label className="owner-field">Pricing-card text (one line each)
        <textarea rows={3} value={form.featuresText} onChange={(e) => set({ featuresText: e.target.value })} />
      </label>
      <div className="owner-action-row">
        <button type="button" className="owner-btn owner-btn-primary" disabled={busy} onClick={() => void save()}>
          {busy ? <Loader2 className="spin" size={14} /> : null} Save
        </button>
        <button type="button" className="owner-btn" onClick={onClose}>Cancel</button>
      </div>
    </div>
  );
}

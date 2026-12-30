'use client';

import { useCallback, useEffect, useState, type ReactNode } from 'react';
import {
  Activity, CalendarDays, Clock, CreditCard, Crown, History, Layers, ListTree, Loader2, Puzzle, Search, Send, Server, ShieldAlert, SlidersHorizontal, Users, X,
} from 'lucide-react';
import { OwnerCustomerAccess } from './owner-customer-access';
import { day, EmptyState, inr, ownerFetch, Pager, Pill, RefreshButton, toneOf as rowTone, when, type Paged } from './owner-shared';
import { PLAN_FEATURE_LABELS, type PlanFeature } from '@/lib/plan-access';

type CustomerRow = {
  id: string;
  email: string;
  role: string;
  suspended: boolean;
  banReason?: string | null;
  bannedAt?: string | null;
  planId: string | null;
  status: string | null;
  currentPeriodEnd: string | null;
  activeAddons: Array<{ planId: string; currentPeriodEnd: string }>;
  brokerAccounts: number;
  telegram: { status: string; autoTradeEnabled: boolean } | null;
};

type PlanOption = { id: string; name: string; kind: 'plan' | 'addon'; active: boolean };

type Detail = {
  customer: {
    id: string; email: string; role: string; suspended: boolean; createdAt: string;
    banReason?: string | null; bannedAt?: string | null; banShowMessage?: boolean | null;
  };
  subscription: {
    planId: string;
    status: string;
    currentPeriodEnd?: string;
    plan: { name: string };
    limits: { mt5Accounts: number; strategies: number };
    trial?: { active: boolean; marketDaysRemaining?: number; marketDaysTotal?: number };
    addons: Array<{ planId: string; name: string; currentPeriodEnd: string; source: string; active: boolean }>;
    features: PlanFeature[];
    usage?: { brokerAccounts: number; activeStrategies: number };
  } | null;
  brokerAccounts: Array<{ id: string; brokerName: string; accountLogin: string; platform: string; connectionStatus: string }>;
  terminals: Array<{ brokerAccountId: string; connectionStatus: string; lastError?: string }>;
  telegram: { status: string; phoneNumberMasked?: string; autoTradeEnabled?: boolean; lastError?: string } | null;
  autoTradeSessionsOn: number;
  orderIntentsNeedingCheck: number;
  mrpcThisMonth: { connectedHours: number; estimatedCost: number } | null;
  payments: Array<{ id: string; planId: string; kind?: string; amountInr: number; status: string; utr: string; createdAt: string }>;
  recentTradingActions: Array<{ id: string; action: string; outcome: string; statusCode?: number; error?: string; createdAt: string }>;
};

export function OwnerCustomers() {
  const [query, setQuery] = useState({ search: '', planId: '', status: '', suspended: '' });
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Paged<CustomerRow> | null>(null);
  const [plans, setPlans] = useState<PlanOption[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const load = useCallback(async (p = page) => {
    setLoading(true);
    setError('');
    const params = new URLSearchParams({ page: String(p), limit: '25' });
    for (const [k, v] of Object.entries(query)) if (v) params.set(k, v);
    try {
      setData(await ownerFetch<Paged<CustomerRow>>(`/api/v1/admin/owner/customers?${params}`));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Load failed.');
    } finally {
      setLoading(false);
    }
  }, [page, query]);

  useEffect(() => {
    void load(page);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page]);

  useEffect(() => {
    void ownerFetch<{ plans: PlanOption[] }>('/api/v1/admin/owner/plans').then((r) => setPlans(r.plans)).catch(() => undefined);
    const fromUrl = new URLSearchParams(window.location.search).get('customer');
    if (fromUrl) setSelected(fromUrl);
  }, []);

  return (
    <div className="owner-console">
      <section className="section-panel owner-hero">
        <div className="owner-hero-main">
          <span className="owner-hero-icon"><Users size={20} /></span>
          <div>
            <span className="eyebrow">CUSTOMERS</span>
            <h2>All customers</h2>
            <p className="zone-copy">{data ? `${data.total} customer${data.total === 1 ? '' : 's'}` : 'Search, filter and open a customer to manage plans and add-ons.'}</p>
          </div>
        </div>
        <div className="owner-filters">
          <div className="admin-search-row">
            <Search size={16} />
            <input
              type="search"
              placeholder="Search email"
              value={query.search}
              onChange={(e) => setQuery({ ...query, search: e.target.value })}
              onKeyDown={(e) => {
                if (e.key === 'Enter') { setPage(1); void load(1); }
              }}
            />
          </div>
          <select value={query.planId} onChange={(e) => setQuery({ ...query, planId: e.target.value })}>
            <option value="">All plans</option>
            {plans.filter((p) => p.kind === 'plan').map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <select value={query.status} onChange={(e) => setQuery({ ...query, status: e.target.value })}>
            <option value="">Any status</option>
            <option value="trialing">Trial</option>
            <option value="active">Active</option>
            <option value="past_due">Expired</option>
            <option value="canceled">Canceled</option>
          </select>
          <select value={query.suspended} onChange={(e) => setQuery({ ...query, suspended: e.target.value })}>
            <option value="">All</option>
            <option value="true">Banned</option>
            <option value="false">Not banned</option>
          </select>
          <RefreshButton loading={loading} onClick={() => { setPage(1); void load(1); }} />
        </div>
      </section>
      {error && <p className="ocd-alert ocd-alert-bad">{error}</p>}

      {selected && (
        <CustomerDetail
          customerId={selected}
          plans={plans}
          onClose={() => setSelected(null)}
          onChanged={() => void load(page)}
        />
      )}

      <section className="section-panel admin-table-wrap">
        <div className="owner-scroll">
        <table className="admin-user-table">
          <thead>
            <tr><th>Email</th><th>Plan</th><th>Status</th><th>Ends</th><th>Add-ons</th><th>MT5</th><th>Telegram</th></tr>
          </thead>
          <tbody>
            {(data?.items ?? []).map((row) => (
              <tr key={row.id} className={`owner-row${row.suspended ? ' admin-row-suspended' : ''}${selected === row.id ? ' owner-row-selected' : ''}`} onClick={() => setSelected(row.id)}>
                <td>
                  <span className="owner-user">
                    <span className="owner-user-avatar" aria-hidden>{row.email ? row.email[0].toUpperCase() : '?'}</span>
                    <span className="owner-cell-stack"><strong>{row.email}</strong>{row.role !== 'user' ? <small className="owner-muted">{row.role}</small> : null}</span>
                  </span>
                </td>
                <td>{row.planId ? <span className="owner-plan-tag">{row.planId}</span> : <span className="owner-muted">—</span>}</td>
                <td>{row.suspended ? <span title={row.banReason ?? undefined}><Pill tone="bad">Banned</Pill></span> : row.status ? <Pill tone={rowTone(row.status)}>{statusLabel(row.status)}</Pill> : <span className="owner-muted">—</span>}</td>
                <td className="owner-mono">{day(row.currentPeriodEnd)}</td>
                <td>{row.activeAddons.length === 0 ? <span className="owner-muted">—</span> : row.activeAddons.map((a) => <span key={a.planId} className="owner-feature-cell">{a.planId.replace(/_/g, ' ')}</span>)}</td>
                <td className="owner-mono">{row.brokerAccounts}</td>
                <td>{row.telegram ? <span className="owner-inline"><Pill tone={rowTone(row.telegram.status)}>{row.telegram.status}</Pill>{row.telegram.autoTradeEnabled ? <small className="owner-muted">auto</small> : null}</span> : <span className="owner-muted">—</span>}</td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
        {data && data.items.length === 0 && <EmptyState>No customers match.</EmptyState>}
        <Pager data={data} onPage={setPage} />
      </section>
    </div>
  );
}

function statusLabel(s: string | null) {
  return s === 'past_due' ? 'Expired' : s === 'trialing' ? 'Trial' : s ?? '—';
}

type Tone = 'ok' | 'warn' | 'bad' | 'muted';

function toneOf(status: string | null | undefined): Tone {
  const s = (status ?? '').toLowerCase();
  if (['connected', 'active', 'approved', 'success', 'trialing', 'ok', 'running'].includes(s)) return 'ok';
  if (['disconnected', 'error', 'failed', 'rejected', 'past_due', 'canceled', 'suspended', 'expired'].includes(s)) return 'bad';
  if (!s) return 'muted';
  return 'warn';
}

function Chip({ tone, children }: { tone: Tone; children: ReactNode }) {
  return <span className={`ocd-chip ocd-chip-${tone}`}>{children}</span>;
}

function Stat({ icon, label, value, hint, tone }: { icon: ReactNode; label: string; value: ReactNode; hint?: ReactNode; tone?: Tone }) {
  return (
    <div className={`ocd-stat${tone ? ` ocd-stat-${tone}` : ''}`}>
      <span className="ocd-stat-icon">{icon}</span>
      <div>
        <span className="ocd-stat-label">{label}</span>
        <strong className="ocd-stat-value">{value}</strong>
        {hint ? <small className="ocd-stat-hint">{hint}</small> : null}
      </div>
    </div>
  );
}

function Card({ icon, title, aside, className, children }: { icon: ReactNode; title: string; aside?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <div className={`ocd-card${className ? ` ${className}` : ''}`}>
      <div className="ocd-card-head">
        <h3>{icon}{title}</h3>
        {aside}
      </div>
      {children}
    </div>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="ocd-row">
      <dt>{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

function splitAction(action: string) {
  const i = action.indexOf(' ');
  return i > 0 ? { method: action.slice(0, i), path: action.slice(i + 1) } : { method: '', path: action };
}

function CustomerDetail({ customerId, plans, onClose, onChanged }: { customerId: string; plans: PlanOption[]; onClose: () => void; onChanged: () => void }) {
  const [d, setD] = useState<Detail | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const [note, setNote] = useState('');
  const [planId, setPlanId] = useState('');
  const [extendDays, setExtendDays] = useState('');
  const [mt5Limit, setMt5Limit] = useState('');
  const [strategyLimit, setStrategyLimit] = useState('');
  const [addonId, setAddonId] = useState('');
  const [addonDays, setAddonDays] = useState('30');
  const [message, setMessage] = useState('');
  const [banReason, setBanReason] = useState('');
  const [banShowMessage, setBanShowMessage] = useState(true);

  const load = useCallback(async () => {
    setError('');
    try {
      const detail = await ownerFetch<Detail>(`/api/v1/admin/owner/customers/${customerId}`);
      setD(detail);
      setPlanId(detail.subscription?.planId ?? '');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Load failed.');
    }
  }, [customerId]);

  useEffect(() => {
    setD(null);
    void load();
  }, [load]);

  async function act(label: string, run: () => Promise<unknown>, done: string) {
    setBusy(label);
    setError('');
    setMessage('');
    try {
      await run();
      setMessage(done);
      await load();
      onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Action failed.');
    } finally {
      setBusy('');
    }
  }

  const s = d?.subscription;
  const addonPlans = plans.filter((p) => p.kind === 'addon');
  const subUrl = `/api/v1/admin/owner/customers/${customerId}/subscription`;
  const email = d?.customer.email ?? '';
  const spin = (label: string) => (busy === label ? <Loader2 className="spin" size={13} /> : null);

  return (
    <section className="section-panel ocd">
      <header className="ocd-head">
        <div className="ocd-identity">
          <span className="ocd-avatar" aria-hidden>{email ? email[0].toUpperCase() : '?'}</span>
          <div>
            <span className="eyebrow">CUSTOMER</span>
            <h2>{email || '…'}</h2>
            {d && (
              <div className="ocd-badges">
                <span className="ocd-joined"><CalendarDays size={12} /> Joined {day(d.customer.createdAt)}</span>
                {s && <Chip tone="ok">{s.plan.name}</Chip>}
                {s && <Chip tone={toneOf(s.status)}>{statusLabel(s.status)}</Chip>}
                {d.customer.role !== 'user' && <Chip tone="warn">{d.customer.role}</Chip>}
                {d.customer.suspended && <Chip tone="bad">Banned</Chip>}
              </div>
            )}
          </div>
        </div>
        <button type="button" className="ocd-close" onClick={onClose} aria-label="Close"><X size={16} /></button>
      </header>

      {error && <p className="ocd-alert ocd-alert-bad">{error}</p>}
      {message && <p className="ocd-alert ocd-alert-ok">{message}</p>}

      {!d ? (
        <p className="zone-copy"><Loader2 className="spin" size={14} /> Loading…</p>
      ) : (
        <>
          <div className="ocd-stats">
            <Stat icon={<Crown size={15} />} label="Plan" value={s?.plan.name ?? 'None'} hint={s ? statusLabel(s.status) : 'Not created yet'} tone={s ? toneOf(s.status) : 'muted'} />
            <Stat
              icon={<CalendarDays size={15} />}
              label={s?.trial?.active ? 'Market days left' : 'Ends'}
              value={s?.trial?.active ? `${s.trial.marketDaysRemaining ?? 0} / ${s.trial.marketDaysTotal ?? 0}` : day(s?.currentPeriodEnd)}
            />
            <Stat icon={<Server size={15} />} label="MT5 accounts" value={`${s?.usage?.brokerAccounts ?? d.brokerAccounts.length} / ${s?.limits.mt5Accounts ?? '—'}`} hint="used / limit" />
            <Stat icon={<Layers size={15} />} label="Strategies" value={`${s?.usage?.activeStrategies ?? 0} / ${s?.limits.strategies ?? '—'}`} hint="active / limit" />
            <Stat
              icon={<Send size={15} />}
              label="Telegram"
              value={d.telegram ? d.telegram.status : 'Not linked'}
              hint={d.telegram?.autoTradeEnabled ? 'Auto-trade ON' : undefined}
              tone={d.telegram ? toneOf(d.telegram.status) : 'muted'}
            />
            <Stat
              icon={<Clock size={15} />}
              label="MRPC this month"
              value={d.mrpcThisMonth ? `${d.mrpcThisMonth.connectedHours} h` : '—'}
              hint={d.mrpcThisMonth ? `~${d.mrpcThisMonth.estimatedCost} est.` : undefined}
            />
          </div>

          <div className="ocd-grid">
            <div className="ocd-col">
              <Card icon={<SlidersHorizontal size={15} />} title="Manage subscription">
                <label className="ocd-field ocd-field-wide">
                  <span>Note for the audit log</span>
                  <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. paid cash, goodwill" maxLength={300} />
                </label>

                <div className="ocd-action">
                  <span className="ocd-action-label">Plan</span>
                  <div className="ocd-action-controls">
                    <select value={planId} onChange={(e) => setPlanId(e.target.value)}>
                      {plans.filter((p) => p.kind === 'plan').map((p) => <option key={p.id} value={p.id}>{p.name}{p.active ? '' : ' (hidden)'}</option>)}
                    </select>
                    <button type="button" className="ocd-btn ocd-btn-primary" disabled={!planId || planId === s?.planId || busy !== ''}
                      onClick={() => void act('plan', () => ownerFetch(subUrl, { method: 'PATCH', body: { planId, note: note || undefined } }), 'Plan changed. Set or extend the end date if needed.')}>
                      {spin('plan')}Change plan
                    </button>
                  </div>
                </div>

                <div className="ocd-action">
                  <span className="ocd-action-label">Extend</span>
                  <div className="ocd-action-controls">
                    <input type="number" min={1} placeholder="Days" value={extendDays} onChange={(e) => setExtendDays(e.target.value)} />
                    <button type="button" className="ocd-btn" disabled={!(Number(extendDays) > 0) || busy !== ''}
                      onClick={() => void act('extend', () => ownerFetch(subUrl, { method: 'PATCH', body: { extendDays: Number(extendDays), note: note || undefined } }), `Extended by ${extendDays} day(s).`)}>
                      {spin('extend')}Extend
                    </button>
                  </div>
                  <small className="ocd-hint">{s?.planId === 'starter' ? 'Starter counts market-open days.' : 'Adds days from the current end (or from today if it has ended).'}</small>
                </div>

                <div className="ocd-action">
                  <span className="ocd-action-label">Limits</span>
                  <div className="ocd-action-controls">
                    <input type="number" min={0} placeholder={`MT5 (${s?.limits.mt5Accounts ?? '-'})`} value={mt5Limit} onChange={(e) => setMt5Limit(e.target.value)} />
                    <input type="number" min={0} placeholder={`Strategies (${s?.limits.strategies ?? '-'})`} value={strategyLimit} onChange={(e) => setStrategyLimit(e.target.value)} />
                    <button type="button" className="ocd-btn" disabled={(mt5Limit === '' && strategyLimit === '') || busy !== ''}
                      onClick={() => void act('limits', () => ownerFetch(subUrl, {
                        method: 'PATCH',
                        body: {
                          ...(mt5Limit !== '' ? { mt5AccountLimit: Number(mt5Limit) } : {}),
                          ...(strategyLimit !== '' ? { activeStrategyLimit: Number(strategyLimit) } : {}),
                          note: note || undefined,
                        },
                      }), 'Limits saved (0 = plan default).')}>
                      {spin('limits')}Set limits
                    </button>
                  </div>
                  <small className="ocd-hint">0 = plan default.</small>
                </div>
              </Card>

              <Card icon={<Puzzle size={15} />} title="Add-ons" aside={<span className="ocd-count">{s?.addons.filter((a) => a.active).length ?? 0} active</span>}>
                {s && s.addons.length > 0 ? (
                  <ul className="ocd-addons">
                    {s.addons.map((a) => (
                      <li key={a.planId} className={a.active ? '' : 'is-ended'}>
                        <div>
                          <strong>{a.name}</strong>
                          <small>{a.active ? `until ${day(a.currentPeriodEnd)}` : 'ended'}{a.source === 'trial' ? ' · trial' : ''}</small>
                        </div>
                        {a.active ? (
                          <button type="button" className="ocd-btn ocd-btn-ghost-bad" disabled={busy !== ''}
                            onClick={() => {
                              if (window.confirm(`End ${a.name} now? New automated entries that need it stop; open positions are not touched.`)) {
                                void act('revoke', () => ownerFetch(`/api/v1/admin/owner/customers/${customerId}/addons/${a.planId}`, { method: 'DELETE' }), 'Add-on ended.');
                              }
                            }}>
                            End now
                          </button>
                        ) : <Chip tone="muted">Ended</Chip>}
                      </li>
                    ))}
                  </ul>
                ) : <p className="ocd-empty">No add-ons yet.</p>}
                <div className="ocd-action">
                  <span className="ocd-action-label">Give or extend</span>
                  <div className="ocd-action-controls">
                    <select value={addonId} onChange={(e) => setAddonId(e.target.value)}>
                      <option value="">Choose add-on</option>
                      {addonPlans.map((p) => <option key={p.id} value={p.id}>{p.name}{p.active ? '' : ' (hidden)'}</option>)}
                    </select>
                    <input type="number" min={1} value={addonDays} onChange={(e) => setAddonDays(e.target.value)} aria-label="Days" className="ocd-input-short" />
                    <button type="button" className="ocd-btn ocd-btn-primary" disabled={!addonId || !(Number(addonDays) > 0) || busy !== ''}
                      onClick={() => void act('addon', () => ownerFetch(`/api/v1/admin/owner/customers/${customerId}/addons`, { method: 'POST', body: { planId: addonId, days: Number(addonDays), note: note || undefined } }), 'Add-on granted.')}>
                      {spin('addon')}Give / extend
                    </button>
                  </div>
                  <small className="ocd-hint">Days</small>
                </div>
              </Card>

              <Card icon={<ListTree size={15} />} title="Strategies & Telegram">
                <OwnerCustomerAccess customerId={customerId} />
              </Card>

              <Card icon={<ShieldAlert size={15} />} title="Account" className="ocd-card-danger">
                {d.customer.suspended ? (
                  <div className="ocd-danger">
                    <p>
                      Banned on {day(d.customer.bannedAt)}. Cannot sign in and is signed out everywhere.
                      {d.customer.banReason ? <><br />Reason: {d.customer.banReason}</> : null}
                      <br />Blocked message: {d.customer.banShowMessage === false ? 'not shown' : 'shown'}
                    </p>
                    <button type="button" className="ocd-btn ocd-btn-primary" disabled={busy !== ''}
                      onClick={() => void act('suspend', () => ownerFetch(`/api/admin/users/${customerId}/suspended`, { method: 'PATCH', body: { suspended: false } }), 'Customer unbanned. Nothing was switched back on.')}>
                      {spin('suspend')}Unban
                    </button>
                  </div>
                ) : (
                  <div className="ocd-ban">
                    <p className="ocd-hint">
                      Ban: no sign-in, signed out of web and app within a minute, every auto trade, alert, Telegram copy and push
                      stopped, and MT5 accounts, Telegram and the India broker disconnected (the India broker once its last open
                      trade has closed). Open trades are left to their SL and target. The plan stays as it is.
                    </p>
                    <label className="ocd-field">
                      <span>Reason (only you see it)</span>
                      <input value={banReason} onChange={(e) => setBanReason(e.target.value)} placeholder="e.g. payment fraud" maxLength={300} />
                    </label>
                    <label className="ocd-check">
                      <input type="checkbox" checked={banShowMessage} onChange={(e) => setBanShowMessage(e.target.checked)} />
                      Show &quot;Your account is blocked. Contact support.&quot; to the user
                    </label>
                    <button type="button" className="ocd-btn ocd-btn-bad" disabled={busy !== '' || d.customer.role === 'super_admin'}
                      onClick={() => {
                        if (!window.confirm('Ban this customer? They are signed out everywhere and everything they run is stopped.')) return;
                        void act('suspend', () => ownerFetch(`/api/admin/users/${customerId}/suspended`, {
                          method: 'PATCH', body: { suspended: true, reason: banReason.trim() || undefined, showMessage: banShowMessage },
                        }), 'Customer banned.');
                      }}>
                      {spin('suspend')}Ban customer
                    </button>
                  </div>
                )}
              </Card>
            </div>

            <div className="ocd-col">
              <Card icon={<Activity size={15} />} title="Trading setup">
                <dl className="ocd-rows">
                  <Row label="MT5 accounts">
                    {d.brokerAccounts.length === 0 ? <span className="ocd-muted">None</span> : (
                      <div className="ocd-stack">
                        {d.brokerAccounts.map((a) => (
                          <span key={a.id} className="ocd-account">
                            <span>{a.brokerName} <b>{a.accountLogin}</b></span>
                            <Chip tone={toneOf(a.connectionStatus)}>{a.connectionStatus}</Chip>
                          </span>
                        ))}
                      </div>
                    )}
                  </Row>
                  <Row label="Terminals">
                    {d.terminals.length === 0 ? <span className="ocd-muted">None</span> : (
                      <div className="ocd-stack">
                        {d.terminals.map((t, i) => (
                          <span key={`${t.brokerAccountId}-${i}`} className="ocd-account">
                            <Chip tone={toneOf(t.connectionStatus)}>{t.connectionStatus}</Chip>
                            {t.lastError ? <small className="ocd-muted">{t.lastError}</small> : null}
                          </span>
                        ))}
                      </div>
                    )}
                  </Row>
                  <Row label="Telegram">
                    {d.telegram ? (
                      <span className="ocd-inline">
                        <Chip tone={toneOf(d.telegram.status)}>{d.telegram.status}</Chip>
                        {d.telegram.phoneNumberMasked ? <span className="ocd-mono">{d.telegram.phoneNumberMasked}</span> : null}
                        {d.telegram.autoTradeEnabled ? <Chip tone="ok">Auto-trade ON</Chip> : null}
                      </span>
                    ) : <span className="ocd-muted">Not linked</span>}
                  </Row>
                  <Row label="Strategy sessions on"><span className="ocd-mono">{d.autoTradeSessionsOn}</span></Row>
                  <Row label="Orders needing a check">
                    {d.orderIntentsNeedingCheck > 0
                      ? <Chip tone="warn">{d.orderIntentsNeedingCheck}</Chip>
                      : <span className="ocd-mono">0</span>}
                  </Row>
                </dl>
                {s && s.features.length > 0 && (
                  <div className="ocd-features">
                    <span className="ocd-action-label">Features</span>
                    <div>{s.features.map((f) => <span key={f} className="ocd-feature">{PLAN_FEATURE_LABELS[f] ?? f}</span>)}</div>
                  </div>
                )}
              </Card>

              <Card icon={<CreditCard size={15} />} title="Payments" aside={<span className="ocd-count">{d.payments.length}</span>}>
                {d.payments.length === 0 ? <p className="ocd-empty">No payments yet.</p> : (
                  <ul className="ocd-payments">
                    {d.payments.map((p) => (
                      <li key={p.id}>
                        <div>
                          <strong>{p.planId}{p.kind === 'addon' ? ' · add-on' : ''}</strong>
                          <small>{day(p.createdAt)} · UTR <span className="ocd-mono">{p.utr}</span></small>
                        </div>
                        <div className="ocd-pay-right">
                          <span className="ocd-amount">{inr(p.amountInr)}</span>
                          <Chip tone={toneOf(p.status)}>{p.status}</Chip>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>

              <Card icon={<History size={15} />} title="Recent trading actions" aside={<span className="ocd-count">{d.recentTradingActions.length}</span>}>
                {d.recentTradingActions.length === 0 ? <p className="ocd-empty">No recent actions.</p> : (
                  <ul className="ocd-timeline">
                    {d.recentTradingActions.map((a) => {
                      const { method, path } = splitAction(a.action);
                      const bad = a.outcome === 'error';
                      return (
                        <li key={a.id} className={bad ? 'is-bad' : ''}>
                          <span className="ocd-dot" aria-hidden />
                          {method ? <span className={`ocd-method ocd-method-${method.toLowerCase()}`}>{method}</span> : null}
                          <span className="ocd-path" title={path}>{path}</span>
                          <time className="ocd-time">{when(a.createdAt)}</time>
                          {a.error ? <small className="ocd-error">{a.error}</small> : null}
                        </li>
                      );
                    })}
                  </ul>
                )}
              </Card>
            </div>
          </div>
        </>
      )}
    </section>
  );
}

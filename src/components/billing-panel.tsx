'use client';

import { useCallback, useEffect, useState } from 'react';
import { Check, Crown, Loader2, Lock, Plus, QrCode } from 'lucide-react';
import { ManualPaymentWizard } from './manual-payment-wizard';
import { BillingHistory } from './billing-history';
import type { PaymentHistoryRow } from '@/lib/invoices';
import { invalidatePlanAccess, PLAN_FEATURE_LABELS, type PlanFeature } from '@/lib/plan-access';

const LEGACY_PLANS = ['starter', 'pro', 'nexus'];

type Plan = {
  id: string;
  name: string;
  priceMonthlyUsd: number;
  mt5Accounts: number;
  strategies: number;
  features: string[];
  highlighted?: boolean;
};

type Subscription = {
  owner?: boolean;
  planId: string;
  status: string;
  currentPeriodEnd?: string;
  plan?: Plan;
  addons?: Array<{ planId: string; name: string; currentPeriodEnd: string; source: string; active: boolean }>;
  features?: PlanFeature[];
  featureAccessEnforced?: boolean;
  trial?: {
    active?: boolean;
    phase?: 'free_trial' | 'starter_paid';
    marketDaysRemaining?: number;
    marketDaysUsed?: number;
    marketDaysTotal?: number;
    marketOpenDaysOnly?: boolean;
  };
};

type GatewayOption = {
  id: string;
  label: string;
  configured: boolean;
  active: boolean;
  integrationStatus: string;
  description: string;
};

type PaymentMode = {
  activeGateway?: string;
  mode?: string;
  note?: string;
  gateways?: GatewayOption[];
};

type MineRow = PaymentHistoryRow;

export function BillingPanel() {
  const [plans, setPlans] = useState<Plan[]>([]);
  const [subscription, setSubscription] = useState<Subscription | null>(null);
  const [paymentMode, setPaymentMode] = useState<PaymentMode | null>(null);
  const [myRequests, setMyRequests] = useState<MineRow[]>([]);
  const [addons, setAddons] = useState<Plan[]>([]);
  const [manualPlan, setManualPlan] = useState<string | null>(null);
  const [wantedFeature, setWantedFeature] = useState<PlanFeature | null>(null);

  useEffect(() => {
    const f = new URLSearchParams(window.location.search).get('feature');
    if (f && f in PLAN_FEATURE_LABELS) setWantedFeature(f as PlanFeature);
  }, []);
  const [busy, setBusy] = useState('');
  const [loadCount, setLoadCount] = useState(0);

  const load = useCallback(async () => {
    invalidatePlanAccess();
    const [planRes, subRes, modeRes, mineRes, addonRes] = await Promise.all([
      fetch('/api/billing/plans', { cache: 'no-store' }),
      fetch('/api/billing/usage', { cache: 'no-store' }),
      fetch('/api/billing/payment-mode', { cache: 'no-store' }),
      fetch('/api/billing/manual-payment/mine', { cache: 'no-store' }),
      fetch('/api/billing/addons', { cache: 'no-store' }),
    ]);
    if (planRes.ok) setPlans(await planRes.json());
    if (addonRes.ok) {
      const rows = await addonRes.json();
      setAddons(Array.isArray(rows) ? rows : []);
    }
    if (subRes.ok) setSubscription(await subRes.json());
    if (modeRes.ok) setPaymentMode(await modeRes.json());
    if (mineRes.ok) {
      const rows = await mineRes.json();
      setMyRequests(Array.isArray(rows) ? rows : []);
    }
    setLoadCount((n) => n + 1);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function openPortal() {
    setBusy('portal');
    try {
      const response = await fetch('/api/billing/portal', { method: 'POST' });
      const payload = (await response.json()) as { url?: string; message?: string };
      if (response.ok && payload.url) {
        window.location.href = payload.url;
        return;
      }
    } finally {
      setBusy('');
    }
  }

  async function selectPlan(planId: string) {
    const gateway = paymentMode?.activeGateway ?? paymentMode?.mode ?? 'manual';
    // Manual UPI sells every plan; gateways sell only the original three.
    if (gateway === 'manual' || !LEGACY_PLANS.includes(planId)) {
      setManualPlan(planId);
      return;
    }
    if (planId === 'starter' && gateway === 'catalog') {
      setBusy(planId);
      try {
        await fetch('/api/billing/subscription', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ planId }),
        });
        await load();
      } finally {
        setBusy('');
      }
      return;
    }
    setBusy(planId);
    try {
      const response = await fetch('/api/billing/gateway/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ planId }),
      });
      const payload = (await response.json()) as {
        status?: string;
        url?: string;
        message?: string;
        setupHints?: string[];
      };
      if (response.ok && payload.status === 'redirect' && payload.url) {
        window.location.href = payload.url;
        return;
      }
      if (payload.status === 'manual_required') {
        setManualPlan(planId);
        return;
      }
      if (payload.status === 'pending_integration') {
        window.alert([payload.message, ...(payload.setupHints ?? [])].filter(Boolean).join('\n'));
        return;
      }
      if (response.ok && payload.status === 'catalog') {
        await load();
      }
    } finally {
      setBusy('');
    }
  }

  const current = subscription?.planId ?? 'starter';
  const mode = paymentMode?.activeGateway ?? paymentMode?.mode ?? 'manual';
  const pending = myRequests.find((r) => r.status === 'pending');

  return (
    <div className="billing-layout">
      {wantedFeature && (
        <section className="section-panel plan-lock-banner">
          <Lock size={16} /> <b>{PLAN_FEATURE_LABELS[wantedFeature]}</b> is not in your current plan. Choose a plan or add-on below that includes it.
        </section>
      )}
      {subscription && (
        <section className="section-panel billing-current">
          <span className="eyebrow">CURRENT PLAN</span>
          <h2>
            {subscription.owner ? 'Owner account' : `${subscription.plan?.name ?? current} · ${subscription.status}`}
          </h2>
          {subscription.owner ? (
            <p className="billing-renew">
              You are the platform owner: every feature is open and no plan, trial or limit applies. Nothing to buy.
            </p>
          ) : subscription.trial?.active ? (
            <p className="billing-renew">
              {subscription.trial.phase === 'starter_paid' ? 'Starter' : 'Free trial'}:{' '}
              {subscription.trial.marketDaysRemaining ?? 0} market day
              {(subscription.trial.marketDaysRemaining ?? 0) === 1 ? '' : 's'} left (Sat–Sun not counted)
            </p>
          ) : subscription.status === 'past_due' ? (
            <p className="billing-renew">Trial ended — upgrade to Pro to continue.</p>
          ) : subscription.currentPeriodEnd ? (
            <p className="billing-renew">Renews {new Date(subscription.currentPeriodEnd).toLocaleDateString()}</p>
          ) : null}
          {(subscription.addons ?? []).filter((a) => a.active).map((a) => (
            <p className="billing-renew" key={a.planId}>
              <Plus size={13} /> {a.name}{a.source === 'trial' ? ' (free trial)' : ''} until {new Date(a.currentPeriodEnd).toLocaleString()}
            </p>
          ))}
          <p className="billing-note">
            {mode === 'manual'
              ? (paymentMode?.note ??
                'Pro/Nexus: pay via UPI QR, submit UTR + screenshot, owner approves before plan activates.')
              : mode === 'stripe'
                ? 'Paid plans use Stripe checkout and the customer portal.'
                : 'Development catalog mode: plan changes apply instantly without payment.'}
          </p>
          {mode === 'stripe' && (
            <button
              type="button"
              className="submit-button compact-submit"
              disabled={busy === 'portal'}
              onClick={() => void openPortal()}
            >
              {busy === 'portal' ? <Loader2 className="spin" size={16} /> : null}
              Manage subscription in Stripe
            </button>
          )}
          {paymentMode?.gateways && paymentMode.gateways.length > 0 && (
            <ul className="billing-gateway-list">
              {paymentMode.gateways.map((g) => (
                <li key={g.id} className={g.active ? 'billing-gateway-active' : ''} title={g.description}>
                  <span>{g.label}</span>
                  <small>
                    {g.active ? 'Active' : g.configured ? 'Keys set' : 'Optional'}
                  </small>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {pending && (
        <section className="section-panel">
          <span className="eyebrow">UNDER REVIEW</span>
          <h2>Payment pending approval</h2>
          <p className="zone-copy">
            <b>{pending.planId.toUpperCase()}</b> · UTR <b>{pending.utr}</b>
            {pending.amountInr ? ` · ₹${pending.amountInr}` : ''} — waiting for owner review.
          </p>
        </section>
      )}

      <div className="plans-grid">
        {plans.map((plan) => (
          <article key={plan.id} className={`section-panel plan-card${plan.highlighted ? ' plan-featured' : ''}${current === plan.id ? ' plan-active' : ''}`}>
            {plan.highlighted && (
              <span className="plan-ribbon">
                <Crown size={12} /> Popular
              </span>
            )}
            <h3>{plan.name}</h3>
            <p className="plan-price">
              <strong>${plan.priceMonthlyUsd}</strong>
              <span>/ mo</span>
            </p>
            <p className="plan-limits">
              {plan.mt5Accounts} MT5 accounts · {plan.strategies} strategies
            </p>
            <ul className="plan-features">
              {plan.features.map((f) => (
                <li key={f}>
                  <Check size={14} /> {f}
                </li>
              ))}
            </ul>
            <button
              type="button"
              className="submit-button compact-submit"
              disabled={busy === plan.id || current === plan.id || Boolean(pending && plan.id !== 'starter')}
              onClick={() => void selectPlan(plan.id)}
            >
              {busy === plan.id ? <Loader2 className="spin" size={16} /> : null}
              {current === plan.id ? (
                'Current plan'
              ) : (mode === 'manual' && plan.id !== 'starter') || !LEGACY_PLANS.includes(plan.id) ? (
                <>
                  <QrCode size={16} /> Pay with UPI
                </>
              ) : (
                `Choose ${plan.name}`
              )}
            </button>
          </article>
        ))}
      </div>

      {addons.length > 0 && (
        <section className="section-panel">
          <span className="eyebrow">ADD-ONS</span>
          <h2>Add to your plan</h2>
          <div className="plans-grid">
            {addons.map((addon) => {
              const owned = (subscription?.addons ?? []).find((a) => a.planId === addon.id && a.active);
              return (
                <article key={addon.id} className={`section-panel plan-card${owned ? ' plan-active' : ''}`}>
                  <h3>{addon.name}</h3>
                  <p className="plan-price"><strong>${addon.priceMonthlyUsd}</strong><span>/ mo</span></p>
                  <ul className="plan-features">
                    {addon.features.map((f) => <li key={f}><Check size={14} /> {f}</li>)}
                  </ul>
                  {owned && <p className="billing-renew">Active until {new Date(owned.currentPeriodEnd).toLocaleDateString()}{owned.source === 'trial' ? ' (trial)' : ''}</p>}
                  <button
                    type="button"
                    className="submit-button compact-submit"
                    disabled={Boolean(pending) || mode !== 'manual'}
                    title={mode !== 'manual' ? 'Add-ons are sold through manual UPI payment' : undefined}
                    onClick={() => setManualPlan(addon.id)}
                  >
                    <QrCode size={16} /> {owned ? 'Extend 1 month (UPI)' : 'Add with UPI'}
                  </button>
                </article>
              );
            })}
          </div>
        </section>
      )}

      <BillingHistory payments={myRequests} refreshKey={loadCount} />

      {manualPlan && (
        <ManualPaymentWizard
          planId={manualPlan}
          planName={[...plans, ...addons].find((p) => p.id === manualPlan)?.name ?? manualPlan}
          open
          onClose={() => setManualPlan(null)}
          onSubmitted={() => void load()}
        />
      )}
    </div>
  );
}
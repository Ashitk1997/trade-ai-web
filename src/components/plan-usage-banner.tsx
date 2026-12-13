'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Crown } from 'lucide-react';

type UsagePayload = {
  owner?: boolean;
  plan?: { name?: string };
  status?: string;
  trial?: {
    active?: boolean;
    phase?: 'free_trial' | 'starter_paid';
    marketDaysRemaining?: number;
    marketDaysUsed?: number;
    marketDaysTotal?: number;
    marketOpenDaysOnly?: boolean;
  };
  limits?: { mt5Accounts?: number; strategies?: number };
  usage?: {
    brokerAccounts?: number;
    activeStrategies?: number;
  };
};

export function PlanUsageBanner() {
  const [data, setData] = useState<UsagePayload | null>(null);

  useEffect(() => {
    fetch('/api/billing/usage', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then(setData)
      .catch(() => undefined);
  }, []);

  if (!data?.limits) return null;

  if (data.owner) {
    return (
      <section className="section-panel plan-usage-banner" aria-label="Plan usage">
        <div className="plan-usage-head">
          <span className="eyebrow">
            <Crown size={12} /> Owner account
            <span className="plan-trial-chip">All features · no plan limits</span>
          </span>
        </div>
      </section>
    );
  }

  const plan = data.plan?.name ?? 'Starter';
  const trial = data.trial;
  const trialActive = Boolean(trial?.active);
  const mt5 = data.usage?.brokerAccounts ?? 0;
  const mt5Max = data.limits.mt5Accounts ?? 2;
  const strat = data.usage?.activeStrategies ?? 0;
  const stratMax = data.limits.strategies ?? 3;
  const mt5Full = mt5 >= mt5Max;
  const stratFull = strat >= stratMax;

  return (
    <section className="section-panel plan-usage-banner" aria-label="Plan usage">
      <div className="plan-usage-head">
        <span className="eyebrow">
          <Crown size={12} /> {plan} plan
          {trialActive ? (
            <span className="plan-trial-chip">
              {trial?.phase === 'starter_paid' ? 'Starter' : 'Free trial'} · {trial?.marketDaysRemaining ?? 0} market
              day{(trial?.marketDaysRemaining ?? 0) === 1 ? '' : 's'} left
            </span>
          ) : data.status === 'past_due' ? (
            <span className="plan-trial-chip warn">Trial ended</span>
          ) : null}
        </span>
        <Link className="text-action" href="/billing">
          Upgrade
        </Link>
      </div>
      <div className="plan-usage-meters">
        <div className={mt5Full ? 'plan-usage-row warn' : 'plan-usage-row'}>
          <span>MT5 accounts</span>
          <strong>
            {mt5} / {mt5Max}
          </strong>
        </div>
        <hr />
        <div className={stratFull ? 'plan-usage-row warn' : 'plan-usage-row'}>
          <span>Active strategies</span>
          <strong>
            {strat} / {stratMax}
          </strong>
        </div>
      </div>
    </section>
  );
}
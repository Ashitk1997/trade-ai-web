'use client';

import { useEffect, useState } from 'react';

/** Feature keys granted by plans / add-ons (same list as the API's plan-features.ts). */
export type PlanFeature =
  | 'auto_trade'
  | 'telegram_signals'
  | 'telegram_auto_trade'
  | 'candlestick'
  | 'india_candlestick'
  | 'india_auto_trade'
  | 'india_fusion'
  | 'fusion_agent'
  | 'multi_trade'
  | 'backtest'
  | 'reports';

export const PLAN_FEATURE_LABELS: Record<PlanFeature, string> = {
  auto_trade: 'Strategies & Forex Auto Trade',
  telegram_signals: 'Telegram group signals',
  telegram_auto_trade: 'Telegram signal → auto-trade',
  candlestick: 'Candlestick strategies',
  india_candlestick: 'India Index Strategies alerts',
  india_auto_trade: 'India auto trade',
  india_fusion: 'India Fusion AI agent',
  fusion_agent: 'Fusion AI agent',
  multi_trade: 'Multi-account trade',
  backtest: 'Backtest',
  reports: 'Reports',
};

/** Which feature a page needs. Pages not listed (positions, chart, accounts, billing…) are always open. */
export const VIEW_FEATURE: Partial<Record<string, PlanFeature>> = {
  'auto-trade': 'auto_trade',
  'telegram-auto-trade': 'telegram_signals',
  'india-strategies': 'india_candlestick',
  'india-stocks': 'india_candlestick',
  'fusion-agent': 'fusion_agent',
  trade: 'multi_trade',
  backtest: 'backtest',
  reports: 'reports',
};

export type PlanAccess = {
  loaded: boolean;
  enforced: boolean;
  features: PlanFeature[];
  planName?: string;
  /** Subscription status: trialing, active, past_due, canceled. */
  planStatus?: string;
  /** Market days left on the free trial, when it is a trial. */
  trialDaysLeft?: number;
  /** India auto trade is open to customers (admins see its menu link anyway). */
  indiaOpen: boolean;
  /** India auto trade is sold separately, so it is locked without a paid plan also when plans are not enforced. */
  indiaLocked: boolean;
  /** India Fusion AI is in a paid plan or add-on (sold with India, never free). */
  indiaFusion: boolean;
  /** True when the page or feature is usable (always true until loaded or when not enforced). */
  allows: (feature: PlanFeature | undefined) => boolean;
};

type SubscriptionPayload = {
  features?: PlanFeature[];
  paidFeatures?: PlanFeature[];
  indiaOpen?: boolean;
  featureAccessEnforced?: boolean;
  plan?: { name?: string };
  status?: string;
  trial?: { active?: boolean; marketDaysRemaining?: number };
};

let cache: { at: number; data: SubscriptionPayload } | null = null;
const CACHE_MS = 60_000;

/**
 * The signed-in customer's plan access, from GET /billing/subscription. Super admins are never locked.
 * Fails open: if billing cannot be read, nothing is shown as locked (the API still enforces).
 */
export function usePlanAccess(role?: string): PlanAccess {
  const [data, setData] = useState<SubscriptionPayload | null>(cache && Date.now() - cache.at < CACHE_MS ? cache.data : null);

  useEffect(() => {
    if (cache && Date.now() - cache.at < CACHE_MS) return;
    let active = true;
    fetch('/api/billing/subscription', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((payload: SubscriptionPayload | null) => {
        if (!active || !payload) return;
        cache = { at: Date.now(), data: payload };
        setData(payload);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, []);

  const enforced = Boolean(data?.featureAccessEnforced) && role !== 'super_admin';
  const features = data?.features ?? [];
  return {
    loaded: data !== null,
    enforced,
    features,
    planName: data?.plan?.name,
    planStatus: data?.status,
    trialDaysLeft: data?.trial?.active ? data.trial.marketDaysRemaining : undefined,
    indiaOpen: Boolean(data?.indiaOpen),
    indiaLocked: Boolean(data?.paidFeatures && !data.paidFeatures.includes('india_auto_trade')),
    indiaFusion: Boolean(data?.paidFeatures?.includes('india_fusion')),
    allows: (feature) => !feature || !enforced || features.includes(feature),
  };
}

/** Drop the cached subscription (after a purchase or plan change). */
export function invalidatePlanAccess() {
  cache = null;
}

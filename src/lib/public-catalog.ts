import { getApiUrl } from './session';

export type PublicPlan = {
  id: string;
  kind: 'plan' | 'addon';
  name: string;
  priceMonthlyInr: number;
  mt5Accounts: number;
  strategies: number;
  periodType: 'market_days' | 'calendar_month';
  marketDaysInPeriod: number;
  features: string[];
  /** null = every feature (plan stored before feature access existed). */
  featureAccess: string[] | null;
  highlighted: boolean;
};

export type PublicCatalog = {
  plans: PublicPlan[];
  addons: PublicPlan[];
  features: ReadonlyArray<{ key: string; label: string }>;
};

/** Pricing for the public website, fetched on the server. Null when the API cannot be reached. */
export async function getPublicCatalog(): Promise<PublicCatalog | null> {
  try {
    const response = await fetch(`${getApiUrl()}/billing/public/catalog`, {
      next: { revalidate: 60 },
      signal: AbortSignal.timeout(6000),
    });
    if (!response.ok) return null;
    const data = (await response.json()) as PublicCatalog;
    return Array.isArray(data.plans) ? data : null;
  } catch {
    return null;
  }
}

export const formatRupees = (n: number) => `₹${Math.round(n).toLocaleString('en-IN')}`;

export function periodLabel(plan: Pick<PublicPlan, 'periodType' | 'marketDaysInPeriod'>): string {
  return plan.periodType === 'market_days' ? `${plan.marketDaysInPeriod || 10} market days` : 'month';
}

/** Does the plan grant this feature? A plan without a feature list grants all. */
export const planHasFeature = (plan: Pick<PublicPlan, 'featureAccess'>, key: string) =>
  plan.featureAccess == null || plan.featureAccess.includes(key);

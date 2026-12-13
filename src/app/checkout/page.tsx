import { redirect } from 'next/navigation';
import { CheckoutFlow } from '@/components/checkout-flow';
import { getSessionUser } from '@/lib/session';

export const dynamic = 'force-dynamic';

const PLAN_ID = /^[a-z0-9][a-z0-9_-]{1,31}$/;

/** Website → (sign in / create account) → here → Razorpay → dashboard. */
export default async function CheckoutPage({ searchParams }: { searchParams: Promise<{ plan?: string | string[] }> }) {
  const { plan } = await searchParams;
  if (typeof plan !== 'string' || !PLAN_ID.test(plan)) {
    redirect('/#pricing');
  }
  const user = await getSessionUser();
  if (!user) {
    // New visitors usually need an account; the form also has a Sign in tab.
    redirect(`/login?mode=register&plan=${encodeURIComponent(plan)}`);
  }
  return <CheckoutFlow planId={plan} />;
}

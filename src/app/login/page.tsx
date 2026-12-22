import { redirect } from 'next/navigation';
import { AuthPanel } from '@/components/auth-panel';
import { getPublicCatalog } from '@/lib/public-catalog';
import { getSessionUser } from '@/lib/session';

export const dynamic = 'force-dynamic';

const PLAN_ID = /^[a-z0-9][a-z0-9_-]{1,31}$/;

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ plan?: string | string[]; mode?: string | string[]; blocked?: string | string[] }>;
}) {
  const params = await searchParams;
  const plan = typeof params.plan === 'string' && PLAN_ID.test(params.plan) ? params.plan : undefined;
  const user = await getSessionUser();
  if (user) {
    redirect(plan ? `/checkout?plan=${encodeURIComponent(plan)}` : '/');
  }
  let planName: string | undefined;
  if (plan) {
    const catalog = await getPublicCatalog();
    planName = [...(catalog?.plans ?? []), ...(catalog?.addons ?? [])].find((p) => p.id === plan)?.name;
  }
  return (
    <AuthPanel
      initialMode={params.mode === 'register' ? 'register' : 'login'}
      plan={plan}
      planName={planName}
      initialError={params.blocked === '1' ? 'Your account is blocked. Contact support.' : undefined}
    />
  );
}

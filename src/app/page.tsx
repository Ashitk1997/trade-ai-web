import { Dashboard } from '@/components/dashboard';
import { MarketingSite } from '@/components/marketing/marketing-site';
import { isLang } from '@/components/marketing/marketing-copy';
import { PlanActivatedToast } from '@/components/plan-activated-toast';
import { getPublicCatalog } from '@/lib/public-catalog';
import { getSessionUser } from '@/lib/session';

export const dynamic = 'force-dynamic';

export default async function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ activated?: string | string[]; lang?: string | string[] }>;
}) {
  const user = await getSessionUser();
  const { activated, lang } = await searchParams;
  if (!user) {
    return <MarketingSite catalog={await getPublicCatalog()} lang={isLang(lang) ? lang : 'en'} />;
  }
  const planName = typeof activated === 'string' ? activated.slice(0, 60) : '';
  return (
    <>
      {planName ? <PlanActivatedToast planName={planName} /> : null}
      <Dashboard user={user} />
    </>
  );
}

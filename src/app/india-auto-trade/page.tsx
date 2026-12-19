import { AuthPanel } from '@/components/auth-panel';
import { Dashboard } from '@/components/dashboard';
import { IndiaAppReturn } from '@/components/india-app-return';
import { loginReturn } from '@/lib/india-auto-trade';
import { getSessionUser } from '@/lib/session';

export const dynamic = 'force-dynamic';

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function IndiaAutoTradePage({ searchParams }: Props) {
  const user = await getSessionUser();
  if (user) return <Dashboard user={user} view="india-auto-trade" />;
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(await searchParams)) if (typeof value === 'string') params.set(key, value);
  const back = loginReturn(params);
  return (
    <>
      {back ? <IndiaAppReturn back={back} /> : null}
      <AuthPanel />
    </>
  );
}

import { AuthPanel } from '@/components/auth-panel';
import { Dashboard } from '@/components/dashboard';
import { IndiaAppReturn } from '@/components/india-app-return';
import { getSessionUser } from '@/lib/session';

export const dynamic = 'force-dynamic';

type Props = { searchParams: Promise<{ tokenId?: string | string[] }> };

export default async function IndiaAutoTradePage({ searchParams }: Props) {
  const user = await getSessionUser();
  if (user) return <Dashboard user={user} view="india-auto-trade" />;
  const { tokenId } = await searchParams;
  return (
    <>
      {typeof tokenId === 'string' ? <IndiaAppReturn tokenId={tokenId} /> : null}
      <AuthPanel />
    </>
  );
}

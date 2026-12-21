import { AuthPanel } from '@/components/auth-panel';
import { Dashboard } from '@/components/dashboard';
import { getSessionUser } from '@/lib/session';

export const dynamic = 'force-dynamic';

export default async function IndiaPositionsPage() {
  const user = await getSessionUser();
  return user ? <Dashboard user={user} view="india-positions" /> : <AuthPanel />;
}

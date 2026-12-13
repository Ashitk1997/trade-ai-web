import { redirect } from 'next/navigation';
import { AuthPanel } from '@/components/auth-panel';
import { Dashboard } from '@/components/dashboard';
import { getSessionUser } from '@/lib/session';

export const dynamic = 'force-dynamic';

export default async function OwnerPage() {
  const user = await getSessionUser();
  if (user && user.role !== 'super_admin') redirect('/');
  return user ? <Dashboard user={user} view="owner" ownerSection="overview" /> : <AuthPanel />;
}

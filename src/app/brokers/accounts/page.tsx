import { AuthPanel } from '@/components/auth-panel';
import { BrokerAccounts } from '@/components/broker-accounts';
import { Dashboard } from '@/components/dashboard';
import { getSessionUser } from '@/lib/session';

export const dynamic = 'force-dynamic';

export default async function BrokerAccountsPage() {
  const user = await getSessionUser();
  return user ? <Dashboard user={user} view="accounts" /> : <AuthPanel />;
}
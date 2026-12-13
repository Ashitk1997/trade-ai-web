import { notFound, redirect } from 'next/navigation';
import { AuthPanel } from '@/components/auth-panel';
import { Dashboard } from '@/components/dashboard';
import { OWNER_SECTIONS, type OwnerSection } from '@/lib/owner-sections';
import { getSessionUser } from '@/lib/session';

export const dynamic = 'force-dynamic';

export default async function OwnerSectionPage({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  if (!(OWNER_SECTIONS as readonly string[]).includes(section)) notFound();
  const user = await getSessionUser();
  if (user && user.role !== 'super_admin') redirect('/');
  return user ? <Dashboard user={user} view="owner" ownerSection={section as OwnerSection} /> : <AuthPanel />;
}

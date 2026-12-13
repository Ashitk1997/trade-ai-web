import { notFound } from 'next/navigation';
import { AuthPanel } from '@/components/auth-panel';
import { InvoiceDocument } from '@/components/invoice-document';
import type { Invoice } from '@/lib/invoices';
import { getApiUrl, getSessionToken, getSessionUser } from '@/lib/session';

export const dynamic = 'force-dynamic';

/** Printable invoice / payment receipt. Customers see their own; the owner sees any. */
export default async function InvoicePage({ params }: { params: Promise<{ invoiceId: string }> }) {
  const { invoiceId } = await params;
  const user = await getSessionUser();
  if (!user) return <AuthPanel />;
  const token = await getSessionToken();
  const response = await fetch(`${getApiUrl()}/billing/invoices/${encodeURIComponent(invoiceId)}`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  }).catch(() => null);
  if (!response || response.status === 404 || response.status === 403) notFound();
  if (!response.ok) {
    return (
      <main className="invoice-page">
        <p className="form-error">Could not load this invoice. Try again in a moment.</p>
      </main>
    );
  }
  const invoice = (await response.json()) as Invoice;
  return <InvoiceDocument invoice={invoice} backHref={user.role === 'super_admin' ? '/owner/invoices' : '/billing'} />;
}

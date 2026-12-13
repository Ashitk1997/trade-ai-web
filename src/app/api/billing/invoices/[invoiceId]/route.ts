import { proxyApiRequest } from '@/lib/api-proxy';

export async function GET(_request: Request, context: { params: Promise<{ invoiceId: string }> }) {
  const { invoiceId } = await context.params;
  return proxyApiRequest(`/billing/invoices/${encodeURIComponent(invoiceId)}`);
}

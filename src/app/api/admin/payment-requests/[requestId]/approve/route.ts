import { proxyApiRequest } from '@/lib/api-proxy';

export async function PATCH(request: Request, context: { params: Promise<{ requestId: string }> }) {
  const { requestId } = await context.params;
  const body = await request.json().catch(() => ({}));
  return proxyApiRequest(`/admin/payment-requests/${requestId}/approve`, 'PATCH', body);
}
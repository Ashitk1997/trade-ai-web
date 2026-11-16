import { proxyApiRequest } from '@/lib/api-proxy';

export async function PATCH(request: Request, context: { params: Promise<{ userId: string }> }) {
  const { userId } = await context.params;
  const body = await request.json().catch(() => ({}));
  return proxyApiRequest(`/admin/users/${userId}/subscription`, 'PATCH', body);
}
import { proxyApiRequest } from '@/lib/api-proxy';

export async function GET(request: Request) {
  const query = new URL(request.url).searchParams.toString();
  const path = query ? `/admin/payment-requests?${query}` : '/admin/payment-requests';
  return proxyApiRequest(path);
}
import { proxyApiRequest } from '@/lib/api-proxy';

export async function GET(request: Request) {
  const query = new URL(request.url).searchParams.toString();
  const path = query ? `/billing/manual-payment/quote?${query}` : '/billing/manual-payment/quote';
  return proxyApiRequest(path);
}
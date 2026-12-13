import { proxyApiRequest } from '@/lib/api-proxy';

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  return proxyApiRequest('/billing/razorpay/verify', 'POST', body, 20_000);
}

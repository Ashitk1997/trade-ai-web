import { proxyApiRequest } from '@/lib/api-proxy';

export async function GET() {
  return proxyApiRequest('/billing/subscription');
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}));
  return proxyApiRequest('/billing/subscription', 'POST', body);
}
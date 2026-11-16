import { proxyApiRequest } from '@/lib/api-proxy';

export async function POST() {
  return proxyApiRequest('/billing/portal', 'POST', {});
}
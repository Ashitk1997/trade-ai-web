import { proxyApiRequest } from '@/lib/api-proxy';

export async function GET() {
  return proxyApiRequest('/strategy-performance/year', 'GET', undefined, 20_000);
}

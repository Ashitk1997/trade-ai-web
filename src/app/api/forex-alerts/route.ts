import { proxyApiRequest } from '@/lib/api-proxy';

export function GET() {
  return proxyApiRequest('/forex-alerts', 'GET', undefined, 20_000);
}

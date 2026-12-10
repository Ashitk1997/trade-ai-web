import { proxyApiRequest } from '@/lib/api-proxy';

export async function GET() {
  return proxyApiRequest('/candlestick-strategies', 'GET', undefined, 60_000);
}
import { proxyApiRequest } from '@/lib/api-proxy';

export async function GET(request: Request) {
  return proxyApiRequest(`/strategy-performance${new URL(request.url).search}`, 'GET', undefined, 20_000);
}

import { proxyBrokerRequest } from '@/lib/broker-proxy';

export const dynamic = 'force-dynamic';

export const GET = (request: Request) => {
  const url = new URL(request.url);
  const pageSize = url.searchParams.get('pageSize');
  const qs = pageSize ? `?pageSize=${encodeURIComponent(pageSize)}` : '';
  return proxyBrokerRequest(request, `/brokers/accounts/trade-history${qs}`, 'GET');
};
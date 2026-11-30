import { proxyBrokerRequest } from '@/lib/broker-proxy';

export const dynamic = 'force-dynamic';

export const GET = (request: Request) => {
  const url = new URL(request.url);
  const forward = new URLSearchParams();
  for (const key of ['pageSize', 'from', 'to', 'accountId']) {
    const value = url.searchParams.get(key);
    if (value) forward.set(key, value);
  }
  const qs = forward.toString();
  return proxyBrokerRequest(request, `/brokers/accounts/trade-history${qs ? `?${qs}` : ''}`, 'GET');
};
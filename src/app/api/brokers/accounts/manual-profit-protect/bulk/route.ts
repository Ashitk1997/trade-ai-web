import { proxyBrokerRequest } from '@/lib/broker-proxy';

export async function PATCH(request: Request) {
  return proxyBrokerRequest(request, '/brokers/accounts/manual-profit-protect/bulk', 'PATCH');
}
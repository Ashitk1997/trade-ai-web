import { proxyBrokerRequest } from '@/lib/broker-proxy';

export async function GET(request: Request) {
  return proxyBrokerRequest(request, '/brokers/accounts/manual-profit-protect', 'GET');
}
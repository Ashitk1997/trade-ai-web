import { proxyBrokerRequest } from '@/lib/broker-proxy';

export async function POST(request: Request) {
  return proxyBrokerRequest(request, '/brokers/accounts/cancel-pending/bulk', 'POST');
}
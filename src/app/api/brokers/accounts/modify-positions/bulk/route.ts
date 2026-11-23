import { proxyBrokerRequest } from '@/lib/broker-proxy';

export const POST = (request: Request) =>
  proxyBrokerRequest(request, '/brokers/accounts/modify-positions/bulk', 'POST');
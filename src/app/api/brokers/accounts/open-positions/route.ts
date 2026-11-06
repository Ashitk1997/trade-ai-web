import { proxyBrokerRequest } from '@/lib/broker-proxy';

export const dynamic = 'force-dynamic';

export const GET = (request: Request) =>
  proxyBrokerRequest(request, '/brokers/accounts/open-positions', 'GET');

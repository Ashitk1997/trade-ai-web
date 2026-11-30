import { proxyBrokerRequest } from '@/lib/broker-proxy';

export const GET = (request: Request) => {
  const refresh = new URL(request.url).searchParams.get('refresh');
  return proxyBrokerRequest(request, refresh === 'false' ? '/brokers/accounts?refresh=false' : '/brokers/accounts', 'GET');
};
export const POST = (request: Request) => proxyBrokerRequest(request, '/brokers/accounts', 'POST');
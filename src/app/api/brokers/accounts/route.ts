import { proxyBrokerRequest } from '@/lib/broker-proxy';

export const GET = (request: Request) => proxyBrokerRequest(request, '/brokers/accounts', 'GET');
export const POST = (request: Request) => proxyBrokerRequest(request, '/brokers/accounts', 'POST');
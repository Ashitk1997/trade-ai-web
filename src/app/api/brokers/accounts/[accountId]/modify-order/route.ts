import { proxyBrokerRequest } from '@/lib/broker-proxy';

export const dynamic = 'force-dynamic';

export const POST = (request: Request, context: { params: Promise<{ accountId: string }> }) =>
  context.params.then(({ accountId }) =>
    proxyBrokerRequest(request, `/brokers/accounts/${encodeURIComponent(accountId)}/modify-order`, 'POST'),
  );
import { proxyBrokerRequest } from '@/lib/broker-proxy';

export const dynamic = 'force-dynamic';

export async function GET(
  request: Request,
  context: { params: Promise<{ accountId: string }> },
) {
  const { accountId } = await context.params;
  return proxyBrokerRequest(request, `/brokers/accounts/${encodeURIComponent(accountId)}/positions`, 'GET');
}

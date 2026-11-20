import { NextResponse } from 'next/server';
import { proxyBrokerRequest } from '@/lib/broker-proxy';

type RouteContext = { params: Promise<{ accountId: string }> };

export const dynamic = 'force-dynamic';

export async function GET(request: Request, context: RouteContext) {
  const { accountId } = await context.params;
  if (!/^[a-f\d]{24}$/i.test(accountId)) {
    return NextResponse.json({ message: 'Broker account not found.' }, { status: 404 });
  }
  return proxyBrokerRequest(request, `/brokers/accounts/${accountId}/pending-orders`, 'GET');
}

export async function DELETE(request: Request, context: RouteContext) {
  const { accountId } = await context.params;
  if (!/^[a-f\d]{24}$/i.test(accountId)) {
    return NextResponse.json({ message: 'Broker account not found.' }, { status: 404 });
  }
  return proxyBrokerRequest(request, `/brokers/accounts/${accountId}/pending-orders`, 'DELETE');
}

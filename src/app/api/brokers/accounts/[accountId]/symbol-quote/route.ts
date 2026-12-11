import { NextResponse } from 'next/server';
import { proxyBrokerRequest } from '@/lib/broker-proxy';

type RouteContext = { params: Promise<{ accountId: string }> };

export async function GET(request: Request, context: RouteContext) {
  const { accountId } = await context.params;
  if (!/^[a-f\d]{24}$/i.test(accountId)) {
    return NextResponse.json({ message: 'Broker account not found.' }, { status: 404 });
  }
  const url = new URL(request.url);
  const symbol = url.searchParams.get('symbol')?.trim();
  if (!symbol) {
    return NextResponse.json({ message: 'symbol is required.' }, { status: 400 });
  }
  const qs = `?symbol=${encodeURIComponent(symbol)}`;
  return proxyBrokerRequest(request, `/brokers/accounts/${accountId}/symbol-quote${qs}`, 'GET');
}
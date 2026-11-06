import { NextResponse } from 'next/server';
import { proxyBrokerRequest } from '@/lib/broker-proxy';

type RouteContext = { params: Promise<{ accountId: string; action: string }> };

async function route(request: Request, context: RouteContext, method: 'GET' | 'POST') {
  const { accountId, action } = await context.params;
  if (!/^[a-f\d]{24}$/i.test(accountId)) {
    return NextResponse.json({ message: 'Broker account not found.' }, { status: 404 });
  }
  if ((action === 'status' && method === 'GET') ||
      ((action === 'connect' || action === 'disconnect') && method === 'POST')) {
    return proxyBrokerRequest(request, `/brokers/accounts/${accountId}/${action}`, method);
  }
  return NextResponse.json({ message: 'Route not found.' }, { status: 404 });
}

export const GET = (request: Request, context: RouteContext) => route(request, context, 'GET');
export const POST = (request: Request, context: RouteContext) => route(request, context, 'POST');
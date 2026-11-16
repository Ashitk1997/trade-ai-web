import { NextResponse } from 'next/server';
import { proxyBrokerRequest } from '@/lib/broker-proxy';

type RouteContext = { params: Promise<{ accountId: string }> };

export const PATCH = async (request: Request, context: RouteContext) => {
  const { accountId } = await context.params;
  if (!/^[a-f\d]{24}$/i.test(accountId)) {
    return NextResponse.json({ message: 'Broker account not found.' }, { status: 404 });
  }
  return proxyBrokerRequest(request, `/brokers/accounts/${accountId}`, 'PATCH');
};

export const DELETE = async (request: Request, context: RouteContext) => {
  const { accountId } = await context.params;
  if (!/^[a-f\d]{24}$/i.test(accountId)) {
    return NextResponse.json({ message: 'Broker account not found.' }, { status: 404 });
  }
  return proxyBrokerRequest(request, `/brokers/accounts/${accountId}`, 'DELETE');
};

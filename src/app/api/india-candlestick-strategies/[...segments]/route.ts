import type { NextRequest } from 'next/server';
import { proxyApiRequest } from '@/lib/api-proxy';

type RouteContext = { params: Promise<{ segments: string[] }> };

async function forward(request: NextRequest, context: RouteContext) {
  const { segments } = await context.params;
  const path = `/india-candlestick-strategies/${segments.join('/')}`;
  const method = request.method as 'GET' | 'POST' | 'PATCH' | 'DELETE' | 'PUT';
  if (method === 'GET') {
    const qs = request.nextUrl.searchParams.toString();
    return proxyApiRequest(qs ? `${path}?${qs}` : path, 'GET', undefined, 60_000);
  }
  if (method === 'POST' || method === 'PATCH' || method === 'PUT') {
    const body = await request.json().catch(() => null);
    if (body === null) {
      return proxyApiRequest(path, method, undefined, 90_000);
    }
    return proxyApiRequest(path, method, body, 90_000);
  }
  return proxyApiRequest(path, method);
}

export async function GET(request: NextRequest, context: RouteContext) {
  return forward(request, context);
}

export async function PUT(request: NextRequest, context: RouteContext) {
  return forward(request, context);
}

export async function POST(request: NextRequest, context: RouteContext) {
  return forward(request, context);
}
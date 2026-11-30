import type { NextRequest } from 'next/server';
import { proxyApiRequest } from '@/lib/api-proxy';

type RouteContext = { params: Promise<{ segments: string[] }> };

async function forward(request: NextRequest, context: RouteContext) {
  const { segments } = await context.params;
  const path = `/news/${segments.join('/')}`;
  const method = request.method as 'GET' | 'POST' | 'PATCH' | 'DELETE';
  if (method === 'GET') {
    const qs = request.nextUrl.searchParams.toString();
    return proxyApiRequest(qs ? `${path}?${qs}` : path, 'GET', undefined, 20_000);
  }
  if (method === 'POST' || method === 'PATCH') {
    const body = await request.json().catch(() => null);
    if (body === null) {
      return proxyApiRequest(path, method, undefined, 20_000);
    }
    return proxyApiRequest(path, method, body, 20_000);
  }
  return proxyApiRequest(path, method);
}

export async function GET(request: NextRequest, context: RouteContext) {
  return forward(request, context);
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  return forward(request, context);
}

export async function POST(request: NextRequest, context: RouteContext) {
  return forward(request, context);
}
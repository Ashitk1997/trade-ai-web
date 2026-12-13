import type { NextRequest } from 'next/server';
import { proxyApiRequest } from '@/lib/api-proxy';

type RouteContext = { params: Promise<{ segments: string[] }> };

/** Forwards /api/v1/* to the API with the session token. The API checks roles (owner routes: super admin). */
async function forward(request: NextRequest, context: RouteContext) {
  const { segments } = await context.params;
  const path = `/api/v1/${segments.map(encodeURIComponent).join('/')}`;
  const method = request.method as 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  const qs = request.nextUrl.searchParams.toString();
  const target = qs ? `${path}?${qs}` : path;
  if (method === 'GET' || method === 'DELETE') return proxyApiRequest(target, method, undefined, 30_000);
  const body = await request.json().catch(() => undefined);
  return proxyApiRequest(target, method, body, 30_000);
}

export async function GET(request: NextRequest, context: RouteContext) {
  return forward(request, context);
}
export async function POST(request: NextRequest, context: RouteContext) {
  return forward(request, context);
}
export async function PATCH(request: NextRequest, context: RouteContext) {
  return forward(request, context);
}
export async function PUT(request: NextRequest, context: RouteContext) {
  return forward(request, context);
}
export async function DELETE(request: NextRequest, context: RouteContext) {
  return forward(request, context);
}

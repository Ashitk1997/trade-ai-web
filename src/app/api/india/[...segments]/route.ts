import type { NextRequest } from 'next/server';
import { proxyApiRequest } from '@/lib/api-proxy';

type RouteContext = { params: Promise<{ segments: string[] }> };

async function forward(request: NextRequest, context: RouteContext) {
  const { segments } = await context.params;
  const body: unknown = request.method === 'GET' ? undefined : await request.json().catch(() => undefined);
  return proxyApiRequest(
    `/india/${segments.map(encodeURIComponent).join('/')}`,
    request.method as 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE',
    body,
    20_000,
  );
}

export { forward as GET, forward as POST, forward as PATCH, forward as PUT, forward as DELETE };

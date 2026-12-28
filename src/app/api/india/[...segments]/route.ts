import type { NextRequest } from 'next/server';
import { proxyApiRequest } from '@/lib/api-proxy';

type RouteContext = { params: Promise<{ segments: string[] }> };

async function forward(request: NextRequest, context: RouteContext) {
  const { segments } = await context.params;
  const body: unknown = request.method === 'GET' ? undefined : await request.json().catch(() => undefined);
  // The query too (positions/history?from=…&to=…).
  return proxyApiRequest(
    `/india/${segments.map(encodeURIComponent).join('/')}${request.nextUrl.search}`,
    request.method as 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE',
    body,
    // A long PDF report, or one sent to Telegram, takes longer to make.
    segments.at(-1) === 'export' || (segments[1] === 'history' && segments[2] === 'telegram') ? 90_000
      // A test order asks the broker several times.
      : segments.at(-1) === 'test-order' ? 90_000 : 20_000,
  );
}

export { forward as GET, forward as POST, forward as PATCH, forward as PUT, forward as DELETE };

import { getApiUrl, getSessionToken } from '@/lib/session';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

export async function GET(request: Request) {
  const token = await getSessionToken();
  if (!token) {
    return new Response('Authentication is required.', { status: 401 });
  }

  const url = new URL(request.url);
  const accountId = url.searchParams.get('accountId');
  const symbol = url.searchParams.get('symbol');
  if (!accountId || !symbol) {
    return new Response('accountId and symbol are required.', { status: 400 });
  }

  const upstream = await fetch(
    `${getApiUrl()}/strategies/tick-stream?accountId=${encodeURIComponent(accountId)}&symbol=${encodeURIComponent(symbol)}`,
    {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'text/event-stream',
        Connection: 'keep-alive',
      },
      cache: 'no-store',
      signal: AbortSignal.timeout(330_000),
    },
  );

  if (!upstream.ok || !upstream.body) {
    const message = await upstream.text().catch(() => 'Tick stream failed.');
    return new Response(message, { status: upstream.status });
  }

  return new Response(upstream.body, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  });
}

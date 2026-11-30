import { NextResponse } from 'next/server';
import { getApiUrl, getSessionToken } from '@/lib/session';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const token = await getSessionToken();
  if (!token) {
    return NextResponse.json({ message: 'Authentication is required.' }, { status: 401 });
  }
  const query = new URL(request.url).search;
  try {
    const response = await fetch(`${getApiUrl()}/auto-trade/telegram-sync${query}`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
      signal: AbortSignal.timeout(6_000),
    });
    const payload = await response.json().catch(() => ({ message: 'Sync request failed.' }));
    return NextResponse.json(payload, { status: response.status });
  } catch {
    return NextResponse.json({ message: 'The auto-trade sync API is unavailable.' }, { status: 503 });
  }
}
import { NextResponse } from 'next/server';
import { getApiUrl, getSessionToken } from '@/lib/session';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const token = await getSessionToken();
  if (!token) {
    return NextResponse.json({ message: 'Authentication is required.' }, { status: 401 });
  }
  const { searchParams } = new URL(request.url);
  const accountId = searchParams.get('accountId')?.trim();
  const path = accountId
    ? `/positions/snapshot?accountId=${encodeURIComponent(accountId)}`
    : '/positions/snapshot';
  try {
    const response = await fetch(`${getApiUrl()}${path}`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
      signal: AbortSignal.timeout(15_000),
    });
    const body = await response.json();
    return NextResponse.json(body, { status: response.status });
  } catch {
    return NextResponse.json({ message: 'Could not load position snapshot.' }, { status: 502 });
  }
}
import { NextResponse } from 'next/server';
import { getApiUrl, getSessionToken } from '@/lib/session';

export async function POST(request: Request) {
  const token = await getSessionToken();
  if (!token) return NextResponse.json({ message: 'Authentication is required.' }, { status: 401 });
  const body = JSON.stringify(await request.json());
  const response = await fetch(`${getApiUrl()}/strategies/chart-data`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body,
    cache: 'no-store',
    signal: AbortSignal.timeout(90_000),
  });
  const payload = await response.json().catch(() => ({ message: 'Chart data request failed.' }));
  return NextResponse.json(payload, { status: response.status });
}

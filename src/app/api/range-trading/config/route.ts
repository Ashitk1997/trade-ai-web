import { NextResponse } from 'next/server';
import { getApiUrl, getSessionToken } from '@/lib/session';

async function proxy(method: string, body?: string) {
  const token = await getSessionToken();
  if (!token) return NextResponse.json({ message: 'Authentication is required.' }, { status: 401 });
  const response = await fetch(`${getApiUrl()}/range-trading/config`, {
    method,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body,
    cache: 'no-store',
    signal: AbortSignal.timeout(90_000),
  });
  const payload = await response.json().catch(() => ({ message: 'Range trading config failed.' }));
  return NextResponse.json(payload, { status: response.status });
}

export async function GET() {
  return proxy('GET');
}

export async function PUT(request: Request) {
  return proxy('PUT', JSON.stringify(await request.json()));
}

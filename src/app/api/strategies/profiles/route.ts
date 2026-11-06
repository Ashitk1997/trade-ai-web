import { NextResponse } from 'next/server';
import { getApiUrl, getSessionToken } from '@/lib/session';

async function proxy(method: 'GET' | 'POST', body?: string) {
  const token = await getSessionToken();
  if (!token) return NextResponse.json({ message: 'Authentication is required.' }, { status: 401 });
  const response = await fetch(`${getApiUrl()}/strategies/profiles`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body,
    cache: 'no-store',
  });
  const payload = await response.json().catch(() => ({ message: 'Strategy profile request failed.' }));
  return NextResponse.json(payload, { status: response.status });
}

export async function GET() {
  return proxy('GET');
}

export async function POST(request: Request) {
  const body = JSON.stringify(await request.json());
  return proxy('POST', body);
}

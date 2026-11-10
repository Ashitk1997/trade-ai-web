import { NextResponse } from 'next/server';
import { getApiUrl, getSessionToken } from '@/lib/session';

async function proxy(path: string, method: 'GET' | 'POST' | 'PATCH', body?: string) {
  const token = await getSessionToken();
  if (!token) return NextResponse.json({ message: 'Authentication is required.' }, { status: 401 });
  const response = await fetch(`${getApiUrl()}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(body ? { 'Content-Type': 'application/json' } : {}),
    },
    body,
    cache: 'no-store',
  });
  const payload = await response.json().catch(() => ({ message: 'Strategy assignment request failed.' }));
  return NextResponse.json(payload, { status: response.status });
}

export async function GET(request: Request) {
  const accountId = new URL(request.url).searchParams.get('accountId');
  const query = accountId && /^[a-f\d]{24}$/i.test(accountId) ? `?accountId=${accountId}` : '';
  return proxy(`/strategies/assignments${query}`, 'GET');
}

export async function POST(request: Request) {
  return proxy('/strategies/assignments', 'POST', JSON.stringify(await request.json()));
}

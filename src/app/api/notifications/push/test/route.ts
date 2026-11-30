import { NextResponse } from 'next/server';
import { getApiUrl, getSessionToken } from '@/lib/session';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  const token = await getSessionToken();
  if (!token) {
    return NextResponse.json({ message: 'Authentication is required.' }, { status: 401 });
  }
  const body = await request.text();
  try {
    const response = await fetch(`${getApiUrl()}/notifications/push/test`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: body || '{}',
      cache: 'no-store',
    });
    const payload = await response.json().catch(() => ({ message: 'Test push failed.' }));
    return NextResponse.json(payload, { status: response.status });
  } catch {
    return NextResponse.json({ message: 'The push test API is unavailable.' }, { status: 503 });
  }
}
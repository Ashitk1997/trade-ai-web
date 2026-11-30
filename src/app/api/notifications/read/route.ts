import { NextResponse } from 'next/server';
import { getApiUrl, getSessionToken } from '@/lib/session';

export async function POST(request: Request) {
  const token = await getSessionToken();
  if (!token) {
    return NextResponse.json({ message: 'Authentication is required.' }, { status: 401 });
  }
  const body = await request.json().catch(() => ({}));
  try {
    const response = await fetch(`${getApiUrl()}/notifications/read`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
      cache: 'no-store',
      signal: AbortSignal.timeout(12_000),
    });
    const payload = await response.json().catch(() => ({ message: 'Mark read failed.' }));
    return NextResponse.json(payload, { status: response.status });
  } catch {
    return NextResponse.json({ message: 'The notifications API is unavailable.' }, { status: 503 });
  }
}
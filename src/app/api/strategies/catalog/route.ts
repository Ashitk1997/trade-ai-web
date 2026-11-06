import { NextResponse } from 'next/server';
import { getApiUrl, getSessionToken } from '@/lib/session';

export async function GET() {
  const token = await getSessionToken();
  if (!token) return NextResponse.json({ message: 'Authentication is required.' }, { status: 401 });
  const response = await fetch(`${getApiUrl()}/strategies/catalog`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  });
  const payload = await response.json().catch(() => ({ message: 'Could not load strategy catalog.' }));
  return NextResponse.json(payload, { status: response.status });
}

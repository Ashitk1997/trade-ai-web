import { NextRequest, NextResponse } from 'next/server';
import { getApiUrl, getSessionToken } from '@/lib/session';

export async function GET(request: NextRequest) {
  const token = await getSessionToken();
  if (!token) return NextResponse.json({ message: 'Unauthorized.' }, { status: 401 });

  const company = request.nextUrl.searchParams.get('company') ?? '';
  const url = new URL(`${getApiUrl()}/brokers/server-search`);
  url.searchParams.set('company', company);

  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  });
  const payload = await response.json().catch(() => ({ message: 'Invalid response from API.' }));
  return NextResponse.json(payload, { status: response.status });
}

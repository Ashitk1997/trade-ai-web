import { NextResponse } from 'next/server';
import { getApiUrl, getSessionToken } from '@/lib/session';

export async function GET(request: Request) {
  const token = await getSessionToken();
  if (!token) return NextResponse.json({ message: 'Authentication is required.' }, { status: 401 });
  const accountId = new URL(request.url).searchParams.get('accountId');
  const query = accountId && /^[a-f\d]{24}$/i.test(accountId) ? `?accountId=${accountId}` : '';
  const response = await fetch(`${getApiUrl()}/executions${query}`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  });
  const payload = await response.json().catch(() => ({ message: 'Could not load executions.' }));
  return NextResponse.json(payload, { status: response.status });
}

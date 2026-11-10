import { NextResponse } from 'next/server';
import { getApiUrl, getSessionToken } from '@/lib/session';

export async function GET(_request: Request, context: { params: Promise<{ accountId: string }> }) {
  const token = await getSessionToken();
  if (!token) return NextResponse.json({ message: 'Authentication is required.' }, { status: 401 });
  const { accountId } = await context.params;
  const response = await fetch(`${getApiUrl()}/range-trading/dashboard/${accountId}`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
    signal: AbortSignal.timeout(90_000),
  });
  const payload = await response.json().catch(() => ({ message: 'Dashboard load failed.' }));
  return NextResponse.json(payload, { status: response.status });
}

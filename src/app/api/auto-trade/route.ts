import { NextResponse } from 'next/server';
import { getApiUrl, getSessionToken } from '@/lib/session';

async function proxyAutoTrade(request: Request, method: 'GET' | 'POST') {
  const token = await getSessionToken();
  if (!token) {
    return NextResponse.json({ message: 'Authentication is required.' }, { status: 401 });
  }

  let body: string | undefined;
  if (method === 'POST') {
    try {
      body = JSON.stringify(await request.json());
    } catch {
      return NextResponse.json({ message: 'A valid JSON request body is required.' }, { status: 400 });
    }
  }

  try {
    const response = await fetch(`${getApiUrl()}/auto-trade`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body,
      cache: 'no-store',
      signal: AbortSignal.timeout(method === 'POST' ? 15_000 : 45_000),
    });
    const payload = await response.json().catch(() => ({ message: 'Auto-trade request failed.' }));
    return NextResponse.json(payload, { status: response.status });
  } catch {
    return NextResponse.json({ message: 'The auto-trade API is unavailable.' }, { status: 503 });
  }
}

export async function GET() {
  return proxyAutoTrade(new Request('http://local/auto-trade'), 'GET');
}

export async function POST(request: Request) {
  return proxyAutoTrade(request, 'POST');
}

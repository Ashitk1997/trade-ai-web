import { NextResponse } from 'next/server';
import { getApiUrl, getSessionToken } from '@/lib/session';

/** Forward a JSON request to the API's /users/me/* routes with the session token. */
export async function proxyProfile(path: string, init: { method: string; body?: string }) {
  const token = await getSessionToken();
  if (!token) return NextResponse.json({ message: 'Authentication is required.' }, { status: 401 });
  try {
    const response = await fetch(`${getApiUrl()}/users/me/${path}`, {
      method: init.method,
      headers: { Authorization: `Bearer ${token}`, ...(init.body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
      body: init.body,
      cache: 'no-store',
      signal: AbortSignal.timeout(15_000),
    });
    const body = await response.json().catch(() => ({}));
    return NextResponse.json(body, { status: response.status });
  } catch {
    return NextResponse.json({ message: 'Could not reach the server.' }, { status: 502 });
  }
}

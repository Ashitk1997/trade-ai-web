import { NextResponse } from 'next/server';
import { getApiUrl, getSessionToken, SESSION_COOKIE, sessionCookieAttributes } from '@/lib/session';

export const dynamic = 'force-dynamic';

/** Add, change or remove the account's email. The API returns a new token, which replaces the session cookie. */
export async function POST(request: Request) {
  const token = await getSessionToken();
  if (!token) return NextResponse.json({ message: 'Authentication is required.' }, { status: 401 });
  try {
    const response = await fetch(`${getApiUrl()}/users/me/email`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: await request.text(),
      cache: 'no-store',
      signal: AbortSignal.timeout(15_000),
    });
    const body = (await response.json().catch(() => ({}))) as { profile?: unknown; accessToken?: string; message?: unknown };
    if (!response.ok) return NextResponse.json({ message: body.message ?? 'Could not change the email.' }, { status: response.status });
    const result = NextResponse.json({ profile: body.profile });
    if (body.accessToken) {
      result.cookies.set(
        SESSION_COOKIE,
        body.accessToken,
        sessionCookieAttributes(Number(process.env.SESSION_MAX_AGE_SECONDS ?? 86_400)),
      );
    }
    return result;
  } catch {
    return NextResponse.json({ message: 'Could not reach the server.' }, { status: 502 });
  }
}

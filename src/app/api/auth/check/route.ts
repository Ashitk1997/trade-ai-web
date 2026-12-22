import { NextResponse } from 'next/server';
import { getApiUrl, getSessionToken, SESSION_COOKIE, sessionCookieAttributes } from '@/lib/session';

export const dynamic = 'force-dynamic';

/** Same text as the API's account-block.ts. */
const BLOCKED_MESSAGE = 'Your account is blocked. Contact support.';

/**
 * For SessionWatch: whether the signed-in session still holds. "ended" or "blocked" (banned by the owner, with the
 * message shown) clear the cookie. No cookie: "out". The API not answering keeps the session ("in").
 */
export async function GET() {
  const token = await getSessionToken();
  if (!token) return NextResponse.json({ state: 'out' });
  let response: Response;
  try {
    response = await fetch(`${getApiUrl()}/auth/me`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
      signal: AbortSignal.timeout(5000),
    });
  } catch {
    return NextResponse.json({ state: 'in' });
  }
  if (response.status !== 401) return NextResponse.json({ state: 'in' });
  const body = (await response.json().catch(() => ({}))) as { message?: unknown };
  const result = NextResponse.json({ state: body.message === BLOCKED_MESSAGE ? 'blocked' : 'ended' });
  result.cookies.set(SESSION_COOKIE, '', sessionCookieAttributes(0));
  return result;
}

import { NextResponse } from 'next/server';
import { getApiUrl, SESSION_COOKIE } from './session';

export async function authenticate(request: Request, action: 'login' | 'register') {
  let credentials: unknown;
  try {
    credentials = await request.json();
  } catch {
    return NextResponse.json({ message: 'A valid JSON request body is required.' }, { status: 400 });
  }

  try {
    const response = await fetch(`${getApiUrl()}/auth/${action}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(credentials),
      cache: 'no-store',
      signal: AbortSignal.timeout(8000),
    });
    const payload = (await response.json()) as {
      accessToken?: string;
      user?: { id: string; email: string; role: 'user' | 'admin' | 'super_admin' };
      message?: string | string[];
    };

    if (!response.ok) {
      return NextResponse.json(
        { message: payload.message ?? 'Authentication failed.' },
        { status: response.status },
      );
    }
    if (!payload.accessToken || !payload.user) {
      return NextResponse.json({ message: 'The API returned an invalid authentication response.' }, { status: 502 });
    }

    const cookieSecure = process.env.SESSION_COOKIE_SECURE === 'true';

    const result = NextResponse.json({ user: payload.user });
    result.cookies.set(SESSION_COOKIE, payload.accessToken, {
      httpOnly: true,
      secure: cookieSecure,
      sameSite: 'lax',
      path: '/',
      maxAge: Number(process.env.SESSION_MAX_AGE_SECONDS ?? 86_400),
    });
    return result;
  } catch {
    return NextResponse.json({ message: 'The authentication service is unavailable.' }, { status: 503 });
  }
}
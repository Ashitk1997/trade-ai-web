import { cookies } from 'next/headers';

export const SESSION_COOKIE = 'tradeai_session';

/** Cookie attrs must match on set and clear (see auth login + logout routes). */
export function sessionCookieAttributes(maxAge: number) {
  const cookieSecure = process.env.SESSION_COOKIE_SECURE === 'true';
  return {
    httpOnly: true,
    secure: cookieSecure,
    sameSite: 'lax' as const,
    path: '/',
    maxAge,
  };
}

export async function getSessionToken(): Promise<string | null> {
  return (await cookies()).get(SESSION_COOKIE)?.value ?? null;
}

export interface SessionUser {
  id: string;
  email: string;
  role: 'user' | 'admin' | 'super_admin';
  /** Full name from the profile, when set. */
  name?: string;
  /** Changes when the photo changes; empty when the user has never set one. */
  avatarVersion?: string;
}

export async function getSessionUser(): Promise<SessionUser | null> {
  const token = await getSessionToken();
  if (!token) return null;

  try {
    const response = await fetch(`${getApiUrl()}/auth/me`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) return null;
    const result = (await response.json()) as {
      user?: { _id?: string; id?: string; email?: string; phone?: string; role?: string; fullName?: string; avatarUpdatedAt?: string } | null;
    };
    const row = result.user;
    if (!row || !(row.id ?? row._id)) return null;
    return {
      id: String(row.id ?? row._id ?? ''),
      // Accounts made with a mobile number only have no email: show the number instead.
      email: row.email || row.phone || '',
      role:
        row.role === 'super_admin' ? 'super_admin' : row.role === 'admin' ? 'admin' : 'user',
      name: row.fullName?.trim() || undefined,
      avatarVersion: row.avatarUpdatedAt ? String(new Date(row.avatarUpdatedAt).getTime()) : undefined,
    };
  } catch {
    return null;
  }
}

export function getApiUrl(): string {
  return (process.env.TRADEAI_API_URL ?? 'http://localhost:4000').replace(/\/$/, '');
}
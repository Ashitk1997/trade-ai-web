import { cookies } from 'next/headers';

export const SESSION_COOKIE = 'tradeai_session';

export async function getSessionToken(): Promise<string | null> {
  return (await cookies()).get(SESSION_COOKIE)?.value ?? null;
}

export interface SessionUser {
  id: string;
  email: string;
  role: 'user' | 'admin';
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
    const result = (await response.json()) as { user?: { _id?: string; id?: string; email?: string; role?: string } };
    if (!result.user?.email || !result.user.role) return null;
    return {
      id: result.user.id ?? result.user._id ?? '',
      email: result.user.email,
      role: result.user.role === 'admin' ? 'admin' : 'user',
    };
  } catch {
    return null;
  }
}

export function getApiUrl(): string {
  return (process.env.TRADEAI_API_URL ?? 'http://localhost:4000').replace(/\/$/, '');
}
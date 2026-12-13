import { NextResponse } from 'next/server';
import { proxyProfile } from '@/lib/profile-proxy';
import { getApiUrl, getSessionToken } from '@/lib/session';

export const dynamic = 'force-dynamic';

/** The signed-in user's photo as an image (404 when there is none). */
export async function GET() {
  const token = await getSessionToken();
  if (!token) return new NextResponse(null, { status: 401 });
  try {
    const response = await fetch(`${getApiUrl()}/users/me/avatar`, {
      headers: { Authorization: `Bearer ${token}` },
      cache: 'no-store',
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) return new NextResponse(null, { status: response.status });
    const type = response.headers.get('content-type') ?? '';
    if (!/^image\/(jpeg|png|webp)$/.test(type)) return new NextResponse(null, { status: 415 });
    return new NextResponse(await response.arrayBuffer(), {
      headers: { 'Content-Type': type, 'Cache-Control': 'private, max-age=300', 'X-Content-Type-Options': 'nosniff' },
    });
  } catch {
    return new NextResponse(null, { status: 502 });
  }
}

export async function PUT(request: Request) {
  return proxyProfile('avatar', { method: 'PUT', body: await request.text() });
}

export function DELETE() {
  return proxyProfile('avatar', { method: 'DELETE' });
}

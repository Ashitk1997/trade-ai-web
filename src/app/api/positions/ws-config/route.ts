import { NextResponse } from 'next/server';
import { getPublicApiUrl } from '@/lib/public-api-url';
import { getSessionToken } from '@/lib/session';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const token = await getSessionToken();
  if (!token) {
    return NextResponse.json({ message: 'Authentication is required.' }, { status: 401 });
  }
  return NextResponse.json({ url: getPublicApiUrl(request), token });
}
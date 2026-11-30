import { NextResponse } from 'next/server';
import { SESSION_COOKIE, sessionCookieAttributes } from '@/lib/session';

export function POST() {
  const response = NextResponse.json({ ok: true });
  response.cookies.set(SESSION_COOKIE, '', sessionCookieAttributes(0));
  return response;
}
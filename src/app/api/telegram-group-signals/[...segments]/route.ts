import { NextRequest, NextResponse } from 'next/server';
import { getApiUrl, getSessionToken } from '@/lib/session';

type RouteContext = { params: Promise<{ segments?: string[] }> };

async function proxy(request: NextRequest, method: string, segments: string[]) {
  const token = await getSessionToken();
  if (!token) {
    return NextResponse.json(
      { message: 'Sign in again — your session expired or is missing.' },
      { status: 401 },
    );
  }

  const path = segments.map((part) => encodeURIComponent(part)).join('/');
  const search = request.nextUrl.search;
  const url = `${getApiUrl()}/telegram-group-signals/${path}${search}`;

  let body: string | undefined;
  if (method !== 'GET' && method !== 'HEAD') {
    const contentType = request.headers.get('content-type');
    if (contentType?.includes('application/json')) {
      try {
        body = JSON.stringify(await request.json());
      } catch {
        return NextResponse.json({ message: 'A valid JSON request body is required.' }, { status: 400 });
      }
    }
  }

  try {
    const response = await fetch(url, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body,
      cache: 'no-store',
      signal: AbortSignal.timeout(
        method === 'GET'
          ? 25_000
          : segments.includes('import-history')
            ? 120_000
            : 45_000,
      ),
    });
    const payload = await response.json().catch(() => ({ message: 'Telegram group signals request failed.' }));
    return NextResponse.json(payload, { status: response.status });
  } catch {
    return NextResponse.json({ message: 'The Telegram group signals API is unavailable.' }, { status: 503 });
  }
}

export async function GET(request: NextRequest, context: RouteContext) {
  const { segments = [] } = await context.params;
  return proxy(request, 'GET', segments);
}

export async function POST(request: NextRequest, context: RouteContext) {
  const { segments = [] } = await context.params;
  return proxy(request, 'POST', segments);
}

export async function PATCH(request: NextRequest, context: RouteContext) {
  const { segments = [] } = await context.params;
  return proxy(request, 'PATCH', segments);
}
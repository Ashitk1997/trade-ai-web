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
  const isExport = path === 'signals/export';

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
          : isExport || segments.includes('import-history')
            ? 120_000
            : 45_000,
      ),
    });
    const contentType = response.headers.get('content-type') ?? '';
    if (
      contentType.includes('spreadsheetml') ||
      contentType.includes('application/octet-stream')
    ) {
      const bytes = await response.arrayBuffer();
      const headers = new Headers();
      headers.set('Content-Type', contentType);
      const disposition = response.headers.get('content-disposition');
      if (disposition) headers.set('Content-Disposition', disposition);
      const exportRows = response.headers.get('x-tg-export-rows');
      if (exportRows) headers.set('X-Tg-Export-Rows', exportRows);
      return new NextResponse(bytes, { status: response.status, headers });
    }
    const payload = await response.json().catch(() => ({ message: 'Telegram group signals request failed.' }));
    return NextResponse.json(payload, { status: response.status });
  } catch {
    return NextResponse.json(
      {
        message:
          'Backend API is down or not reachable. Start trade-ai-api (npm run start:dev, port 4000) and check TRADEAI_API_URL in web .env.',
      },
      { status: 503 },
    );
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

export async function DELETE(request: NextRequest, context: RouteContext) {
  const { segments = [] } = await context.params;
  return proxy(request, 'DELETE', segments);
}

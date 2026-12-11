import { NextResponse } from 'next/server';
import { getApiUrl, getSessionToken } from './session';

export async function proxyBrokerRequest(
  request: Request,
  path: string,
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
) {
  const token = await getSessionToken();
  if (!token) {
    return NextResponse.json({ message: 'Authentication is required.' }, { status: 401 });
  }

  let body: string | undefined;
  const contentType = request.headers.get('content-type');
  if ((method === 'POST' || method === 'PATCH') && contentType?.includes('application/json')) {
    try {
      body = JSON.stringify(await request.json());
    } catch {
      return NextResponse.json({ message: 'A valid JSON request body is required.' }, { status: 400 });
    }
  } else if ((method === 'POST' || method === 'PATCH') && contentType) {
    return NextResponse.json({ message: 'Only JSON request bodies are supported.' }, { status: 415 });
  }

  try {
    const response = await fetch(`${getApiUrl()}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body,
      cache: 'no-store',
      signal: AbortSignal.timeout(
        method === 'GET' && path.startsWith('/brokers/accounts/trade-history')
          ? 120_000
          : (method === 'POST' && path.endsWith('/connect'))
          ? 35_000
          : ((method === 'DELETE' && path.endsWith('/pending-orders')) ||
              (method === 'PATCH' && path.includes('manual-profit-protect')) ||
              (method === 'POST' && (path.endsWith('/orders') ||
                path.endsWith('/orders/bulk') ||
                path.endsWith('/close-position') ||
                path.endsWith('/close-positions/bulk') ||
                path.endsWith('/cancel-pending/bulk') ||
                path.endsWith('/modify-order'))))
            ? 90_000
              : method === 'GET'
              && (path === '/brokers/accounts'
                || path.startsWith('/brokers/accounts?')
                || path === '/brokers/accounts/open-positions'
                || path.endsWith('/positions')
                || path === '/brokers/accounts/pending-orders'
                || path.endsWith('/pending-orders'))
              ? 45_000
              : 8_000,
      ),
    });
    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      payload = { message: response.ok ? 'The API returned an invalid response.' : 'Broker request failed.' };
    }
    return NextResponse.json(payload, { status: response.status });
  } catch {
    return NextResponse.json(
      { message: 'Could not reach the trade API. Check TRADEAI_API_URL and that trade-ai-api is running.' },
      { status: 503 },
    );
  }
}
import { NextResponse } from 'next/server';
import { getApiUrl } from '@/lib/session';

export async function GET() {
  try {
    const response = await fetch(`${getApiUrl()}/health`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(3000),
    });
    if (!response.ok) throw new Error('API health check failed.');
    return NextResponse.json(await response.json());
  } catch {
    return NextResponse.json({ status: 'unavailable' }, { status: 503 });
  }
}
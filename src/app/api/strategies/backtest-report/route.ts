import { NextResponse } from 'next/server';
import { getApiUrl, getSessionToken } from '@/lib/session';

/** SMC / multi-TF reports can load a lot of MT5 history — keep above slow broker runs. */
const BACKTEST_REPORT_TIMEOUT_MS = 300_000;

function isFetchTimeout(error: unknown): boolean {
  if (!(error instanceof Error)) return false;
  if (error.name === 'TimeoutError' || error.name === 'AbortError') return true;
  return /timeout|aborted/i.test(error.message);
}

export async function POST(request: Request) {
  const token = await getSessionToken();
  if (!token) return NextResponse.json({ message: 'Authentication is required.' }, { status: 401 });

  let body: string;
  try {
    body = JSON.stringify(await request.json());
  } catch {
    return NextResponse.json({ message: 'Invalid request body.' }, { status: 400 });
  }

  try {
    const response = await fetch(`${getApiUrl()}/strategies/backtest-report`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body,
      cache: 'no-store',
      signal: AbortSignal.timeout(BACKTEST_REPORT_TIMEOUT_MS),
    });
    const payload = await response.json().catch(() => ({ message: 'Backtest failed.' }));
    return NextResponse.json(payload, { status: response.status });
  } catch (error) {
    if (isFetchTimeout(error)) {
      return NextResponse.json(
        {
          message:
            'Backtest timed out. Try a shorter IST date range, or check that MT5 is connected and the terminal is not busy.',
        },
        { status: 504 },
      );
    }
    return NextResponse.json({ message: 'Backtest could not reach the API.' }, { status: 503 });
  }
}
import { NextResponse } from 'next/server';

import { getApiUrl } from '@/lib/session';

export const dynamic = 'force-dynamic';

const CLIP_ID = /^[a-f0-9-]{8,64}$/i;

/** Same-origin proxy for Edge TTS MP3 (avoids ngrok/CORS preflight in the browser). */
export async function GET(
  _request: Request,
  context: { params: Promise<{ clipId: string }> },
) {
  const { clipId } = await context.params;
  if (!CLIP_ID.test(clipId)) {
    return NextResponse.json({ message: 'Invalid voice clip id.' }, { status: 400 });
  }
  try {
    const response = await fetch(`${getApiUrl()}/notifications/voice/${clipId}`, {
      cache: 'no-store',
      signal: AbortSignal.timeout(20_000),
    });
    if (!response.ok) {
      const msg = await response.text().catch(() => '');
      return NextResponse.json(
        { message: msg || 'Voice clip not found or expired.' },
        { status: response.status === 404 ? 404 : 502 },
      );
    }
    const bytes = await response.arrayBuffer();
    return new NextResponse(bytes, {
      status: 200,
      headers: {
        'Content-Type': 'audio/mpeg',
        'Cache-Control': 'no-store',
      },
    });
  } catch {
    return NextResponse.json({ message: 'Voice API unavailable.' }, { status: 503 });
  }
}
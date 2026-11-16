import { ImageResponse } from 'next/og';

export const runtime = 'edge';

export async function GET(_request: Request, context: { params: Promise<{ size: string }> }) {
  const { size: raw } = await context.params;
  const size = Math.min(Math.max(Number(raw) || 192, 48), 512);

  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          background: 'linear-gradient(145deg, #121816 0%, #1a2821 100%)',
          border: '3px solid #3b5648',
          borderRadius: Math.round(size * 0.18),
        }}
      >
        <div
          style={{
            fontSize: Math.round(size * 0.22),
            fontWeight: 800,
            color: '#78d7ae',
            letterSpacing: '-0.04em',
          }}
        >
          TA
        </div>
        <div
          style={{
            marginTop: Math.round(size * 0.02),
            fontSize: Math.round(size * 0.08),
            color: '#88948d',
            fontWeight: 600,
            letterSpacing: '0.12em',
          }}
        >
          PRO
        </div>
      </div>
    ),
    { width: size, height: size },
  );
}

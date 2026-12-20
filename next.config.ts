import type { NextConfig } from 'next';

const tradeAiApiUrl = (process.env.TRADEAI_API_URL ?? 'http://127.0.0.1:4000').replace(/\/$/, '');

/** Old route → its place under a market. */
const MOVED: Array<[string, string]> = [
  ['/forex-strategies', '/forex/strategies'],
  ['/auto-trade', '/forex/auto-trade'],
  ['/telegram-auto-trade', '/forex/telegram-auto-trade'],
  ['/trade', '/forex/trade'],
  ['/positions', '/forex/positions'],
  ['/chart', '/forex/chart'],
  // Market watch was removed (a symbol list without prices): its links open the chart.
  ['/market-watch', '/forex/chart'],
  ['/forex/market-watch', '/forex/chart'],
  // AI analysis was removed: the same live check (forward test) is on each strategy's page.
  ['/ai-analysis', '/forex/strategies'],
  ['/forex/ai-analysis', '/forex/strategies'],
  ['/fusion-agent', '/forex/fusion-agent'],
  ['/backtest', '/forex/backtest'],
  ['/reports', '/forex/reports'],
  ['/trade-history', '/forex/trade-history'],
  ['/india-strategies', '/indian/strategies'],
  ['/india-auto-trade', '/indian/auto-trade'],
];

const nextConfig: NextConfig = {
  experimental: {
    turbopackFileSystemCacheForDev: false,
  },
  async headers() {
    return [
      {
        source: '/firebase-messaging-sw.js',
        headers: [
          { key: 'Service-Worker-Allowed', value: '/' },
          { key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' },
        ],
      },
    ];
  },
  async rewrites() {
    return [
      {
        source: '/socket.io/:path*',
        destination: `${tradeAiApiUrl}/socket.io/:path*`,
      },
    ];
  },
  async redirects() {
    return [
      { source: '/range-trading', destination: '/forex/backtest', permanent: false },
      { source: '/range-trading/:path*', destination: '/forex/backtest', permanent: false },
      { source: '/zone-basket', destination: '/forex/strategies', permanent: false },
      { source: '/zone-basket/:path*', destination: '/forex/strategies', permanent: false },
      // Both pages became Forex Strategies.
      { source: '/strategies', destination: '/forex/strategies', permanent: true },
      // TG alerts watch was removed: auto trade's Telegram alerts moved to Forex Strategies.
      { source: '/telegram-alerts', destination: '/forex/strategies', permanent: true },
      { source: '/telegram-signals', destination: '/forex/telegram-auto-trade', permanent: true },
      { source: '/candlestick-strategies', destination: '/forex/strategies', permanent: true },
      { source: '/candlestick-strategies/:path*', destination: '/forex/strategies/:path*', permanent: true },
      { source: '/india-candlestick-strategies', destination: '/indian/strategies', permanent: true },
      { source: '/india-candlestick-strategies/:path*', destination: '/indian/strategies', permanent: true },
      // Pages split by market: /forex/... and /indian/... (old links, push notifications and bookmarks keep working).
      ...MOVED.flatMap(([from, to]) => [
        { source: from, destination: to, permanent: false },
        { source: `${from}/:path*`, destination: `${to}/:path*`, permanent: false },
      ]),
    ];
  },
  poweredByHeader: false,
  /** Production/dev compile output (default is `.next`). */
  distDir: 'build',
  /** Self-contained `build/standalone` for EC2: `node server.js` after `npm run build`. */
  output: 'standalone',
};

export default nextConfig;
import type { NextConfig } from 'next';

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
  async redirects() {
    return [
      { source: '/range-trading', destination: '/backtest', permanent: false },
      { source: '/range-trading/:path*', destination: '/backtest', permanent: false },
      { source: '/zone-basket', destination: '/strategies', permanent: false },
      { source: '/zone-basket/:path*', destination: '/strategies', permanent: false },
    ];
  },
  poweredByHeader: false,
  /** Production/dev compile output (default is `.next`). */
  distDir: 'build',
  /** Self-contained `build/standalone` for EC2: `node server.js` after `npm run build`. */
  output: 'standalone',
};

export default nextConfig;
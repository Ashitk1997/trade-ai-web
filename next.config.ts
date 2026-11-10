import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  poweredByHeader: false,
  /** Production/dev compile output (default is `.next`). */
  distDir: 'build',
  /** Self-contained `build/standalone` for EC2: `node server.js` after `npm run build`. */
  output: 'standalone',
};

export default nextConfig;
/** PM2: must run from release-web/ (cwd = folder that contains server.js + build/). */
module.exports = {
  apps: [
    {
      name: 'trade-ai-web',
      script: 'server.js',
      cwd: __dirname,
      instances: 1,
      exec_mode: 'fork',
      autorestart: true,
      max_memory_restart: '600M',
      env: {
        NODE_ENV: 'production',
        PORT: 3000,
        HOSTNAME: '0.0.0.0',
        TRADEAI_API_URL: 'http://127.0.0.1:4000',
        SESSION_COOKIE_SECURE: 'false',
      },
    },
  ],
};

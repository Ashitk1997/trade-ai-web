/**
 * After `next build` with output: standalone + distDir: build,
 * copy static assets into the standalone bundle so `node server.js` works on the server.
 */
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const distDir = 'build';
const standaloneDir = path.join(root, distDir, 'standalone');
const staticSrc = path.join(root, distDir, 'static');
const staticDest = path.join(standaloneDir, distDir, 'static');
const publicSrc = path.join(root, 'public');
const publicDest = path.join(standaloneDir, 'public');
const releaseDir = path.join(root, 'release-web');
/** Same bundle, second copy: dist/ (for hosts or scripts that expect a dist folder). */
const distCopyDir = path.join(root, 'dist');

if (!existsSync(path.join(standaloneDir, 'server.js'))) {
  console.error('Missing build/standalone/server.js — run `npm run build` first.');
  process.exit(1);
}

mkdirSync(path.dirname(staticDest), { recursive: true });
cpSync(staticSrc, staticDest, { recursive: true });

if (existsSync(publicSrc)) {
  cpSync(publicSrc, publicDest, { recursive: true });
}

const ecosystem = path.join(root, 'ecosystem.config.cjs');
if (existsSync(ecosystem)) {
  cpSync(ecosystem, path.join(standaloneDir, 'ecosystem.config.cjs'));
}

function publishRelease() {
  const stagingDir = path.join(root, 'release-web-staging');
  if (existsSync(stagingDir)) {
    try {
      rmSync(stagingDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    } catch (err) {
      if (err?.code !== 'EPERM' && err?.code !== 'EBUSY') throw err;
    }
  }
  mkdirSync(stagingDir, { recursive: true });
  cpSync(standaloneDir, stagingDir, { recursive: true, force: true });

  try {
    if (existsSync(releaseDir)) {
      rmSync(releaseDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    }
    cpSync(stagingDir, releaseDir, { recursive: true, force: true });
    rmSync(stagingDir, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
  } catch (err) {
    if (err?.code !== 'EPERM' && err?.code !== 'EBUSY') throw err;
    console.warn(
      'release-web is in use (stop PM2 or node release-web/server.js). Merging build into existing release-web…',
    );
    mkdirSync(releaseDir, { recursive: true });
    cpSync(stagingDir, releaseDir, { recursive: true, force: true });
    try {
      rmSync(stagingDir, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
    } catch {
      /* optional cleanup */
    }
  }
}

publishRelease();

writeFileSync(
  path.join(releaseDir, 'RUN.txt'),
  [
    'Trade AI Web — production folder',
    '',
    '1. Upload the WHOLE release-web folder (not only server.js).',
    '2. cd release-web && pm2 start ecosystem.config.cjs',
    '3. curl http://127.0.0.1:3000/api/deploy-check  → ok: true',
    '4. If routes 500: rebuild ON Linux (npm run build) or re-upload full release-web.',
    '',
    'Env: TRADEAI_API_URL=http://127.0.0.1:4000 (server proxy). Browser WS: TRADEAI_PUBLIC_API_URL=http://<EC2_PUBLIC_IP>:4000 or redeploy web.',
    'Logs: pm2 logs trade-ai-web',
  ].join('\n'),
  'utf8',
);

if (existsSync(ecosystem)) {
  cpSync(ecosystem, path.join(releaseDir, 'ecosystem.config.cjs'));
}

/** Copy the finished release-web into dist/ (replace; merge if a running server holds files). */
function publishDistCopy() {
  try {
    if (existsSync(distCopyDir)) {
      rmSync(distCopyDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    }
  } catch (err) {
    if (err?.code !== 'EPERM' && err?.code !== 'EBUSY') throw err;
    console.warn('dist is in use (stop the server running from dist). Merging build into existing dist…');
  }
  mkdirSync(distCopyDir, { recursive: true });
  cpSync(releaseDir, distCopyDir, { recursive: true, force: true });
}

publishDistCopy();

for (const folder of ['release-web', 'dist']) {
  const verify = spawnSync(process.execPath, ['scripts/verify-release.mjs', folder], {
    cwd: root,
    stdio: 'inherit',
  });
  if (verify.status !== 0) process.exit(verify.status ?? 1);
}

console.log('Standalone ready (same bundle in release-web/ and dist/):');
console.log('  EC2: upload the ENTIRE release-web/ folder (tar/scp), then:');
console.log('  cd release-web && pm2 start ecosystem.config.cjs');
console.log('  Verify: curl http://127.0.0.1:3000/api/deploy-check');

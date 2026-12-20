/**
 * Sanity-check a release folder before deploying.
 * Run: node scripts/verify-release.mjs [folder]   (default: release-web)
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const releaseName = process.argv[2] || 'release-web';
const releaseDir = path.join(root, releaseName);
const errors = [];

function requirePath(rel, label = rel) {
  const full = path.join(releaseDir, rel);
  if (!existsSync(full)) errors.push(`Missing: ${label} (${rel})`);
  return full;
}

requirePath('server.js');
requirePath('build/BUILD_ID');
requirePath('build/static');
requirePath('build/server/app/page.js', 'home page SSR');
requirePath('build/server/app/forex/auto-trade/page.js', 'forex auto-trade page SSR');
requirePath('build/server/app/forex/strategies/page.js', 'forex strategies page SSR');
requirePath('build/server/app/indian/strategies/page.js', 'indian strategies page SSR');

const buildIdPath = path.join(releaseDir, 'build', 'BUILD_ID');
if (existsSync(buildIdPath)) {
  const buildId = readFileSync(buildIdPath, 'utf8').trim();
  const staticBuildDir = path.join(releaseDir, 'build', 'static', buildId);
  if (!existsSync(staticBuildDir)) {
    errors.push(`Missing build/static/${buildId}/ (static assets not copied into standalone)`);
  }
}

let staticCount = 0;
const staticRoot = path.join(releaseDir, 'build', 'static');
if (existsSync(staticRoot)) {
  for (const name of readdirSync(staticRoot)) {
    const p = path.join(staticRoot, name);
    if (statSync(p).isDirectory()) staticCount += 1;
  }
  if (staticCount === 0) errors.push('build/static has no build-id folders');
}

if (errors.length) {
  console.error('Release verification FAILED:\n');
  for (const line of errors) console.error(`  - ${line}`);
  console.error(`\nFix: npm run build (from trade-ai-web), upload the entire ${releaseName}/ folder.`);
  process.exit(1);
}

console.log(`Release verification OK — safe to deploy ${releaseName}/ as a whole folder.`);

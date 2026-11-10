import { existsSync } from 'node:fs';
import path from 'node:path';
import { NextResponse } from 'next/server';

/** Production sanity check: incomplete release-web upload → most routes return 500. */
export async function GET() {
  const cwd = process.cwd();
  const checks = {
    cwd,
    buildDir: existsSync(path.join(cwd, 'build')),
    buildStatic: existsSync(path.join(cwd, 'build', 'static')),
    buildId: existsSync(path.join(cwd, 'build', 'BUILD_ID')),
    pageHome: existsSync(path.join(cwd, 'build', 'server', 'app', 'page.js')),
    pageAutoTrade: existsSync(path.join(cwd, 'build', 'server', 'app', 'auto-trade', 'page.js')),
    pageStrategies: existsSync(path.join(cwd, 'build', 'server', 'app', 'strategies', 'page.js')),
  };
  const ok = checks.buildStatic && checks.pageAutoTrade && checks.pageStrategies;
  return NextResponse.json({ ok, checks }, { status: ok ? 200 : 503 });
}

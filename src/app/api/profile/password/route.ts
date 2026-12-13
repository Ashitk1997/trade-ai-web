import { proxyProfile } from '@/lib/profile-proxy';

export const dynamic = 'force-dynamic';

export async function POST(request: Request) {
  return proxyProfile('password', { method: 'POST', body: await request.text() });
}

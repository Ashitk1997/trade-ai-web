import { proxyProfile } from '@/lib/profile-proxy';

export const dynamic = 'force-dynamic';

export function GET() {
  return proxyProfile('profile', { method: 'GET' });
}

export async function PATCH(request: Request) {
  return proxyProfile('profile', { method: 'PATCH', body: await request.text() });
}

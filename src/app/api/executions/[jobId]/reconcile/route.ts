import { NextResponse } from 'next/server';
import { getApiUrl, getSessionToken } from '@/lib/session';

type RouteContext = { params: Promise<{ jobId: string }> };

export async function POST(_request: Request, context: RouteContext) {
  const { jobId } = await context.params;
  if (!/^[a-f\d]{24}$/i.test(jobId)) {
    return NextResponse.json({ message: 'Execution job not found.' }, { status: 404 });
  }
  const token = await getSessionToken();
  if (!token) return NextResponse.json({ message: 'Authentication is required.' }, { status: 401 });
  const response = await fetch(`${getApiUrl()}/executions/${jobId}/reconcile`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  });
  const payload = await response.json().catch(() => ({ message: 'Could not reconcile the execution.' }));
  return NextResponse.json(payload, { status: response.status });
}

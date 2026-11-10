import { NextResponse } from 'next/server';
import { getApiUrl, getSessionToken } from '@/lib/session';

type RouteContext = { params: Promise<{ assignmentId: string }> };

export async function POST(request: Request, context: RouteContext) {
  const { assignmentId } = await context.params;
  if (!/^[a-f\d]{24}$/i.test(assignmentId)) {
    return NextResponse.json({ message: 'Strategy assignment not found.' }, { status: 404 });
  }
  const token = await getSessionToken();
  if (!token) return NextResponse.json({ message: 'Authentication is required.' }, { status: 401 });
  const response = await fetch(`${getApiUrl()}/strategies/assignments/${assignmentId}/executions`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(await request.json()),
    cache: 'no-store',
  });
  const payload = await response.json().catch(() => ({ message: 'Could not queue the paper execution.' }));
  return NextResponse.json(payload, { status: response.status });
}

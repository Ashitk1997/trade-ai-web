export type NotificationKind = 'error' | 'warn' | 'info' | 'success';

export type NotificationItem = {
  id: string;
  kind: NotificationKind;
  source: string;
  title: string;
  body: string;
  at: string;
  href?: string;
  read?: boolean;
};

export type NotificationFeed = {
  items: NotificationItem[];
  unreadCount: number;
  fetchedAt: string;
};

export async function fetchNotificationFeed(limit = 50): Promise<NotificationFeed> {
  const response = await fetch(`/api/notifications/feed?limit=${limit}`, { cache: 'no-store' });
  const payload = (await response.json()) as NotificationFeed & { message?: string };
  if (!response.ok) {
    throw new Error(typeof payload.message === 'string' ? payload.message : 'Could not load notifications.');
  }
  return payload;
}

export async function markNotificationsRead(ids: string[]): Promise<{ ok: boolean; marked?: number }> {
  const unique = [...new Set(ids.filter(Boolean))];
  if (unique.length === 0) return { ok: true, marked: 0 };
  const response = await fetch('/api/notifications/read', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ids: unique }),
  });
  const payload = (await response.json()) as { ok?: boolean; marked?: number; message?: string };
  if (!response.ok) {
    throw new Error(typeof payload.message === 'string' ? payload.message : 'Could not update read state.');
  }
  return { ok: true, marked: payload.marked };
}

export function formatNotificationWhen(iso: string): string {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return '';
  const now = Date.now();
  const diffMs = now - at.getTime();
  if (diffMs < 60_000) return 'Just now';
  if (diffMs < 3_600_000) return `${Math.floor(diffMs / 60_000)}m ago`;
  if (diffMs < 86_400_000) return `${Math.floor(diffMs / 3_600_000)}h ago`;
  return at.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
}
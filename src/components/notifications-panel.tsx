'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, Bell, CircleCheck, Info, LoaderCircle, RefreshCw, X } from 'lucide-react';
import {
  fetchNotificationFeed,
  formatNotificationWhen,
  markNotificationsRead,
  type NotificationFeed,
  type NotificationItem,
} from '@/lib/notifications';
import { bootstrapWebPushNotifications, webPushPermissionState } from '@/lib/fcm-web-push';
import {
  playWebNotificationPreview,
  WEB_NOTIFICATION_SOUNDS,
  type WebSoundProfile,
} from '@/lib/notification-sounds';

type NotificationsPanelProps = {
  open: boolean;
  onClose: () => void;
  onUnreadChange?: (count: number) => void;
};

function kindIcon(kind: NotificationItem['kind']) {
  if (kind === 'error') return <AlertTriangle size={15} className="notif-icon error" />;
  if (kind === 'warn') return <AlertTriangle size={15} className="notif-icon warn" />;
  if (kind === 'success') return <CircleCheck size={15} className="notif-icon success" />;
  return <Info size={15} className="notif-icon info" />;
}

export function NotificationsPanel({ open, onClose, onUnreadChange }: NotificationsPanelProps) {
  const [feed, setFeed] = useState<NotificationFeed | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [pushHint, setPushHint] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await fetchNotificationFeed(60);
      const unreadIds = data.items
        .filter((row) => (row.kind === 'error' || row.kind === 'warn') && !row.read)
        .map((row) => row.id);
      if (unreadIds.length > 0) {
        await markNotificationsRead(unreadIds);
      }
      const fresh = await fetchNotificationFeed(60);
      setFeed(fresh);
      onUnreadChange?.(fresh.unreadCount);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load notifications.');
    } finally {
      setLoading(false);
    }
  }, [onUnreadChange]);

  useEffect(() => {
    void bootstrapWebPushNotifications().then((r) => {
      if (!r.ok) setPushHint(r.message);
      else setPushHint('');
    });
  }, []);

  useEffect(() => {
    if (!open) return;
    void load();
    const timer = window.setInterval(() => void load(), 60_000);
    return () => window.clearInterval(timer);
  }, [load, open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, open]);

  if (!open) return null;

  const items = feed?.items ?? [];

  return (
    <div className="notifications-overlay" role="presentation" onClick={onClose}>
      <aside
        className="notifications-drawer section-panel"
        role="dialog"
        aria-modal="true"
        aria-label="Notifications"
        onClick={(event) => event.stopPropagation()}
      >
        <header className="notifications-head">
          <div>
            <span className="eyebrow">ACTIVITY</span>
            <h2>
              <Bell size={18} /> Notifications
            </h2>
            {feed ? (
              <p>
                {items.length > 0
                  ? `${items.length} recent · ${feed.unreadCount > 0 ? `${feed.unreadCount} need attention` : 'all clear on errors'}`
                  : 'No alerts yet — trade events and pushes appear here'}
              </p>
            ) : (
              <p>Loading alerts…</p>
            )}
          </div>
          <div className="notifications-head-actions">
            <button
              type="button"
              className="icon-button"
              aria-label="Refresh notifications"
              disabled={loading}
              onClick={() => void load()}
            >
              <RefreshCw size={16} className={loading ? 'spin' : undefined} />
            </button>
            <button type="button" className="icon-button" aria-label="Close notifications" onClick={onClose}>
              <X size={17} />
            </button>
          </div>
        </header>

        {error ? <p className="form-error notifications-error">{error}</p> : null}

        <div className="notifications-body">
          {loading && !feed ? (
            <p className="notifications-loading">
              <LoaderCircle size={18} className="spin" /> Loading…
            </p>
          ) : null}

          <ul className="notifications-list" aria-label="Recent notifications">
            {items.length === 0 && !loading ? (
              <li className="notifications-empty">
                No notifications yet. TG signals, pushes, and broker issues will show here.
              </li>
            ) : null}
            {items.map((item) => {
            const inner = (
              <>
                <div className="notif-row-top">
                  {kindIcon(item.kind)}
                  <strong>{item.title}</strong>
                  <time dateTime={item.at}>{formatNotificationWhen(item.at)}</time>
                </div>
                <p>{item.body}</p>
                <span className="notif-source">{item.source.replace('-', ' ')}</span>
              </>
            );
            const markOne = () => {
              if ((item.kind === 'error' || item.kind === 'warn') && !item.read) {
                void markNotificationsRead([item.id])
                  .then(() => load())
                  .catch(() => undefined);
              }
            };
            return (
              <li
                key={item.id}
                className={`notifications-item kind-${item.kind}${item.read ? ' is-read' : ''}`}
              >
                {item.href ? (
                  <Link
                    href={item.href}
                    className="notifications-link"
                    onClick={() => {
                      markOne();
                      onClose();
                    }}
                  >
                    {inner}
                  </Link>
                ) : (
                  <button type="button" className="notifications-link" onClick={markOne}>
                    {inner}
                  </button>
                )}
              </li>
            );
            })}
          </ul>
        </div>

        <details className="notifications-tools-fold">
          <summary>Push &amp; sound tests</summary>
          <div className="notifications-tools">
            <p className="notifications-sound-label">Voice</p>
            <div className="notifications-sound-row" role="group" aria-label="Voice reference">
              <button
                type="button"
                className="broker-ghost-btn notifications-sound-chip"
                onClick={() => {
                  const audio = new Audio('/voice/priyjit-forex-alert-reference.mp3');
                  audio.volume = 1;
                  void audio.play().catch(() => undefined);
                }}
              >
                Sample voice
              </button>
              <button
                type="button"
                className="broker-ghost-btn notifications-sound-chip"
                onClick={() => {
                  void fetch('/api/notifications/push/test', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      title: 'Voice match test',
                      body: 'Buy signal detect',
                      kind: 'success',
                      soundProfile: 'trade',
                    }),
                  })
                    .then(() => void load())
                    .catch(() => undefined);
                }}
              >
                Test voice push
              </button>
            </div>
            <p className="notifications-sound-label">Alert sounds</p>
            <div className="notifications-sound-row" role="group" aria-label="Preview alert sounds">
              {(Object.keys(WEB_NOTIFICATION_SOUNDS) as WebSoundProfile[]).map((profile) => (
                <button
                  key={profile}
                  type="button"
                  className="broker-ghost-btn notifications-sound-chip"
                  onClick={() => {
                    playWebNotificationPreview(profile);
                    void fetch('/api/notifications/push/test', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({
                        title: `Sound: ${WEB_NOTIFICATION_SOUNDS[profile].label}`,
                        body: `Profile ${profile}`,
                        kind: profile === 'error' ? 'error' : profile === 'warn' ? 'warn' : 'success',
                        soundProfile: profile,
                      }),
                    })
                      .then(() => void load())
                      .catch(() => undefined);
                  }}
                >
                  {WEB_NOTIFICATION_SOUNDS[profile].label}
                </button>
              ))}
            </div>
          </div>
          <footer className="notifications-foot">
            {pushHint ? <p className="notifications-push-hint">{pushHint}</p> : null}
            {webPushPermissionState() === 'granted' && !pushHint ? (
              <p className="notifications-push-hint is-on">Push + sounds active on this browser.</p>
            ) : null}
            <button
              type="button"
              className="broker-ghost-btn"
              onClick={() => {
                void fetch('/api/notifications/push/test', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ title: 'FCM test', body: 'Push + sound check', kind: 'success' }),
                })
                  .then(async (r) => {
                    const j = (await r.json()) as { message?: string; ok?: boolean };
                    if (r.status === 401) {
                      setPushHint('Session expired — sign out, sign in again, then Test push.');
                      return;
                    }
                    setPushHint(j.message ?? (r.ok ? 'Test sent.' : 'Test failed.'));
                    if (r.ok) void load();
                  })
                  .catch(() => setPushHint('Test push request failed.'));
              }}
            >
              Test push
            </button>
            <button type="button" className="broker-ghost-btn" onClick={() => void load()} disabled={loading}>
              {loading ? 'Refreshing…' : 'Refresh'}
            </button>
          </footer>
        </details>
      </aside>
    </div>
  );
}
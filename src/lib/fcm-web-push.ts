'use client';

import {
  getApps,
  getMessaging,
  getToken,
  initializeApp,
  isSupported,
  onMessage,
  type FirebaseApp,
  type Messaging,
} from '@/lib/firebase-messaging-sdk';
import { readFirebaseVapidKey, readFirebaseWebConfig } from '@/lib/firebase-config';
import {
  installWebPushTtsBridge,
  speakNotificationAlert,
  unlockWebNotificationAudio,
  warmupWebSpeech,
} from '@/lib/notification-voice';

function playWebNotificationSound(file: string) {
  if (typeof window === 'undefined') return;
  const audio = new Audio(`/sounds/${file || 'notif_default.wav'}`);
  audio.volume = 0.75;
  void audio.play().catch(() => undefined);
}

const SESSION_PUSH_OK = 'tradeai_web_push_ok';
const SESSION_PUSH_HOOK_VER = 'tradeai_web_push_hook_v6';

let foregroundHooked = false;
let messagingServiceWorker: ServiceWorkerRegistration | null = null;

async function waitForMessagingServiceWorker(): Promise<ServiceWorkerRegistration> {
  if (messagingServiceWorker?.active) return messagingServiceWorker;

  const scriptUrl = `${window.location.origin}/firebase-messaging-sw.js`;

  let registration =
    (await navigator.serviceWorker.getRegistration('/')) ??
    (await navigator.serviceWorker.getRegistration());

  if (!registration) {
    registration = await navigator.serviceWorker.register('/firebase-messaging-sw.js', {
      scope: '/',
      type: 'classic',
      updateViaCache: 'none',
    });
  } else {
    try {
      await registration.update();
    } catch {
      /* ignore */
    }
  }

  await navigator.serviceWorker.ready;

  const deadline = Date.now() + 25_000;
  while (Date.now() < deadline) {
    registration =
      (await navigator.serviceWorker.getRegistration('/')) ??
      (await navigator.serviceWorker.getRegistration()) ??
      registration;
    if (registration.active?.scriptURL?.includes('firebase-messaging-sw')) {
      messagingServiceWorker = registration;
      return registration;
    }
    const installing = registration.installing ?? registration.waiting;
    if (installing) {
      await new Promise<void>((resolve) => {
        const onState = () => {
          if (installing.state === 'activated' || installing.state === 'redundant') {
            installing.removeEventListener('statechange', onState);
            resolve();
          }
        };
        installing.addEventListener('statechange', onState);
        window.setTimeout(() => {
          installing.removeEventListener('statechange', onState);
          resolve();
        }, 2_000);
      });
    } else {
      await new Promise((r) => window.setTimeout(r, 250));
    }
  }

  if (registration.active) {
    messagingServiceWorker = registration;
    return registration;
  }

  throw new Error(
    `Firebase service worker did not activate (${scriptUrl}). In Chrome: DevTools → Application → Service Workers → Unregister, then hard refresh.`,
  );
}

function onForegroundPush(payload: {
  notification?: { title?: string; body?: string };
  data?: Record<string, string>;
}): void {
  const data = payload.data ?? {};
  const title =
    payload.notification?.title ?? (typeof data.title === 'string' ? data.title : 'Trade Nexus AI');
  const body = payload.notification?.body ?? (typeof data.body === 'string' ? data.body : '');
  speakNotificationAlert(title, body, data);
  const soundFile = typeof data.soundFile === 'string' ? data.soundFile : 'notif_default.wav';
  window.setTimeout(() => playWebNotificationSound(soundFile), 1400);
  if (document.visibilityState === 'visible') {
    const displayBody = body.trim() || title;
    try {
      new Notification(title, { body: displayBody, icon: '/pwa-192.png', tag: data.kind ?? 'foreground' });
    } catch {
      /* ignore */
    }
  }
}

function attachForegroundHandler(messaging: Messaging): void {
  if (foregroundHooked) return;
  onMessage(messaging, onForegroundPush);
  foregroundHooked = true;
  sessionStorage.setItem(SESSION_PUSH_HOOK_VER, '1');
}

/** Register web FCM + sounds after sign-in (no extra button). */
export async function bootstrapWebPushNotifications(): Promise<{ ok: boolean; message: string }> {
  if (typeof window === 'undefined') {
    return { ok: false, message: 'Not in browser.' };
  }

  if (sessionStorage.getItem(SESSION_PUSH_HOOK_VER) !== '1') {
    sessionStorage.removeItem(SESSION_PUSH_OK);
    foregroundHooked = false;
  }

  installWebPushTtsBridge();

  const vapidKey = readFirebaseVapidKey();
  const firebase = readFirebaseWebConfig();
  if (!firebase || !vapidKey) {
    return { ok: false, message: 'Set NEXT_PUBLIC_FIREBASE_* and VAPID key in web .env.' };
  }
  if (!('Notification' in window) || !('serviceWorker' in navigator)) {
    return { ok: false, message: 'This browser does not support web push.' };
  }

  let permission = Notification.permission;
  if (permission === 'default') {
    permission = await Notification.requestPermission();
  }
  if (permission !== 'granted') {
    return {
      ok: false,
      message:
        permission === 'denied'
          ? 'Notifications blocked — allow in browser site settings.'
          : 'Notification permission was not granted.',
    };
  }

  unlockWebNotificationAudio();
  warmupWebSpeech();

  if (!(await isSupported())) {
    return { ok: false, message: 'Firebase messaging is not supported here.' };
  }

  const app: FirebaseApp = getApps().length > 0 ? getApps()[0]! : initializeApp(firebase);

  let registration: ServiceWorkerRegistration;
  try {
    registration = await waitForMessagingServiceWorker();
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    return { ok: false, message: detail.slice(0, 240) };
  }

  const messaging = getMessaging(app);
  attachForegroundHandler(messaging);

  const skipRegister = sessionStorage.getItem(SESSION_PUSH_OK) === '1';
  if (skipRegister) {
    return { ok: true, message: 'Push + voice active on this browser.' };
  }

  let fcmToken: string;
  try {
    fcmToken = await getToken(messaging, { vapidKey, serviceWorkerRegistration: registration });
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    return {
      ok: false,
      message: msg.includes('service worker')
        ? 'Push SW not ready — DevTools → Application → Service Workers → Unregister, then Ctrl+F5.'
        : `FCM token failed: ${msg.slice(0, 160)}`,
    };
  }
  if (!fcmToken) {
    return { ok: false, message: 'Could not obtain FCM token.' };
  }

  const response = await fetch('/api/notifications/push/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ token: fcmToken, platform: 'web' }),
  });
  if (!response.ok) {
    const body = (await response.json().catch(() => ({}))) as { message?: string };
    return { ok: false, message: body.message ?? 'Could not save push token.' };
  }

  sessionStorage.setItem(SESSION_PUSH_OK, '1');
  return { ok: true, message: 'Push + voice active on this browser.' };
}

/** @deprecated Use bootstrap — kept for manual retries */
export async function enableWebPushNotifications(): Promise<{ ok: boolean; message: string }> {
  sessionStorage.removeItem(SESSION_PUSH_OK);
  sessionStorage.removeItem(SESSION_PUSH_HOOK_VER);
  foregroundHooked = false;
  messagingServiceWorker = null;
  return bootstrapWebPushNotifications();
}

export function webPushPermissionState(): NotificationPermission | 'unsupported' {
  if (typeof window === 'undefined' || !('Notification' in window)) return 'unsupported';
  return Notification.permission;
}
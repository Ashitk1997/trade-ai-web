/* eslint-disable no-undef */
// Sync firebase.initializeApp from NEXT_PUBLIC_FIREBASE_* (see scripts/sync-firebase-messaging-sw.mjs).
importScripts('https://www.gstatic.com/firebasejs/11.6.0/firebase-app-compat.js');
importScripts('https://www.gstatic.com/firebasejs/11.6.0/firebase-messaging-compat.js');

const firebaseConfig = {
  "apiKey": "AIzaSyAvoFS8e8eXU1l2jNn0vbztWVznugemTds",
  "authDomain": "trade-ai-pro-be1bf.firebaseapp.com",
  "projectId": "trade-ai-pro-be1bf",
  "storageBucket": "trade-ai-pro-be1bf.appspot.com",
  "messagingSenderId": "747713939423",
  "appId": "1:747713939423:web:6bbbb0c00ce0e43eb4666a"
};

firebase.initializeApp(firebaseConfig);
const messaging = firebase.messaging();

messaging.onBackgroundMessage(async (payload) => {
  const title = payload.notification?.title ?? payload.data?.title ?? 'Trade Nexus AI';
  const rawBody = payload.notification?.body ?? payload.data?.body ?? '';
  const body = typeof rawBody === 'string' && rawBody.trim() ? rawBody.trim() : title;
  const ttsText = payload.data?.ttsText ?? '';
  const file = payload.data?.soundFile ?? 'notif_default.wav';
  const kind = payload.data?.kind ?? 'default';
  const href = payload.data?.href ?? '/';
  const clientsList = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  if (clientsList.length > 0) {
    for (const client of clientsList) {
      client.postMessage({
        type: 'FCM_SPEAK',
        title,
        body,
        ttsText,
        voiceUrl: payload.data?.voiceUrl,
        ttsLang: payload.data?.ttsLang,
      });
    }
    return;
  }
  await self.registration.showNotification(title, {
    body,
    icon: '/pwa-192.png',
    badge: '/pwa-192.png',
    tag: kind,
    data: { ...payload.data, soundFile: file, href },
    silent: false,
    requireInteraction: false,
  });
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const href = event.notification.data?.href ?? '/';
  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
      for (const client of list) {
        if ('focus' in client) {
          client.navigate(href);
          return client.focus();
        }
      }
      if (clients.openWindow) return clients.openWindow(href);
      return undefined;
    }),
  );
});
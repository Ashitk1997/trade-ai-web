'use client';

import { useEffect } from 'react';
import { bootstrapWebPushNotifications } from '@/lib/fcm-web-push';
import { installWebPushTtsBridge, warmupWebSpeech } from '@/lib/notification-voice';

/** Auto-register FCM after dashboard load (logged-in users). */
export function PushNotificationBootstrap() {
  useEffect(() => {
    installWebPushTtsBridge();
    void bootstrapWebPushNotifications().catch(() => undefined);
    const unlock = () => warmupWebSpeech();
    document.addEventListener('pointerdown', unlock, { once: true });
    const retry = window.setInterval(() => void bootstrapWebPushNotifications(), 120_000);
    return () => {
      document.removeEventListener('pointerdown', unlock);
      window.clearInterval(retry);
    };
  }, []);

  return null;
}
'use client';

/**
 * Static Firebase imports (client bundle only).
 * Avoids Turbopack HMR "deleted by an HMR update" errors from dynamic import() in fcm-web-push.ts.
 */
import { getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import {
  getMessaging,
  getToken,
  isSupported,
  onMessage,
  type Messaging,
} from 'firebase/messaging';

export {
  getApps,
  initializeApp,
  getMessaging,
  getToken,
  isSupported,
  onMessage,
  type FirebaseApp,
  type Messaging,
};
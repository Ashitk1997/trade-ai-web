'use client';

import { useEffect } from 'react';

const EVERY_MS = 30_000;

/**
 * Signs the browser out when the session stops holding, e.g. a ban by the owner (the API refuses the account within
 * 30 s). Then the login page opens, with the blocked message when the owner chose to show it.
 */
export function SessionWatch() {
  useEffect(() => {
    let stopped = false;
    const check = async () => {
      if (stopped || document.visibilityState !== 'visible') return;
      try {
        const response = await fetch('/api/auth/check', { cache: 'no-store' });
        const { state } = (await response.json()) as { state?: string };
        if (state === 'blocked' || state === 'ended') {
          stopped = true;
          window.location.assign(state === 'blocked' ? '/login?blocked=1' : '/login');
        }
      } catch {
        // Offline: try again later.
      }
    };
    const timer = window.setInterval(() => void check(), EVERY_MS);
    const onFocus = () => void check();
    window.addEventListener('focus', onFocus);
    return () => {
      stopped = true;
      window.clearInterval(timer);
      window.removeEventListener('focus', onFocus);
    };
  }, []);
  return null;
}

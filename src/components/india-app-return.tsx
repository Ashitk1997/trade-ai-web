'use client';

import { useEffect } from 'react';

/** The broker login was started in the mobile app, so this browser has no session: hand the login back to the app. */
export function IndiaAppReturn({ back }: { back: Record<string, string> }) {
  const href = `tradeaimobile://india-auto-trade?${new URLSearchParams(back).toString()}`;
  useEffect(() => {
    if (/android|iphone|ipad/i.test(navigator.userAgent)) window.location.assign(href);
  }, [href]);
  return (
    <div style={{ padding: 16, textAlign: 'center' }}>
      <p>Broker login is done. Started it in the mobile app?</p>
      <a className="submit-button compact-submit" href={href}>Back to the app</a>
    </div>
  );
}

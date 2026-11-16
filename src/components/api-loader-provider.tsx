'use client';

import { useEffect, useSyncExternalStore } from 'react';
import { getApiLoaderVisible, installGlobalApiLoader, subscribeApiLoader } from '@/lib/global-api-loader';
import { NexusAnimatedLogo } from '@/components/nexus-animated-logo';

function useGlobalApiLoaderVisible() {
  return useSyncExternalStore(subscribeApiLoader, getApiLoaderVisible, () => false);
}

export function ApiLoaderProvider({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    installGlobalApiLoader();
  }, []);

  const active = useGlobalApiLoaderVisible();

  return (
    <>
      <div
        className={`global-api-loader${active ? ' global-api-loader--active' : ''}`}
        role="status"
        aria-live="polite"
        aria-busy={active}
        aria-hidden={!active}
        aria-label="Loading API data"
      >
        <div className="global-api-loader__backdrop" aria-hidden />
        <div className="global-api-loader__center">
          <NexusAnimatedLogo size={58} />
        </div>
      </div>
      {children}
    </>
  );
}
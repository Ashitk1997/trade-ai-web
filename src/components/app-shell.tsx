'use client';

import { ApiLoaderProvider } from './api-loader-provider';

export function AppShell({ children }: { children: React.ReactNode }) {
  return <ApiLoaderProvider>{children}</ApiLoaderProvider>;
}
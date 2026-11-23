'use client';

import { ApiLoaderProvider } from './api-loader-provider';
import { ThemeProvider } from './theme-provider';

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider>
      <ApiLoaderProvider>{children}</ApiLoaderProvider>
    </ThemeProvider>
  );
}
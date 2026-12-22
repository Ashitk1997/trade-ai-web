'use client';

import { ApiLoaderProvider } from './api-loader-provider';
import { AppLanguageProvider } from './app-language';
import { SessionWatch } from './session-watch';
import { ThemeProvider } from './theme-provider';

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider>
      <AppLanguageProvider>
        <ApiLoaderProvider>{children}</ApiLoaderProvider>
        <SessionWatch />
      </AppLanguageProvider>
    </ThemeProvider>
  );
}
'use client';

import { ApiLoaderProvider } from './api-loader-provider';
import { AppLanguageProvider } from './app-language';
import { ThemeProvider } from './theme-provider';

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <ThemeProvider>
      <AppLanguageProvider>
        <ApiLoaderProvider>{children}</ApiLoaderProvider>
      </AppLanguageProvider>
    </ThemeProvider>
  );
}
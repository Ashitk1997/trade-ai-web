import type { Metadata, Viewport } from 'next';
import { AppShell } from '@/components/app-shell';
import { ThemeBootScript } from '@/components/theme-boot-script';
import './globals.css';

export const metadata: Metadata = {
  title: 'Trade Nexus AI | Premium Trading SaaS',
  description: 'AI-assisted multi-broker trading workspace with MT5, backtests, and auto execution.',
  applicationName: 'Trade Nexus AI',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'Trade Nexus AI',
  },
  formatDetection: {
    telephone: false,
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  viewportFit: 'cover',
  themeColor: '#101413',
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" data-theme="dark" data-preset="evergreen" suppressHydrationWarning>
      <head>
        <ThemeBootScript />
      </head>
      <body className="app-body">
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
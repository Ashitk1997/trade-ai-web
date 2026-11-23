import type { Metadata, Viewport } from 'next';
import Script from 'next/script';
import { AppShell } from '@/components/app-shell';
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

const themeBootScript = `(function(){try{var p=localStorage.getItem('tradeai_theme_preset');var m=localStorage.getItem('tradeai_theme_mode');var c=localStorage.getItem('tradeai_theme_custom_accent');var preset=p==='ocean'||p==='graphite'?p:'evergreen';var mode=m==='light'||m==='system'?m:'dark';var appearance=mode==='light'?'light':mode==='system'&&window.matchMedia('(prefers-color-scheme: light)').matches?'light':'dark';var root=document.documentElement;root.dataset.theme=appearance;root.dataset.preset=preset;if(c&&/^#[0-9A-Fa-f]{6}$/.test(c))root.style.setProperty('--mint',c);}catch(e){}})();`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" data-theme="dark" data-preset="evergreen" suppressHydrationWarning>
      <body className="app-body">
        <Script id="tradeai-theme-boot" strategy="beforeInteractive">
          {themeBootScript}
        </Script>
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
'use client';

import { useSyncExternalStore } from 'react';

const THEME_BOOT_SCRIPT = `(function(){try{var p=localStorage.getItem('tradeai_theme_preset');var m=localStorage.getItem('tradeai_theme_mode');var c=localStorage.getItem('tradeai_theme_custom_accent');var preset=p==='ocean'||p==='graphite'?p:'evergreen';var mode=m==='light'||m==='system'?m:'dark';var appearance=mode==='light'?'light':mode==='system'&&window.matchMedia('(prefers-color-scheme: light)').matches?'light':'dark';var root=document.documentElement;root.dataset.theme=appearance;root.dataset.preset=preset;if(c&&/^#[0-9A-Fa-f]{6}$/.test(c))root.style.setProperty('--mint',c);}catch(e){}})();`;

/** Inline boot script for SSR/hydration only — avoids React 19 dev warning on client re-renders. */
export function ThemeBootScript() {
  const emitScript = useSyncExternalStore(
    () => () => {},
    () => false,
    () => true,
  );

  if (!emitScript) return null;

  return (
    <script
      id="tradeai-theme-boot"
      dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }}
    />
  );
}
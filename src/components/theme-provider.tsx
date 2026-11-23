'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import {
  applyThemeToDocument,
  persistThemeSettings,
  readThemeSettings,
  type ThemeMode,
  type ThemePreset,
  type ThemeSettings,
} from '@/lib/app-theme';

type ThemeContextValue = ThemeSettings & {
  appearance: 'dark' | 'light';
  setPreset: (preset: ThemePreset) => void;
  setMode: (mode: ThemeMode) => void;
  setCustomAccent: (hex: string | null) => void;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

function sync(settings: ThemeSettings): 'dark' | 'light' {
  return applyThemeToDocument(settings);
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<ThemeSettings>(() => readThemeSettings());
  const [appearance, setAppearance] = useState<'dark' | 'light'>('dark');

  useEffect(() => {
    setAppearance(sync(settings));
  }, [settings]);

  useEffect(() => {
    if (settings.mode !== 'system') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = () => setAppearance(sync(settings));
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, [settings]);

  const patch = useCallback((partial: Partial<ThemeSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...partial };
      persistThemeSettings(next);
      return next;
    });
  }, []);

  const value = useMemo(
    (): ThemeContextValue => ({
      ...settings,
      appearance,
      setPreset: (preset) => patch({ preset }),
      setMode: (mode) => patch({ mode }),
      setCustomAccent: (customAccent) => patch({ customAccent }),
    }),
    [settings, appearance, patch],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useAppTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useAppTheme must be used within ThemeProvider');
  return ctx;
}
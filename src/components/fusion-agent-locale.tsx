'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  type FusionI18nKey,
  type FusionLocale,
  fusionT,
} from '@/lib/fusion-agent-i18n';

const STORAGE_KEY = 'tradeai_fusion_agent_locale';

const DEFAULT_LOCALE: FusionLocale = 'en';

function localeFromStorage(): FusionLocale {
  const s = localStorage.getItem(STORAGE_KEY);
  if (s === 'en' || s === 'mr' || s === 'hi') return s;
  return 'mr';
}

type FusionLocaleCtx = {
  locale: FusionLocale;
  setLocale: (l: FusionLocale) => void;
  tr: (key: FusionI18nKey) => string;
};

const FusionLocaleContext = createContext<FusionLocaleCtx | null>(null);

export function FusionAgentLocaleProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<FusionLocale>(DEFAULT_LOCALE);

  useEffect(() => {
    setLocaleState(localeFromStorage());
  }, []);

  const setLocale = useCallback((l: FusionLocale) => {
    localStorage.setItem(STORAGE_KEY, l);
    setLocaleState(l);
  }, []);
  const tr = useCallback((key: FusionI18nKey) => fusionT(locale, key), [locale]);
  const value = useMemo(() => ({ locale, setLocale, tr }), [locale, setLocale, tr]);
  return <FusionLocaleContext.Provider value={value}>{children}</FusionLocaleContext.Provider>;
}

export function useFusionLocale() {
  const ctx = useContext(FusionLocaleContext);
  if (!ctx) throw new Error('useFusionLocale outside FusionAgentLocaleProvider');
  return ctx;
}
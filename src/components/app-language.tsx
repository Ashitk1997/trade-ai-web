'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { apiFetch } from '@/lib/global-api-loader';
import { APP_LANG_LABEL, APP_LANGS, isAppLang, type AppLang } from '@/lib/field-help';

const STORAGE_KEY = 'tradeai_app_lang';

type AppLanguageCtx = { lang: AppLang; setLang: (lang: AppLang) => void };

const AppLanguageContext = createContext<AppLanguageCtx>({ lang: 'en', setLang: () => {} });

/**
 * The app language for help text (info tips). Kept in the user's profile so web and mobile match;
 * localStorage gives the last choice at once, before the profile answers.
 */
export function AppLanguageProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<AppLang>('en');

  useEffect(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (isAppLang(saved)) setLangState(saved);
    let cancelled = false;
    apiFetch('/api/profile', { skipLoader: true, cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((profile: { language?: string } | null) => {
        if (cancelled || !profile || !isAppLang(profile.language)) return;
        localStorage.setItem(STORAGE_KEY, profile.language);
        setLangState(profile.language);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const setLang = useCallback((next: AppLang) => {
    localStorage.setItem(STORAGE_KEY, next);
    setLangState(next);
    void apiFetch('/api/profile', {
      skipLoader: true,
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ language: next }),
    }).catch(() => {});
  }, []);

  const value = useMemo(() => ({ lang, setLang }), [lang, setLang]);
  return <AppLanguageContext.Provider value={value}>{children}</AppLanguageContext.Provider>;
}

export function useAppLanguage() {
  return useContext(AppLanguageContext);
}

/** EN / मराठी / हिन्दी buttons. */
export function AppLanguageSwitch({ className }: { className?: string }) {
  const { lang, setLang } = useAppLanguage();
  return (
    <div className={`app-lang-switch ${className ?? ''}`} role="radiogroup" aria-label="Language / भाषा">
      {APP_LANGS.map((code) => (
        <button
          key={code}
          type="button"
          role="radio"
          aria-checked={lang === code}
          className={lang === code ? 'active' : ''}
          onClick={() => setLang(code)}
        >
          {APP_LANG_LABEL[code]}
        </button>
      ))}
    </div>
  );
}

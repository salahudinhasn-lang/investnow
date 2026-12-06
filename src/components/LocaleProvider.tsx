'use client';

import { createContext, useCallback, useContext, useMemo, type ReactNode } from 'react';
import { LANGUAGE_COOKIE, tr, type Lang } from '@/lib/i18n';

const Ctx = createContext<{ lang: Lang; dir: 'rtl' | 'ltr'; setLang: (l: Lang) => void; t: (k: string) => string }>({
  lang: 'ar',
  dir: 'rtl',
  setLang: () => {},
  t: (k) => k,
});

export function LocaleProvider({ lang, children }: { lang: Lang; children: ReactNode }) {
  const setLang = useCallback((l: Lang) => {
    document.cookie = `${LANGUAGE_COOKIE}=${l}; path=/; max-age=31536000; samesite=lax`;
    location.reload();
  }, []);
  const value = useMemo(
    () => ({ lang, dir: (lang === 'en' ? 'ltr' : 'rtl') as 'rtl' | 'ltr', setLang, t: (k: string) => tr(lang, k) }),
    [lang, setLang],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useLocale() {
  return useContext(Ctx);
}

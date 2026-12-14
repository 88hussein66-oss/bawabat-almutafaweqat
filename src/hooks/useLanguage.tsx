import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import {
  APP_LANGUAGE_STORAGE_KEY,
  type AppLanguage,
  type AppTranslations,
  getHtmlLangCode,
  getIntlLocale,
  getLanguageDirection,
  getTranslations,
  isSupportedLanguage,
} from '../utils/i18n';

interface LanguageContextValue {
  language: AppLanguage;
  setLanguage: (lang: AppLanguage) => void;
  t: AppTranslations;
  dir: 'rtl' | 'ltr';
  htmlLang: 'ar' | 'en' | 'ckb';
  intlLocale: string;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

function readInitialLanguage(): AppLanguage {
  if (typeof window === 'undefined') return 'ar';
  try {
    const stored = window.localStorage.getItem(APP_LANGUAGE_STORAGE_KEY);
    if (isSupportedLanguage(stored)) return stored;
  } catch {
    // ignore storage access issues
  }
  return 'ar';
}

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [language, setLanguageState] = useState<AppLanguage>(readInitialLanguage);

  useEffect(() => {
    const dir = getLanguageDirection(language);
    const htmlLang = getHtmlLangCode(language);
    if (typeof document !== 'undefined') {
      document.documentElement.lang = htmlLang;
      document.documentElement.dir = dir;
    }
    try {
      window.localStorage.setItem(APP_LANGUAGE_STORAGE_KEY, language);
    } catch {
      // ignore storage errors
    }
  }, [language]);

  const value = useMemo<LanguageContextValue>(
    () => ({
      language,
      setLanguage: (next) => setLanguageState(next),
      t: getTranslations(language),
      dir: getLanguageDirection(language),
      htmlLang: getHtmlLangCode(language),
      intlLocale: getIntlLocale(language),
    }),
    [language]
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
};

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error('useLanguage must be used within a LanguageProvider');
  }
  return ctx;
}

import React, { createContext, useContext, useMemo } from 'react';
import { getTranslator, type TranslationKey } from '../lib/i18n';
import type { LanguageCode } from '../types';

interface LanguageContextValue {
  language: LanguageCode;
  setLanguage: (lang: LanguageCode) => void;
  t: (key: TranslationKey) => string;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

export const LanguageProvider: React.FC<{
  language: LanguageCode;
  onChangeLanguage: (lang: LanguageCode) => void;
  children: React.ReactNode;
}> = ({ language, onChangeLanguage, children }) => {
  const value = useMemo<LanguageContextValue>(() => {
    const translator = getTranslator(language);
    return {
      language,
      setLanguage: onChangeLanguage,
      t: translator,
    };
  }, [language, onChangeLanguage]);

  return (
    <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>
  );
};

export function useLanguage() {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error('useLanguage must be used within LanguageProvider');
  }
  return ctx;
}

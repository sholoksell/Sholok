import { createContext, useContext, useState, useCallback } from 'react';
import { en } from './en';
import { bn } from './bn';

const translations = { en, bn };

const LanguageContext = createContext();

export function LanguageProvider({ children }) {
  const [lang, setLang] = useState(() => {
    if (typeof window !== 'undefined') {
      const asked = new URLSearchParams(window.location.search).get('lang');
      if (asked === 'bn' || asked === 'en') {
        localStorage.setItem('sholok-lang', asked);
        // Used once: left in the address, it would undo a later switch on refresh.
        const url = new URL(window.location.href);
        url.searchParams.delete('lang');
        window.history.replaceState(window.history.state, '', url);
      }
      return localStorage.getItem('sholok-lang') || 'bn';
    }
    return 'bn';
  });

  const toggleLanguage = useCallback(() => {
    setLang((prev) => {
      const next = prev === 'en' ? 'bn' : 'en';
      localStorage.setItem('sholok-lang', next);
      document.documentElement.lang = next === 'bn' ? 'bn' : 'en';
      return next;
    });
  }, []);

  const setLanguage = useCallback((newLang) => {
    setLang(newLang);
    localStorage.setItem('sholok-lang', newLang);
    document.documentElement.lang = newLang;
  }, []);

  const t = useCallback(
    (key) => {
      const keys = key.split('.');
      let value = translations[lang];
      for (const k of keys) {
        value = value?.[k];
      }
      return value || key;
    },
    [lang]
  );

  return (
    <LanguageContext.Provider value={{ lang, t, toggleLanguage, setLanguage }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const context = useContext(LanguageContext);
  if (!context) {
    throw new Error('useLanguage must be used within a LanguageProvider');
  }
  return context;
}

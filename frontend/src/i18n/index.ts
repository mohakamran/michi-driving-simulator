import { useCallback } from 'react';
import { create } from 'zustand';

/**
 * Bilingual UI (日本語 / English). Strings live next to the code as
 * `t('English', '日本語')` pairs, so every screen is translated in place.
 * The choice is saved; the first visit follows the browser language.
 */
export type Lang = 'ja' | 'en';
export interface Bi {
  en: string;
  ja: string;
}

const KEY = 'michi.lang';
const initial = ((): Lang => {
  try {
    const v = localStorage.getItem(KEY);
    if (v === 'ja' || v === 'en') return v;
    return navigator.language?.toLowerCase().startsWith('ja') ? 'ja' : 'en';
  } catch {
    return 'en';
  }
})();

export const useLangStore = create<{ lang: Lang; setLang: (l: Lang) => void }>((set) => ({
  lang: initial,
  setLang: (lang) => {
    try {
      localStorage.setItem(KEY, lang);
    } catch {
      /* ignore */
    }
    applyDocument(lang);
    set({ lang });
  },
}));
function applyDocument(lang: Lang) {
  if (typeof document === 'undefined') return;
  document.documentElement.lang = lang;
  document.title = lang === 'ja' ? 'MICHI 道 · 日本を走る3Dドライブゲーム' : 'MICHI 道 · 3-D Japanese Driving Game';
}
applyDocument(initial);

export const useLang = (): Lang => useLangStore((s) => s.lang);

export type T = (en: string, ja: string) => string;

/** React: `const t = useT(); t('Start', '開始')`. */
export function useT(): T {
  const lang = useLang();
  return useCallback((en: string, ja: string) => (lang === 'ja' ? ja : en), [lang]);
}

/** Outside React (canvas text, engine messages). */
export const getLang = (): Lang => useLangStore.getState().lang;
export const tr: T = (en, ja) => (getLang() === 'ja' ? ja : en);
export const pick = (b: Bi, lang: Lang = getLang()): string => (lang === 'ja' ? b.ja : b.en);

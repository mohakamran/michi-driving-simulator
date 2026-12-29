import { useCallback, useSyncExternalStore } from 'react';

/**
 * Bilingual UI (日本語 / English). Strings live next to the code as
 * `t('English', '日本語')` pairs, so every screen is translated in place.
 * The choice is saved; the first visit follows the browser language.
 */
export type Lang = 'ja' | 'en';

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

let lang = initial;
const listeners = new Set<() => void>();
export function setLang(l: Lang) {
  try {
    localStorage.setItem(KEY, l);
  } catch {
    /* private window */
  }
  lang = l;
  applyDocument(l);
  listeners.forEach((f) => f());
}
const subscribe = (f: () => void) => {
  listeners.add(f);
  return () => void listeners.delete(f);
};
function applyDocument(lang: Lang) {
  if (typeof document === 'undefined') return;
  document.documentElement.lang = lang;
  document.title = lang === 'ja' ? 'MICHI 道 · 日本を走る3Dドライブゲーム' : 'MICHI 道 · 3-D Japanese Driving Game';
}
applyDocument(initial);

export const useLang = (): Lang => useSyncExternalStore(subscribe, () => lang);

export type T = (en: string, ja: string) => string;

/** React: `const t = useT(); t('Start', '開始')`. */
export function useT(): T {
  const lang = useLang();
  return useCallback((en: string, ja: string) => (lang === 'ja' ? ja : en), [lang]);
}

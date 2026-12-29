import { useCallback, useSyncExternalStore } from 'react';

/**
 * Bilingual UI (日本語 / English). Strings live next to the code as
 * `t('English', '日本語')` pairs, so every screen is translated in place.
 * The address decides: /docs is English, /ja/docs is Japanese, so that both can be found and shared.
 * A first visit follows the choice made before, or the language of the browser (the small script in index.html).
 */
export type Lang = 'ja' | 'en';

const KEY = 'michi.lang';
let lang: Lang = typeof location !== 'undefined' && /^\/ja(\/|$)/.test(location.pathname) ? 'ja' : 'en';

/** For prerender.tsx: the language of the page being written. */
export const writeIn = (l: Lang): void => void (lang = l);

/** Remember the visitor's choice; the link itself leads to the page in that language. */
export function keepLang(l: Lang): void {
  try {
    localStorage.setItem(KEY, l);
  } catch {
    /* private window */
  }
}

const never = () => () => undefined;
export const useLang = (): Lang => useSyncExternalStore(never, () => lang, () => lang);

export type T = (en: string, ja: string) => string;

/** React: `const t = useT(); t('Start', '開始')`. */
export function useT(): T {
  const lang = useLang();
  return useCallback((en: string, ja: string) => (lang === 'ja' ? ja : en), [lang]);
}

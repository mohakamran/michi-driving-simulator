import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useLang } from '../i18n';
import { NOT_FOUND, PAGES, SITE, pathIn } from './meta';

/** Keeps the title and address of the page right while you move around. The first ones are already in the file (prerender.tsx). */
export function PageTitle() {
  const lang = useLang();
  const { pathname } = useLocation();
  useEffect(() => {
    const m = PAGES[pathname] ?? NOT_FOUND;
    document.title = m.title[lang];
    document.querySelector('meta[name="description"]')?.setAttribute('content', m.description[lang]);
    document.querySelector('link[rel="canonical"]')?.setAttribute('href', SITE + pathIn(lang, pathname));
  }, [pathname, lang]);
  return null;
}

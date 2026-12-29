import { useLocation } from 'react-router-dom';
import { pathIn } from '../seo/meta';
import { keepLang, useLang, type Lang } from './index';

/** 日本語 / EN switch, in the colour of the text around it: links to the same page in the other language. */
export function LanguageSwitch({ className = '' }: { className?: string }) {
  const lang = useLang();
  const { pathname, hash } = useLocation();
  const opts: [Lang, string][] = [
    ['ja', '日本語'],
    ['en', 'EN'],
  ];
  return (
    <div role="group" aria-label="Language / 言語" className={`inline-flex rounded-full p-0.5 text-xs font-semibold ring-1 ring-current/30 ${className}`}>
      {opts.map(([l, label]) => (
        <a
          key={l}
          href={pathIn(l, pathname) + hash}
          hrefLang={l}
          lang={l}
          aria-current={lang === l ? 'true' : undefined}
          onClick={() => keepLang(l)}
          className={`rounded-full px-3 py-1 transition-colors ${lang === l ? 'bg-sign text-white' : 'hover:bg-current/10'}`}
        >
          {label}
        </a>
      ))}
    </div>
  );
}

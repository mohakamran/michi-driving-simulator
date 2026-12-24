import { useLangStore, type Lang } from './index';

/** 日本語 / EN segmented switch, in the colour of the text around it. */
export function LanguageSwitch({ className = '' }: { className?: string }) {
  const lang = useLangStore((s) => s.lang);
  const setLang = useLangStore((s) => s.setLang);
  const opts: [Lang, string][] = [
    ['ja', '日本語'],
    ['en', 'EN'],
  ];
  return (
    <div role="radiogroup" aria-label="Language / 言語" className={`inline-flex rounded-full p-0.5 text-xs font-semibold ring-1 ring-current/30 ${className}`}>
      {opts.map(([l, label]) => (
        <button
          key={l}
          type="button"
          role="radio"
          aria-checked={lang === l}
          onClick={() => setLang(l)}
          className={`rounded-full px-3 py-1 transition-colors ${lang === l ? 'bg-sign text-white' : 'hover:bg-current/10'}`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

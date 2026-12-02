import { useLangStore, type Lang } from './index';

/** 日本語 / EN segmented switch. `dark` for dark backgrounds. */
export function LanguageSwitch({ dark = true, className = '' }: { dark?: boolean; className?: string }) {
  const lang = useLangStore((s) => s.lang);
  const setLang = useLangStore((s) => s.setLang);
  const opts: [Lang, string][] = [
    ['ja', '日本語'],
    ['en', 'EN'],
  ];
  return (
    <div role="radiogroup" aria-label="Language / 言語" className={`inline-flex rounded-full p-0.5 text-xs font-semibold ring-1 ${dark ? 'bg-white/5 ring-white/15' : 'bg-slate-100 ring-slate-300'} ${className}`}>
      {opts.map(([l, label]) => (
        <button
          key={l}
          type="button"
          role="radio"
          aria-checked={lang === l}
          onClick={() => setLang(l)}
          className={`rounded-full px-3 py-1 transition ${lang === l ? (dark ? 'bg-white text-slate-900' : 'bg-slate-900 text-white') : dark ? 'text-slate-300 hover:text-white' : 'text-slate-600 hover:text-slate-900'}`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}

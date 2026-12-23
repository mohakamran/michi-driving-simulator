import { setTheme, useTheme } from '../app/theme';
import { useT } from '../i18n';

/** Light / dark switch in the site header (same theme on every page). */
export function ThemeToggle({ className = '' }: { className?: string }) {
  const t = useT();
  const theme = useTheme();
  const dark = theme === 'dark';
  return (
    <button
      type="button"
      onClick={() => setTheme(dark ? 'light' : 'dark')}
      aria-label={dark ? t('Switch to light theme', 'ライトテーマに切り替え') : t('Switch to dark theme', 'ダークテーマに切り替え')}
      title={dark ? t('Light theme', 'ライト') : t('Dark theme', 'ダーク')}
      className={`relative inline-flex h-8 w-14 shrink-0 items-center rounded-full ring-1 transition ${dark ? 'bg-slate-800 ring-white/20' : 'bg-slate-100 ring-slate-300'} ${className}`}
    >
      <span
        className={`absolute top-1 flex h-6 w-6 items-center justify-center rounded-full text-xs shadow transition-all ${dark ? 'left-7 bg-slate-950 text-sky-200' : 'left-1 bg-white text-amber-700'}`}
      >
        {dark ? '☾' : '☀'}
      </span>
    </button>
  );
}

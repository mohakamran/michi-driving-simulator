import { setTheme, useTheme } from '../app/theme';
import { useT } from '../i18n';
import { Icon } from './Icon';

/** Light / dark switch for the website and the game's menu (same theme everywhere). */
export function ThemeToggle({ className = '' }: { className?: string }) {
  const t = useT();
  const dark = useTheme() === 'dark';
  return (
    <button
      type="button"
      onClick={() => setTheme(dark ? 'light' : 'dark')}
      aria-label={dark ? t('Switch to light theme', 'ライトテーマに切り替え') : t('Switch to dark theme', 'ダークテーマに切り替え')}
      title={dark ? t('Light theme', 'ライト') : t('Dark theme', 'ダーク')}
      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full transition-colors hover:bg-current/10 ${className}`}
    >
      <Icon name={dark ? 'sun' : 'moon'} />
    </button>
  );
}

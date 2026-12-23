import { NavLink } from 'react-router-dom';
import { useT } from '../i18n';
import { LanguageSwitch } from '../i18n/LanguageSwitch';
import { useTheme } from '../app/theme';
import { ThemeToggle } from './ThemeToggle';

/** Site menu shared by every page except the simulator: Home, Guide, Controls, Features, Download, Install, Developers, About, Contact. */
export function SiteNav() {
  const t = useT();
  const items: [string, string][] = [
    ['/', t('Home', 'ホーム')],
    ['/docs', t('Guide', 'ガイド')],
    ['/controls', t('Controls', '操作方法')],
    ['/features', t('Features', '機能')],
    ['/downloads', t('Download', 'ダウンロード')],
    ['/install', t('Install', 'インストール')],
    ['/developers', t('Developers', '開発者')],
    ['/about', t('About', 'プロフィール')],
    ['/contact', t('Contact', 'お問い合わせ')],
  ];
  return (
    <nav aria-label={t('Site', 'サイト')} className="order-last -mx-6 flex w-[calc(100%+3rem)] gap-1 overflow-x-auto px-6 text-sm xl:order-none xl:mx-0 xl:w-auto xl:px-0">
      {items.map(([to, label]) => (
        <NavLink
          key={to}
          to={to}
          end
          className={({ isActive }) =>
            `border-b-2 px-2.5 py-1.5 whitespace-nowrap ${isActive ? 'border-sign font-semibold text-slate-900' : 'border-transparent text-slate-600 hover:text-slate-900'}`
          }
        >
          {label}
        </NavLink>
      ))}
    </nav>
  );
}

/** Logo, menu, language, theme and the way into the game. */
export function SiteHeader() {
  const t = useT();
  const dark = useTheme() === 'dark';
  return (
    <header className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-6 py-3">
      <NavLink to="/" className="flex items-center gap-2.5">
        <span className="flex h-9 w-9 items-center justify-center rounded-md bg-sign text-lg font-bold text-white">道</span>
        <span className="text-lg font-bold tracking-tight text-slate-900">MICHI</span>
      </NavLink>
      <SiteNav />
      <div className="flex items-center gap-2">
        <LanguageSwitch dark={dark} className="shrink-0" />
        <ThemeToggle />
        <NavLink to="/drive" className="hidden rounded-md bg-sign px-4 py-2 text-sm font-semibold whitespace-nowrap text-white hover:brightness-110 sm:block">
          {t('Start driving', '運転をはじめる')}
        </NavLink>
      </div>
    </header>
  );
}

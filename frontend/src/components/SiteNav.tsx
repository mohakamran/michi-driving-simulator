import { NavLink } from 'react-router-dom';
import { useT } from '../i18n';
import { LanguageSwitch } from '../i18n/LanguageSwitch';
import { useTheme } from '../app/theme';
import { ThemeToggle } from './ThemeToggle';

/** Site menu shared by every page except the simulator: Home, Guide, Controls, Features, Download, Install, Developers, About, Contact. */
export function SiteNav() {
  const t = useT();
  const dark = useTheme() === 'dark';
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
  const base = 'whitespace-nowrap rounded-full px-3 py-1.5 transition';
  const on = dark ? 'bg-white/15 text-white' : 'bg-slate-900 text-white';
  const off = dark ? 'text-slate-300 hover:text-white' : 'text-slate-600 hover:text-slate-900';
  return (
    <nav aria-label={t('Site', 'サイト')} className="flex min-w-0 flex-wrap items-center gap-2 text-sm">
      <div className="flex min-w-0 flex-wrap items-center gap-1">
        {items.map(([to, label]) => (
          <NavLink key={to} to={to} end className={({ isActive }) => `${base} ${isActive ? on : off}`}>
            {label}
          </NavLink>
        ))}
      </div>
      <LanguageSwitch dark={dark} className="shrink-0" />
      <ThemeToggle />
    </nav>
  );
}

/** Logo + menu bar. */
export function SiteHeader(_props: { dark?: boolean } = {}) {
  const t = useT();
  const dark = useTheme() === 'dark';
  return (
    <header className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-6 py-5">
      <NavLink to="/" className="flex items-center gap-3">
        <span className={`flex h-10 w-10 items-center justify-center rounded-lg text-xl font-bold ring-1 ${dark ? 'bg-sky-500/20 text-sky-200 ring-sky-400/40' : 'bg-blue-800 text-white ring-blue-900'}`}>道</span>
        <div>
          <div className="text-sm font-semibold tracking-[0.25em]">MICHI</div>
          <div className={`text-xs ${dark ? 'text-slate-400' : 'text-slate-500'}`}>{t('Japanese driving simulator', '日本の運転シミュレーター')}</div>
        </div>
      </NavLink>
      <SiteNav />
    </header>
  );
}

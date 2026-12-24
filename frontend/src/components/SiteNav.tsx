import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { useT, type T } from '../i18n';
import { LanguageSwitch } from '../i18n/LanguageSwitch';
import { REPO_URL } from './Credit';
import { Icon } from './Icon';
import { ThemeToggle } from './ThemeToggle';

type Item = [to: string, label: string];
const menu = (t: T): Item[] => [
  ['/docs', t('Guide', 'ガイド')],
  ['/tutorials', t('Tutorials', 'チュートリアル')],
  ['/controls', t('Controls', '操作方法')],
  ['/features', t('Features', '機能')],
  ['/downloads', t('Download', 'ダウンロード')],
  ['/developers', t('Developers', '開発者')],
  ['/about', t('About', 'プロフィール')],
  ['/contact', t('Contact', 'お問い合わせ')],
];

export function Logo({ className = '' }: { className?: string }) {
  return (
    <span className={`flex items-center gap-2.5 ${className}`}>
      <span className="flex h-9 w-9 items-center justify-center rounded-md bg-sign text-lg font-bold text-white" lang="ja">
        道
      </span>
      <span className="text-lg font-bold tracking-[0.14em]">MICHI</span>
    </span>
  );
}

/** Logo, menu, language, theme and the way into the game. Clear over the picture at the top of a page, solid once you scroll. */
export function SiteHeader() {
  const t = useT();
  const { pathname } = useLocation();
  const [scrolled, setScrolled] = useState(false);
  // The page the menu was opened on: following a link closes it.
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === pathname;
  useEffect(() => {
    const update = () => setScrolled(window.scrollY > 24);
    update();
    window.addEventListener('scroll', update, { passive: true });
    return () => window.removeEventListener('scroll', update);
  }, []);
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpenOn(null);
    window.addEventListener('keydown', esc);
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', esc);
      document.body.style.overflow = '';
    };
  }, [open]);
  const items = menu(t);
  const clear = !scrolled || open;
  return (
    <header className={`fixed inset-x-0 top-0 z-40 transition-colors duration-200 ${open ? 'bg-night text-white' : clear ? 'text-white' : 'border-b border-line bg-page text-ink'}`}>
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-6 px-5 sm:px-8">
        <Link to="/" aria-label={t('MICHI, home', 'MICHI ホーム')}>
          <Logo />
        </Link>
        <nav aria-label={t('Site', 'サイト')} className="hidden flex-1 items-center gap-1 xl:flex">
          {items.map(([to, label]) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) =>
                `relative px-3 py-2 text-[0.95rem] whitespace-nowrap after:absolute after:inset-x-3 after:-bottom-0.5 after:h-0.5 after:origin-left after:bg-current after:transition-transform hover:after:scale-x-100 ${isActive ? 'font-semibold after:scale-x-100' : 'after:scale-x-0'}`
              }
            >
              {label}
            </NavLink>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2 sm:gap-3">
          <LanguageSwitch className="shrink-0" />
          <ThemeToggle className="hidden sm:flex" />
          <Link to="/drive" className="hidden rounded-md bg-sign px-5 py-2.5 text-[0.95rem] font-semibold whitespace-nowrap text-white transition-colors hover:bg-sign-bright sm:block">
            {t('Start driving', '運転をはじめる')}
          </Link>
          <button type="button" aria-expanded={open} aria-controls="site-menu" aria-label={open ? t('Close menu', 'メニューを閉じる') : t('Open menu', 'メニューを開く')} onClick={() => setOpenOn(open ? null : pathname)} className="-mr-2 flex h-11 w-11 items-center justify-center xl:hidden">
            <Icon name={open ? 'close' : 'menu'} className="h-6 w-6" />
          </button>
        </div>
      </div>
      {open && (
        <nav id="site-menu" aria-label={t('Site', 'サイト')} className="h-[calc(100dvh-4rem)] overflow-y-auto bg-night px-5 pt-4 pb-10 sm:px-8 xl:hidden">
          {[...items, ['/install', t('Run from source code', 'ソースコードから動かす')] as Item, ['/reference', t('Reference', 'リファレンス')] as Item].map(([to, label]) => (
            <NavLink key={to} to={to} onClick={() => setOpenOn(null)} className={({ isActive }) => `flex items-center justify-between border-b border-white/15 py-4 text-xl ${isActive ? 'font-semibold text-brand-300' : ''}`}>
              {label}
              <Icon name="arrow" className="h-5 w-5 opacity-60" />
            </NavLink>
          ))}
          <Link to="/drive" className="mt-6 block rounded-md bg-sign px-5 py-4 text-center text-lg font-semibold text-white sm:hidden">
            {t('Start driving', '運転をはじめる')}
          </Link>
          <div className="mt-4 flex items-center gap-2 sm:hidden">
            <ThemeToggle /> <span className="text-white/80">{t('Light or dark', 'ライト / ダーク')}</span>
          </div>
        </nav>
      )}
    </header>
  );
}

/** Every page of the site, and what MICHI is not. */
export function SiteFooter() {
  const t = useT();
  const groups: [string, Item[]][] = [
    [t('Learn', '学ぶ'), [['/docs', t('Guide', 'ガイド')], ['/tutorials', t('Tutorials', 'チュートリアル')], ['/controls', t('Controls', '操作方法')], ['/docs#lessons', t('Lessons', '教習')], ['/docs#police', t('Rules and fines', 'ルールと反則金')]]],
    [t('Simulator', 'シミュレーター'), [['/features', t('Features', '機能')], ['/features#realvehicles', t('Vehicles', '乗り物')], ['/downloads', t('Download', 'ダウンロード')], ['/drive', t('Play online', 'オンラインで遊ぶ')]]],
    [t('Project', 'プロジェクト'), [['/developers', t('Developers', '開発者')], ['/install', t('Run from source code', 'ソースコードから動かす')], ['/reference', t('Reference', 'リファレンス')], ['/about', t('About', 'プロフィール')], ['/contact', t('Contact', 'お問い合わせ')]]],
  ];
  return (
    <footer className="bg-night text-white">
      <div className="mx-auto max-w-7xl px-5 py-14 sm:px-8">
        <div className="grid gap-x-10 gap-y-12 lg:grid-cols-[1.4fr_2fr]">
          <div>
            <Logo />
            <p className="mt-5 max-w-sm leading-7 text-white/75">{t('A free Japanese driving simulator for learners, teachers and traffic researchers.', '学ぶ人、教える人、交通を研究する人のための、無料の日本の運転シミュレーター。')}</p>
            <a href={REPO_URL} target="_blank" rel="noreferrer" className="mt-5 inline-flex items-center gap-2 font-semibold underline-offset-4 hover:underline">
              <Icon name="code" /> {t('Source code on GitHub', 'GitHubのソースコード')}
            </a>
          </div>
          <div className="grid grid-cols-2 gap-8 sm:grid-cols-3">
            {groups.map(([title, items]) => (
              <div key={title}>
                <h2 className="font-semibold">{title}</h2>
                <ul className="mt-3 space-y-1">
                  {items.map(([to, label]) => (
                    <li key={to}>
                      <Link to={to} className="inline-block py-1 text-white/75 underline-offset-4 hover:text-white hover:underline">
                        {label}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>
        <p className="mt-12 max-w-3xl border-t border-white/15 pt-6 text-sm leading-6 text-white/65">
          {t(
            'An independent project for education and research. Rules and fines are a simplified reference, not legal advice; the simulator has not been validated against real-world driving.',
            '教育・研究のための独立した作品です。ルールや反則金は簡略化した参考情報であり、法的助言ではありません。実車での運転との妥当性は検証されていません。',
          )}
        </p>
      </div>
    </footer>
  );
}

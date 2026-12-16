import { useT } from '../i18n';

export const AUTHOR = 'Muhammad Kamran';
export const AUTHOR_JA = 'ムハンマド・カムラン';
export const REPO_URL = 'https://github.com/mohakamran/michi-driving-simulator';
export const GITHUB_URL = 'https://github.com/mohakamran';
export const WEBSITE_URL = 'https://kamranweb.vercel.app/';
export const LINKEDIN_URL = 'https://www.linkedin.com/in/mokamran/';
export const CONTACT_EMAIL = 'kamran.ecomgladiators@gmail.com';

/**
 * Show the "A Muhammad Kamran production" credit? Switched off for now (the author's request); set to
 * true to bring it back on the landing page, site footer, garage menu, guide and pause screen.
 * The Contact and About pages are separate and unaffected.
 */
export const SHOW_CREDIT = false;

/** "A Muhammad Kamran production" credit, used on the landing page, menu, guide and in game. */
export function Credit({ variant = 'line', className = '' }: { variant?: 'line' | 'badge' | 'footer'; className?: string }) {
  const t = useT();
  if (!SHOW_CREDIT) return null;
  if (variant === 'badge') {
    return (
      <span className={`inline-flex items-center gap-1.5 rounded-full border border-amber-500/40 bg-amber-300/15 px-3 py-1 text-xs font-medium tracking-wide text-amber-700 dark:border-amber-300/40 dark:bg-amber-300/10 dark:text-amber-200 ${className}`}>
        ✦ {t(`A ${AUTHOR} production`, `${AUTHOR_JA} 制作`)}
      </span>
    );
  }
  if (variant === 'footer') {
    return (
      <div className={`flex flex-wrap items-center justify-between gap-2 border-t pt-4 text-xs ${className}`}>
        <span>
          <span className="font-semibold">MICHI 道</span> · {t(`A ${AUTHOR} production`, `${AUTHOR_JA} 制作`)}
        </span>
        <span>
          {t('Designed & developed by', '企画・開発：')} <span className="font-semibold">{t(AUTHOR, `${AUTHOR_JA}（${AUTHOR}）`)}</span> ·{' '}
          <a href={WEBSITE_URL} target="_blank" rel="noreferrer" className="underline hover:no-underline">
            {t('Website', 'ウェブサイト')}
          </a>{' '}
          ·{' '}
          <a href={GITHUB_URL} target="_blank" rel="noreferrer" className="underline hover:no-underline">
            GitHub
          </a>
        </span>
      </div>
    );
  }
  return <span className={className}>{t(`A ${AUTHOR} production`, `${AUTHOR_JA} 制作`)}</span>;
}

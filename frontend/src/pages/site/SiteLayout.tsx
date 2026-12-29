import { useEffect, useState, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { SiteFooter, SiteHeader } from '../../components/SiteNav';
import { Credit } from '../../components/Credit';
import { Icon } from '../../components/Icon';
import { useT } from '../../i18n';
import { picture } from '../../utils/picture';

/** Header, page and footer of every page on the site. `night`: always in the dark colours, like the game. */
export function SiteFrame({ children, night = false }: { children: ReactNode; night?: boolean }) {
  return (
    <div className={`site ${night ? 'dark' : ''} flex min-h-screen flex-col bg-page text-body`}>
      <SiteHeader night={night} />
      <div className="flex-1">{children}</div>
      <SiteFooter night={night} />
    </div>
  );
}

/** Title and introduction on a dark band, with a picture from the game. */
export function PageHead({ title, intro, image }: { title: string; intro?: ReactNode; image?: string }) {
  return (
    <div className="relative isolate overflow-hidden bg-night text-white">
      {image && (
        <div className="absolute inset-x-0 top-0 -z-10 h-60 opacity-60 lg:left-auto lg:h-full lg:w-3/5 lg:opacity-100">
          <img {...picture(image)} alt="" fetchPriority="high" className="head-photo h-full w-full object-cover" />
          {/* Keeps the menu readable on a bright sky. */}
          <div className="absolute inset-x-0 top-0 h-28 bg-linear-to-b from-night/85 to-transparent" />
        </div>
      )}
      <div className={`mx-auto max-w-7xl px-5 pb-14 sm:px-8 lg:pt-36 lg:pb-20 ${image ? 'pt-44' : 'pt-28'}`}>
        <h1 className="poster text-5xl sm:text-7xl">{title}</h1>
        {intro && <div className="mt-5 max-w-xl text-lg leading-8 text-white/85">{intro}</div>}
      </div>
    </div>
  );
}

/** The next and previous page, in the order a newcomer reads them. */
function PageTurn() {
  const t = useT();
  const { pathname } = useLocation();
  const order: [string, string][] = [
    ['/docs', t('Guide', 'ガイド')],
    ['/tutorials', t('Tutorials', 'チュートリアル')],
    ['/controls', t('Controls', '操作方法')],
    ['/features', t('Features', '機能')],
    ['/downloads', t('Download', 'ダウンロード')],
    ['/install', t('Run from source code', 'ソースコードから動かす')],
    ['/developers', t('Developers', '開発者')],
    ['/reference', t('Reference', 'リファレンス')],
  ];
  const i = order.findIndex(([to]) => to === pathname);
  if (i < 0) return null;
  const [prev, next] = [order[i - 1], order[i + 1]];
  return (
    <nav aria-label={t('Next page', '次のページ')} className="mt-20 flex justify-between gap-4 border-t border-line pt-6">
      {prev ? (
        <Link to={prev[0]} className="group flex items-center gap-3 py-2 text-lg font-semibold text-ink">
          <Icon name="back" className="h-5 w-5 text-accent transition-transform group-hover:-translate-x-1" />
          {prev[1]}
        </Link>
      ) : (
        <span />
      )}
      {next && (
        <Link to={next[0]} className="group flex items-center gap-3 py-2 text-right text-lg font-semibold text-ink">
          {next[1]}
          <Icon name="arrow" className="h-5 w-5 text-accent transition-transform group-hover:translate-x-1" />
        </Link>
      )}
    </nav>
  );
}

const FOOTER = 'mt-14 border-line text-muted';

/** Reading layout for the download, install, developers, about, contact and controls pages. */
export function SiteLayout({ title, intro, image, children, wide = false }: { title: string; intro?: ReactNode; image?: string; children: ReactNode; wide?: boolean }) {
  return (
    <SiteFrame>
      <PageHead title={title} intro={intro} image={image} />
      <main className="mx-auto max-w-7xl px-5 pt-6 pb-24 sm:px-8">
        <div className={wide ? '' : 'max-w-3xl'}>
          {children}
          <PageTurn />
          <Credit variant="footer" className={FOOTER} />
        </div>
      </main>
    </SiteFrame>
  );
}

export type Contents = [heading: string, items: [id: string, label: string][]][];

/** Long pages (guide, features): the contents stay beside the text, and show where you are. On a phone they fold away. */
export function ContentsLayout({ title, intro, image, contents, children }: { title: string; intro?: ReactNode; image?: string; contents: Contents; children: ReactNode }) {
  const t = useT();
  const [here, setHere] = useState('');
  const [find, setFind] = useState('');
  const [folded, setFolded] = useState(true);
  useEffect(() => {
    const ids = contents.flatMap(([, items]) => items.map(([id]) => id));
    const update = () => {
      // The last section whose heading has passed the top part of the window.
      const seen = ids.filter((id) => (document.getElementById(id)?.getBoundingClientRect().top ?? Infinity) < 180);
      const tops = seen.map((id) => [id, document.getElementById(id)!.getBoundingClientRect().top] as const);
      setHere(tops.sort((a, b) => b[1] - a[1])[0]?.[0] ?? '');
    };
    update();
    window.addEventListener('scroll', update, { passive: true });
    return () => window.removeEventListener('scroll', update);
    // The ids are the same in both languages.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const word = find.trim().toLowerCase();
  // A section matches by its name or by anything written in it.
  const shown = contents
    .map(([heading, items]) => [heading, items.filter(([id, label]) => !word || label.toLowerCase().includes(word) || document.getElementById(id)?.textContent?.toLowerCase().includes(word))] as const)
    .filter(([, items]) => items.length > 0);
  const list = (
    <>
      <label className="relative block">
        <span className="sr-only">{t('Search this page', 'このページを検索')}</span>
        <Icon name="search" className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted" />
        <input
          type="search"
          value={find}
          onChange={(e) => setFind(e.target.value)}
          placeholder={t('Search this page', 'このページを検索')}
          className="w-full rounded-md border border-line bg-page py-2.5 pr-3 pl-9 text-[0.95rem] text-ink placeholder:text-muted"
        />
      </label>
      <div className="mt-6 space-y-6 text-[0.95rem]">
        {shown.map(([heading, items]) => (
          <div key={heading}>
            <div className="font-semibold text-ink">{heading}</div>
            <ul className="mt-2 border-l border-line">
              {items.map(([id, label]) => (
                <li key={id}>
                  <a
                    href={`#${id}`}
                    onClick={() => setFolded(true)}
                    aria-current={here === id ? 'location' : undefined}
                    className={`-ml-px block border-l-2 py-1 pl-4 leading-6 transition-colors ${here === id ? 'border-accent font-semibold text-accent' : 'border-transparent hover:border-muted hover:text-ink'}`}
                  >
                    {label}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        ))}
        {shown.length === 0 && <p className="text-muted">{t('Nothing found. Try a shorter word.', '見つかりません。短い言葉でお試しください。')}</p>}
      </div>
    </>
  );
  return (
    <SiteFrame>
      <PageHead title={title} intro={intro} image={image} />
      <div className="mx-auto max-w-7xl px-5 pb-24 sm:px-8 lg:grid lg:grid-cols-[17rem_minmax(0,1fr)] lg:gap-16 lg:pt-14">
        <nav aria-label={t('Contents', '目次')} className="contents lg:block">
          {/* Phone and tablet: a bar that stays under the header. */}
          <details open={!folded} onToggle={(e) => setFolded(!e.currentTarget.open)} className="group sticky top-16 z-20 -mx-5 border-b border-line bg-page px-5 sm:-mx-8 sm:px-8 lg:hidden">
            <summary className="flex cursor-pointer list-none items-center justify-between py-4 font-semibold text-ink [&::-webkit-details-marker]:hidden">
              {t('Contents', '目次')}
              <Icon name="arrow" className="h-5 w-5 rotate-90 text-accent transition-transform group-open:-rotate-90" />
            </summary>
            <div className="max-h-[65vh] overflow-y-auto pb-6">{list}</div>
          </details>
          <div className="sticky top-24 hidden max-h-[calc(100vh-7rem)] overflow-y-auto p-1 pb-6 lg:block">{list}</div>
        </nav>
        <main className="min-w-0 max-w-3xl pt-10 lg:pt-0">
          {children}
          <PageTurn />
          <Credit variant="footer" className={FOOTER} />
        </main>
      </div>
    </SiteFrame>
  );
}

export function H2({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <h2 id={id} className="display mt-16 text-3xl font-bold text-ink first:mt-0">
      {children}
    </h2>
  );
}

/** One section of a long page. */
export function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={id} className="mt-16 border-t border-line pt-12 first:mt-0 first:border-0 first:pt-0">
      <h2 className="display text-3xl font-bold text-ink sm:text-4xl">{title}</h2>
      <div className="mt-5 space-y-5 text-[1.05rem] leading-8">{children}</div>
    </section>
  );
}

/** A screenshot with a caption. */
export function Figure({ src, alt, caption }: { src: string; alt: string; caption?: string }) {
  return (
    <figure className="my-8">
      <img src={src} alt={alt} loading="lazy" className="aspect-video w-full rounded-lg" />
      {caption && <figcaption className="mt-3 text-[0.95rem] leading-6 text-muted">{caption}</figcaption>}
    </figure>
  );
}

/** A numbered step of a guide. */
export function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <div className="mt-10 grid gap-x-5 sm:grid-cols-[3rem_minmax(0,1fr)]">
      <div className="display text-3xl font-bold text-accent sm:text-right" aria-hidden>
        {n}
      </div>
      <div className="min-w-0">
        <h3 className="text-xl leading-9 font-bold text-ink">{title}</h3>
        <div className="mt-2 space-y-4">{children}</div>
      </div>
    </div>
  );
}

/** Something worth knowing, set apart from the text. */
export function Tip({ children }: { children: ReactNode }) {
  return <div className="rounded-lg bg-sign-soft px-5 py-4 text-ink">{children}</div>;
}

/**
 * A plain table; the first column names the row. `code`: the first column is a name from the source code.
 * On a phone each row becomes a small block; tables with many short columns scroll sideways instead.
 */
export function Table({ head, rows, code = false }: { head: string[]; rows: ReactNode[][]; code?: boolean }) {
  const many = head.length > 4;
  const stack = many ? '' : 'max-sm:block max-sm:border-0 max-sm:py-0.5 max-sm:pr-0';
  return (
    <div className="my-6 overflow-x-auto" tabIndex={many ? 0 : undefined} role="region" aria-label={head.join(', ')}>
      <table className={`w-full text-left text-[0.95rem] leading-6 ${many ? 'min-w-[44rem]' : 'max-sm:block'}`}>
        <thead className={many ? '' : 'max-sm:sr-only'}>
          <tr>
            {head.map((h) => (
              <th key={h} className="border-b-2 border-ink py-2.5 pr-5 align-bottom font-semibold text-ink">
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className={many ? '' : 'max-sm:block'}>
          {rows.map((r, i) => (
            <tr key={i} className={many ? '' : 'max-sm:block max-sm:border-b max-sm:border-line max-sm:py-3'}>
              {r.map((c, j) =>
                j === 0 ? (
                  <th key={j} className={`border-b border-line py-2.5 pr-5 align-top text-ink ${stack} ${code ? 'font-mono text-[0.85rem] font-medium break-words' : 'font-semibold'}`}>
                    {c}
                  </th>
                ) : c === '' ? (
                  <td key={j} className="border-b border-line max-sm:hidden" />
                ) : (
                  <td key={j} className={`border-b border-line py-2.5 pr-5 align-top ${stack} ${many && j > 2 ? 'whitespace-nowrap' : ''}`}>
                    {!many && head.length > 2 && <span className="text-muted sm:hidden">{head[j]}: </span>}
                    {c}
                  </td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

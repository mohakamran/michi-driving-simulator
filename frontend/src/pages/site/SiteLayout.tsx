import { useEffect, useState, type ReactNode } from 'react';
import { SiteHeader } from '../../components/SiteNav';
import { Credit } from '../../components/Credit';
import { useT } from '../../i18n';

/** Sticky header shared by every site page. */
export function SiteTopBar() {
  return (
    <div className="site-header sticky top-0 z-30">
      <SiteHeader />
    </div>
  );
}

/** Title and introduction at the top of a page. */
export function PageTitle({ title, intro }: { title: string; intro?: ReactNode }) {
  return (
    <>
      <h1 className="text-3xl font-bold tracking-tight text-slate-900 sm:text-5xl">{title}</h1>
      {intro && <div className="mt-4 max-w-2xl text-lg leading-8 text-slate-600">{intro}</div>}
    </>
  );
}

const FOOTER = 'mt-14 border-slate-200 text-slate-500 dark:border-white/10 dark:text-slate-400';

/** Reading layout for the download, install, developers, about, contact and controls pages. */
export function SiteLayout({ title, intro, children, wide = false }: { title: string; intro?: ReactNode; children: ReactNode; wide?: boolean }) {
  return (
    <div className="site site-bg min-h-screen">
      <SiteTopBar />
      <main className={`mx-auto px-6 py-12 ${wide ? 'max-w-5xl' : 'max-w-3xl'}`}>
        <PageTitle title={title} intro={intro} />
        {children}
        <Credit variant="footer" className={FOOTER} />
      </main>
    </div>
  );
}

export type Contents = [heading: string, items: [id: string, label: string][]][];

/** Long pages (guide, features): the contents stay beside the text, and show where you are. On a phone they fold away. */
export function ContentsLayout({ title, intro, contents, children }: { title: string; intro?: ReactNode; contents: Contents; children: ReactNode }) {
  const t = useT();
  const [here, setHere] = useState('');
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
  const list = (
    <div className="space-y-5 text-sm">
      {contents.map(([heading, items]) => (
        <div key={heading}>
          <div className="font-semibold text-slate-900">{heading}</div>
          <ul className="mt-1.5 border-l border-slate-200">
            {items.map(([id, label]) => (
              <li key={id}>
                <a
                  href={`#${id}`}
                  aria-current={here === id ? 'location' : undefined}
                  className={`-ml-px block border-l-2 py-0.5 pl-3 leading-5 ${here === id ? 'border-sign font-semibold text-sign' : 'border-transparent text-slate-600 hover:text-slate-900'}`}
                >
                  {label}
                </a>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
  return (
    <div className="site site-bg min-h-screen">
      <SiteTopBar />
      <div className="mx-auto max-w-6xl px-6 py-12">
        <PageTitle title={title} intro={intro} />
        <div className="mt-8 lg:mt-12 lg:grid lg:grid-cols-[15rem_minmax(0,1fr)] lg:gap-14">
          <nav aria-label={t('Contents', '目次')} className="mb-6 lg:mb-0">
            <details className="rounded-lg border border-slate-200 px-4 py-3 lg:hidden">
              <summary className="cursor-pointer font-semibold text-slate-900">{t('Contents', '目次')}</summary>
              <div className="mt-4">{list}</div>
            </details>
            <div className="sticky top-24 hidden max-h-[calc(100vh-7rem)] overflow-y-auto pb-6 lg:block">{list}</div>
          </nav>
          <main className="min-w-0 max-w-3xl">
            {children}
            <Credit variant="footer" className={FOOTER} />
          </main>
        </div>
      </div>
    </div>
  );
}

export function H2({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <h2 id={id} className="mt-14 text-2xl font-bold tracking-tight text-slate-900">
      {children}
    </h2>
  );
}

/** A screenshot with a caption. */
export function Figure({ src, alt, caption }: { src: string; alt: string; caption?: string }) {
  return (
    <figure className="my-6">
      <img src={src} alt={alt} loading="lazy" className="w-full rounded-lg border border-slate-200" />
      {caption && <figcaption className="mt-2 text-sm leading-6 text-slate-500">{caption}</figcaption>}
    </figure>
  );
}

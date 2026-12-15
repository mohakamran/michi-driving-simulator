import type { ReactNode } from 'react';
import { SiteHeader } from '../../components/SiteNav';
import { Credit } from '../../components/Credit';

/** Sticky, translucent header shared by every site page. */
export function SiteTopBar() {
  return (
    <div className="sticky top-0 z-30 border-b border-slate-900/5 bg-white/60 backdrop-blur-md dark:border-white/10 dark:bg-slate-950/50">
      <SiteHeader />
    </div>
  );
}

/** Reading layout for the guide, features, download, install, developers, about and contact pages. */
export function SiteLayout({ title, intro, children, wide = false }: { title: string; intro?: ReactNode; children: ReactNode; wide?: boolean }) {
  return (
    <div className="site site-bg min-h-screen">
      <SiteTopBar />
      <main className={`mx-auto px-6 py-10 ${wide ? 'max-w-5xl' : 'max-w-3xl'}`}>
        <h1 className="bg-gradient-to-r from-sky-600 to-indigo-600 bg-clip-text text-3xl font-bold tracking-tight text-transparent sm:text-4xl dark:from-sky-300 dark:to-indigo-300">{title}</h1>
        {intro && <div className="mt-3 text-base leading-7 text-slate-600">{intro}</div>}
        {children}
        <Credit variant="footer" className="mt-14 border-slate-200 text-slate-500 dark:border-white/10 dark:text-slate-400" />
      </main>
    </div>
  );
}

export function H2({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <h2 id={id} className="mt-12 scroll-mt-6 text-xl font-semibold text-slate-900">
      {children}
    </h2>
  );
}

/** A screenshot with a caption. */
export function Figure({ src, alt, caption }: { src: string; alt: string; caption?: string }) {
  return (
    <figure className="my-4">
      <img src={src} alt={alt} loading="lazy" className="w-full rounded-lg border border-slate-200 shadow-sm" />
      {caption && <figcaption className="mt-2 text-xs leading-5 text-slate-500">{caption}</figcaption>}
    </figure>
  );
}

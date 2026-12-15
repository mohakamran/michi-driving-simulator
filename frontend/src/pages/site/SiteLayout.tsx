import type { ReactNode } from 'react';
import { SiteHeader } from '../../components/SiteNav';
import { Credit } from '../../components/Credit';

/** Light reading layout for the guide, features, install, about and contact pages. */
export function SiteLayout({ title, intro, children, wide = false }: { title: string; intro?: ReactNode; children: ReactNode; wide?: boolean }) {
  return (
    <div className="min-h-screen bg-white text-slate-900">
      <div className="border-b border-slate-200 bg-slate-50">
        <SiteHeader dark={false} />
      </div>
      <main className={`mx-auto px-6 py-10 ${wide ? 'max-w-5xl' : 'max-w-3xl'}`}>
        <h1 className="text-3xl font-semibold">{title}</h1>
        {intro && <div className="mt-3 text-base leading-7 text-slate-600">{intro}</div>}
        {children}
        <Credit variant="footer" className="mt-14 border-slate-200 text-slate-500" />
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

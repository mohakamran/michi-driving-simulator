/*
 * Runs after `vite build` (npm run build): writes every page as a finished file in both languages, so that search engines,
 * link previews and AI assistants read the text without running any JavaScript. Also sitemap.xml, robots.txt, llms.txt.
 */
import fs from 'node:fs';
import path from 'node:path';
import { StrictMode } from 'react';
import { prerenderToNodeStream } from 'react-dom/static';
import { StaticRouter } from 'react-router-dom';
import { App } from './app/App';
import { AUTHOR, AUTHOR_JA, GITHUB_URL, LINKEDIN_URL, REPO_URL, WEBSITE_URL } from './components/Credit';
import { MAPS, VEHICLES } from './data';
import { writeIn, type Lang } from './i18n';
import { NOT_FOUND, PAGES, QUESTIONS, SITE, pathIn, type PageMeta } from './seo/meta';

const OUT = path.resolve('dist');
const LANGS: Lang[] = ['en', 'ja'];
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const today = new Date().toISOString().slice(0, 10);

async function body(page: string, lang: Lang): Promise<string> {
  writeIn(lang);
  const { prelude } = await prerenderToNodeStream(
    <StrictMode>
      <StaticRouter basename={lang === 'ja' ? '/ja' : '/'} location={pathIn(lang, page)}>
        <App />
      </StaticRouter>
    </StrictMode>,
    { progressiveChunkSize: 1e9, onError: (e: unknown) => { throw e; } },
  );
  let html = '';
  for await (const c of prelude) html += c;
  return html;
}

/** The game, as schema.org describes it. */
const game = (lang: Lang) => ({
  '@type': ['VideoGame', 'SoftwareApplication'],
  '@id': `${SITE}/#game`,
  name: 'MICHI 道',
  alternateName: ['MICHI', 'MICHI Japanese driving simulator', 'MICHI 運転シミュレーター'],
  url: SITE + pathIn(lang, '/'),
  description: PAGES['/'].description[lang],
  image: `${SITE}/img/share.jpg`,
  screenshot: ['city', 'town', 'country', 'school', 'cockpit', 'train'].map((n) => `${SITE}/img/world/${n}.jpg`),
  applicationCategory: 'GameApplication',
  genre: lang === 'ja' ? ['運転シミュレーター', 'ドライブゲーム', '教育'] : ['Driving simulator', 'Racing and driving', 'Educational'],
  gamePlatform: ['Windows', 'macOS'],
  operatingSystem: 'Windows 10 (1809) or later, 64-bit; macOS 11 or later, Intel or Apple chip',
  inLanguage: ['ja', 'en'],
  isAccessibleForFree: true,
  playMode: 'SinglePlayer',
  offers: { '@type': 'Offer', price: '0', priceCurrency: 'JPY', availability: 'https://schema.org/InStock' },
  downloadUrl: SITE + pathIn(lang, '/downloads'),
  license: 'https://opensource.org/license/mit',
  sameAs: REPO_URL,
  author: { '@id': `${SITE}/#author` },
});
const author = (lang: Lang) => ({ '@type': 'Person', '@id': `${SITE}/#author`, name: lang === 'ja' ? AUTHOR_JA : AUTHOR, url: SITE + pathIn(lang, '/about'), sameAs: [WEBSITE_URL, GITHUB_URL, LINKEDIN_URL] });

function facts(page: string, lang: Lang, m: PageMeta): object[] {
  const url = SITE + pathIn(lang, page);
  const site = { '@type': 'WebSite', '@id': `${SITE}/#site`, url: SITE, name: 'MICHI 道', alternateName: 'MICHI', inLanguage: ['en', 'ja'] };
  if (page === '/')
    return [
      site,
      game(lang),
      author(lang),
      { '@type': 'FAQPage', '@id': `${url}#questions`, inLanguage: lang, mainEntity: QUESTIONS.map(({ q, a }) => ({ '@type': 'Question', name: q[lang], acceptedAnswer: { '@type': 'Answer', text: a[lang] } })) },
      {
        '@type': 'VideoObject', name: lang === 'ja' ? 'MICHI 予告編：日本を走る3Dドライブゲーム' : 'MICHI trailer: a 3-D driving game set in Japan', description: m.description[lang],
        thumbnailUrl: `${SITE}/img/trailer.jpg`, contentUrl: `${SITE}/video/michi-release.mp4`, uploadDate: '2026-12-25T10:33:31+09:00',
      },
    ];
  return [
    { '@type': 'WebPage', '@id': url, url, name: m.title[lang], description: m.description[lang], inLanguage: lang, isPartOf: { '@id': `${SITE}/#site` }, about: { '@id': `${SITE}/#game` } },
    site,
    ...(page === '/downloads' || page === '/features' ? [game(lang), author(lang)] : page === '/about' ? [author(lang)] : []),
    {
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'MICHI', item: SITE + pathIn(lang, '/') },
        { '@type': 'ListItem', position: 2, name: m.name[lang], item: url },
      ],
    },
  ];
}

const alternates = (page: string) =>
  [...LANGS.map((l) => [l, pathIn(l, page)]), ['x-default', page]].map(([l, p]) => [l, SITE + p]);

function head(page: string, lang: Lang, m: PageMeta, html: string): string {
  const url = SITE + pathIn(lang, page);
  const [title, about] = [esc(m.title[lang]), esc(m.description[lang])];
  const first = html.match(/<img src="([^"]+)\.jpg"[^>]*fetchPriority="high"/i)?.[1];
  return [
    `<title>${title}</title>`,
    `<meta name="description" content="${about}" />`,
    `<link rel="canonical" href="${url}" />`,
    ...alternates(page).map(([l, u]) => `<link rel="alternate" hreflang="${l}" href="${u}" />`),
    '<meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1" />',
    `<meta property="og:type" content="website" />`,
    `<meta property="og:site_name" content="MICHI 道" />`,
    `<meta property="og:title" content="${title}" />`,
    `<meta property="og:description" content="${about}" />`,
    `<meta property="og:url" content="${url}" />`,
    `<meta property="og:image" content="${SITE}/img/share.jpg" />`,
    '<meta property="og:image:width" content="1200" /><meta property="og:image:height" content="630" />',
    `<meta property="og:locale" content="${lang === 'ja' ? 'ja_JP' : 'en_US'}" /><meta property="og:locale:alternate" content="${lang === 'ja' ? 'en_US' : 'ja_JP'}" />`,
    '<meta name="twitter:card" content="summary_large_image" />',
    ...(first ? [`<link rel="preload" as="image" href="${first}.jpg" imagesrcset="${first}-s.jpg 960w, ${first}.jpg 1920w" imagesizes="(max-width: 700px) 60vw, 100vw" fetchpriority="high" />`] : []),
    `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': facts(page, lang, m) }).replace(/</g, '\\u003c')}</script>`,
  ].join('\n    ');
}

/** The words of a page, for llms-full.txt. */
const words = (html: string) =>
  (html.match(/<main[\s\S]*<\/main>/)?.[0] ?? html)
    .replace(/<(svg|script|style|button|nav)[\s\S]*?<\/\1>/g, '')
    .replace(/<h([1-4])[^>]*>/g, (_, n: string) => `\n\n${'#'.repeat(+n + 1)} `)
    .replace(/<li[^>]*>/g, '\n- ')
    .replace(/<\/t[hd]>/g, ' | ')
    .replace(/<(?:p|tr|dt|dd|figcaption|summary|div|section)[ >][^>]*>?/g, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
    .replace(/[ \t]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n').trim();

const shell = fs.readFileSync(path.join(OUT, 'index.html'), 'utf8');
const fill = (lang: Lang, h: string, b: string) => shell.replace('<html lang="en"', `<html lang="${lang}"`).replace('<!--head-->', () => h).replace('<!--page-->', () => b);
const write = (file: string, text: string) => {
  const to = path.join(OUT, file);
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.writeFileSync(to, text);
};

let full = '';
for (const lang of LANGS)
  for (const [page, m] of Object.entries(PAGES)) {
    const html = await body(page, lang);
    if (!/<h1/.test(html) || /<template/.test(html)) throw new Error(`${lang} ${page} is not complete`);
    write(page === '/' ? (lang === 'ja' ? 'ja.html' : 'index.html') : `${lang === 'ja' ? 'ja' : ''}${page}.html`, fill(lang, head(page, lang, m, html), html));
    if (!['/about', '/contact'].includes(page)) full += `\n\n# ${m.title[lang]}\n${SITE}${pathIn(lang, page)}\n\n${words(html)}\n`;
  }
write('404.html', fill('en', `<title>${NOT_FOUND.title.en}</title>\n    <meta name="robots" content="noindex" />`, '<p data-missing>Page not found · ページが見つかりません · <a href="/">MICHI</a></p>'));

write(
  'sitemap.xml',
  `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${Object.keys(PAGES)
  .flatMap((p) => LANGS.map((l) => `  <url><loc>${SITE}${pathIn(l, p)}</loc><lastmod>${today}</lastmod>${alternates(p).map(([h, u]) => `<xhtml:link rel="alternate" hreflang="${h}" href="${u}"/>`).join('')}</url>`))
  .join('\n')}
</urlset>
`,
);
write('robots.txt', `# Search engines and AI assistants are welcome.\nUser-agent: *\nAllow: /\n\nSitemap: ${SITE}/sitemap.xml\n`);
write(
  'llms.txt',
  `# MICHI 道

> ${PAGES['/'].description.en}
> ${PAGES['/'].description.ja}

- Type: free 3-D driving simulator game (無料の運転シミュレーターゲーム), single player, open source (MIT): ${REPO_URL}
- Runs on: Windows 10 (1809 or later) and 11, 64-bit; macOS 11 or later, Intel or Apple chip. Not on phones or tablets.
- Languages: Japanese and English
- Maps: ${MAPS.map((m) => `${m.name} (${m.nameJa})`).join('; ')}
- Vehicles: ${VEHICLES.length} cars, motorbikes and bicycles
- A game for education: it is not official driver training and not legal advice.

## Pages in English
${Object.entries(PAGES).map(([p, m]) => `- [${m.name.en}](${SITE}${pathIn('en', p)}): ${m.description.en}`).join('\n')}

## 日本語のページ
${Object.entries(PAGES).map(([p, m]) => `- [${m.name.ja}](${SITE}${pathIn('ja', p)}): ${m.description.ja}`).join('\n')}

## Questions
${QUESTIONS.map(({ q, a }) => `### ${q.en}\n${a.en}\n\n### ${q.ja}\n${a.ja}`).join('\n\n')}

Everything on the site as plain text: ${SITE}/llms-full.txt
`,
);
write('llms-full.txt', `${full.trim()}\n`);
console.log(`${Object.keys(PAGES).length * LANGS.length} pages written`);

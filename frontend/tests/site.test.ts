import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from 'vitest';
import game from '../src/data/game.json';
import { PAGES, QUESTIONS } from '../src/seo/meta';

const root = path.resolve('.');
const files = fs.readdirSync(path.join(root, 'src'), { recursive: true, encoding: 'utf8' }).filter((f) => /\.tsx?$/.test(f));
const text = Object.fromEntries(files.map((f) => [f, fs.readFileSync(path.join(root, 'src', f), 'utf8')]));
const all = Object.values(text).join('\n');

test('every picture and film exists', () => {
  const used = [...all.matchAll(/['"`(](\/(?:img|video)\/[\w./-]+\.\w+)/g)].map((m) => m[1]);
  expect(used.length).toBeGreaterThan(15);
  expect(used.filter((f) => !fs.existsSync(path.join(root, 'public', f)))).toEqual([]);
  for (const v of game.vehicles) for (const d of ['showroom/', 'showroom/s/']) expect(fs.existsSync(path.join(root, `public/img/${d}${v.id}.jpg`)), v.id).toBe(true);
});

test('every link leads to a page and a place on it', () => {
  const pages: Record<string, string> = { '/': 'LandingPage', '/docs': 'DocsPage', '/features': '', '/tutorials': '', '/controls': '', '/reference': '', '/install': '', '/downloads': 'DownloadsPage', '/developers': 'DevelopersPage', '/about': 'AboutPage', '/contact': 'ContactPage' };
  const links = [...all.matchAll(/(?:to="|to=\{?'|\[')(\/[a-z]*(?:#[\w-]+)?)["']/g)].map((m) => m[1]).concat([...text['app/App.tsx'].matchAll(/: '(\/[a-z#]+)'/g)].map((m) => m[1]));
  expect(links.length).toBeGreaterThan(20);
  for (const l of links) {
    const [page, id] = l.split('#');
    expect(pages, l).toHaveProperty([page]);
    if (id) expect(all.includes(`id="${id}"`) || all.includes(`['${id}', t(`), l).toBe(true);
  }
});

test('the browser game is gone', () => {
  expect(all).not.toMatch(/to="\/drive"|michi-offline|Play in the browser|ブラウザで遊/);
});

test('the tables are complete', () => {
  expect(game.vehicles.length).toBe(20);
  expect(game.maps.map((m) => m.crossings > 0)).toEqual([true, true, true, true, true]);
  for (const r of game.rules) expect(r.fines.length, r.code).toBe(4);
});

test('search engines get a title and a description of the right length for every page, in both languages', () => {
  const routes = [...text['app/App.tsx'].matchAll(/path="(\/[a-z]*)" element=\{page/g)].map((m) => m[1]);
  expect(Object.keys(PAGES).sort()).toEqual(routes.sort());
  // Japanese letters are twice as wide as Latin ones.
  const wide = (s: string) => [...s].reduce((n, c) => n + (c.charCodeAt(0) > 0x2e80 ? 2 : 1), 0);
  for (const key of ['title', 'description'] as const)
    for (const lang of ['en', 'ja'] as const) {
      const all = Object.values(PAGES).map((p) => p[key][lang]);
      expect(new Set(all).size).toBe(all.length);
      for (const s of all) expect(wide(s), s).toBeLessThanOrEqual(key === 'title' ? 66 : 175);
    }
  for (const { q, a } of QUESTIONS) for (const s of [q.en, q.ja, a.en, a.ja]) expect(s.length).toBeGreaterThan(5);
});

test('large pictures have a small copy for phones', () => {
  for (const d of ['hero', 'maps', 'world', 'showroom', 'film']) for (const f of fs.readdirSync(path.join(root, 'public/img', d)).filter((x) => x.endsWith('.jpg') && !x.endsWith('-s.jpg'))) expect(fs.existsSync(path.join(root, 'public/img', d, f.replace('.jpg', '-s.jpg'))), f).toBe(true);
});

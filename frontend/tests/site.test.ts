import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from 'vitest';
import game from '../src/data/game.json';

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
  expect(game.maps.map((m) => m.crossings > 0)).toEqual([true, true, true, true]);
  for (const r of game.rules) expect(r.fines.length, r.code).toBe(4);
});

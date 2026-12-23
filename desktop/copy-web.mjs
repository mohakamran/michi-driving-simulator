// Copies the web build (frontend/dist) into a desktop app, without the files only the website needs.
//   node desktop/copy-web.mjs <target folder>
import { cpSync, existsSync, rmSync, writeFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { join, sep } from 'node:path';

const target = process.argv[2];
const dist = new URL('../frontend/dist', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
if (!target || !existsSync(join(dist, 'index.html'))) throw new Error('usage: copy-web.mjs <target>, after building frontend/dist');
rmSync(target, { recursive: true, force: true });
cpSync(dist, target, { recursive: true, filter: (f) => !/[\\/]dist[\\/](video|downloads)([\\/]|$)/.test(f.split(sep).join('/')) });
const commit = process.env.GITHUB_SHA ?? execSync('git rev-parse HEAD').toString().trim();
writeFileSync(join(target, 'app-version.json'), JSON.stringify({ commit: commit.slice(0, 7), built: new Date().toISOString() }));

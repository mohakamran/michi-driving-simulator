/**
 * Turns the workshop's maps, vehicles and people into plain files for the C++ game.
 *   cd michi-cpp/workshop && npm install && npm run dev      (in another terminal)
 *   CHROME=/path/to/chrome node michi-cpp/tools/export.mjs [world] [map] [vehicles] [ai] [people] [police] [train]
 * MAP=jp-school-01 (default), jp-urban-01, jp-country-01, jp-city-01 or jp-oldtown-01 chooses the map for `world` and `map`.
 * ONLY=scooter,cruiser-1300 limits `vehicles` to these.
 * The page builds everything with the workshop's code; this script only stores what it sends.
 */
import { spawn, spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';

const OUT = path.resolve(import.meta.dirname, '../assets/data');
const TEX = path.join(OUT, 'tex');
fs.mkdirSync(TEX, { recursive: true });
const BASE = process.env.BASE ?? 'http://localhost:5174';
const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const what = process.argv.slice(2).length ? process.argv.slice(2) : ['world', 'map', 'vehicles', 'ai', 'people', 'police', 'train'];
const z = (ms) => new Promise((r) => setTimeout(r, ms));

// Files come back over a tiny local server: textures are named after their contents, so none is stored twice.
const server = http.createServer((q, r) => {
  r.setHeader('Access-Control-Allow-Origin', '*');
  r.setHeader('Access-Control-Allow-Headers', '*');
  if (q.method === 'OPTIONS') return r.end();
  const parts = [];
  q.on('data', (d) => parts.push(d));
  q.on('end', () => {
    const body = Buffer.concat(parts);
    const name = decodeURIComponent(q.url.slice(1));
    if (name.startsWith('tex.')) {
      const f = `${crypto.createHash('sha1').update(body).digest('hex').slice(0, 16)}.${name.slice(4)}`;
      fs.writeFileSync(path.join(TEX, f), body);
      return r.end(f);
    }
    fs.writeFileSync(path.join(OUT, path.basename(name)), body);
    console.log(name, `${(body.length / 1e6).toFixed(2)} MB`);
    r.end('ok');
  });
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const sink = `http://127.0.0.1:${server.address().port}`;

const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'michi-export-'));
const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--use-angle=metal', '--enable-gpu', '--mute-audio', '--no-first-run', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
const wsUrl = await new Promise((ok, no) => {
  let s = '';
  chrome.stderr.on('data', (d) => {
    s += d;
    const m = s.match(/DevTools listening on (ws:\S+)/);
    if (m) ok(m[1]);
  });
  chrome.on('exit', () => no(new Error(s)));
});
const [tab] = (await (await fetch(`http://127.0.0.1:${new URL(wsUrl).port}/json`)).json()).filter((t) => t.type === 'page');
const ws = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0;
const waiting = new Map();
ws.onmessage = (m) => {
  const d = JSON.parse(m.data);
  if (d.method === 'Runtime.consoleAPICalled') console.log('page:', ...d.params.args.map((a) => a.value ?? a.description));
  waiting.get(d.id)?.(d);
  waiting.delete(d.id);
};
const send = (method, params = {}) => new Promise((r) => { waiting.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
const js = async (code) => {
  const r = await send('Runtime.evaluate', { expression: `(async()=>{${code}})()`, awaitPromise: true, returnByValue: true });
  if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description ?? 'page error');
  return r.result?.result?.value;
};
let failed = false;
try {
  await send('Runtime.enable');
  await send('Page.navigate', { url: `${BASE}/` });
  await z(3000);
  const page = fs.readFileSync(path.join(import.meta.dirname, 'export-page.js'), 'utf8');
  for (const w of what) await js(`const SINK=${JSON.stringify(sink)};const WHAT=${JSON.stringify(w)};const MAP=${JSON.stringify(process.env.MAP ?? 'jp-school-01')};const ONLY=${JSON.stringify(process.env.ONLY ?? '')};${page}`);
} catch (e) {
  failed = true;
  console.error(e);
} finally {
  ws.close();
  chrome.kill();
  server.close();
  await z(400);
  fs.rmSync(profile, { recursive: true, force: true });
}
if (!failed && !process.env.NOFIX) failed = spawnSync('python3', [path.join(path.dirname(new URL(import.meta.url).pathname), 'fix-packs.py')], { stdio: 'inherit' }).status !== 0; // wheels and flat surfaces
if (!failed && !process.env.NOFIX && what.includes('world')) { // hills and slopes
  const place = { 'jp-school-01': 'school', 'jp-urban-01': '_town', 'jp-country-01': '_country', 'jp-city-01': '_city', 'jp-oldtown-01': '_old' }[process.env.MAP ?? 'jp-school-01'];
  failed = spawnSync('node', [path.join(import.meta.dirname, 'shape-land.mjs'), place], { stdio: 'inherit' }).status !== 0;
  // Surfaces in the same place flicker: the smaller one steps 2 mm forward.
  const file = `world${place === 'school' ? '' : place}.pk`;
  if (!failed) failed = spawnSync('python3', [path.join(import.meta.dirname, 'flicker.py'), '--fix', file], { stdio: 'inherit' }).status !== 0;
}
if (!failed && !process.env.NOFIX && (what.includes('vehicles') || what.includes('ai'))) {
  const data = path.join(import.meta.dirname, '../assets/data');
  const files = fs.readdirSync(data).filter((f) => /^(ai|veh_.*)\.pk$/.test(f));
  failed = spawnSync('python3', [path.join(import.meta.dirname, 'flicker.py'), '--fix', ...files], { stdio: 'inherit' }).status !== 0;
}
process.exit(failed ? 1 : 0);

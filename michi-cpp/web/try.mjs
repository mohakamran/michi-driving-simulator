// Plays the browser version and measures it: CHROME=<browser> node web/try.mjs <folder with the page> <folder for pictures> [steps]
// Steps, separated by commas: a key name (Enter), +KeyW holds it, -KeyW lets it go, 3 waits 3 s, name.jpg takes a picture, ? tells the speed, click:x:y
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import os from 'node:os';
const [dir, out, steps = 'menu.jpg,?'] = process.argv.slice(2), soft = process.env.SOFT;
const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.wasm': 'application/wasm', '.json': 'application/json' };
const web = http.createServer((q, r) => {
  const f = path.join(dir, path.normalize(q.url.split('?')[0]).replace(/\/$/, '/index.html'));
  if (!f.startsWith(path.resolve(dir)) || !fs.existsSync(f)) return r.writeHead(404).end();
  r.writeHead(200, { 'content-type': TYPE[path.extname(f)] || 'application/octet-stream' }), fs.createReadStream(f).pipe(r);
}).listen(0, '127.0.0.1');
await new Promise((r) => web.once('listening', r));
const home = fs.mkdtempSync(path.join(os.tmpdir(), 'michi-web-')), wait = (ms) => new Promise((r) => setTimeout(r, ms));
const c = spawn(process.env.CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${home}`, '--window-size=1440,900', '--mute-audio', '--autoplay-policy=no-user-gesture-required', '--no-first-run', ...(soft ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] : os.platform() === 'darwin' ? ['--use-angle=metal'] : []), 'about:blank'], { stdio: 'ignore' });
let t, bad = 0;
for (let i = 0; i < 100 && !t; i++) {
  await wait(200);
  try { const port = fs.readFileSync(home + '/DevToolsActivePort', 'utf8').split('\n')[0]; t = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((x) => x.type === 'page'); } catch {}
}
const ws = new WebSocket(t.webSocketDebuggerUrl), P = {};
let id = 0;
await new Promise((r) => (ws.onopen = r));
const t0 = Date.now(), log = (...a) => console.log(((Date.now() - t0) / 1000).toFixed(1).padStart(6), ...a);
let said = 0;
ws.onmessage = (e) => {
  const m = JSON.parse(e.data);
  if (m.id) return P[m.id](m.result);
  if (m.method === 'Runtime.consoleAPICalled' && said++ < 60) log('page:', m.params.args.map((a) => a.value ?? a.description).join(' ').slice(0, 400));
  if (m.method === 'Runtime.exceptionThrown') bad++, log('ERROR', (m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text).slice(0, 1500));
};
const q = (method, params = {}) => new Promise((r) => { P[++id] = r; ws.send(JSON.stringify({ id, method, params })); });
const ev = async (x) => (await q('Runtime.evaluate', { expression: x, awaitPromise: true, returnByValue: true })).result?.value;
const key = (type, code) => ev(`dispatchEvent(new KeyboardEvent('${type}', {code: '${code}', key: '${code}', bubbles: true})), 0`);
await q('Runtime.enable');
await q('Page.navigate', { url: `http://127.0.0.1:${web.address().port}/index.html` });
const limit = +(process.env.LIMIT || 60);
for (let i = 0; i < limit * 2; i++) {
  await wait(500);
  if (bad) break;
  if (await ev('!!(window.Module && Module.state && Module.state.ready)')) { log('ready to play'); break; }
}
for (const s of steps.split(',')) {
  if (+s) await wait(s * 1000);
  else if (s === '?') log(JSON.stringify(await ev(`(async () => { let n = 0, w = 0, a = performance.now(), l = a; while (l - a < 4000) { const b = await new Promise(requestAnimationFrame); w = Math.max(w, b - l), l = b, n++; } return { ...Module.state, seen: +(n / 4).toFixed(1), longest: Math.round(w), canvas: Module.canvas.width + 'x' + Module.canvas.height, jsMB: Math.round(performance.memory.usedJSHeapSize / 1e6) }; })()`)));
  else if (s === 'draws') log('drawn each frame:', JSON.stringify(await ev(`(async () => { const P = WebGL2RenderingContext.prototype, o = P.drawElementsInstanced, f = P.bindFramebuffer, by = {}; let n = 0, t = 0, k = 0, frames = 0, vp = ''; const v = P.viewport; P.viewport = function (x, y, w, h) { vp = w + 'x' + h; return v.apply(this, arguments); }; P.drawElementsInstanced = function (m, c, ty, of, i) { n++, k += i, t += c * i / 3, by[vp] = (by[vp] || 0) + 1; return o.apply(this, arguments); }; while (frames < 60) await new Promise(requestAnimationFrame), frames++; P.drawElementsInstanced = o, P.viewport = v; for (const x in by) by[x] = Math.round(by[x] / 60); return { draws: Math.round(n / 60), copies: Math.round(k / 60), triangles: Math.round(t / 60), by }; })()`)));
  else if (s === 'profile') { // what the processor is busy with, for 3 s
    await q('Profiler.enable'), await q('Profiler.start'), await wait(3000);
    const { profile: p } = await q('Profiler.stop'), own = {};
    p.nodes.forEach((n) => (own[n.id] = [n.callFrame.functionName || '?', 0]));
    p.samples.forEach((x, i) => (own[x][1] += p.timeDeltas[i]));
    const sum = {};
    for (const [n, us] of Object.values(own)) sum[n] = (sum[n] || 0) + us / 30000;
    log('processor, % of the time:', Object.entries(sum).sort((a, b) => b[1] - a[1]).slice(0, 22).map(([n, v]) => `${n} ${v.toFixed(1)}`).join(', '));
  } else if (s.endsWith('.jpg')) fs.writeFileSync(path.join(out, s), Buffer.from((await q('Page.captureScreenshot', { format: 'jpeg', quality: 85 })).data, 'base64'));
  else if (s.startsWith('click:')) {
    const [, x, y] = s.split(':').map(Number);
    await q('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y }), await wait(150);
    await q('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 }), await wait(80);
    await q('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
  } else if (s[0] === '+') await key('keydown', s.slice(1));
  else if (s[0] === '-') await key('keyup', s.slice(1));
  else await key('keydown', s), await wait(80), await key('keyup', s);
  await wait(60);
}
ws.close(), c.kill(), web.close();
await wait(500);
fs.rmSync(home, { recursive: true, force: true });
process.exit(bad ? 1 : 0);

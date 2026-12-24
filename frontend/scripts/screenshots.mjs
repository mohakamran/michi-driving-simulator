/**
 * Takes the website's pictures from the running game, so they always show the current version.
 *   npm run dev                       (in another terminal)
 *   node scripts/screenshots.mjs [name …]      no name = all of them; `vehicles` = the vehicle gallery
 * Needs a Chromium: set CHROME to its path. No packages: it talks to the browser directly.
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const ROOT = path.resolve(import.meta.dirname, '../public/img');
/** `readme/…` pictures are only for the README: kept out of the website and the downloads. */
const README = path.resolve(import.meta.dirname, '../../docs/screenshots');
const fileOf = (name) => (name.startsWith('readme/') ? path.join(README, `${name.slice(7)}.jpg`) : path.join(ROOT, `${name}.jpg`));
const BASE = process.env.BASE ?? 'http://localhost:5173';
const CHROME = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const PI = Math.PI;
const TOWN = 'jp-urban-01';
const SCHOOL = 'jp-school-01';

/** The home page's picture: one spot in the city, in five kinds of light and weather. */
const hero = (timeOfDay, weather, lamps) => ({
  setup: { mapId: 'jp-city-01', vehicleId: 'sports-fr', color: '#9b1c22', environment: { timeOfDay, weather } },
  at: [-90, -4.875, PI / 2],
  run: lamps ? 'e.toggleHeadlights()' : '',
  view: '[[-96.5, 1.15, 0.2], [-83, 6.4, -28], 58]',
});

/** setup: drive settings · cam: camera name · at: [x, z, yaw] · speed: m/s kept up · run: code in the page · wait: s */
const SHOTS = {
  'hero/day': hero('day', 'clear'),
  'hero/dusk': hero('dusk', 'clear', true),
  'hero/night': hero('night', 'clear', true),
  'hero/rain': hero('afternoon', 'rain', true),
  'hero/snow': hero('day', 'snow'),
  // `clean`: only the 3-D picture, without the game's panels.
  'hero/seat': { setup: { mapId: 'jp-city-01', environment: { timeOfDay: 'afternoon', weather: 'clear' } }, cam: 'driver', at: [-110, -4.875, PI / 2], speed: 9, clean: true },
  'hero/lesson': { setup: { mapId: SCHOOL }, cam: 'chase', speed: 6, wait: 3, clean: true },
  'maps/town': { setup: { vehicleId: 'taxi' }, at: [-62, -4.875, PI / 2], view: '[[-71, 2.2, -2.9], [-42, 2.6, -6.9], 52]' },
  'maps/countryside': { setup: { mapId: 'jp-country-01', vehicleId: 'kei-wagon' }, at: [141.3, 116.7, 0], view: '[[139.3, 2, 107.2], [143.3, 2.2, 136.7], 52]' },
  'maps/mega-city': { setup: { mapId: 'jp-city-01', vehicleId: 'hybrid' }, at: [-90, -4.875, PI / 2], view: '[[-97.5, 1.4, 0.5], [-68, 7, -20], 58]' },
  'maps/school': { setup: { mapId: SCHOOL }, view: '[[150, 24, 44], [84, 0, -34], 50]' },
  // From the air, for the map table in the README.
  'readme/air-school': { setup: { mapId: SCHOOL }, view: '[[-190, 170, 330], [5, 0, 10], 50]' },
  'readme/air-town': { view: '[[-190, 170, 330], [5, 0, 10], 50]' },
  'readme/air-mega-city': { setup: { mapId: 'jp-city-01' }, view: '[[-140, 260, 520], [110, 0, 40], 50]' },
  'readme/air-countryside': { setup: { mapId: 'jp-country-01' }, view: '[[-210, 210, 380], [60, 0, -60], 52]' },
  // `plan`: the whole of the game's own map (M).
  'readme/plan-school': { setup: { mapId: SCHOOL }, plan: true },
  'readme/plan-town': { plan: true },
  'readme/plan-mega-city': { setup: { mapId: 'jp-city-01' }, plan: true },
  'readme/plan-countryside': { setup: { mapId: 'jp-country-01' }, plan: true },
  'town-cockpit': { cam: 'driver', at: [-62, -4.875, PI / 2], speed: 9 },
  'readme/school-cockpit': { setup: { mapId: SCHOOL }, cam: 'driver', speed: 6, wait: 3 },
  'school-course': { setup: { mapId: SCHOOL }, cam: 'chase', speed: 6, wait: 3 },
  'guide/1-place': { menu: 0 },
  'guide/2-mode': { menu: 1, setup: { mapId: SCHOOL } },
  'guide/3-car': { menu: 2 },
  'guide/4-conditions': { menu: 3 },
  'guide/5-startup': { setup: { mapId: SCHOOL, mode: 'lesson:getting-started' }, cam: 'driver' },
  'guide/6-lesson': { setup: { mapId: SCHOOL, mode: 'lesson:speed' }, cam: 'chase', run: 'e.autoStart?.()', speed: 5, wait: 3 },
  'guide/7-mission': { setup: { mode: 'mission:lunch-errand' }, cam: 'driver', at: [-62, -4.875, PI / 2], speed: 9 },
  'guide/8-mission-done': { setup: { mode: 'mission:first-day' }, run: "e.mission && Object.assign(e.vehicle.pos, e.destination.position)", wait: 5 },
  'guide/9-results': { at: [-96, -4.875, PI / 2], speed: 10, wait: 12, after: "key('Escape'); await z(700); [...document.querySelectorAll('button')].find((b) => /End drive/.test(b.textContent)).click(); await z(2500);" },
  'features/vehicle-picker': { menu: 2 },
  'features/motorbikes': { menu: 2, setup: { vehicleId: 'motorcycle' } },
  'features/ebike-picker': { menu: 2, setup: { vehicleId: 'ebike' } },
  'features/test-menu': { menu: 1 },
  'features/test-drive': { setup: { mode: 'test:2' }, cam: 'driver', at: [-62, -4.875, PI / 2], speed: 9 },
  'features/bicycle-ride': { setup: { vehicleId: 'bicycle' }, cam: 'chase', at: [-60, -6.1, PI / 2], speed: 4 },
  'features/bicycle-rider-view': { setup: { vehicleId: 'bicycle' }, cam: 'driver', at: [-60, -6.1, PI / 2], speed: 4 },
  'features/ebike-ride': { setup: { vehicleId: 'ebike' }, cam: 'chase', at: [-60, -6.1, PI / 2], speed: 5 },
  'features/ebike-battery-empty': { setup: { vehicleId: 'ebike' }, run: 'e.battery.wh = 0.01', speed: 3, wait: 3 },
  'features/test-result': { setup: { mode: 'test:2' }, at: [-62, -4.875, PI / 2], speed: 9, wait: 20, after: "e.endSkillTest('time'); await z(2500);" },
  // `view`: [from, to, field of view], or code that returns one.
  'features/hospital-parking': { view: '[[-6, 24, 92], [-52, 2, 132], 50]' },
  'features/river-bridge': { view: '[[-131, 10, 36], [-132, 0, -6], 55]' },
  // Road situations differ in every drive: go to where this drive has the roadworks.
  'features/roadworks': { setup: { mapId: 'jp-city-01', situations: 'many', traffic: 'low' }, cam: 'chase', speed: 1.5, clean: true, run: "const s = e.situations.sites.find((q) => q.kind === 'roadworks'); if (!s) throw new Error('no roadworks this time: run it again'); Object.assign(e.vehicle.pos, e.situations.at(s.lane, s.s0 - 16, s.inner - 1.1)); e.vehicle.yaw = s.yaw;" },
  'features/school-campus': { setup: { mapId: SCHOOL }, view: '[[120, 62, 130], [0, 0, 5], 50]' },
  // `near`: code giving somebody's pose; the car waits a little way off and the picture is taken from in front.
  'features/pedestrians': { setup: { pedestrians: 'high' }, near: '(() => { const all = e.pedestrians.peds.map((a) => a.pose); const n = (a) => all.filter((b) => Math.hypot(a.x - b.x, a.z - b.z) < 8).length; return all.sort((a, b) => n(b) - n(a))[0]; })()', dist: 6 },
  'features/ai-cyclists': { setup: { traffic: 'high' }, near: "e.traffic.agents.filter((q) => q.style === 'bicycle').sort((a, b) => b.v - a.v)[0].pose", dist: 5 },
  'features/heavy-bikes': { setup: { vehicleId: 'sport-1000' }, cam: 'chase', at: [-62, -4.875, PI / 2], speed: 11 },
  'features/motorbike-rider-view': { setup: { vehicleId: 'sport-1000' }, cam: 'driver', at: [-62, -4.875, PI / 2], speed: 11 },
};

const z = (ms) => new Promise((r) => setTimeout(r, ms));
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'michi-shots-'));
const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--use-angle=metal', '--enable-gpu', '--hide-scrollbars', '--mute-audio', '--no-first-run', 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
const wsUrl = await new Promise((ok, no) => {
  let s = '';
  chrome.stderr.on('data', (d) => {
    s += d;
    const m = s.match(/DevTools listening on (ws:\S+)/);
    if (m) ok(m[1]);
  });
  chrome.on('exit', () => no(new Error(s)));
});
const port = new URL(wsUrl).port;
const [tab] = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).filter((t) => t.type === 'page');
const ws = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let id = 0;
const waiting = new Map();
ws.onmessage = (m) => {
  const d = JSON.parse(m.data);
  waiting.get(d.id)?.(d);
  waiting.delete(d.id);
};
const send = (method, params = {}) => new Promise((r) => { waiting.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
const js = async (code) => {
  const r = await send('Runtime.evaluate', { expression: `(async()=>{const z=(ms)=>new Promise(r=>setTimeout(r,ms));const e=window.__michi;const key=(c)=>{for(const t of ['keydown','keyup'])window.dispatchEvent(new KeyboardEvent(t,{code:c,key:c}))};${code}})()`, awaitPromise: true, returnByValue: true });
  if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description ?? 'page error');
  return r.result?.result?.value;
};

try {
  await send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 720, deviceScaleFactor: 1.5, mobile: false });
  await send('Page.navigate', { url: `${BASE}/about` });
  await z(2500);
  const names = process.argv.slice(2).length ? process.argv.slice(2) : ['vehicles', ...Object.keys(SHOTS)];
  for (const name of names) {
    if (name === 'vehicles') {
      const dir = path.join(ROOT, 'vehicles');
      fs.mkdirSync(dir, { recursive: true });
      const shots = await js(`
        const { VEHICLE_MODELS } = await import('/src/simulation/vehicles/catalog.ts');
        const { brochureShot } = await import('/src/features/simulation/carThumbnails.ts');
        const out = [];
        for (const m of VEHICLE_MODELS) {
          const b = await brochureShot(m, m.colors[0].hex, 640, 360);
          out.push([m.id, await new Promise((r) => { const f = new FileReader(); f.onload = () => r(f.result.split(',')[1]); f.readAsDataURL(b); })]);
        }
        return out;`);
      for (const [id, data] of shots) fs.writeFileSync(path.join(dir, `${id}.jpg`), Buffer.from(data, 'base64'));
      console.log(name, shots.length);
      continue;
    }
    const s = SHOTS[name];
    const setup = { mapId: TOWN, mode: 'free', vehicleId: 'compact-rhd', color: '', traffic: 'medium', pedestrians: 'medium', environment: { timeOfDay: 'day', weather: 'clear' }, ...s.setup };
    // Settings are written from another page: the drive itself would put its own back.
    await send('Page.navigate', { url: `${BASE}/about` });
    await z(1500);
    await js(`localStorage.clear(); localStorage['michi.lang']='en'; localStorage['michi.quality']='high'; localStorage['michi.setup']=${JSON.stringify(JSON.stringify(setup))}; ${s.menu === undefined ? "sessionStorage['michi.inDrive']='1'" : "sessionStorage.clear()"};`);
    await send('Page.navigate', { url: `${BASE}/drive?shot=${Date.now()}` });
    await z(s.menu === undefined ? 9000 : 3000);
    if (s.menu !== undefined) {
      for (let i = 0; i < s.menu; i++) await js("[...document.querySelectorAll('button')].find((b)=>/^Next/.test(b.textContent.trim()))?.click(); await z(700);");
      await z(3500);
    } else {
      if (s.run) await js(s.run);
      if (s.cam === 'driver') await js("key('KeyC');"); // the drive starts in the chase view
      if (s.at) await js(`const [x,zz,y]=${JSON.stringify(s.at)};e.vehicle.pos.x=x;e.vehicle.pos.z=zz;e.vehicle.yaw=y;`);
      if (s.speed) await js(`const v=e.vehicle,y=v.yaw;clearInterval(window.__hold);window.__hold=setInterval(()=>{v.vx=${s.speed};v.vy=0;v.yaw=y;v.yawRate=0;},8);`);
      await z((s.wait ?? 2.2) * 1000);
      if (s.after) await js(`clearInterval(window.__hold);${s.after}`);
    }
    if (s.plan) {
      const data = await js(`const { mapBase } = await import('/src/features/simulation/Minimap.tsx'); const b = mapBase(e); const c = document.createElement('canvas'); c.width = 960; c.height = Math.round((960 * b.height) / b.width); const g = c.getContext('2d'); g.fillStyle = '#2f3a2f'; g.fillRect(0, 0, c.width, c.height); g.imageSmoothingQuality = 'high'; g.drawImage(b, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', 0.88).split(',')[1];`);
      fs.writeFileSync(fileOf(name), Buffer.from(data, 'base64'));
      console.log(name);
      continue;
    }
    if (s.near) await js(`const p=${s.near};window.__p=p;Object.assign(e.vehicle.pos,{x:p.x-Math.sin(p.yaw)*22,z:p.z-Math.cos(p.yaw)*22});await z(1500);`);
    const view = s.near ? `(()=>{const p=window.__p,f=[Math.sin(p.yaw),Math.cos(p.yaw)];return [[p.x+f[0]*${s.dist}-f[1]*2,1.75,p.z+f[1]*${s.dist}+f[0]*2],[p.x,1.05,p.z],52]})()` : s.view;
    if (view) {
      await js(`await window.__sheet('shot-${name.replace('/', '-')}', [${view}], 1, 0.8);`);
      fs.mkdirSync(path.dirname(fileOf(name)), { recursive: true });
      const made = path.join(ROOT, `../video/dev-shot-${name.replace('/', '-')}.jpg`);
      fs.renameSync(made, fileOf(name));
      console.log(name);
      continue;
    }
    if (s.clean) await js(`const big=[...document.querySelectorAll('canvas')].sort((a,b)=>b.width*b.height-a.width*a.height)[0];const st=document.createElement('style');st.textContent='body *{visibility:hidden!important}.shot-view{visibility:visible!important}';document.head.append(st);big.classList.add('shot-view');await z(200);`);
    const { result } = await send('Page.captureScreenshot', { format: 'jpeg', quality: 82 });
    const file = fileOf(name);
    fs.writeFileSync(file, Buffer.from(result.data, 'base64'));
    console.log(name, `${Math.round(fs.statSync(file).size / 1024)} kB`);
  }
} finally {
  ws.close();
  chrome.kill();
  await z(500);
  fs.rmSync(profile, { recursive: true, force: true });
}

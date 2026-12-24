// Packs the offline build (dist-offline/, made by `vite build --mode offline`) into
// dist/downloads/michi-offline.zip, which the website's Downloads page links to.
// Runs as part of `npm run build`, so every push to main ships a fresh download.
// Uses only Node's built-in modules (zlib for compression, own CRC-32 and ZIP writer).
import { readFileSync, writeFileSync, readdirSync, statSync, mkdirSync, rmSync, existsSync } from 'node:fs';
import { join, relative } from 'node:path';
import { deflateRawSync } from 'node:zlib';
import { execSync } from 'node:child_process';

const root = new URL('..', import.meta.url).pathname;
const src = join(root, 'dist-offline');
const outDir = join(root, 'dist', 'downloads');
const FOLDER = 'MICHI-Driving-Simulator';

if (!existsSync(join(src, 'index.html'))) {
  console.error('pack-offline: dist-offline/index.html not found (run `vite build --mode offline` first)');
  process.exit(1);
}

// 1) Make the page work from a file: classic (non-module) script, no crossorigin, relative icon.
let html = readFileSync(join(src, 'index.html'), 'utf8');
const scripts = [];
html = html.replace(/<script\b[^>]*\bsrc="([^"]+)"[^>]*><\/script>\s*/g, (_, s) => {
  scripts.push(s);
  return '';
});
html = html.replace(/\s+crossorigin(="[^"]*")?/g, '').replace(/href="\/favicon\.png"/, 'href="./favicon.png"').replace(/href="\/img\/michi-badge\.png"/, 'href="./img/michi-badge.png"');
// Browsers do not load models or recordings from file://, so they travel inside a script (src/utils/assetUrl.ts).
const packed = {};
for (const dir of ['vehicles', 'people', 'props', 'voice'])
  for (const f of readdirSync(join(src, dir), { recursive: true })) {
    if (!/\.(glb|json|mp3)$/.test(f)) continue;
    packed[`${dir}/${f.split('\\').join('/')}`] = readFileSync(join(src, dir, f)).toString('base64');
    rmSync(join(src, dir, f));
  }
writeFileSync(join(src, 'assets', 'files.js'), `window.__MICHI_FILES=${JSON.stringify(packed)};`);
scripts.unshift('./assets/files.js');
html = html.replace('</body>', `${scripts.map((s) => `    <script src="${s}"></script>`).join('\n')}\n  </body>`);
rmSync(join(src, 'index.html'));
writeFileSync(join(src, 'Play MICHI.html'), html);

let commit = process.env.VERCEL_GIT_COMMIT_SHA ?? '';
if (!commit) {
  try {
    commit = execSync('git rev-parse HEAD', { cwd: root }).toString().trim();
  } catch {
    commit = 'local';
  }
}
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const built = new Date().toISOString();

writeFileSync(
  join(src, 'HOW TO PLAY.txt'),
  [
    'MICHI - 3-D Japanese Driving Game (offline copy)',
    '================================================',
    '',
    'No installation is needed.',
    '',
    '1. Unzip (extract) this folder first.',
    '   Windows: right-click the downloaded zip > "Extract All..." > Extract.',
    '   Mac: double-click the zip; a folder appears next to it.',
    '2. Open the folder "MICHI-Driving-Simulator".',
    '3. Double-click "Play MICHI.html".',
    '   It opens in your web browser (Chrome, Edge, Firefox or Safari).',
    '4. Click "Start driving". Use the arrow keys or W A S D to drive.',
    '',
    'Keep all the files together in this folder: the game needs the "assets" and "img" folders.',
    'Nothing is sent over the internet; your progress is saved in your browser.',
    '',
    'If the screen stays black: update your browser, or turn on "hardware acceleration"',
    'in the browser settings (the game needs WebGL graphics).',
    '',
    `Version ${pkg.version} - built ${built.slice(0, 10)} (${commit.slice(0, 7)})`,
    'Latest version: https://michi-driving-sim.vercel.app/downloads',
    '',
  ].join('\r\n'),
);

// 2) Zip the folder.
const files = [];
const walk = (dir) => {
  for (const name of readdirSync(dir).sort()) {
    const p = join(dir, name);
    // The trailer video stays online (keeps the download small); the page shows its poster instead.
    if (statSync(p).isDirectory()) {
      if (relative(src, p) !== 'video') walk(p);
    }
    else files.push(p);
  }
};
walk(src);

const table = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = table[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const d = new Date();
const dosTime = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
const dosDate = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();

const parts = [];
const central = [];
let offset = 0;
for (const f of files) {
  const data = readFileSync(f);
  const name = Buffer.from(`${FOLDER}/${relative(src, f).split('\\').join('/')}`, 'utf8');
  const packed = deflateRawSync(data, { level: 9 });
  const useDeflate = packed.length < data.length;
  const body = useDeflate ? packed : data;
  const crc = crc32(data);
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(20, 4);
  local.writeUInt16LE(0x0800, 6); // UTF-8 names
  local.writeUInt16LE(useDeflate ? 8 : 0, 8);
  local.writeUInt16LE(dosTime, 10);
  local.writeUInt16LE(dosDate, 12);
  local.writeUInt32LE(crc, 14);
  local.writeUInt32LE(body.length, 18);
  local.writeUInt32LE(data.length, 22);
  local.writeUInt16LE(name.length, 26);
  local.writeUInt16LE(0, 28);
  parts.push(local, name, body);
  const cen = Buffer.alloc(46);
  cen.writeUInt32LE(0x02014b50, 0);
  cen.writeUInt16LE(20, 4);
  cen.writeUInt16LE(20, 6);
  cen.writeUInt16LE(0x0800, 8);
  cen.writeUInt16LE(useDeflate ? 8 : 0, 10);
  cen.writeUInt16LE(dosTime, 12);
  cen.writeUInt16LE(dosDate, 14);
  cen.writeUInt32LE(crc, 16);
  cen.writeUInt32LE(body.length, 20);
  cen.writeUInt32LE(data.length, 24);
  cen.writeUInt16LE(name.length, 28);
  cen.writeUInt32LE(offset, 42);
  central.push(cen, name);
  offset += local.length + name.length + body.length;
}
const cenBuf = Buffer.concat(central);
const end = Buffer.alloc(22);
end.writeUInt32LE(0x06054b50, 0);
end.writeUInt16LE(files.length, 8);
end.writeUInt16LE(files.length, 10);
end.writeUInt32LE(cenBuf.length, 12);
end.writeUInt32LE(offset, 16);
const zip = Buffer.concat([...parts, cenBuf, end]);

mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, 'michi-offline.zip'), zip);
writeFileSync(
  join(outDir, 'version.json'),
  JSON.stringify({ version: pkg.version, built, commit: commit.slice(0, 7), bytes: zip.length, files: files.length }, null, 2),
);
console.log(`pack-offline: dist/downloads/michi-offline.zip (${(zip.length / 1048576).toFixed(1)} MB, ${files.length} files, ${commit.slice(0, 7)})`);

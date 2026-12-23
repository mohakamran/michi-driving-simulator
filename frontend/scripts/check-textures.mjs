/** Lists the texture sizes in every vehicle model: node scripts/check-textures.mjs. Fails on a squashed one. */
import { readFileSync, readdirSync, existsSync } from 'node:fs';
let bad = 0;
for (const id of readdirSync('public/vehicles'))
  for (const f of ['model.glb', 'low.glb']) {
    const p = `public/vehicles/${id}/${f}`;
    if (!existsSync(p)) continue;
    const b = readFileSync(p);
    const n = b.readUInt32LE(12);
    const j = JSON.parse(b.subarray(20, 20 + n).toString());
    const bin = b.subarray(28 + n);
    const sizes = (j.images ?? []).map((im) => {
      const v = j.bufferViews[im.bufferView];
      const w = bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + 40);
      const kind = w.subarray(12, 16).toString();
      if (kind === 'VP8X') return [w.readUIntLE(24, 3) + 1, w.readUIntLE(27, 3) + 1];
      if (kind === 'VP8L') { const x = w.readUInt32LE(21); return [(x & 0x3fff) + 1, ((x >> 14) & 0x3fff) + 1]; }
      return [w.readUInt16LE(26) & 0x3fff, w.readUInt16LE(28) & 0x3fff];
    });
    const odd = sizes.filter(([a, c]) => Math.max(a / c, c / a) > 16).length;
    bad += odd;
    console.log(id.padEnd(10), f.padEnd(10), `${(b.length / 1024).toFixed(0)} KB`.padEnd(8), sizes.map((s) => s.join('x')).join(' '), odd ? `<- ${odd} squashed` : '');
  }
process.exitCode = bad ? 1 : 0;

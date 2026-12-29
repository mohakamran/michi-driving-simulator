/**
 * Lays an exported map over its hills: every surface is cut finely enough and lifted to the height of the land, buildings
 * stay level on a foundation. Run by export.mjs after fix-packs.py (or: node tools/shape-land.mjs _town).
 * The heights are those of workshop/src/simulation/maps/land.ts and Map::land in src/sim/core.cpp: change all three together.
 */
import fs from 'node:fs';
import path from 'node:path';

const DATA = path.resolve(import.meta.dirname, '../assets/data');
const ramp = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t < 0.25 ? (t * t) / 0.375 : t > 0.75 ? 1 - ((1 - t) * (1 - t)) / 0.375 : (t - 0.125) / 0.75);
const bump = (v, [a, b, c, d]) => ramp((v - a) / (b - a)) * (1 - ramp((v - c) / (d - c)));

function shape(place) {
  const file = path.join(DATA, `world${place}.pk`);
  const map = JSON.parse(fs.readFileSync(path.join(DATA, `map${place}.json`), 'utf8'));
  const hills = map.map.hills ?? [];
  const raw = fs.readFileSync(file);
  const hl = raw.readUInt32LE(0);
  const head = JSON.parse(raw.subarray(4, 4 + hl).toString('utf8'));
  if (!hills.length || head.extra.land) return console.log(`world${place}: ${hills.length ? 'already shaped' : 'flat'}`);
  const H = (x, z) => { let y = 0; for (const h of hills) { const k = h.z ? bump(z, h.z) : 1; if (k) y += h.h * k * (h.x ? bump(x, h.x) : 1); } return y; };
  const body = raw.subarray(4 + hl);
  const old = body.buffer.slice(body.byteOffset, body.byteOffset + body.byteLength);
  const chunks = [Buffer.from(old)];
  let size = old.byteLength;
  const put = (a) => { const at = size, b = Buffer.from(a.buffer, a.byteOffset, a.byteLength); chunks.push(b); size += b.length; const pad = -size & 3; if (pad) chunks.push(Buffer.alloc(pad)), (size += pad); return at; };
  const F = (at, n) => new Float32Array(old, at, n);

  // Level ground for each building, a little above the middle of its plot
  const plots = map.buildings.map((b) => {
    const hs = [];
    for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4; j++) hs.push(H(b.minX + ((b.maxX - b.minX) * i) / 4, b.minZ + ((b.maxZ - b.minZ) * j) / 4));
    const [lo, hi] = [Math.min(...hs), Math.max(...hs)];
    return { ...b, lo, hi, y: lo + (hi - lo) * 0.6 };
  });
  const cells = new Map();
  for (const p of plots) if (p.hi > 0) for (let i = Math.floor((p.minX - 2) / 16); i <= Math.floor((p.maxX + 2) / 16); i++) for (let j = Math.floor((p.minZ - 2) / 16); j <= Math.floor((p.maxZ + 2) / 16); j++) { const k = `${i},${j}`; cells.set(k, [...(cells.get(k) ?? []), p]); }
  const plotAt = (x, y, z) => {
    let best = null, bd = y > 2.4 ? 1.5 : 0.35;
    for (const p of cells.get(`${Math.floor(x / 16)},${Math.floor(z / 16)}`) ?? []) {
      const d = Math.max(p.minX - x, x - p.maxX, p.minZ - z, z - p.maxZ, 0);
      if (d < bd || (d === 0 && !best)) best = p, bd = d;
    }
    return best;
  };
  const err = (a, b, tol) => {
    const dx = b[0] - a[0], dz = b[2] - a[2], ha = H(a[0], a[2]), hb = H(b[0], b[2]);
    const n = Math.min(240, Math.max(4, Math.ceil(Math.hypot(dx, dz) / 5)));
    let e = 0;
    for (let i = 1; i < n; i++) { const t = i / n; e = Math.max(e, Math.abs(H(a[0] + dx * t, a[2] + dz * t) - ha - (hb - ha) * t)); }
    return e > tol ? e : 0;
  };
  const zone = (x0, x1, z0, z1) => { // is the land level here?
    const f = H(x0, z0);
    const nx = Math.min(80, Math.ceil((x1 - x0) / 3) + 1), nz = Math.min(200, Math.ceil((z1 - z0) / 3) + 1);
    for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) if (Math.abs(H(x0 + ((x1 - x0) * i) / nx, z0 + ((z1 - z0) * j) / nz) - f) > 1e-4) return null;
    return f;
  };
  // Slopes run along x or z, so nearly every surface can be cut along the same lines and then fits without gaps.
  const lines = { 0: [], 2: [] };
  for (const h of hills) for (const [ax, r] of [[0, h.x], [2, h.z]]) if (r) for (const [a, b] of [[r[0], r[1]], [r[2], r[3]]]) {
    if (Math.abs(a) >= 1999) continue;
    const L = b - a, n = Math.max(2, Math.ceil(0.25 / Math.sqrt(0.006 / h.h)));
    for (let i = 0; i <= n; i++) lines[ax].push(a + (0.25 * L * i) / n, b - (0.25 * L * i) / n);
  }
  let cut = 0, lifted = 0;
  const far = new Set(head.mats.flatMap((m, i) => (m.vertexColors && m.roughness === 1 && !m.map ? [i] : [])));
  for (const m of head.meshes) {
    if (head.mats[m.mats[0]].name === 'viaduct') continue; // level, high above the land
    if (m.count !== undefined) {
      const a = Float32Array.from(F(m.inst, m.count * 16));
      let any = false;
      for (let k = 0; k < m.count; k++) {
        const [x, y, z] = [a[k * 16 + 12], a[k * 16 + 13], a[k * 16 + 14]];
        const p = plotAt(x, y, z), h = p ? p.y : H(x, z);
        if (h) (a[k * 16 + 13] += h), (any = true);
      }
      if (any) m.inst = put(a), lifted++;
      continue;
    }
    const g = head.geos[m.geo], pos = F(g.pos, g.n * 3), M = m.m;
    const world = new Float32Array(g.n * 3);
    let [x0, x1, y0, y1, z0, z1] = [1e9, -1e9, 1e9, -1e9, 1e9, -1e9];
    for (let i = 0; i < g.n; i++) {
      const [x, y, z] = [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]];
      const wx = M[0] * x + M[4] * y + M[8] * z + M[12], wy = M[1] * x + M[5] * y + M[9] * z + M[13], wz = M[2] * x + M[6] * y + M[10] * z + M[14];
      world[i * 3] = wx, world[i * 3 + 1] = wy, world[i * 3 + 2] = wz;
      x0 = Math.min(x0, wx), x1 = Math.max(x1, wx), y0 = Math.min(y0, wy), y1 = Math.max(y1, wy), z0 = Math.min(z0, wz), z1 = Math.max(z1, wz);
    }
    const level = zone(x0, x1, z0, z1);
    if (level !== null && !far.has(m.mats[0])) { if (level) M[13] += level, lifted++; continue; }
    if (Math.max(x1 - x0, z1 - z0) < 2.5) { // small things stand upright
      const [cx, cz] = [(x0 + x1) / 2, (z0 + z1) / 2], p = plotAt(cx, (y0 + y1) / 2, cz);
      if (y1 - y0 > 0.2) { M[13] += p ? p.y : H(cx, cz); lifted++; continue; }
    }
    const nor = g.nor >= 0 ? F(g.nor, g.n * 3) : null, uv = g.uv >= 0 ? F(g.uv, g.n * 2) : null, col = g.col >= 0 ? F(g.col, g.n * 4) : null;
    const idx = g.ni ? new Uint32Array(old, g.idx, g.ni) : null;
    // Normals of a turned and stretched part: the cofactors of its matrix
    const [a, b, c, d, e, f, p, q, r] = [M[0], M[4], M[8], M[1], M[5], M[9], M[2], M[6], M[10]];
    const N = [e * r - f * q, f * p - d * r, d * q - e * p, c * q - b * r, a * r - c * p, b * p - a * q, b * f - c * e, c * d - a * f, a * e - b * d];
    const flip = a * N[0] + b * N[1] + c * N[2] < 0 ? -1 : 1;
    const V = (i) => {
      const v = [world[i * 3], world[i * 3 + 1], world[i * 3 + 2], 0, 1, 0, 0, 0, 1, 1, 1, 1];
      if (nor) {
        const [x, y, z] = [nor[i * 3], nor[i * 3 + 1], nor[i * 3 + 2]];
        const n = [N[0] * x + N[1] * y + N[2] * z, N[3] * x + N[4] * y + N[5] * z, N[6] * x + N[7] * y + N[8] * z], l = flip / (Math.hypot(...n) || 1);
        v[3] = n[0] * l, v[4] = n[1] * l, v[5] = n[2] * l;
      }
      if (uv) v[6] = uv[i * 2], v[7] = uv[i * 2 + 1];
      if (col) for (let k = 0; k < 4; k++) v[8 + k] = col[i * 4 + k];
      return v;
    };
    const out = [];
    const mid = (s, t) => s.map((v, k) => (v + t[k]) / 2);
    const k2 = far.has(m.mats[0]) ? 2 : 1; // the game halves the height of the far mountains
    const emit = (t, plot) => {
      for (const v of t) {
        const w = v.slice();
        if (plot) w[1] += plot.y;
        else {
          w[1] += k2 * H(v[0], v[2]);
          const gx = (H(v[0] + 0.25, v[2]) - H(v[0] - 0.25, v[2])) * 2, gz = (H(v[0], v[2] + 0.25) - H(v[0], v[2] - 0.25)) * 2;
          w[3] -= gx * w[4], w[5] -= gz * w[4];
          const l = Math.hypot(w[3], w[4], w[5]) || 1;
          w[3] /= l, w[4] /= l, w[5] /= l;
        }
        out.push(w);
      }
    };
    const lerp = (s, e, k) => s.map((v, i) => v + (e[i] - v) * k);
    const halve = (t, tol, depth) => {
      const es = [err(t[0], t[1], tol), err(t[1], t[2], tol), err(t[2], t[0], tol)];
      const k = es.indexOf(Math.max(...es));
      if (!es[k] || depth > 24) return emit(t, null);
      const [A, B, C] = [t[k], t[(k + 1) % 3], t[(k + 2) % 3]], Q = mid(A, B);
      cut++;
      halve([A, Q, C], tol, depth + 1), halve([Q, B, C], tol, depth + 1);
    };
    const tri = (t, tol) => {
      if (!err(t[0], t[1], tol) && !err(t[1], t[2], tol) && !err(t[2], t[0], tol)) return emit(t, null);
      for (const ax of [2, 0]) {
        const lo = Math.min(t[0][ax], t[1][ax], t[2][ax]), hi = Math.max(t[0][ax], t[1][ax], t[2][ax]);
        let best = null;
        for (const q of lines[ax]) if (q > lo + 0.02 && q < hi - 0.02 && (best === null || Math.abs(q - (lo + hi) / 2) < Math.abs(best - (lo + hi) / 2))) best = q;
        if (best === null) continue;
        const sides = [[], []];
        for (let i = 0; i < 3; i++) {
          const a = t[i], b = t[(i + 1) % 3], da = a[ax] - best, db = b[ax] - best;
          if (da <= 0) sides[0].push(a);
          if (da >= 0) sides[1].push(a);
          if (da * db < 0) { const m = lerp(a, b, da / (da - db)); sides[0].push(m), sides[1].push(m); }
        }
        cut++;
        for (const s of sides) for (let i = 2; i < s.length; i++) tri([s[0], s[i - 1], s[i]], tol);
        return;
      }
      halve(t, tol, 0);
    };
    const groups = g.groups ?? [[0, idx ? g.ni : g.n, 0]], made = [];
    for (const [s, n, mi] of groups) {
      const from = out.length, end = Math.min(s + n, idx ? g.ni : g.n);
      for (let i = s; i + 2 < end; i += 3) {
        const t = [0, 1, 2].map((k) => V(idx ? idx[i + k] : i + k));
        const top = Math.max(t[0][1], t[1][1], t[2][1]), ground = top < 0.3;
        const plot = ground ? null : plotAt((t[0][0] + t[1][0] + t[2][0]) / 3, (t[0][1] + t[1][1] + t[2][1]) / 3, (t[0][2] + t[1][2] + t[2][2]) / 3);
        if (plot) emit(t, plot);
        else tri(t, top < -0.02 ? 0.012 : ground ? 0.004 : 0.03);
      }
      made.push([from, out.length - from, mi]);
    }
    // Equal corners are stored once
    const seen = new Map(), verts = [], ix = new Uint32Array(out.length);
    out.forEach((v, i) => {
      const key = v.map((n) => Math.round(n * 4096)).join();
      let k = seen.get(key);
      if (k === undefined) seen.set(key, (k = verts.length)), verts.push(v);
      ix[i] = k;
    });
    const pick = (from, w) => { const o = new Float32Array(verts.length * w); verts.forEach((v, i) => { for (let k = 0; k < w; k++) o[i * w + k] = v[from + k]; }); return put(o); };
    head.geos.push({ ...g, n: verts.length, pos: pick(0, 3), nor: pick(3, 3), uv: uv ? pick(6, 2) : -1, col: col ? pick(8, 4) : -1, ni: ix.length, idx: put(ix), groups: g.groups ? made : null });
    m.geo = head.geos.length - 1;
    m.m = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
    lifted++;
  }
  // Foundations
  const fp = [], fn = [];
  for (const p of plots) {
    if (p.hi - p.lo < 0.03) continue;
    const [x0, x1, z0, z1, y0, y1] = [p.minX, p.maxX, p.minZ, p.maxZ, p.lo - 0.3, p.y + 0.16];
    for (const [q, n] of [[[[x0, z0], [x1, z0]], [0, 0, -1]], [[[x1, z1], [x0, z1]], [0, 0, 1]], [[[x1, z0], [x1, z1]], [1, 0, 0]], [[[x0, z1], [x0, z0]], [-1, 0, 0]]]) {
      const [s, t] = q;
      for (const v of [[s[0], y0, s[1]], [t[0], y1, t[1]], [t[0], y0, t[1]], [s[0], y0, s[1]], [s[0], y1, s[1]], [t[0], y1, t[1]]]) fp.push(...v), fn.push(...n);
    }
  }
  if (fp.length) {
    const plain = head.mats.find((m) => m.color && !m.map && !m.transparent && !m.vertexColors && !(m.emissiveIntensity > 0));
    head.mats.push({ ...plain, color: [0.42, 0.4, 0.36], roughness: 0.93, metalness: 0, night: undefined, tag: undefined, name: 'foundation' });
    head.geos.push({ n: fp.length / 3, pos: put(Float32Array.from(fp)), nor: put(Float32Array.from(fn)), uv: -1, col: -1, steer: -1, ni: 0, idx: -1, groups: null });
    head.meshes.push({ node: -1, geo: head.geos.length - 1, mats: [head.mats.length - 1], m: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], cast: false });
  }
  for (const l of head.extra.lamps ?? []) l.h += H(l.x, l.z);
  for (const q of head.extra.mirrors ?? []) q[1] += H(q[0], q[2]);
  head.extra.land = 1;
  // Only what is still used is stored
  const all = Buffer.concat(chunks), keep = [];
  let at = 0;
  const moved = new Map();
  const move = (o, len) => { if (o === undefined || o === null || o < 0) return o; const k = `${o}:${len}`; if (!moved.has(k)) { moved.set(k, at); keep.push(all.subarray(o, o + len)); at += len; const pad = -at & 3; if (pad) keep.push(Buffer.alloc(pad)), (at += pad); } return moved.get(k); };
  const used = new Map();
  const geos = [];
  for (const m of head.meshes) {
    if (!used.has(m.geo)) {
      const g = head.geos[m.geo];
      used.set(m.geo, geos.length);
      geos.push({ ...g, pos: move(g.pos, g.n * 12), nor: move(g.nor, g.n * 12), uv: move(g.uv, g.n * 8), col: move(g.col, g.n * 16), steer: move(g.steer, g.n * 4), idx: move(g.idx, g.ni * 4) });
    }
    m.geo = used.get(m.geo);
    if (m.count !== undefined) m.inst = move(m.inst, m.count * 64), m.tint = move(m.tint, m.count * 12);
  }
  head.geos = geos;
  const text = Buffer.from(JSON.stringify(head)), pad = Buffer.alloc(-text.length & 3, 32), n = Buffer.alloc(4);
  n.writeUInt32LE(text.length + pad.length);
  fs.writeFileSync(file, Buffer.concat([n, text, pad, ...keep]));
  console.log(`world${place}: ${lifted} parts lifted, ${cut} cuts, ${plots.filter((p) => p.hi - p.lo > 0.03).length} foundations, ${((4 + text.length + at) / 1e6).toFixed(1)} MB (was ${(raw.length / 1e6).toFixed(1)})`);
}
for (const p of process.argv.slice(2)) shape(p === 'school' ? '' : p);

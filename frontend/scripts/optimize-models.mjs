/**
 * Shrinks the downloaded vehicle models for the web. For every model in assets-src/originals/<id>/
 * (git-ignored) it writes public/vehicles/<id>/model.glb (detailed: the vehicle you drive) and
 * low.glb (light: traffic). Meshes are welded, simplified, quantised and meshopt-compressed; textures
 * become small WebP. Needs `cwebp` (brew install webp). Node and material names are kept: the game
 * finds paint, glass, lamps and cabin parts by name.
 *
 * Buildings, trees and street furniture (the PROPS table) come from assets-src/props/<id>/ and become one
 * file each, public/props/<id>.glb.
 *
 *   node scripts/optimize-models.mjs [id …]
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';

const SRC = 'assets-src/originals';
const OUT = 'public/vehicles';
await MeshoptEncoder.ready;
await MeshoptSimplifier.ready;
MeshoptSimplifier.useExperimentalFeatures = true;

/** Parts the light copy leaves out (cabin, underbody details) by material or node name, per model. */
const LOW_DROP = {
  prius: /^Interior/,
  crown: /Interior|Dashboard|SteeringWheel|Air_Filter/,
  wagonr: /^interior/,
  alphard: /internal|Wood_Veneer|cluster|Wheat|Bisque/,
};
/** Triangle budgets: [detailed, light]. */
const BUDGET = { default: [60000, 9000], alphard: [90000, 11000], erga: [20000, 6000], vending: [3000, 3000] };
/** Street props: triangle budget, texture size, parts left out, and for trees the share of leaf cards kept. */
const PROPS = {
  'house-tile': { tris: 1700, tex: 1024 },
  'house-frame': { tris: 2400, tex: 1024 },
  'house-old': { tris: 3000, tex: 512 },
  'house-new': { tris: 3000, tex: 512, drop: /^(Concretre|Material|Bisagra.*|Manilla_P|Lamparita.*)$/, rough: /^(Barandilla|Ventana)$/ },
  flats: { tris: 2600, tex: 512, rough: /\.(003|012|008)$/ },
  farmhouse: { tris: 4500, tex: 512, rough: /./ },
  sakura: { tris: 1e6, tex: 1024, leaves: /^DL2X2/, keep: 0.5, wood: 2600 },
  weeping: { tris: 1e6, tex: 1024, leaves: /^DL2X2/, keep: 0.5, wood: 2600 },
  'drinks-a': { tris: 500, tex: 1024 },
  'drinks-b': { tris: 1500, tex: 1024 },
  'drinks-c': { tris: 1600, tex: 1024 },
  'post-box': { tris: 1200, tex: 512 },
  payphone: { tris: 1800, tex: 512 },
};
const PROP_SRC = 'assets-src/props';
const PROP_OUT = 'public/props';

/** Keeps a share of a tree's leaf cards, spread evenly, each grown so the crown stays as full. */
function thin(q, keep) {
  const n = q.pos.length / 3;
  const parent = Uint32Array.from({ length: n }, (_, i) => i);
  const find = (a) => { while (parent[a] !== a) a = parent[a] = parent[parent[a]]; return a; };
  for (let t = 0; t < q.idx.length; t += 3) for (const k of [1, 2]) parent[find(q.idx[t + k])] = find(q.idx[t]);
  const cards = new Map();
  for (let i = 0; i < n; i++) { const r = find(i); (cards.get(r) ?? cards.set(r, []).get(r)).push(i); }
  const stay = new Set();
  let acc = 0;
  for (const [r, vs] of cards) {
    acc += keep;
    if (acc < 1) continue;
    acc -= 1;
    stay.add(r);
    const c = [0, 1, 2].map((k) => vs.reduce((s, v) => s + q.pos[v * 3 + k], 0) / vs.length);
    const grow = Math.min(1.75, 0.85 / Math.sqrt(keep));
    for (const v of vs) for (const k of [0, 1, 2]) q.pos[v * 3 + k] = c[k] + (q.pos[v * 3 + k] - c[k]) * grow;
  }
  const idx = [];
  for (let t = 0; t < q.idx.length; t += 3) if (stay.has(find(q.idx[t]))) idx.push(q.idx[t], q.idx[t + 1], q.idx[t + 2]);
  q.idx = Uint32Array.from(idx);
  console.log(`  ${cards.size} leaf cards → ${stay.size}`);
}

const COMP = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
const NUM = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };

function read(id) {
  const dir = join(PROPS[id] ? PROP_SRC : SRC, id);
  const glb = readdirSync(dir).find((f) => f.endsWith('.glb'));
  if (glb) {
    const b = readFileSync(join(dir, glb));
    const jl = b.readUInt32LE(12);
    const json = JSON.parse(b.subarray(20, 20 + jl).toString());
    return { json, bufs: [b.subarray(28 + jl)], dir };
  }
  const json = JSON.parse(readFileSync(join(dir, 'scene.gltf')));
  return { json, dir, bufs: json.buffers.map((x) => readFileSync(join(dir, decodeURIComponent(x.uri)))) };
}

/** Accessor as a tight Float32Array / Uint32Array. */
function acc(g, i, asIndex) {
  const a = g.json.accessors[i];
  const n = NUM[a.type];
  const T = COMP[a.componentType];
  const out = asIndex ? new Uint32Array(a.count) : new Float32Array(a.count * n);
  if (a.bufferView === undefined) return out;
  const bv = g.json.bufferViews[a.bufferView];
  const buf = g.bufs[bv.buffer];
  const base = (bv.byteOffset ?? 0) + (a.byteOffset ?? 0);
  const stride = bv.byteStride ?? n * T.BYTES_PER_ELEMENT;
  const size = T.BYTES_PER_ELEMENT;
  const bytes = new Uint8Array(size);
  const one = new T(bytes.buffer);
  const div = a.normalized ? { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535 }[a.componentType] : 1;
  for (let k = 0; k < a.count; k++)
    for (let c = 0; c < n; c++) {
      const o = base + k * stride + c * size;
      for (let q = 0; q < size; q++) bytes[q] = buf[o + q];
      out[k * n + c] = one[0] / div;
    }
  return out;
}

function flatNormals(pos, idx) {
  const nor = new Float32Array(pos.length);
  for (let t = 0; t < idx.length; t += 3) {
    const [a, b, c] = [idx[t] * 3, idx[t + 1] * 3, idx[t + 2] * 3];
    const u = [0, 1, 2].map((k) => pos[b + k] - pos[a + k]);
    const v = [0, 1, 2].map((k) => pos[c + k] - pos[a + k]);
    const x = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    for (const p of [a, b, c]) for (let k = 0; k < 3; k++) nor[p + k] += x[k];
  }
  for (let i = 0; i < nor.length; i += 3) {
    const l = Math.hypot(nor[i], nor[i + 1], nor[i + 2]) || 1;
    for (let k = 0; k < 3; k++) nor[i + k] /= l;
  }
  return nor;
}

/** Models whose own normals are smoothed right across sharp edges (a box looks like a tent): recompute them. */
const CREASE = { carry: 35 };

/** Un-indexes the triangles and gives each corner the average normal of the neighbours within `deg`. */
function crease(q, uv, deg) {
  const lim = Math.cos((deg * Math.PI) / 180);
  const n = q.idx.length;
  const pos = new Float32Array(n * 3), out = new Float32Array(n * 3), uvs = uv && new Float32Array(n * 2);
  for (let i = 0; i < n; i++) {
    for (let c = 0; c < 3; c++) pos[i * 3 + c] = q.pos[q.idx[i] * 3 + c];
    if (uvs) for (let c = 0; c < 2; c++) uvs[i * 2 + c] = uv[q.idx[i] * 2 + c];
  }
  const face = flatNormals(pos, Uint32Array.from({ length: n }, (_, i) => i));
  const at = new Map();
  const key = (i) => [0, 1, 2].map((c) => pos[i * 3 + c].toFixed(4)).join();
  for (let i = 0; i < n; i++) (at.get(key(i)) ?? at.set(key(i), []).get(key(i))).push(i);
  for (let i = 0; i < n; i++) {
    const s = [0, 0, 0];
    for (const j of at.get(key(i))) if (face[i * 3] * face[j * 3] + face[i * 3 + 1] * face[j * 3 + 1] + face[i * 3 + 2] * face[j * 3 + 2] >= lim) for (let c = 0; c < 3; c++) s[c] += face[j * 3 + c];
    const l = Math.hypot(...s) || 1;
    for (let c = 0; c < 3; c++) out[i * 3 + c] = s[c] / l;
  }
  q.pos = pos;
  q.idx = Uint32Array.from({ length: n }, (_, i) => i);
  return { nor: out, uv: uvs };
}

function build(id, low) {
  const g = read(id);
  const J = g.json;
  const prop = PROPS[id];
  const [hi, lo] = prop ? [prop.tris, prop.tris] : (BUDGET[id] ?? BUDGET.default);
  const drop = prop ? prop.drop : low ? LOW_DROP[id] : undefined;
  const tmp = mkdtempSync(join(tmpdir(), 'michi-'));
  const chunks = [];
  let off = 0;
  const out = {
    asset: { version: '2.0', generator: 'michi optimize-models', copyright: J.asset?.extras?.author, extras: J.asset?.extras },
    scene: 0,
    scenes: [{ nodes: [...(J.scenes[J.scene ?? 0].nodes ?? [])] }],
    nodes: J.nodes.map((n) => {
      const m = { ...n };
      delete m.skin;
      delete m.camera;
      delete m.weights;
      delete m.extensions;
      delete m.extras;
      return m;
    }),
    meshes: [],
    accessors: [],
    bufferViews: [],
    materials: [],
    buffers: [],
    extensionsUsed: ['EXT_meshopt_compression', 'KHR_mesh_quantization'],
    extensionsRequired: ['EXT_meshopt_compression', 'KHR_mesh_quantization'],
  };
  let fallback = 0;
  const push = (data, extra) => {
    const pad = (4 - (off % 4)) % 4;
    if (pad) chunks.push(Buffer.alloc(pad));
    off += pad;
    const bv = { buffer: 0, byteOffset: off, byteLength: data.length, ...extra };
    chunks.push(Buffer.from(data));
    off += data.length;
    out.bufferViews.push(bv);
    return out.bufferViews.length - 1;
  };
  const stream = (typed, count, stride, mode, target) => {
    const raw = new Uint8Array(typed.buffer, typed.byteOffset, typed.byteLength);
    const enc = MeshoptEncoder.encodeGltfBuffer(raw, count, stride, mode);
    const v = push(enc, {});
    const b = out.bufferViews[v];
    const fo = fallback;
    fallback += Math.ceil(raw.length / 4) * 4;
    out.bufferViews[v] = {
      buffer: 1,
      byteOffset: fo,
      byteLength: raw.length,
      ...(target === 34962 ? { byteStride: stride } : {}),
      target,
      extensions: { EXT_meshopt_compression: { buffer: 0, byteOffset: b.byteOffset, byteLength: b.byteLength, byteStride: stride, count, mode } },
    };
    return v;
  };

  // Total triangles, to share the budget between primitives.
  const prims = [];
  J.meshes.forEach((m, mi) => m.primitives.forEach((p, pi) => (p.mode ?? 4) === 4 && prims.push({ mi, pi, p })));
  const uses = new Map();
  J.nodes.forEach((n) => n.mesh !== undefined && uses.set(n.mesh, (uses.get(n.mesh) ?? 0) + 1));
  for (const q of prims) {
    q.pos = acc(g, q.p.attributes.POSITION);
    q.idx = q.p.indices !== undefined ? acc(g, q.p.indices, true) : Uint32Array.from({ length: q.pos.length / 3 }, (_, i) => i);
    q.name = J.materials?.[q.p.material]?.name ?? '';
    q.skip = drop?.test(q.name) || !uses.get(q.mi);
  }
  if (prop?.leaves) for (const q of prims) if (!q.skip && prop.leaves.test(q.name)) thin(q, prop.keep);
  const live = prims.filter((q) => !q.skip);
  const total = live.reduce((a, q) => a + (q.idx.length / 3) * uses.get(q.mi), 0);
  const ratio = Math.min(1, (low ? lo : hi) / total);
  let tris = 0;
  const usedMat = new Map();
  const mat = (i) => {
    if (i === undefined) return undefined;
    if (!usedMat.has(i)) usedMat.set(i, usedMat.size);
    return usedMat.get(i);
  };
  const newMesh = new Map();
  J.meshes.forEach((m, mi) => {
    const list = live.filter((q) => q.mi === mi);
    if (!list.length) return;
    const min = [Infinity, Infinity, Infinity];
    const max = [-Infinity, -Infinity, -Infinity];
    for (const q of list) for (let i = 0; i < q.pos.length; i++) { min[i % 3] = Math.min(min[i % 3], q.pos[i]); max[i % 3] = Math.max(max[i % 3], q.pos[i]); }
    const s = Math.max(max[0] - min[0], max[1] - min[1], max[2] - min[2]) / 65535 || 1;
    const primitives = [];
    for (const q of list) {
      let nor = q.p.attributes.NORMAL !== undefined ? acc(g, q.p.attributes.NORMAL) : flatNormals(q.pos, q.idx);
      const texd = !!J.materials?.[q.p.material]?.pbrMetallicRoughness?.baseColorTexture || !!J.materials?.[q.p.material]?.normalTexture || !!J.materials?.[q.p.material]?.emissiveTexture || !!J.materials?.[q.p.material]?.extensions?.KHR_materials_pbrSpecularGlossiness?.diffuseTexture;
      let uv = texd && q.p.attributes.TEXCOORD_0 !== undefined ? acc(g, q.p.attributes.TEXCOORD_0) : null;
      if (CREASE[id]) ({ nor, uv } = crease(q, uv, CREASE[id]));
      const n = q.pos.length / 3;
      // Weld on rounded position + normal + uv, so the simplifier sees a connected surface.
      const key = new Map();
      const remap = new Uint32Array(n);
      const keep = [];
      for (let i = 0; i < n; i++) {
        const k = [0, 1, 2].map((c) => Math.round((q.pos[i * 3 + c] - min[c]) / s)).join() + '|' + [0, 1, 2].map((c) => Math.round(nor[i * 3 + c] * 40)).join() + (uv ? `|${Math.round(uv[i * 2] * 4096)},${Math.round(uv[i * 2 + 1] * 4096)}` : '');
        let v = key.get(k);
        if (v === undefined) { v = keep.length; key.set(k, v); keep.push(i); }
        remap[i] = v;
      }
      const nv = keep.length;
      const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), U = uv && new Float32Array(nv * 2);
      keep.forEach((i, v) => { for (let c = 0; c < 3; c++) { P[v * 3 + c] = q.pos[i * 3 + c]; N[v * 3 + c] = nor[i * 3 + c]; } if (U) { U[v * 2] = uv[i * 2]; U[v * 2 + 1] = uv[i * 2 + 1]; } });
      let I = [];
      for (let t = 0; t + 2 < q.idx.length; t += 3) { const [a, b, c] = [remap[q.idx[t]], remap[q.idx[t + 1]], remap[q.idx[t + 2]]]; if (a !== b && b !== c && a !== c) I.push(a, b, c); }
      I = Uint32Array.from(I);
      if (!I.length) continue;
      const isWood = prop?.wood && !prop.leaves.test(q.name);
      if ((ratio < 1 || isWood) && I.length > 120) {
        const want = isWood ? prop.wood * 3 : Math.max(36, Math.floor((I.length * ratio) / 3) * 3);
        const [r] = MeshoptSimplifier.simplifyWithAttributes(I, P, 3, N, 3, low ? [0.3, 0.3, 0.3] : [0.6, 0.6, 0.6], null, want, low || prop ? 0.05 : 0.01, low ? ['Prune'] : []);
        I = r;
        // Many small loose parts keep their borders: a light copy may still be far over budget, so merge clusters.
        if (((low && I.length > want * 2.2) || (prop?.rough?.test(q.name) && I.length > want * 1.5)) && I.length > 900) I = MeshoptSimplifier.simplifySloppy(I, P, 3, null, Math.floor(want * 1.4 / 3) * 3, 0.02)[0];
        if (!I.length) continue;
      }
      const [order, unique] = MeshoptEncoder.reorderMesh(I, true, true);
      const qp = new Uint16Array(unique * 4), qn = new Int8Array(unique * 4), qu = U && new Float32Array(unique * 2);
      const lo3 = [65535, 65535, 65535], hi3 = [0, 0, 0];
      for (let v = 0; v < nv; v++) {
        const w = order[v];
        if (w === 0xffffffff) continue;
        for (let c = 0; c < 3; c++) {
          const x = Math.round((P[v * 3 + c] - min[c]) / s);
          qp[w * 4 + c] = x; lo3[c] = Math.min(lo3[c], x); hi3[c] = Math.max(hi3[c], x);
          qn[w * 4 + c] = Math.round(Math.max(-1, Math.min(1, N[v * 3 + c])) * 127);
        }
        if (qu) { qu[w * 2] = Math.round(U[v * 2] * 4096) / 4096; qu[w * 2 + 1] = Math.round(U[v * 2 + 1] * 4096) / 4096; }
      }
      const add = (a) => out.accessors.push(a) - 1;
      const attributes = {
        POSITION: add({ bufferView: stream(qp, unique, 8, 'ATTRIBUTES', 34962), componentType: 5123, count: unique, type: 'VEC3', min: lo3, max: hi3 }),
        NORMAL: add({ bufferView: stream(qn, unique, 4, 'ATTRIBUTES', 34962), componentType: 5120, normalized: true, count: unique, type: 'VEC3' }),
      };
      if (qu) attributes.TEXCOORD_0 = add({ bufferView: stream(qu, unique, 8, 'ATTRIBUTES', 34962), componentType: 5126, count: unique, type: 'VEC2' });
      const small = unique <= 65535;
      const ix = small ? Uint16Array.from(I) : I;
      const indices = add({ bufferView: stream(ix, I.length, small ? 2 : 4, 'TRIANGLES', 34963), componentType: small ? 5123 : 5125, count: I.length, type: 'SCALAR' });
      primitives.push({ attributes, indices, material: mat(q.p.material) });
      tris += (I.length / 3) * uses.get(mi);
    }
    if (primitives.length) { newMesh.set(mi, { index: out.meshes.length, min, s }); out.meshes.push({ name: m.name, primitives }); }
  });
  // Each mesh hangs on a child node holding the de-quantising transform.
  const count = out.nodes.length;
  for (let i = 0; i < count; i++) {
    const n = out.nodes[i];
    if (n.mesh === undefined) continue;
    const m = newMesh.get(n.mesh);
    delete n.mesh;
    if (!m) continue;
    out.nodes.push({ mesh: m.index, translation: m.min, scale: [m.s, m.s, m.s] });
    n.children = [...(n.children ?? []), out.nodes.length - 1];
  }
  // Materials and textures.
  const texMap = new Map();
  const images = [];
  const textures = [];
  const tex = (info, size, q) => {
    if (!info) return undefined;
    const t = J.textures[info.index];
    const src = t.source ?? t.extensions?.EXT_texture_webp?.source;
    if (src === undefined) return undefined;
    const key = `${src}|${size}`;
    if (!texMap.has(key)) {
      const im = J.images[src];
      let bytes;
      if (im.bufferView !== undefined) { const bv = J.bufferViews[im.bufferView]; bytes = g.bufs[bv.buffer].subarray(bv.byteOffset ?? 0, (bv.byteOffset ?? 0) + bv.byteLength); }
      else bytes = im.uri.startsWith('data:') ? Buffer.from(im.uri.split(',')[1], 'base64') : readFileSync(join(g.dir, decodeURIComponent(im.uri)));
      const a = join(tmp, `i${src}`), b = join(tmp, `o${src}-${size}.webp`);
      writeFileSync(a, bytes);
      const info2 = execFileSync('sips', ['-g', 'pixelWidth', '-g', 'pixelHeight', a]).toString();
      const dim = ['pixelWidth', 'pixelHeight'].map((d) => Number(info2.match(new RegExp(`${d}: (\\d+)`))[1]));
      const k = Math.min(1, size / Math.max(...dim));
      execFileSync('cwebp', ['-quiet', '-q', String(q), '-alpha_q', '80', '-resize', String(Math.max(1, Math.round(dim[0] * k))), String(Math.max(1, Math.round(dim[1] * k))), a, '-o', b]);
      images.push({ mimeType: 'image/webp', bufferView: push(readFileSync(b), {}) });
      textures.push({ sampler: t.sampler, extensions: { EXT_texture_webp: { source: images.length - 1 } } });
      texMap.set(key, textures.length - 1);
    }
    const o = { index: texMap.get(key) };
    if (info.extensions?.KHR_texture_transform) { o.extensions = { KHR_texture_transform: info.extensions.KHR_texture_transform }; if (!out.extensionsUsed.includes('KHR_texture_transform')) out.extensionsUsed.push('KHR_texture_transform'); }
    return o;
  };
  const big = prop ? prop.tex : low ? 256 : 1024;
  for (const [i] of [...usedMat.entries()].sort((a, b) => a[1] - b[1])) {
    const m = J.materials[i];
    const p = { ...(m.pbrMetallicRoughness ?? {}) };
    const sg = m.extensions?.KHR_materials_pbrSpecularGlossiness;
    if (sg) { p.baseColorFactor = sg.diffuseFactor; p.baseColorTexture = sg.diffuseTexture; p.metallicFactor = 0; p.roughnessFactor = 1 - (sg.glossinessFactor ?? 1) * 0.6; }
    const bt = tex(p.baseColorTexture, big, low ? 60 : 78);
    delete p.metallicRoughnessTexture;
    if (m.pbrMetallicRoughness?.metallicRoughnessTexture) { p.metallicFactor = Math.min(p.metallicFactor ?? 1, 0.3); p.roughnessFactor = Math.min(p.roughnessFactor ?? 1, 0.6); }
    delete p.baseColorTexture;
    if (bt) p.baseColorTexture = bt;
    const o = { name: m.name, pbrMetallicRoughness: p, doubleSided: m.doubleSided, alphaMode: m.alphaMode, alphaCutoff: m.alphaCutoff, emissiveFactor: m.emissiveFactor };
    if (!low && !prop) { const nt = tex(m.normalTexture, 512, 80); if (nt) o.normalTexture = { ...nt, scale: m.normalTexture.scale }; }
    const et = tex(m.emissiveTexture, low ? 128 : 512, 70);
    if (et) o.emissiveTexture = et;
    out.materials.push(o);
  }
  if (images.length) { out.images = images; out.textures = textures; out.samplers = J.samplers; out.extensionsUsed.push('EXT_texture_webp'); out.extensionsRequired.push('EXT_texture_webp'); }
  out.buffers = [{ byteLength: off }, { byteLength: fallback, extensions: { EXT_meshopt_compression: { fallback: true } } }];
  const js = Buffer.from(JSON.stringify(out, (k, v) => (typeof v === 'number' && !Number.isInteger(v) ? +v.toPrecision(7) : v)));
  const jp = Buffer.concat([js, Buffer.alloc((4 - (js.length % 4)) % 4, 0x20)]);
  const bin = Buffer.concat([...chunks, Buffer.alloc((4 - (off % 4)) % 4)]);
  const h = Buffer.alloc(20);
  h.write('glTF', 0); h.writeUInt32LE(2, 4); h.writeUInt32LE(28 + jp.length + bin.length, 8); h.writeUInt32LE(jp.length, 12); h.write('JSON', 16);
  const bh = Buffer.alloc(8);
  bh.writeUInt32LE(bin.length, 0); bh.write('BIN\0', 4);
  mkdirSync(prop ? PROP_OUT : join(OUT, id), { recursive: true });
  const file = prop ? join(PROP_OUT, `${id}.glb`) : join(OUT, id, low ? 'low.glb' : 'model.glb');
  writeFileSync(file, Buffer.concat([h, jp, bh, bin]));
  rmSync(tmp, { recursive: true });
  return `${id.padEnd(9)} ${low ? 'low ' : 'full'} ${Math.round(total)} → ${Math.round(tris)} tris, ${((28 + jp.length + bin.length) / 1024).toFixed(0)} KB`;
}

const list = (d) => (existsSync(d) ? readdirSync(d).filter((f) => !f.startsWith('.')) : []);
const ids = process.argv.slice(2).length ? process.argv.slice(2) : [...list(SRC), ...list(PROP_SRC)];
if (!ids.length) throw new Error(`${SRC} is missing (the original downloads are not in git)`);
for (const id of ids) {
  if (PROPS[id]) {
    console.log(build(id, false));
    continue;
  }
  console.log(build(id, true));
  if (id !== 'vending') console.log(build(id, false));
}

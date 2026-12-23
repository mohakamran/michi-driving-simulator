/**
 * Pedestrians for the web, from the Microsoft Rocketbox avatars (MIT). Needs the raw downloads in
 * assets-src/people/{fbx,anim} and the atlases made by scripts/people-textures.py.
 * Writes public/people/<name>.glb (one mesh, 23 bones, one WebP texture) and public/people/motion.json
 * (walk / run / idle / phone clips as bone rotations).
 *
 * Also Driver.glb: your own body as seen from your eyes (no head, detailed hands closed round a grip).
 *
 *   node scripts/build-people.mjs [name …]
 */
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';

globalThis.window = globalThis;
globalThis.document = { createElementNS: () => ({ addEventListener() {}, removeEventListener() {}, set src(_) {} }) };
const THREE = await import('three');
const { FBXLoader } = await import('three/examples/jsm/loaders/FBXLoader.js');
await MeshoptEncoder.ready;
await MeshoptSimplifier.ready;
const SRC = 'assets-src/people';
const OUT = 'public/people';
mkdirSync(OUT, { recursive: true });
const fbx = (f) => {
  const b = readFileSync(f);
  return new FBXLoader().parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.length), '');
};
const S2 = ['Clavicle', 'UpperArm', 'Forearm', 'Hand', 'Thigh', 'Calf', 'Foot', 'Toe0'];
const BONES = ['', 'Pelvis', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', ...S2.map((b) => `L_${b}`), ...S2.map((b) => `R_${b}`)];
const short = (n) => n.replace(/^Bip0\d_?/, '');

// ── Motion clips ─────────────────────────────────────────────────────────
const CLIPS = { walk: 'walk_neutral_01', slow: 'walk_slow_01', run: 'run_neutral_01', look: 'idle_look_around_01', idle: 'idle_neutral_01', phone: 'cell_phone_textmessage' };
const LOOP = { walk: 1, slow: 1, run: 1 };
const relaxed = {}; // finger rotations of the neutral idle, baked into the hands
const motion = { bones: BONES, clips: {} };
for (const sex of ['f', 'm'])
  for (const [name, file] of Object.entries(CLIPS)) {
    const g = fbx(`${SRC}/anim/${sex}_${file}.fbx`);
    const clip = g.animations[0];
    const dur = Math.min(clip.duration, 12);
    const n = LOOP[name] ? 24 : Math.round(dur * 6);
    const track = (bone, kind) => clip.tracks.find((t) => t.name.endsWith(`.${kind}`) && short(t.name.split('.')[0]) === bone);
    const q = [];
    const y = [];
    for (let i = 0; i < n; i++) {
      const t = (i / n) * dur;
      for (const b of BONES) {
        const tr = track(b, 'quaternion');
        const v = tr ? tr.createInterpolant(new Float32Array(4)).evaluate(t) : g.getObjectByName(`Bip01${b ? '_' + b : ''}`).quaternion.toArray();
        q.push(...[...v].map((x) => Math.round(x * 10000)));
      }
      y.push(Math.round((track('', 'position').createInterpolant(new Float32Array(3)).evaluate(t)[1] / 100) * 10000) / 10000);
    }
    const p = track('', 'position').values;
    const idle0 = name === 'idle';
    if (idle0) relaxed[sex] = clip;
    motion.clips[`${sex}_${name}`] = { dur: +dur.toFixed(3), n, stride: LOOP[name] ? +((p[p.length - 1] - p[2]) / 100).toFixed(3) : 0, y, q };
  }
writeFileSync(`${OUT}/motion.json`, JSON.stringify(motion));
console.log('motion.json', (JSON.stringify(motion).length / 1024).toFixed(0), 'KB', Object.entries(motion.clips).map(([k, c]) => `${k}:${c.n}f ${c.stride}m`).join(' '));

// ── People ───────────────────────────────────────────────────────────────
const RECT = { body: [0, 0, 0.5, 1], head: [0.5, 0, 0.5, 0.625], opacity: [0.5, 0.625, 0.5, 0.375] };
const JOBS = [
  ...readdirSync(`${SRC}/fbx`).filter((x) => x.endsWith('.fbx')).map((f) => ({ f, id: f.replace('.fbx', ''), tris: 3600 })),
  { f: 'Business_Male_02.fbx', id: 'Driver', tris: 9000, own: true },
];
const only = process.argv.slice(2);
/** Close the fingers round a bar; returns each hand's grip (bar centre, bar axis, knuckle direction) in the hand bone's frame. */
function closeHands(g, sk) {
  const grips = [];
  for (const S of ['L', 'R']) {
    const B = (n) => sk.bones.find((b) => short(b.name) === `${S}_${n}`);
    const pos = (b) => new THREE.Vector3().setFromMatrixPosition(b.matrixWorld);
    const turn = (b, axis, angle) => {
      const w = b.getWorldQuaternion(new THREE.Quaternion());
      const p = b.parent.getWorldQuaternion(new THREE.Quaternion());
      b.quaternion.copy(p.invert().multiply(new THREE.Quaternion().setFromAxisAngle(axis, angle)).multiply(w));
      b.updateWorldMatrix(false, true);
    };
    const dir = pos(B('Finger2')).sub(pos(B('Hand'))).normalize();
    const axis = pos(B('Finger4')).sub(pos(B('Finger1')));
    axis.addScaledVector(dir, -axis.dot(dir)).normalize(); // index → little finger
    // The palm faces down in the bind pose: pick the turning sense that takes the fingertips down.
    const sense = new THREE.Vector3().crossVectors(axis, dir).y < 0 ? 1 : -1;
    for (const f of [1, 2, 3, 4]) [58, 72, 42].forEach((a, k) => turn(B(`Finger${f}${k || ''}`), axis, (sense * a * Math.PI) / 180));
    const palm = new THREE.Vector3().crossVectors(axis, dir).multiplyScalar(sense).normalize();
    // Thumb: swung under the palm and bent over the bar.
    turn(B('Finger0'), dir, (S === 'L' ? 1 : -1) * 0.25);
    [18, 30, 30].forEach((a, k) => turn(B(`Finger0${k || ''}`), new THREE.Vector3().crossVectors(palm, dir).normalize(), 0 * a));
    const c = new THREE.Vector3();
    let n = 0;
    for (const f of [1, 2, 3, 4]) for (const k of ['', '1', '2']) { c.add(pos(B(`Finger${f}${k}`))); n++; }
    c.multiplyScalar(1 / n).addScaledVector(palm, 0.6);
    const hand = B('Hand');
    const inv = hand.matrixWorld.clone().invert();
    const q = hand.getWorldQuaternion(new THREE.Quaternion()).invert();
    const r = (v, m = 1) => v.toArray().map((x) => +(x * m).toFixed(4));
    grips.push({ at: r(c.applyMatrix4(inv), 0.01), axis: r(axis.applyQuaternion(q)), dir: r(dir.applyQuaternion(q)) });
  }
  return grips;
}
for (const { f, id, tris, own } of JOBS) {
  if (only.length && !only.includes(id)) continue;
  const g = fbx(`${SRC}/fbx/${f}`);
  let mesh;
  g.traverse((o) => { if (o.isSkinnedMesh && !mesh) mesh = o; });
  g.updateMatrixWorld(true);
  const sk = mesh.skeleton;
  const bind = sk.boneInverses.map((m) => m.clone());
  // Which kept bone each original bone collapses into.
  const keep = sk.bones.map((b) => {
    let q = b;
    while (q && !BONES.includes(short(q.name))) q = q.parent;
    return BONES.indexOf(short(q.name));
  });
  // Rest pose of the kept bones, from the bind matrices.
  const world = BONES.map((b) => { let o; g.traverse((x) => { if (x.isBone && short(x.name) === b) o = x; }); return { o, m: o.matrixWorld.clone() }; });
  const parent = world.map(({ o }) => { let q = o.parent; while (q && !(q.isBone && BONES.includes(short(q.name)))) q = q.parent; return q ? BONES.indexOf(short(q.name)) : -1; });
  const rest = world.map((w, i) => {
    const l = parent[i] < 0 ? w.m.clone() : world[parent[i]].m.clone().invert().multiply(w.m);
    const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
    l.decompose(p, q, s);
    return { p, q };
  });
  // Curl the fingers as in the neutral idle, then bake that into the rest mesh.
  const clip = relaxed[/Female/.test(id) ? 'f' : 'm'];
  let grip;
  if (own) grip = closeHands(g, sk);
  else for (const b of sk.bones) if (/Finger/.test(b.name)) {
    const t = clip.tracks.find((x) => x.name.endsWith('.quaternion') && short(x.name.split('.')[0]) === short(b.name));
    if (t) b.quaternion.fromArray(t.values, 0);
  }
  g.updateMatrixWorld(true);
  const G = mesh.geometry;
  const M = sk.bones.map((b, i) => new THREE.Matrix4().multiplyMatrices(b.matrixWorld, bind[i]));
  const N0 = G.attributes.position.count;
  const verts = [];
  const matOf = new Array(N0).fill(0);
  for (const gr of G.groups) for (let i = gr.start; i < gr.start + gr.count; i++) matOf[i] = gr.materialIndex;
  const mats = (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).map((m) => (/opacity|hair|glasses/.test(m.name) ? 'opacity' : /head/.test(m.name) ? 'head' : 'body'));
  const glasses = (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).map((m) => /glasses/.test(m.name));
  const v = new THREE.Vector3(), n = new THREE.Vector3(), acc = new THREE.Vector3(), an = new THREE.Vector3(), t3 = new THREE.Vector3();
  const seen = new Map();
  const index = [];
  for (let i = 0; i < N0; i++) {
    if (glasses[matOf[i]]) continue;
    v.fromBufferAttribute(G.attributes.position, i).applyMatrix4(mesh.bindMatrix);
    n.fromBufferAttribute(G.attributes.normal, i).transformDirection(mesh.bindMatrix);
    acc.set(0, 0, 0); an.set(0, 0, 0);
    const w = new Map();
    let sum = 0;
    for (let k = 0; k < 4; k++) {
      const wt = G.attributes.skinWeight.getComponent(i, k);
      if (!wt) continue;
      const b = G.attributes.skinIndex.getComponent(i, k);
      sum += wt;
      acc.addScaledVector(t3.copy(v).applyMatrix4(M[b]), wt);
      an.addScaledVector(t3.copy(n).transformDirection(M[b]), wt);
      w.set(keep[b], (w.get(keep[b]) ?? 0) + wt);
    }
    acc.multiplyScalar(1 / sum); an.normalize();
    const r = RECT[mats[matOf[i]]];
    const fr = (x) => (x >= 0 && x <= 1 ? x : x - Math.floor(x));
    const uv = [r[0] + fr(G.attributes.uv.getX(i)) * r[2], r[1] + (1 - fr(G.attributes.uv.getY(i))) * r[3]];
    const ws = [...w].sort((a, b) => b[1] - a[1]).slice(0, 4);
    const tot = ws.reduce((a, x) => a + x[1], 0);
    const key = [acc.x.toFixed(2), acc.y.toFixed(2), acc.z.toFixed(2), uv[0].toFixed(4), uv[1].toFixed(4), an.x.toFixed(1), an.y.toFixed(1), an.z.toFixed(1)].join();
    let id2 = seen.get(key);
    if (id2 === undefined) { id2 = verts.length; seen.set(key, id2); verts.push({ p: acc.clone().multiplyScalar(0.01), n: an.clone(), uv, j: [0, 1, 2, 3].map((k) => ws[k]?.[0] ?? 0), w: [0, 1, 2, 3].map((k) => (ws[k] ? ws[k][1] / tot : 0)) }); }
    index.push(id2);
  }
  // Your own body: nothing above the collar.
  if (own) {
    const kept = [];
    const high = (q) => q.j.some((j, k) => (j === 5 || j === 6) && q.w[k] > 0.55);
    for (let i = 0; i < index.length; i += 3) if (![0, 1, 2].some((k) => high(verts[index[i + k]]))) kept.push(index[i], index[i + 1], index[i + 2]);
    index.length = 0;
    index.push(...kept);
  }
  let I = Uint32Array.from(index);
  const nv = verts.length;
  const P = new Float32Array(nv * 3), A = new Float32Array(nv * 5);
  verts.forEach((q, i) => { P.set(q.p.toArray(), i * 3); A.set([...q.n.toArray(), ...q.uv], i * 5); });
  const full = I.length / 3;
  I = MeshoptSimplifier.simplifyWithAttributes(I, P, 3, A, 5, [0.25, 0.25, 0.25, 1.5, 1.5], null, Math.min(tris * 3, I.length), own ? 0.002 : 0.02, [])[0];
  const [order, count] = MeshoptEncoder.reorderMesh(I, true, true);
  const qp = new Uint16Array(count * 4), qn = new Int8Array(count * 4), quv = new Uint16Array(count * 2), qj = new Uint8Array(count * 4), qw = new Uint8Array(count * 4);
  const min = [0, 1, 2].map((c) => Math.min(...verts.map((q) => q.p.getComponent(c))));
  const max = [0, 1, 2].map((c) => Math.max(...verts.map((q) => q.p.getComponent(c))));
  const s = Math.max(...max.map((x, c) => x - min[c])) / 65535;
  const lo = [65535, 65535, 65535], hi = [0, 0, 0];
  verts.forEach((q, i) => {
    const k = order[i];
    if (k === 0xffffffff) return;
    for (let c = 0; c < 3; c++) { const x = Math.round((q.p.getComponent(c) - min[c]) / s); qp[k * 4 + c] = x; lo[c] = Math.min(lo[c], x); hi[c] = Math.max(hi[c], x); qn[k * 4 + c] = Math.round(q.n.getComponent(c) * 127); }
    quv[k * 2] = Math.round(q.uv[0] * 65535); quv[k * 2 + 1] = Math.round(q.uv[1] * 65535);
    const w8 = q.w.map((x) => Math.round(x * 255)); w8[0] += 255 - w8.reduce((a, b) => a + b, 0);
    for (let c = 0; c < 4; c++) { qj[k * 4 + c] = q.j[c]; qw[k * 4 + c] = w8[c]; }
  });
  // GLB
  const chunks = []; let off = 0, fb = 0;
  const J = { asset: { version: '2.0', copyright: 'Microsoft Rocketbox avatar library, MIT licence' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [], meshes: [], accessors: [], bufferViews: [], extensionsUsed: ['EXT_meshopt_compression', 'KHR_mesh_quantization', 'EXT_texture_webp'], extensionsRequired: ['EXT_meshopt_compression', 'KHR_mesh_quantization', 'EXT_texture_webp'] };
  const raw = (d) => { const pad = (4 - (off % 4)) % 4; if (pad) chunks.push(Buffer.alloc(pad)); off += pad; const o = off; chunks.push(Buffer.from(d)); off += d.length; return { buffer: 0, byteOffset: o, byteLength: d.length }; };
  const stream = (a, cnt, stride, mode, target) => { const b = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); const e = raw(MeshoptEncoder.encodeGltfBuffer(b, cnt, stride, mode)); J.bufferViews.push({ buffer: 1, byteOffset: fb, byteLength: b.length, ...(target === 34962 ? { byteStride: stride } : {}), target, extensions: { EXT_meshopt_compression: { ...e, byteStride: stride, count: cnt, mode } } }); fb += Math.ceil(b.length / 4) * 4; return J.bufferViews.length - 1; };
  const at = (a, stride, componentType, type, extra = {}) => J.accessors.push({ bufferView: stream(a, count, stride, 'ATTRIBUTES', 34962), componentType, count, type, ...extra }) - 1;
  const attributes = { POSITION: at(qp, 8, 5123, 'VEC3', { min: lo, max: hi }), NORMAL: at(qn, 4, 5120, 'VEC3', { normalized: true }), TEXCOORD_0: at(quv, 4, 5123, 'VEC2', { normalized: true }), JOINTS_0: at(qj, 4, 5121, 'VEC4'), WEIGHTS_0: at(qw, 4, 5121, 'VEC4', { normalized: true }) };
  const ix = Uint16Array.from(I);
  const indices = J.accessors.push({ bufferView: stream(ix, ix.length, 2, 'TRIANGLES', 34963), componentType: 5123, count: ix.length, type: 'SCALAR' }) - 1;
  J.bufferViews.push(raw(readFileSync(`${SRC}/atlas/${id}.webp`)));
  J.images = [{ mimeType: 'image/webp', bufferView: J.bufferViews.length - 1 }];
  J.textures = [{ extensions: { EXT_texture_webp: { source: 0 } } }];
  J.materials = [{ name: 'person', pbrMetallicRoughness: { baseColorTexture: { index: 0 }, metallicFactor: 0, roughnessFactor: 0.85 }, alphaMode: 'MASK', alphaCutoff: 0.4, doubleSided: true }];
  J.meshes = [{ primitives: [{ attributes, indices, material: 0 }] }];
  const R = (x) => +x.toFixed(5);
  J.nodes = [{ mesh: 0, extras: { ...(grip ? { grip } : {}), offset: min.map(R), scale: s, height: R(max[1]), parent, pos: rest.map((r) => r.p.toArray().map((x) => R(x / 100))), quat: rest.map((r) => r.q.toArray().map(R)) } }];
  J.buffers = [{ byteLength: off }, { byteLength: fb, extensions: { EXT_meshopt_compression: { fallback: true } } }];
  const js = Buffer.from(JSON.stringify(J)); const jp = Buffer.concat([js, Buffer.alloc((4 - (js.length % 4)) % 4, 32)]); const bin = Buffer.concat([...chunks, Buffer.alloc((4 - (off % 4)) % 4)]);
  const h = Buffer.alloc(20); h.write('glTF'); h.writeUInt32LE(2, 4); h.writeUInt32LE(28 + jp.length + bin.length, 8); h.writeUInt32LE(jp.length, 12); h.write('JSON', 16);
  const bh = Buffer.alloc(8); bh.writeUInt32LE(bin.length, 0); bh.write('BIN\0', 4);
  writeFileSync(`${OUT}/${id}.glb`, Buffer.concat([h, jp, bh, bin]));
  console.log(id, `${full} → ${I.length / 3} tris, ${count} verts, ${((28 + jp.length + bin.length) / 1024).toFixed(0)} KB, ${max[1].toFixed(2)} m`, parent.join());
}

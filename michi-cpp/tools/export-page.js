/* Runs inside the page (see export.mjs): SINK and WHAT are set before this text. */
const S = '/src/simulation';
// The very copy of three.js that the game's own modules use.
const threeUrl = (await (await fetch(`${S}/world/buildWorld.ts`)).text()).match(/from\s+"([^"]*three\.js[^"]*)"/)[1];
const THREE = await import(threeUrl);
const post = async (name, body) => (await fetch(`${SINK}/${encodeURIComponent(name)}`, { method: 'POST', body })).text();

const texDone = new Map(), lum = new Map();
/** Store a texture's picture once; returns its file name. */
async function saveTexture(t, max = 1024) {
  if (!t || !t.image) return null;
  const key = t.source.uuid + max;
  if (!texDone.has(key))
    texDone.set(key, (async () => {
      const im = t.image;
      const w0 = im.width ?? im.videoWidth, h0 = im.height;
      const k = Math.min(1, max / Math.max(w0, h0));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(w0 * k));
      c.height = Math.max(1, Math.round(h0 * k));
      const g = c.getContext('2d', { willReadFrequently: true });
      if (im.data) {
        const d = new ImageData(new Uint8ClampedArray(im.data.buffer, im.data.byteOffset, im.data.byteLength), w0, h0);
        g.putImageData(d, 0, 0);
      } else g.drawImage(im, 0, 0, c.width, c.height);
      const px = g.getImageData(0, 0, c.width, c.height).data;
      let alpha = false;
      for (let i = 3; i < px.length; i += 4) if (px[i] < 250) { alpha = true; break; }
      let sum = 0, cnt = 0;
      for (let i = 0; i < px.length; i += 52) if (px[i + 3] > 128) sum += px[i] * 0.3 + px[i + 1] * 0.6 + px[i + 2] * 0.1, cnt++;
      lum.set(key, cnt ? sum / cnt / 255 : 1);
      const small = c.width * c.height < 40000;
      const type = alpha || small ? 'png' : 'jpg';
      const blob = await new Promise((r) => c.toBlob(r, type === 'png' ? 'image/png' : 'image/jpeg', 0.93));
      return post(`tex.${type}`, blob);
    })());
  return texDone.get(key);
}

/** One file: a JSON header (length first) and the raw numbers it points to. */
class Pack {
  mats = []; matId = new Map(); geos = []; geoId = new Map(); nodes = []; meshes = []; chunks = []; size = 0; extra = {};
  put(arr) {
    const b = new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength);
    const at = this.size;
    this.chunks.push(b.slice());
    this.size += b.length;
    const pad = (4 - (this.size % 4)) % 4;
    if (pad) { this.chunks.push(new Uint8Array(pad)); this.size += pad; }
    return at;
  }
  attr(g, name, n) {
    const a = g.attributes[name];
    if (!a) return -1;
    const out = new Float32Array(a.count * n);
    for (let i = 0; i < a.count; i++) for (let c = 0; c < n; c++) out[i * n + c] = c < a.itemSize ? a.getComponent(i, c) : 1;
    return this.put(out);
  }
  async mat(m, tag = '') {
    const key = m.uuid + tag;
    if (this.matId.has(key)) return this.matId.get(key);
    const i = this.mats.length;
    this.matId.set(key, i);
    const o = { name: m.name || '', tag: tag || TAGS.get(m) || '', type: m.type };
    this.mats.push(o);
    o.color = m.color ? m.color.toArray() : [1, 1, 1];
    o.roughness = m.roughness ?? 1; o.metalness = m.metalness ?? 0;
    o.opacity = m.opacity; o.transparent = m.transparent; o.alphaTest = m.alphaTest; o.side = m.side;
    o.depthWrite = m.depthWrite; o.vertexColors = !!m.vertexColors; o.additive = m.blending === THREE.AdditiveBlending;
    o.polygonOffset = m.polygonOffset ? m.polygonOffsetFactor : 0;
    o.clearcoat = m.clearcoat ?? 0; o.clearcoatRoughness = m.clearcoatRoughness ?? 0;
    o.emissive = m.emissive ? m.emissive.toArray() : [0, 0, 0]; o.emissiveIntensity = m.emissiveIntensity ?? 1;
    o.normalScale = m.normalScale ? m.normalScale.x : 1;
    const maps = { map: 'map', normalMap: 'normalMap', orm: m.roughnessMap ? 'roughnessMap' : 'metalnessMap', emissiveMap: 'emissiveMap' };
    for (const [k, src] of Object.entries(maps)) {
      const t = m[src];
      if (!t || !t.image) continue;
      o[k] = await saveTexture(t);
      if (k === 'map' && m.alphaTest > 0.39) o.mapLum = lum.get(t.source.uuid + 1024);
      if (k === 'map') o.surface = SURFACES.get(t.source) ?? '';
      t.updateMatrix();
      const e = t.matrix.elements;
      o[`${k}Uv`] = [e[0], e[3], e[6], e[1], e[4], e[7]];
      o[`${k}Flip`] = t.flipY;
      o[`${k}Wrap`] = t.wrapS === THREE.RepeatWrapping ? 1 : t.wrapS === THREE.MirroredRepeatWrapping ? 2 : 0;
      o[`${k}Aniso`] = t.anisotropy;
    }
    const n = NIGHT.get(m);
    if (n) o.night = n;
    if (SNOW.has(m)) o.snow = true;
    return i;
  }
  geo(g, opt = {}) {
    if (this.geoId.has(g)) return this.geoId.get(g);
    const i = this.geos.length;
    this.geoId.set(g, i);
    if (!g.attributes.normal) g.computeVertexNormals();
    const n = g.attributes.position.count;
    const o = { n, pos: this.attr(g, 'position', 3), nor: this.attr(g, 'normal', 3), uv: this.attr(g, 'uv', 2), col: this.attr(g, 'color', 4), steer: this.attr(g, 'aSteer', 1) };
    if (g.attributes.skinIndex) { o.ji = this.attr(g, 'skinIndex', 4); o.jw = this.attr(g, 'skinWeight', 4); }
    const idx = g.index ? Uint32Array.from(g.index.array) : null;
    o.ni = idx ? idx.length : 0;
    o.idx = idx ? this.put(idx) : -1;
    o.groups = g.groups.length ? g.groups.map((q) => [q.start, q.count, q.materialIndex]) : null;
    this.geos.push(o);
    return i;
  }
  /** node: index into nodes (or -1 = world). */
  async mesh(node, g, m, matrix, extra = {}) {
    const geo = this.geo(g);
    const mats = Array.isArray(m) ? m : [m];
    const rec = { node, geo, mats: [], m: Array.from(matrix.elements), ...extra };
    for (const q of mats) rec.mats.push(await this.mat(q));
    this.meshes.push(rec);
    return rec;
  }
  async save(name) {
    const head = new TextEncoder().encode(JSON.stringify({ mats: this.mats, geos: this.geos, nodes: this.nodes, meshes: this.meshes, extra: this.extra }));
    const padded = Math.ceil(head.length / 4) * 4;
    const all = new Uint8Array(4 + padded + this.size).fill(32, 0, 4 + padded);
    new DataView(all.buffer).setUint32(0, padded, true);
    all.set(head, 4);
    let o = 4 + padded;
    for (const c of this.chunks) { all.set(c, o); o += c.length; }
    await post(name, all);
  }
}
// The five maps: the driving school keeps the plain names, and its map.json also holds what all maps share.
const PLACE = { 'jp-school-01': '', 'jp-urban-01': '_town', 'jp-country-01': '_country', 'jp-city-01': '_city', 'jp-oldtown-01': '_old' }[MAP];
const TAGS = new Map(), SURFACES = new Map(), NIGHT = new Map(), SNOW = new Set();

const { Town } = await import(`${S}/town.ts`);
const { ensureRealVehicles, ensureDetailed, REAL_DEFS } = await import(`${S}/vehicles/realVehicles.ts`);
const { loadRealProps } = await import(`${S}/world/realProps.ts`);
const mats0 = (root) => { const s = new Set(); root.traverse((o) => { if (o.isMesh) for (const m of [].concat(o.material)) s.add(m); }); return s; };
const plain = (g, keepUv) => { const n = g.index ? g.toNonIndexed() : g; return n; };

/** Meshes of `root`, joined per material under the nearest named (moving) part. */
async function tree(pack, root, named, tagOf = () => ({})) {
  root.updateMatrixWorld(true);
  const inv = new Map();
  const visit = async (o, node, base) => {
    if (named.has(o)) {
      const local = base.clone().invert().multiply(o.matrixWorld);
      const p = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3();
      local.decompose(p, q, s);
      pack.nodes.push({ name: named.get(o), parent: node, p: p.toArray(), q: q.toArray(), s: s.toArray() });
      node = pack.nodes.length - 1;
      base = o.matrixWorld.clone();
    } else if (!o.visible) return;
    if (o.isMesh && !(o.material?.userData?.rider)) await pack.mesh(node, o.geometry, o.material, base.clone().invert().multiply(o.matrixWorld), { cast: o.castShadow, ...tagOf(o) });
    for (const c of o.children) await visit(c, node, base);
  };
  await visit(root, -1, new THREE.Matrix4());
}

if (WHAT === 'world') {
  await ensureRealVehicles();
  await loadRealProps();
  const T = await import(`${S}/world/textures.ts`);
  const TR = await import(`${S}/world/trees.ts`);
  for (const [n, f] of [['asphalt', T.asphaltTexture], ['paving', T.pavingTexture], ['lot', T.lotTexture], ['grass', T.grassTexture], ['paddy', T.paddyTexture], ['field', T.fieldTexture], ['concrete', T.concreteTexture], ['bark', TR.barkTexture], ['bark', () => TR.barkTexture(true)]]) if (f) SURFACES.set(f().source, n);
  const { buildWorld } = await import(`${S}/world/buildWorld.ts`);
  const e = new Town(MAP);
  const w = buildWorld(e, { shadows: true, grass: 0 });
  if (![...mats0(w.root)].some((m) => SURFACES.get(m.map?.source) === 'asphalt')) throw new Error('Surfaces are not recognised: a file changed while vite was running. Restart it.');
  // Lamps are recognised by when they light up: compare each material's rhythm with the signals' own.
  const mats = new Set();
  w.root.traverse((o) => { if (o.isMesh) for (const m of [].concat(o.material)) mats.add(m); });
  const glow = [...mats].filter((m) => m.emissive);
  const snap = () => glow.map((m) => m.emissiveIntensity);
  const night = {};
  for (const t of ['day', 'dusk', 'night']) { w.setEnvironment({ timeOfDay: t, weather: 'clear' }); night[t] = snap(); }
  glow.forEach((m, i) => { if (new Set([night.day[i], night.dusk[i], night.night[i]]).size > 1) NIGHT.set(m, [night.day[i], night.dusk[i], night.night[i]]); });
  const look = [...mats].map((m) => [m, m.map, m.color?.getHex()]);
  w.setEnvironment({ timeOfDay: 'day', weather: 'snow', intensity: 1 });
  for (const [m, map, c] of look) if (m.color && (m.map !== map || m.color.getHex() !== c)) SNOW.add(m);
  w.setEnvironment({ timeOfDay: 'day', weather: 'clear' });
  const times = Array.from({ length: 420 }, (_, i) => i * 0.5 + 0.05);
  const rhythm = new Map(glow.map((m) => [m, '']));
  const names = new Map();
  const add = (key, f) => { const s = times.map((t) => (f(t) ? 1 : 0)).join(''); if (s.includes('1') && s.includes('0')) names.set(s, [...(names.get(s) ?? []), key]); };
  for (const t of times) { w.update(t); for (const m of glow) rhythm.set(m, rhythm.get(m) + (m.emissiveIntensity > 1 ? 1 : 0)); }
  for (const [id, c] of e.signals) for (const g of ['A', 'B']) {
    for (const a of ['green', 'yellow', 'red']) add(`${id}|${g}|${a}`, (t) => c.aspect(g, t) === a);
    if (c.hasArrow) add(`${id}|${g}|arrow`, (t) => c.rightArrow(g, t));
    if (c.allArrows) add(`${id}|${g}|ahead`, (t) => c.aheadArrow(g, t));
  }
  e.walkways.links.forEach((l, i) => { if (l.signal) for (const a of ['stop', 'walk']) add(`ped|${i}|${a}`, (t) => { const st = e.walkways.signalFor(l, e.signals, t); return a === 'stop' ? st === 'dont_walk' : st === 'walk' || (st === 'flash' && Math.floor(t * 2) % 2 === 0); }); });
  add('flash|A|yellow', (t) => t % 1 < 0.5);
  let tagged = 0;
  for (const m of glow) { const n = names.get(rhythm.get(m)); if (n) { const want = m.emissiveMap && !m.userData.round ? n.find((k) => /ped|arrow|ahead/.test(k)) : n[0]; TAGS.set(m, want ?? n[0]); tagged++; } }
  // Push-button lamps idle: find them by place instead.
  console.log('lamps recognised', tagged, 'of', glow.filter((m) => rhythm.get(m).includes('1') && rhythm.get(m).includes('0')).length);
  w.update(0);
  const p = new Pack();
  const M = new THREE.Matrix4(), C = new THREE.Color();
  w.root.updateMatrixWorld(true);
  const list = [];
  w.root.traverse((o) => { if (o.isMesh) list.push(o); });
  let skipped = 0;
  for (const o of list) {
    const m0 = [].concat(o.material)[0];
    if (m0.blending === THREE.AdditiveBlending) { skipped++; continue; }
    let hid = false;
    for (let q = o; q; q = q.parent) if (!q.visible) hid = true;
    if (hid) continue;
    const extra = { cast: o.castShadow };
    if (o.userData.curveMirror) extra.curveMirror = true;
    if (o.isInstancedMesh) {
      const a = new Float32Array(o.count * 16), c = o.instanceColor ? new Float32Array(o.count * 3) : null;
      for (let i = 0; i < o.count; i++) {
        o.getMatrixAt(i, M);
        M.premultiply(o.matrixWorld).toArray(a, i * 16);
        if (c) { o.getColorAt(i, C); C.toArray(c, i * 3); }
      }
      extra.inst = p.put(a); extra.count = o.count; extra.tint = c ? p.put(c) : -1;
      await p.mesh(-1, o.geometry, o.material, new THREE.Matrix4(), extra);
    } else await p.mesh(-1, o.geometry, o.material, o.matrixWorld, extra);
  }
  p.extra = { lamps: w.lamps, mirrors: w.curveMirrors.map((c) => c.pos.toArray()) };
  console.log('meshes', p.meshes.length, 'materials', p.mats.length, 'glow skipped', skipped);
  await p.save(`world${PLACE}.pk`);
}

if (WHAT === 'map') {
  const e = new Town(MAP);
  const net = e.network;
  const { VEHICLE_MODELS, kindOf } = await import(`${S}/vehicles/catalog.ts`);
  const { isTwoWheeler } = await import(`${S}/vehicles/vehicleModel.ts`);
  const L = await import(`${S}/lessons/lessons.ts`);
  const Q = await import(`${S}/lessons/quiz.ts`);
  const { TOURS } = await import(`${S}/lessons/tours.ts`);
  const { junctionNames } = await import(`${S}/maps/junctionNames.ts`);
  const RU = await import(`${S}/rules/japaneseRules.ts`);
  const out = {
    map: net.map, names: Object.fromEntries(junctionNames(net.map)),
    roads: net.roads, corners: net.corners.map((c) => ({ ...c, ix: c.ix.def.id })),
    intersections: net.intersections.map((i) => ({ id: i.def.id, def: i.def, halfX: i.halfX, halfZ: i.halfZ, coreX: i.coreX, coreZ: i.coreZ, arms: [...i.arms], roads: i.roads.map((r) => r.def.id) })),
    approaches: net.controlApproaches, crosswalks: net.crosswalks, rivers: net.rivers, blocks: net.blocks,
    lanes: e.laneGraph.elements.map((l) => ({ ...l, approach: l.approach?.id })),
    obstacles: e.layout.obstacles.all, bays: e.layout.parkingBays, services: e.layout.services, entrances: e.layout.entrances, buildings: e.layout.buildings.map((b) => ({ ...b })),
    props: e.layout.props.filter((p) => !/tree|hedge/.test(p.kind)),
    rules: RU.RULES, fines: RU.FINES_BY_CLASS, advice: RU.RULE_ADVICE,
    groundAreas: e.layout.groundAreas,
    course: e.course.pieces.map((c) => ({ def: c.def, length: c.line.length, cum: c.line.cum })),
    links: e.walkways.links, pedPaths: Object.fromEntries(Object.entries(e.walkways).filter(([k, v]) => Array.isArray(v) && k !== 'peds' && k !== 'links')),
    vehicles: VEHICLE_MODELS.map((v) => ({ ...v, kind: kindOf(v) })),
    lessons: { ...Object.fromEntries(Object.entries(L).filter(([, v]) => typeof v !== 'function')), TOURS }, quiz: Object.fromEntries(L.LESSONS.filter((l) => l.quiz && l.stage !== '検定').map((l) => [l.id, Q.allFor(l.id)])),
  };
  if (PLACE) for (const k of ['rules', 'fines', 'advice', 'vehicles', 'lessons', 'quiz']) delete out[k];
  const RS = await import(`${S}/world/roadSigns.ts`);
  if (!PLACE) { // the pictures of the signs for the theory questions
    out.signNames = RS.SIGN_NAMES;
    await post('signs.png', await new Promise((r) => RS.signSheet().toBlob(r)));
  }
  await post(`map${PLACE}.json`, JSON.stringify(out, (k, v) => (v instanceof Set ? [...v] : v instanceof Map ? Object.fromEntries(v) : v)));
}

const PR = await import(`${S}/world/PeopleRenderer.ts`);
const RR = await import(`${S}/world/RiderRenderer.ts`);
/** The bones of a seated person for a list of states, one row of 23 3×4 matrices each (vehicle frame). */
async function bakeRider(p, spec, states, a) {
  const r = new RR.RiderRenderer([spec], false, a);
  const n = PR.N_BONES * 12;
  const all = new Float32Array(n * states.length);
  const me = r.riders[0];
  const hel = me.helmet ? new Float32Array(16 * states.length) : null;
  const I = new THREE.Matrix4();
  states.forEach((s, i) => {
    r.begin();
    if (s.stopped !== undefined) me.stop = s.stopped;
    r.draw(0, { matrix: I, speed: s.stopped ? 0 : 5, crank: 0, steer: 0, look: 0, ...s }, 0);
    all.set(r.batches[0].data.subarray(0, n), i * n);
    if (hel) hel.set(r.helmets[me.helmet].shell.instanceMatrix.array.subarray(0, 16), i * 16);
  });
  const person = [...a.people].find(([, v]) => v === me.person)[0];
  return { person, tint: me.tint.toArray(), helmet: me.helmet, helmetColor: me.helmetColor.toArray(), bones: p.put(all), helmets: hel ? p.put(hel) : -1, frames: states.length };
}
const CRANKS = Array.from({ length: 16 }, (_, i) => ({ crank: (i / 16) * Math.PI * 2, stopped: 0 }));

if (WHAT === 'vehicles') {
  await ensureRealVehicles();
  await Promise.all(Object.keys(REAL_DEFS).map((i) => ensureDetailed(i)));
  const { VEHICLE_MODELS } = await import(`${S}/vehicles/catalog.ts`);
  const VM = await import(`${S}/vehicles/vehicleModel.ts`);
  const { CarInterior } = await import(`${S}/vehicles/interior.ts`);
  const { buildRiderView } = await import(`${S}/vehicles/riderView.ts`);
  const LC = await import(`${S}/vehicles/lightCabin.ts`);
  const a = await PR.loadOwnBody();
  const STEER = Array.from({ length: 21 }, (_, i) => i / 10 - 1);
  for (const v of VEHICLE_MODELS) {
    if (ONLY && !ONLY.split(',').includes(v.id)) continue;
    TAGS.clear();
    const bike = VM.isTwoWheeler(v);
    const car = VM.buildVehicleModel(v, '#ffffff', { lights: true });
    const p = new Pack();
    const named = new Map([[car.body, 'body']]);
    car.wheels.forEach((w, i) => named.set(w.mesh, `wheel${w.front ? 'F' : 'R'}${i}`));
    car.frontWheelPivots.forEach((q, i) => named.set(q, `pivot${i}`));
    const tag = (m, t) => m && TAGS.set(m, t);
    car.root.traverse((o) => { if (o.isMesh) for (const m of [].concat(o.material)) if (['paint', 'head', 'tail', 'reverse', 'blinkL', 'blinkR', 'glass', 'plate'].includes(m.name)) tag(m, m.name); });
    tag(car.brakeLights, 'tail'); tag(car.reverseLights, 'reverse'); tag(car.headLights, 'head'); tag(car.blinkers.left, 'blinkL'); tag(car.blinkers.right, 'blinkR'); tag(car.glass, 'glass');
    const e = v.params;
    const x = { id: v.id, bike };
    const mk = () => { const t = new THREE.CanvasTexture(document.createElement('canvas')); t.image.width = t.image.height = 2; return t; };
    if (bike) {
      const kind = car.root.userData.bikeKind, pose = car.root.userData.riderPose;
      const bm = car.root.userData.barMirrors ?? [];
      const mt = bm.map(mk);
      const view = buildRiderView(car, mt);
      if (car.root.userData.crank) named.set(car.root.userData.crank, 'crank');
      if (view) {
        view.setVisible(true);
        view.update(0, 80, true);
        named.set(view.group, 'riderView');
        car.body.children.filter((c) => c.isGroup && c.visible && c !== view.group).forEach((c) => { let own = false; c.traverse((o) => { if (o.userData.mirrorGlass || (o.material?.map?.isCanvasTexture && o.material.type === 'MeshBasicMaterial')) own = true; }); if (own && !named.has(c) && c.name !== 'realShell' && !c.getObjectById(view.group.id)) named.set(c, 'riderFixed'); });
        for (const g of [car.root]) g.traverse((o) => { if (!o.isMesh) return; const k = mt.indexOf(o.material.map); if (k >= 0) tag(o.material, `mirror${k + 1}`); else if (o.material.type === 'MeshBasicMaterial' && o.material.map?.isCanvasTexture) tag(o.material, 'gauge'); });
      }
      x.mirrors = bm.map((m) => m.toArray());
      x.axis = { p: pose.axis.p.toArray(), d: pose.axis.d.toArray() };
      const cycle = kind === 'bicycle' || kind === 'ebike';
      const eye = new THREE.Vector3(-e.driverEye.right, e.cgHeight + e.driverEye.up, e.driverEye.forward);
      const outs = [...(cycle ? CRANKS : [{ stopped: 0 }]), { stopped: 1 }];
      x.rider = await bakeRider(p, { kind, pose, look: 1 }, outs, a);
      const maxS = v.params.maxSteerAngle;
      x.own = await bakeRider(p, { kind, pose, look: 0, person: 'Driver', gloves: !cycle, eye }, STEER.map((s) => ({ steer: s * maxS, stopped: 0, crank: 0.6 })), a);
      x.gloves = !cycle;
      x.eye = eye.toArray();
      x.kind = kind;
    } else {
      const it = new CarInterior(e, car, { rear: mk(), side: car.mirrors.map(mk) });
      const st = { speedKmh: 0, throttle: 0, steerInput: 0, gear: 'D', headlights: false, indicator: null, rpm: 800, odoKm: 0, fuel: 0.7 };
      try { it.update(st, 1e6); } catch (err) { console.log('cluster', v.id, String(err)); }
      it.group.traverse((o) => { if (!o.isMesh) return; const m = o.material; if (m.map === it.cluster.tex || m.emissiveMap === it.cluster.tex) tag(m, 'cluster'); if (m.map === it.screen.tex || m.emissiveMap === it.screen.tex) tag(m, 'screen'); });
      it.mirrorPlanes.forEach((m, i) => { m.material = m.material.clone(); tag(m.material, `mirror${i}`); });
      x.cluster = [it.cluster.canvas.width, it.cluster.canvas.height];
      x.screen = [it.screen.canvas.width, it.screen.canvas.height];
      x.theme = it.theme;
      car.body.add(it.group);
      named.set(it.group, 'interior'); named.set(it.wheel, 'steering');
      const windows = LC.windowBounds(car);
      const eyeOut = LC.driverEyeOf(car.style, e.cgToFront, -e.cgToRear, windows);
      LC.addMissingCabin(car, eyeOut, windows);
      if (car.exterior) { named.set(car.exterior.shell, 'shell'); car.exterior.procedural.forEach((o) => named.set(o, 'proc')); }
      x.eye = it.eye.toArray();
      const hands = STEER.map((s) => { it.update({ ...st, steerInput: s }, 0); return { hands: it.hands(), stopped: 0 }; });
      x.own = await bakeRider(p, RR.driverSpec(it), hands, a);
      it.update(st, 0);
      const seat = RR.motoristSpec(eyeOut, 0);
      x.outside = await bakeRider(p, { ...seat, person: 'Male_Adult_02' }, [{}], a);
      const looks = [-0.7, -0.35, 0, 0.35, 0.7].map((look) => ({ look }));
      x.teacher = await bakeRider(p, RR.instructorSpec(it), looks, a);
      x.teacherOutside = await bakeRider(p, RR.instructorSpec({ eye: eyeOut, feet: seat.pose.feet }), looks, a);
      x.mirrors = car.mirrors.map((m) => m.toArray());
      const pr = car.profile;
      x.profile = { roof: pr.roof, zc: pr.zc, length: pr.length, width: pr.width, bumperTop: pr.bumperTop };
    }
    if (car.exterior) for (const o of [car.exterior.shell, ...car.exterior.procedural]) o.visible = true;
    await tree(p, car.root, named);
    p.extra = x;
    await p.save(`veh_${v.id}.pk`);
  }
}

if (WHAT === 'ai') {
  await ensureRealVehicles();
  const CI = await import(`${S}/vehicles/carInstancing.ts`);
  const { aiSpec } = await import(`${S}/vehicles/carModel.ts`);
  const { buildBikeModel } = await import(`${S}/vehicles/bikeModel.ts`);
  const HV = await import(`${S}/vehicles/heavyVehicles.ts`);
  const { CAR_STYLE_DIMS } = await import(`${S}/traffic/styles.ts`);
  const T = await import(`${S}/world/textures.ts`);
  const a = await PR.loadPeople();
  const p = new Pack();
  const types = [];
  for (const [style, real] of [['bicycle'], ['bicycle', 'citybike'], ['bicycle', 'ebike'], ['scooter'], ['motorcycle'], ['sport'], ['cruiser'], ['sedan'], ['hatch'], ['liftback'], ['wagon'], ['kei'],
    // public roads
    ['taxi'], ['minivan'], ['suv'], ['kei_van'], ['kei_truck'], ['sports', 'silvia'], ['sports', 'mr2'], ['bus'], ['minibus'], ['truck'], ['ambulance'], ['police']]) {
    const two = ['bicycle', 'scooter', 'motorcycle', 'sport', 'cruiser'].includes(style);
    const kind = real === 'ebike' ? 'ebike' : style;
    const d = CAR_STYLE_DIMS[style] ?? { length: 4.69, width: 1.8 };
    const heavy = HV.isHeavy(style);
    const spec = two || heavy ? null : aiSpec(style === 'police' ? 'sedan' : style, d.length, d.width);
    if (real === 'silvia') spec.frontAxle = 1.2625, spec.rearAxle = -1.2625;
    const parts = two ? CI.bikeParts(kind, real) : heavy ? CI.heavyParts(style) : style === 'police' ? CI.patrolParts() : CI.carParts(spec, real);
    const t = { style, real: real ?? '', two, length: d.length, width: d.width, riders: [], teachers: [] };
    p.nodes.push({ name: `${style}|${real ?? ''}`, parent: -1, p: [0, 0, 0], q: [0, 0, 0, 1], s: [1, 1, 1] });
    for (const q of parts) {
      if (q.material.userData?.rider) continue;
      TAGS.set(q.material, q.role === 'static' ? (q.material.name === 'glass' ? 'glass' : '') : q.role);
      await p.mesh(p.nodes.length - 1, q.geometry, q.material, new THREE.Matrix4(), { role: q.role, cast: q.role === 'paint' || q.role === 'static' });
    }
    if (two) {
      const pose = buildBikeModel(kind, '#fff', { lights: false, rider: false, light: true, real }).root.userData.riderPose;
      const cycle = kind === 'bicycle' || kind === 'ebike';
      for (let look = 0; look < 4; look++) t.riders.push(await bakeRider(p, { kind, pose, look }, [...(cycle ? CRANKS : [{ stopped: 0 }]), { stopped: 1 }], a));
    } else {
      const eye = heavy ? HV.heavyEyeOf(style) : CI.carEye(spec, real);
      for (let look = 0; look < 4; look++) t.riders.push(await bakeRider(p, RR.motoristSpec(eye, look), [{}], a));
      if (!heavy) t.teachers.push(await bakeRider(p, RR.instructorSpec({ eye, feet: RR.motoristSpec(eye, 0).pose.feet }), [{}], a));
    }
    types.push(t);
  }
  // The training car's roof sign.
  p.nodes.push({ name: 'sign', parent: -1, p: [0, 0, 0], q: [0, 0, 0, 1], s: [1, 1, 1] });
  const w = new THREE.MeshStandardMaterial({ color: '#ffffff' });
  const sc = document.createElement('canvas');
  sc.width = 256; sc.height = 64;
  const sg = sc.getContext('2d');
  sg.fillStyle = '#ffffff'; sg.fillRect(0, 0, 256, 64);
  sg.fillStyle = '#1b3f8f'; sg.fillRect(0, 0, 256, 10); sg.fillRect(0, 54, 256, 10);
  sg.fillStyle = '#c0161d'; sg.font = 'bold 40px "Hiragino Sans", "Yu Gothic", sans-serif'; sg.textAlign = 'center'; sg.textBaseline = 'middle';
  sg.fillText('教 習 車', 128, 33);
  const st = new THREE.CanvasTexture(sc); st.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.MeshStandardMaterial({ map: st });
  await p.mesh(p.nodes.length - 1, new THREE.BoxGeometry(0.72, 0.2, 0.16), [w, w, w, w, s, s], new THREE.Matrix4(), { cast: true });
  p.extra = { types };
  await p.save('ai.pk');
}

if (WHAT === 'people') {
  const a = await PR.loadOwnBody();
  const p = new Pack();
  const people = [];
  const N = PR.N_BONES;
  const V = THREE.Vector3, Q4 = THREE.Quaternion;
  const E = new THREE.Euler(), qa = new Q4(), qb = new Q4();
  const lerpY = (c, u) => { const f = (((u % 1) + 1) % 1) * c.n, i = Math.floor(f) % c.n, t = f - Math.floor(f); return c.y[i] * (1 - t) + c.y[(i + 1) % c.n] * t; };
  for (const [id, q] of a.people) {
    const sex = /Female/.test(id) ? 'f' : 'm';
    const child = /Child/.test(id);
    const mat = new THREE.MeshStandardMaterial({ map: q.map, roughness: 0.85, alphaTest: 0.4, side: THREE.DoubleSide });
    p.nodes.push({ name: id, parent: -1, p: [0, 0, 0], q: [0, 0, 0, 1], s: [1, 1, 1] });
    await p.mesh(p.nodes.length - 1, q.geometry, mat, new THREE.Matrix4(), { cast: true });
    const clips = {};
    const bake = (name, clip, frames, tune) => {
      const c = a.clips[`${sex}_${clip}`];
      if (!c) return;
      const out = new Float32Array(frames * N * 12), hands = new Float32Array(frames * 9);
      for (let f = 0; f < frames; f++) {
        const P = [], Q = [], u = f / frames;
        for (let b = 0; b < N; b++) {
          PR.sampleClip(c, u, b, qa);
          const par = q.parent[b];
          if (par < 0) { P[b] = new V(0, (q.pos[0].y * lerpY(c, u)) / (sex === 'f' ? 0.919 : 0.895), 0); Q[b] = qa.clone(); }
          else {
            P[b] = q.pos[b].clone().applyQuaternion(Q[par]).add(P[par]);
            Q[b] = Q[par].clone().multiply(qa);
            const [rx, ry] = tune ? tune(b, u) : [0, 0];
            if (rx || ry) Q[b].premultiply(qb.setFromEuler(E.set(rx, ry, 0, 'YXZ')));
          }
          const e = new THREE.Matrix4().compose(P[b], Q[b], new V(1, 1, 1)).multiply(q.inv[b]).elements;
          for (let r = 0; r < 3; r++) for (let k = 0; k < 4; k++) out[(f * N + b) * 12 + r * 4 + k] = e[r + k * 4];
        }
        hands.set([...P[18].toArray(), ...P[6].toArray(), ...P[4].toArray()], f * 9);
      }
      clips[name] = { bones: p.put(out), marks: p.put(hands), n: frames, dur: c.dur, stride: c.stride };
    };
    if (id !== 'Driver') {
      const old = ['Business_Female_02', 'Female_Adult_14', 'Male_Adult_03', 'Business_Male_07'].includes(id);
      const stoop = (b) => (old ? (b === 2 || b === 4 ? [0.12, 0] : b === 5 ? [-0.14, 0] : [0, 0]) : [0, 0]);
      bake('walk', old ? 'slow' : 'walk', 28, stoop);
      bake('run', 'run', 20);
      bake('idle', 'idle', 24, stoop);
      // Waiting at the kerb: everybody looks right and left (traffic comes from the right first).
      bake('wait', 'look', 40, (b, u) => { const [x] = stoop(b); const s = Math.sin(u * Math.PI * 2); return [x, b === 6 ? -Math.sign(s) * Math.min(1, Math.abs(s) * 1.6) * 0.7 : 0]; });
      bake('phone', 'phone', 24);
      if (child) bake('cross', 'walk', 28, (b) => (b === 16 ? [-2.75, 0] : [0, 0]));
      const umb = (b) => (b === 16 ? [-0.45, 0] : b === 17 ? [-1.7, 0] : stoop(b));
      bake('walkU', old ? 'slow' : 'walk', 28, umb);
      bake('idleU', 'idle', 24, umb);
    }
    people.push({ id, height: q.height, sex, child, clips });
  }
  const { mergeGeometries } = await import('/node_modules/.vite/deps/three_examples_jsm_utils_BufferGeometryUtils__js.js').catch(() => ({}));
  const prop = async (name, gs, color, rough) => {
    p.nodes.push({ name, parent: -1, p: [0, 0, 0], q: [0, 0, 0, 1], s: [1, 1, 1] });
    const m = new THREE.MeshStandardMaterial({ color, roughness: rough, side: THREE.DoubleSide });
    for (const g of gs) await p.mesh(p.nodes.length - 1, g, m, new THREE.Matrix4(), { cast: true });
  };
  await prop('bag', [new THREE.BoxGeometry(0.24, 0.27, 0.15)], '#b3202a', 0.45);
  await prop('cap', [new THREE.SphereGeometry(0.112, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.5).scale(0.95, 0.85, 1.1), new THREE.CylinderGeometry(0.13, 0.135, 0.012, 18).scale(0.9, 1, 1.25).translate(0, 0.004, 0.035)], '#f5d21c', 0.6);
  await prop('cane', [new THREE.CylinderGeometry(0.009, 0.008, 0.8, 8).translate(0, -0.4, 0)], '#4a3423', 0.6);
  await prop('phone', [new THREE.BoxGeometry(0.068, 0.135, 0.01)], '#101214', 0.3);
  await prop('umbrella', [new THREE.ConeGeometry(0.55, 0.24, 16, 1, true).translate(0, 0.86, 0), new THREE.CylinderGeometry(0.009, 0.009, 0.95, 6).translate(0, 0.42, 0)], '#f2f2f2', 0.6);
  // Helmets for the riders.
  const probe = new RR.RiderRenderer([], false, a);
  for (const k of ['full', 'jet', 'cycle']) for (const part of ['shell', 'dark']) {
    const im = probe.helmets[k][part];
    p.nodes.push({ name: `helmet_${k}_${part}`, parent: -1, p: [0, 0, 0], q: [0, 0, 0, 1], s: [1, 1, 1] });
    await p.mesh(p.nodes.length - 1, im.geometry, im.material, new THREE.Matrix4(), { cast: true });
  }
  p.extra = { people };
  await p.save('people.pk');
}

if (WHAT === 'police') {
  await ensureRealVehicles();
  const a = await PR.loadPeople();
  const { buildPatrolCar } = await import(`${S}/world/patrolCar.ts`);
  const { carEye } = await import(`${S}/vehicles/carInstancing.ts`);
  const { aiSpec } = await import(`${S}/vehicles/carModel.ts`);
  const car = buildPatrolCar(4.69, 1.8);
  const p = new Pack();
  const named = new Map([[car.body, 'body']]);
  car.wheels.forEach((w, i) => named.set(w.mesh, `wheel${w.front ? 'F' : 'R'}${i}`));
  car.frontWheelPivots.forEach((q, i) => named.set(q, `pivot${i}`));
  car.root.traverse((o) => { if (o.isMesh) for (const m of [].concat(o.material)) if (/^bar\d$/.test(m.name)) TAGS.set(m, m.name); });
  if (car.headLights) TAGS.set(car.headLights, 'head');
  if (car.brakeLights) TAGS.set(car.brakeLights, 'tail');
  await tree(p, car.root, named);
  p.extra = { driver: await bakeRider(p, RR.motoristSpec(carEye(aiSpec('sedan', 4.69, 1.8)), 0), [{}], a) };
  await p.save('police.pk');
}

if (WHAT === 'train') {
  const { buildTrainCar, TRAIN, TRAINS } = await import(`${S}/world/train.ts`);
  const p = new Pack();
  for (const kind of TRAINS) {
    const car = buildTrainCar(kind);
    for (const o of car.children) if (/^train/.test(o.material.name)) TAGS.set(o.material, o.material.name);
    await tree(p, car, new Map([[car, kind]]));
  }
  p.extra = { length: TRAIN.length, width: TRAIN.width };
  await p.save('train.pk');
}

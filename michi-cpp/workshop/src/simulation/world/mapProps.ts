import { allRails, along, openFor, railHeight, railCuts, railFence, railHalf, railOut, railPath, railPieces, railPiers, toRail } from './railway';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { MapDef, RailwayDef } from '../maps/types';
import { CURB_HEIGHT, type RoadNetwork } from '../maps/RoadNetwork';
import { SeededRandom } from '../../utils/rng';
import type { Prop } from './layout';

/** Props of the countryside and the city centre (all original, built in code). */
const std = (p: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ roughness: 0.85, ...p });
const FONT = '"Hiragino Sans", "Yu Gothic", "Noto Sans JP", sans-serif';
const place = (g: THREE.Object3D, p: Prop) => {
  g.position.set(p.pos.x, CURB_HEIGHT, p.pos.z);
  g.rotation.y = p.yaw;
  return g;
};
const canvasTex = (w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
};
const add = (g: THREE.Group, geo: THREE.BufferGeometry, mat: THREE.Material, cast = false) => {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = cast;
  m.receiveShadow = true;
  g.add(m);
  return m;
};

/** Straight box between two points. */
const beam = (a: THREE.Vector3, b: THREE.Vector3, t: number) => {
  const d = b.clone().sub(a);
  const g = new THREE.BoxGeometry(t, d.length(), t);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
  const m = a.clone().add(b).multiplyScalar(0.5);
  return g.translate(m.x, m.y, m.z);
};

/** ビニールハウス: a vinyl tunnel with steel hoops, 6 m wide. */
export function greenhouse(p: Prop, shadows: boolean): THREE.Group {
  const g = new THREE.Group();
  const L = p.length ?? 24;
  const vinyl = std({ color: '#eef5f4', transparent: true, opacity: 0.45, roughness: 0.25, side: THREE.DoubleSide, depthWrite: false });
  const steel = std({ color: '#a9b0b5', metalness: 0.6, roughness: 0.4 });
  const tunnel = new THREE.CylinderGeometry(3, 3, L, 18, 1, true, -Math.PI / 2, Math.PI).rotateX(Math.PI / 2).scale(1, 0.95, 1);
  add(g, tunnel, vinyl);
  for (const z of [-L / 2, L / 2]) add(g, new THREE.CircleGeometry(3, 18, 0, Math.PI).scale(1, 0.95, 1).translate(0, 0, z), vinyl);
  const hoops: THREE.BufferGeometry[] = [];
  for (let z = -L / 2; z <= L / 2 + 0.01; z += 4) hoops.push(new THREE.TorusGeometry(3.02, 0.035, 5, 14, Math.PI).scale(1, 0.95, 1).translate(0, 0, z));
  add(g, mergeGeometries(hoops)!, steel, shadows);
  // Rows of green inside.
  for (const x of [-1.8, -0.6, 0.6, 1.8]) add(g, new THREE.BoxGeometry(0.6, 0.55, L - 1.5).translate(x, 0.28, 0), std({ color: '#3f7a35' }));
  return place(g, p) as THREE.Group;
}

/** かかし: a scarecrow with a straw hat. */
export function scarecrow(p: Prop): THREE.Group {
  const g = new THREE.Group();
  const wood = std({ color: '#8a6a44' });
  add(g, new THREE.CylinderGeometry(0.035, 0.035, 1.7, 6).translate(0, 0.85, 0), wood);
  add(g, new THREE.CylinderGeometry(0.03, 0.03, 1.5, 6).rotateZ(Math.PI / 2).translate(0, 1.25, 0), wood);
  add(g, new THREE.BoxGeometry(0.5, 0.65, 0.16).translate(0, 1.05, 0), std({ color: ['#3d5f9a', '#a33c33', '#d8d2bf'][Math.abs(Math.round(p.pos.x)) % 3] }));
  add(g, new THREE.SphereGeometry(0.15, 12, 10).translate(0, 1.6, 0), std({ color: '#efe4cc' }));
  add(g, new THREE.ConeGeometry(0.33, 0.2, 14).translate(0, 1.77, 0), std({ color: '#c9a553' }));
  return place(g, p) as THREE.Group;
}

/** 動物が飛び出すおそれあり: yellow diamond with a leaping deer. */
export function animalSign(p: Prop): THREE.Group {
  const g = new THREE.Group();
  add(g, new THREE.CylinderGeometry(0.04, 0.04, 2.9, 6).translate(0, 1.45, 0), std({ color: '#8d9196', metalness: 0.5 }));
  const tex = canvasTex(256, 256, (c) => {
    c.fillStyle = '#f7c815';
    c.fillRect(0, 0, 256, 256);
    c.translate(128, 128);
    c.rotate(-Math.PI / 4);
    c.strokeStyle = '#111';
    c.lineWidth = 6;
    c.save();
    c.rotate(Math.PI / 4);
    c.strokeRect(-116, -116, 232, 232);
    c.restore();
    c.lineCap = 'round';
    c.fillStyle = '#111';
    c.beginPath();
    c.ellipse(4, 6, 48, 20, -0.25, 0, 7);
    c.fill();
    const line = (w: number, ...pts: number[]) => {
      c.lineWidth = w;
      c.beginPath();
      c.moveTo(pts[0], pts[1]);
      for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
      c.stroke();
    };
    line(15, -38, -4, -60, -40);
    line(13, -60, -42, -78, -34);
    line(5, -58, -48, -50, -74, -62, -90);
    line(5, -52, -66, -36, -80);
    line(9, -34, 18, -66, 34, -80, 22);
    line(9, -26, 24, -50, 50);
    line(9, 44, 8, 66, 30, 84, 58);
    line(9, 36, 16, 50, 42, 70, 70);
  });
  add(g, new THREE.PlaneGeometry(0.64, 0.64).rotateZ(Math.PI / 4).translate(0, 2.6, 0.05), std({ map: tex, roughness: 0.4 }));
  add(g, new THREE.PlaneGeometry(0.64, 0.64).rotateZ(Math.PI / 4).rotateY(Math.PI).translate(0, 2.6, 0.045), std({ color: '#9aa0a6' }));
  return place(g, p) as THREE.Group;
}

/** A railway: a closed loop of one or two tracks, open at each road inside the map and turning round outside it, or on a viaduct. */
export function buildRailway(map: MapDef, def: RailwayDef, net: RoadNetwork, shadows: boolean): THREE.Group {
  const root = new THREE.Group();
  const deck = def.deck ?? 0;
  const wires = !def.rural;
  const half = railHalf(def);
  const fence = railFence(def);
  const beds: THREE.BufferGeometry[] = [];
  const rails: THREE.BufferGeometry[] = [];
  const lines: THREE.BufferGeometry[] = [];
  const fences: THREE.BufferGeometry[] = [];
  const M = () => new THREE.Matrix4();
  const sleepers: THREE.Matrix4[] = [];
  const posts: THREE.Matrix4[] = [];
  const stakes: THREE.Matrix4[] = [];
  const slabs: THREE.BufferGeometry[] = [];
  type P = { x: number; z: number };
  /** Something as long as the way from a to b, `o` metres to its side. */
  const bar = (to: THREE.BufferGeometry[], a: P, b: P, w: number, h: number, y: number, o = 0) => {
    if (def.ramp && Math.hypot(b.x - a.x, b.z - a.z) > 6) { // short pieces follow the slope
      const m = { x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
      bar(to, a, m, w, h, y, o), bar(to, m, b, w, h, y, o);
      return;
    }
    const [ya, yb] = [railHeight(def, a), railHeight(def, b)];
    const L = Math.hypot(b.x - a.x, b.z - a.z);
    const yaw = Math.atan2(b.x - a.x, b.z - a.z);
    to.push(new THREE.BoxGeometry(w, h, Math.hypot(L, yb - ya)).translate(o, y - (def.link ? 0.012 : 0), 0).rotateX(-Math.atan2(yb - ya, L)).translate(0, (ya + yb) / 2, 0).rotateY(yaw).translate((a.x + b.x) / 2, 0, (a.z + b.z) / 2));
  };
  /** A little longer at both ends, so that no gap shows on the outside of a bend. */
  const longer = (a: P, b: P): [P, P] => {
    const k = 0.15 / Math.hypot(b.x - a.x, b.z - a.z);
    const [dx, dz] = [(b.x - a.x) * k, (b.z - a.z) * k];
    return [{ x: a.x - dx, z: a.z - dz }, { x: b.x + dx, z: b.z + dz }];
  };
  /** A stretch of line: `path(o)` is the way `o` metres to one side of its middle. */
  const stretch = (path: (o: number) => P[], fenced: boolean) => {
    /** The same for fences and walls: open where another track comes through. */
    const eachOpen = (o: number, m: number, f: (a: P, b: P) => void) => openFor(map, def, path(o), m).forEach((p) => { for (let i = 1; i < p.length; i++) f(p[i - 1], p[i]); });
    const each = (o: number, f: (a: P, b: P) => void) => {
      const p = path(o);
      for (let i = 1; i < p.length; i++) f(p[i - 1], p[i]);
    };
    each(0, (a, b) => bar(beds, a, b, 3 + 2 * half, 0.2, 0.09));
    for (const t of half ? [-half, half] : [0]) {
      for (const o of [-0.53, 0.53]) each(t + o, (a, b) => bar(rails, a, b, 0.08, 0.09, 0.235));
      along(path(t), 0.7, 0.4, (q, yaw) => sleepers.push(M().makeRotationY(yaw).setPosition(q.x, railHeight(def, q) + 0.17, q.z)));
      if (wires && deck) for (const y of [5.35, 5.95]) each(t, (a, b) => bar(lines, a, b, 0.025, 0.025, y));
    }
    along(path(half + 2.6), 45, 8, (q, yaw) => {
      if (!allRails(map).some((r) => r !== def && toRail([r], q) < railHalf(r) + 2.2)) posts.push(M().makeRotationY(yaw).setPosition(q.x, railHeight(def, q), q.z));
    });
    if (deck) {
      each(0, (a, b) => {
        const [e, f] = longer(a, b);
        bar(slabs, e, f, 5.8 + 2 * half, 0.45, -0.23);
        bar(slabs, e, f, 2.4 + 2 * half, 1.15, -1.02);
      });
      for (const o of [-2.8 - half, 2.8 + half]) eachOpen(o, 2.7, (a, b) => bar(slabs, a, b, 0.2, 1.4, 0.25)); // the walls beside the track
    } else if (fenced)
      for (const f of [-fence, fence]) {
        for (const y of [0.65, 1.05]) eachOpen(f, 2.4, (a, b) => bar(fences, a, b, 0.03, 0.06, y));
        for (const p of openFor(map, def, path(f), 2.4)) along(p, 2, 0.05, (q, yaw) => stakes.push(M().makeRotationY(yaw).setPosition(q.x, 0.55, q.z)));
      }
  };
  if (deck) stretch((o) => railPath(def, o), false);
  else railPieces(map, net, def).forEach((mid, i) => {
    const outside = mid.every((p) => p.x <= map.bounds.min.x || p.x >= map.bounds.max.x || Math.min(mid[0].x, mid[mid.length - 1].x) < map.bounds.min.x);
    stretch((o) => railPieces(map, net, def, o)[i], wires || outside);
  });
  // The wires go on over the roads.
  if (wires && !deck) for (const t of half ? [-half, half] : [0]) for (const y of [5.35, 5.95]) railPath(def, t).forEach((b, i, p) => i && bar(lines, p[i - 1], b, 0.025, 0.025, y));
  for (const p of deck ? railPiers(net, def) : []) {
    const box = (w: number, h: number, l: number, top: number) => slabs.push(new THREE.BoxGeometry(w, h, l).translate(0, top - h / 2, 0).rotateY(p.yaw).translate(p.pos.x, 0, p.pos.z));
    const top = railHeight(def, p.pos);
    box(2.2, top - 1.4, 1.8, top - 1.9); // into the ground, wherever that is
    box(3.4 + 2 * half, 0.6, 1.8, top - 1.55);
  }
  add(root as THREE.Group, mergeGeometries(beds)!, std({ color: '#7b766d', roughness: 1 }));
  add(root, mergeGeometries(rails)!, std({ color: '#8b8d91', metalness: 0.8, roughness: 0.35 }));
  const inst = (geo: THREE.BufferGeometry, mat: THREE.Material, at: THREE.Matrix4[], cast: boolean) => {
    const im = new THREE.InstancedMesh(geo, mat, at.length);
    at.forEach((m, i) => im.setMatrixAt(i, m));
    im.castShadow = cast;
    root.add(im);
  };
  // Sleepers in one piece: thousands of single ones would each have to be drawn.
  const wood = new THREE.PlaneGeometry(2, 0.22).rotateX(-Math.PI / 2).translate(0, 0.04, 0); // only the top shows above the stones
  const heaps = new Map<string, THREE.BufferGeometry[]>();
  for (const m of sleepers) {
    const k = `${Math.floor(m.elements[12] / 80)},${Math.floor(m.elements[14] / 80)}`;
    heaps.set(k, [...(heaps.get(k) ?? []), wood.clone().applyMatrix4(m)]);
  }
  const brown = std({ color: '#5a4a3a' });
  for (const h of heaps.values()) add(root, mergeGeometries(h)!, brown);
  inst(new THREE.CylinderGeometry(0.1, 0.12, 7, 7).translate(0, 3.5, 0), std({ color: wires ? '#9a9c98' : '#6d6458' }), posts, shadows);
  const paint = std({ color: '#dfe3e2', metalness: 0.3, roughness: 0.5 });
  if (fences.length) add(root, mergeGeometries(fences)!, paint);
  if (stakes.length) inst(new THREE.BoxGeometry(0.06, 1.1, 0.06), paint, stakes, false);
  if (deck) add(root, mergeGeometries(slabs)!, std({ color: '#a9a79f', roughness: 0.95 }), shadows);
  if (wires) add(root, mergeGeometries(lines)!, std({ color: '#2c2f33' }));
  // River bridges: steel girders either side of the track.
  if (!deck) for (const v of net.rivers) for (const { q } of railCuts([def], v.def.axis, v.def.at)) for (const o of [-1.9 - half, 1.9 + half]) {
    const [w, l, x, z] = v.def.axis === 'z' ? [v.def.width + 4, 0.25, v.def.at, q + o] : [0.25, v.def.width + 4, q + o, v.def.at];
    if (x > v.minX - 1 && x < v.maxX + 1 && z > v.minZ - 1 && z < v.maxZ + 1) add(root, new THREE.BoxGeometry(w, 1.1, l).translate(x, 0.45, z), std({ color: '#7a2f24', metalness: 0.3 }), shadows);
  }
  // shape-land.mjs leaves everything named so at its height: the rails stay level over the hills.
  if (deck) root.traverse((o) => { if (o instanceof THREE.Mesh) (o.material as THREE.Material).name = 'viaduct'; });
  return root;
}

// ── City ─────────────────────────────────────────────────────────────────

const ADS: [string, string, string, string][] = [
  ['#0b4bd6', '#19c3ff', 'AOZORA', '空をもっと近くに。'],
  ['#d6103c', '#ff8a3c', 'ラーメン 龍', '深夜2時まで営業中'],
  ['#0d7a4f', '#a8e05f', 'みどり電力', 'あしたの光を、いま。'],
  ['#4b1fa8', '#ff5fc4', 'NEON FES', '12.31 COUNTDOWN'],
  ['#111318', '#5b6472', 'SHIN MOTORS', '新型EV 誕生'],
  ['#e8b100', '#ffe98a', '飲んだら乗るな', 'DRIVE SOBER'],
];

/** LED screen on a building front. */
export function bigScreen(p: Prop): { group: THREE.Group; screen: THREE.MeshStandardMaterial } {
  const g = new THREE.Group();
  const w = p.length ?? 10;
  const h = w * 0.56;
  const y = p.span ?? 14;
  const [a, b, title, sub] = ADS[(p.variant ?? 0) % ADS.length];
  const dark = a === '#e8b100';
  const tex = canvasTex(768, 430, (c) => {
    const grd = c.createLinearGradient(0, 0, 768, 430);
    grd.addColorStop(0, a);
    grd.addColorStop(1, b);
    c.fillStyle = grd;
    c.fillRect(0, 0, 768, 430);
    c.globalAlpha = 0.18;
    c.fillStyle = '#fff';
    for (let i = 0; i < 7; i++) {
      c.beginPath();
      c.arc(90 + i * 110, 330 - (i % 3) * 90, 40 + (i % 4) * 26, 0, 7);
      c.fill();
    }
    c.globalAlpha = 1;
    c.fillStyle = dark ? '#111' : '#fff';
    c.textAlign = 'center';
    c.font = `900 118px ${FONT}`;
    c.fillText(title, 384, 220, 700);
    c.font = `bold 52px ${FONT}`;
    c.fillText(sub, 384, 320, 700);
  });
  const screen = std({ map: tex, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.55, roughness: 0.4 });
  add(g, new THREE.BoxGeometry(w + 0.5, h + 0.5, 0.4), std({ color: '#1b1e22', roughness: 0.6 })).position.set(0, y, 0);
  add(g, new THREE.PlaneGeometry(w, h), screen).position.set(0, y, 0.22);
  return { group: place(g, p) as THREE.Group, screen };
}

/** みなとスカイタワー: a 190 m lattice broadcast tower with two observation decks. */
export function skyTower(p: Prop, shadows: boolean): { group: THREE.Group; light: THREE.MeshStandardMaterial } {
  const g = new THREE.Group();
  const white: THREE.BufferGeometry[] = [];
  const red: THREE.BufferGeometry[] = [];
  /** Half-width of the lattice at height y. */
  const half = (y: number) => 9 * Math.pow(1 - y / 200, 2.1) + 0.9;
  const N = 14;
  for (let i = 0; i < N; i++) {
    const y0 = (i / N) * 150;
    const y1 = ((i + 1) / N) * 150;
    const a = half(y0);
    const b = half(y1);
    const out = i % 4 < 2 ? red : white;
    const t = 0.9 - i * 0.045;
    const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    c.forEach(([sx, sz], k) => {
      const [nx, nz] = c[(k + 1) % 4];
      const v = (s: number, q: number, y: number, h: number) => new THREE.Vector3(s * h, y, q * h);
      out.push(beam(v(sx, sz, y0, a), v(sx, sz, y1, b), t));
      if (i > 0) out.push(beam(v(sx, sz, y0, a), v(nx, nz, y0, a), t * 0.5));
      if (i > 0) out.push(beam(v(sx, sz, y0, a), v(nx, nz, y1, b), t * 0.4), beam(v(nx, nz, y0, a), v(sx, sz, y1, b), t * 0.4));
    });
  }
  red.push(new THREE.CylinderGeometry(0.35, 0.7, 40, 8).translate(0, 170, 0));
  const redM = std({ color: '#d9482b', metalness: 0.2, roughness: 0.55 });
  const whiteM = std({ color: '#f1efe9', metalness: 0.2, roughness: 0.55 });
  add(g, mergeGeometries(red.map((x) => x.toNonIndexed()))!, redM, shadows);
  add(g, mergeGeometries(white.map((x) => x.toNonIndexed()))!, whiteM, shadows);
  const light = std({ color: '#cfe0ea', emissive: '#ffd9a0', emissiveIntensity: 0.1, roughness: 0.2, metalness: 0.3 });
  for (const [y, r] of [[72, 8], [132, 4.4]]) {
    add(g, new THREE.CylinderGeometry(r, r * 0.92, 3.4, 24).translate(0, y, 0), light, shadows);
    for (const o of [-2, 2]) add(g, new THREE.CylinderGeometry(r + 0.5, r + 0.5, 0.6, 24).translate(0, y + o, 0), whiteM);
  }
  return { group: place(g, p) as THREE.Group, light };
}

/** Hazy silhouettes of more towers beyond the edge of the map. */
export function citySkyline(map: MapDef): THREE.InstancedMesh {
  const b = map.bounds;
  const rng = new SeededRandom(77);
  const n = 170;
  const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), std({ color: '#ffffff', roughness: 0.6 }), n);
  const c = new THREE.Color();
  const cx = (b.min.x + b.max.x) / 2;
  const cz = (b.min.z + b.max.z) / 2;
  const base = Math.hypot(b.max.x - cx, b.max.z - cz);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rng.range(-0.02, 0.02);
    const r = base + 25 + rng.range(0, 210);
    const h = rng.range(25, 130) + (rng.chance(0.15) ? 70 : 0);
    const [x, z] = [cx + Math.cos(a) * r, cz + Math.sin(a) * r];
    // Not where a railway turns round.
    const onLine = toRail(allRails(map), { x, z }) < 36;
    im.setMatrixAt(i, new THREE.Matrix4().compose(new THREE.Vector3(x, onLine ? -400 : -1, z), new THREE.Quaternion(), new THREE.Vector3(rng.range(18, 42), h, rng.range(18, 42))));
    im.setColorAt(i, c.set(rng.pick(['#8fa1b0', '#9fb0bd', '#7f909f', '#adb8bf', '#94a3a8'])));
  }
  im.computeBoundingSphere();
  return im;
}

// ── Mountains ────────────────────────────────────────────────────────────

/** 山: wooded foothills with higher ridges behind them, all round the map; the rivers come out between them. */
export function buildMountains(map: MapDef): THREE.Mesh {
  const rng = new SeededRandom(map.dressingSeed + 5);
  // The hills begin behind the bends of the railways.
  const room = map.railways ? railOut(map) + 6 : 0;
  const min = { x: map.bounds.min.x - room, z: map.bounds.min.z };
  const max = { x: map.bounds.max.x + room, z: map.bounds.max.z };
  const parts: THREE.BufferGeometry[] = [];
  const colour = new THREE.Color();
  const peak = (x: number, z: number, r: number, h: number, far: boolean) => {
    const g = new THREE.ConeGeometry(r, h, 18, 9, true).toNonIndexed();
    g.deleteAttribute('uv');
    const pos = g.attributes.position as THREE.BufferAttribute;
    const col = new Float32Array(pos.count * 3);
    const phase = rng.range(0, 20);
    for (let i = 0; i < pos.count; i++) {
      const a = Math.atan2(pos.getZ(i), pos.getX(i));
      // Rounding can put the foot a hair below 0, and a negative number has no 1.7th power.
      const t = Math.max(0, pos.getY(i) / h + 0.5);
      // Ridges run down from the top; the foot is broad and the summit rounded.
      const ridge = 1 + 0.16 * Math.sin(a * 5 + phase) * (1 - t) + 0.09 * Math.sin(a * 11 + phase * 2 + t * 6);
      const y = Math.pow(Math.sin((t * Math.PI) / 2), 1.7) * h * (0.93 + 0.07 * Math.sin(a * 3 + phase + t * 9));
      pos.setXYZ(i, pos.getX(i) * ridge, y, pos.getZ(i) * ridge);
    }
    for (let i = 0; i < pos.count; i += 3) {
      const y = (pos.getY(i) + pos.getY(i + 1) + pos.getY(i + 2)) / 3;
      const n = rng.range(-0.025, 0.025);
      if (y > 175) colour.set('#eef3f6');
      else if (y > 140) colour.set('#8d938f').offsetHSL(0, 0, n);
      else colour.set(far ? '#5f7d70' : rng.chance(0.12) ? '#7d8a4c' : '#4d6c42').offsetHSL(0, 0, n);
      for (let k = 0; k < 3; k++) colour.toArray(col, (i + k) * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.computeVertexNormals();
    parts.push(g.translate(x, -3, z));
  };
  const row = (step: number, r0: number, r1: number, h0: number, h1: number, gap: number, far: boolean) => {
    const w = max.x - min.x;
    const d = max.z - min.z;
    const total = 2 * (w + d);
    for (let u = 0; u < total; u += step) {
      const r = rng.range(r0, r1);
      const out = r * 1.25 + gap + rng.range(0, 30);
      const [x, z] = u < w ? [min.x + u, min.z - out] : u < w + d ? [max.x + out, min.z + u - w] : u < 2 * w + d ? [max.x - (u - w - d), max.z + out] : [min.x - out, max.z - (u - 2 * w - d)];
      const inValley = !far && (map.rivers ?? []).some((v) => Math.abs((v.axis === 'z' ? x : z) - v.at) < r * 0.9 + v.width);
      if (!inValley) peak(x, z, r, rng.range(h0, h1), far);
    }
  };
  if (map.style !== 'city') row(62, 62, 125, 26, 78, 8, false);
  row(map.style === 'city' ? 150 : 170, 130, 210, 120, 215, map.style === 'city' ? 320 : 130, true);
  const m = new THREE.Mesh(mergeGeometries(parts)!, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true }));
  m.name = 'mountains';
  return m;
}

/** A wooded hill over a road, with a lined tunnel, concrete portals and a name plate. `p.span` = width between the walls. */
export function tunnelHill(p: Prop, shadows: boolean): { group: THREE.Group; light: THREE.MeshStandardMaterial } {
  const g = new THREE.Group();
  g.position.set(p.pos.x, 0, p.pos.z);
  g.rotation.y = p.yaw;
  const L = p.length ?? 80;
  const w = (p.span ?? 12) / 2;
  const WALL = 2.4;
  /** The tunnel's opening, walked from the right foot over the top to the left foot. */
  const arch = (o: number) => Array.from({ length: 21 }, (_, i) => new THREE.Vector2(Math.cos((i / 20) * Math.PI) * (w + o), WALL + Math.sin((i / 20) * Math.PI) * (w + o)));
  const extrude = (pts: THREE.Vector2[], len: number) => new THREE.ExtrudeGeometry(new THREE.Shape(pts), { depth: len, bevelEnabled: false }).translate(0, 0, -len / 2);
  const grass = std({ color: '#5b7a45', roughness: 1, flatShading: true });
  // 法面: the hill rises in steps from the portals, like the terraced slopes above real ones.
  for (const [height, half, len] of [[13, 44, L], [19, 33, L - 14], [25, 22, L - 30], [30, 12, L - 48]]) {
    const top = [-1, -0.82, -0.6, -0.3, 0, 0.3, 0.6, 0.82, 1].map((k) => new THREE.Vector2(k * half, height * (1 - Math.pow(Math.abs(k), 3)) - (Math.abs(k) === 1 ? 0.5 : 0)));
    add(g, extrude([...top, new THREE.Vector2(w, -0.5), ...arch(0), new THREE.Vector2(-w, -0.5)], len), grass, shadows);
  }
  const concrete = std({ color: '#a9a69c', roughness: 0.95, side: THREE.DoubleSide });
  const ring = [new THREE.Vector2(w + 1.3, -0.2), ...arch(1.3), new THREE.Vector2(-w - 1.3, -0.2), new THREE.Vector2(-w, -0.2), ...arch(0).reverse(), new THREE.Vector2(w, -0.2)];
  const thin = [new THREE.Vector2(w, -0.2), ...arch(0), new THREE.Vector2(-w, -0.2), new THREE.Vector2(-w + 0.12, -0.2), ...arch(-0.12).reverse(), new THREE.Vector2(w - 0.12, -0.2)];
  add(g, extrude(thin, L), concrete);
  const light = std({ color: '#fff1d0', emissive: '#ffc46b', emissiveIntensity: 2.2 });
  const lamps: THREE.BufferGeometry[] = [];
  for (let z = -L / 2 + 6; z < L / 2; z += 9) for (const s of [-1, 1]) lamps.push(new THREE.BoxGeometry(0.25, 0.12, 1.6).rotateZ(s * 0.9).translate(s * w * 0.74, WALL + w * 0.64, z));
  add(g, mergeGeometries(lamps)!, light);
  const name = p.text?.[0] ?? 'トンネル';
  const plate = std({
    map: canvasTex(512, 96, (c) => {
      c.fillStyle = '#2b2f31';
      c.fillRect(0, 0, 512, 96);
      c.fillStyle = '#e9e4d2';
      c.font = `bold 60px ${FONT}`;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(name, 256, 50, 480);
    }),
  });
  for (const s of [-1, 1]) {
    add(g, extrude(ring, 1.4).translate(0, 0, s * (L / 2 + 0.4)), concrete, shadows);
    const pl = add(g, new THREE.PlaneGeometry(4.6, 0.86), plate);
    pl.position.set(0, WALL + w + 0.66, s * (L / 2 + 1.12));
    if (s < 0) pl.rotation.y = Math.PI;
  }
  // Cedars on the slopes.
  const rng = new SeededRandom(11);
  const trees: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 150; i++) {
    const x = rng.range(-42, 42);
    const z = rng.range(-L / 2 + 3, L / 2 - 3);
    let y = 0;
    for (const [height, half, len] of [[13, 44, L], [19, 33, L - 14], [25, 22, L - 30], [30, 12, L - 48]]) if (Math.abs(x) < half && Math.abs(z) < len / 2 - 1) y = Math.max(y, height * (1 - Math.pow(Math.abs(x) / half, 3)) - 1.4);
    const h = rng.range(5, 9);
    trees.push(new THREE.ConeGeometry(rng.range(1.5, 2.4), h, 7).translate(x, y + h / 2, z));
  }
  add(g, mergeGeometries(trees)!, std({ color: '#35563a', roughness: 1, flatShading: true }), shadows);
  return { group: g, light };
}

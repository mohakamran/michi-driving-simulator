import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { MapDef } from '../maps/types';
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

/** Single-track railway across the whole map: ballast, sleepers, rails and line-side posts, open at each road. */
export function buildRailway(map: MapDef, net: RoadNetwork, shadows: boolean): THREE.Group {
  const root = new THREE.Group();
  const z = map.railZ!;
  const gaps = (map.railCrossings ?? [])
    .map((rc) => net.road(rc.roadId))
    .map((r) => [r.fullStart.x - r.halfWidth - 0.2, r.fullStart.x + r.halfWidth + 0.2] as [number, number])
    .sort((a, b) => a[0] - b[0]);
  const spans: [number, number][] = [];
  let x0 = map.bounds.min.x - 200;
  for (const [a, b] of [...gaps, [map.bounds.max.x + 200, 0] as [number, number]]) {
    spans.push([x0, a]);
    x0 = b;
  }
  const beds: THREE.BufferGeometry[] = [];
  const rails: THREE.BufferGeometry[] = [];
  const sleepers: number[] = [];
  const posts: number[] = [];
  for (const [a, b] of spans) {
    const L = b - a;
    const m = (a + b) / 2;
    beds.push(new THREE.BoxGeometry(L, 0.2, 3).translate(m, 0.12, z));
    for (const o of [-0.53, 0.53]) rails.push(new THREE.BoxGeometry(L, 0.12, 0.08).translate(m, 0.32, z + o));
    for (let x = a + 0.4; x < b; x += 0.7) sleepers.push(x);
    for (let x = a + 8; x < b - 6; x += 45) posts.push(x);
  }
  add(root as THREE.Group, mergeGeometries(beds)!, std({ color: '#7b766d', roughness: 1 }));
  add(root, mergeGeometries(rails)!, std({ color: '#8b8d91', metalness: 0.8, roughness: 0.35 }));
  const inst = (geo: THREE.BufferGeometry, mat: THREE.Material, xs: number[], y: number, dz: number, cast: boolean) => {
    const im = new THREE.InstancedMesh(geo, mat, xs.length);
    xs.forEach((x, i) => im.setMatrixAt(i, new THREE.Matrix4().makeTranslation(x, y, z + dz)));
    im.castShadow = cast;
    root.add(im);
  };
  inst(new THREE.BoxGeometry(0.22, 0.08, 2), std({ color: '#5a4a3a' }), sleepers, 0.24, 0, false);
  inst(new THREE.CylinderGeometry(0.1, 0.12, 7, 7), std({ color: '#6d6458' }), posts, 3.5, 2.6, shadows);
  // River bridge: steel girders either side of the track.
  if (map.river) {
    const w = map.river.width + 4;
    for (const o of [-1.9, 1.9]) add(root, new THREE.BoxGeometry(w, 1.1, 0.25).translate(map.river.x, 0.45, z + o), std({ color: '#7a2f24', metalness: 0.3 }), shadows);
  }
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
export function citySkyline(b: MapDef['bounds']): THREE.InstancedMesh {
  const rng = new SeededRandom(77);
  const n = 170;
  const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), std({ color: '#ffffff', roughness: 0.6 }), n);
  const c = new THREE.Color();
  const base = Math.hypot(b.max.x, b.max.z);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rng.range(-0.02, 0.02);
    const r = base + 25 + rng.range(0, 210);
    const h = rng.range(25, 130) + (rng.chance(0.15) ? 70 : 0);
    im.setMatrixAt(i, new THREE.Matrix4().compose(new THREE.Vector3(Math.cos(a) * r, -1, Math.sin(a) * r), new THREE.Quaternion(), new THREE.Vector3(rng.range(18, 42), h, rng.range(18, 42))));
    im.setColorAt(i, c.set(rng.pick(['#8fa1b0', '#9fb0bd', '#7f909f', '#adb8bf', '#94a3a8'])));
  }
  im.computeBoundingSphere();
  return im;
}

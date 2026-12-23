import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { addLamps } from './meshCars';
import { fitReal, realVehicle } from './realVehicles';

/**
 * Buses and trucks for traffic. The route bus (路線バス) is an original design built here; the minibus
 * and the box truck use downloaded models (see credits.ts), recoloured because the files carry no colours.
 * Vehicle frame: +Z forward, +X = left (the doors' side in Japan), origin on the ground at the body centre.
 */
export type HeavyStyle = 'bus' | 'minibus' | 'truck';
export const isHeavy = (s: string): s is HeavyStyle => s === 'bus' || s === 'minibus' || s === 'truck';

const named = <T extends THREE.Material>(m: T, name: string): T => {
  m.name = name;
  return m;
};
const std = (color: string, roughness = 0.7, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });

function lamps() {
  return {
    paint: named(new THREE.MeshPhysicalMaterial({ color: '#ffffff', metalness: 0.3, roughness: 0.35, clearcoat: 0.8 }), 'paint'),
    glass: named(std('#141c22', 0.1, 0.4), 'glass'),
    head: named(std('#f4f6f8'), 'head'),
    tail: named(std('#7a0b0e'), 'tail'),
    blinkL: named(std('#c77a16'), 'blinkL'),
    blinkR: named(std('#c77a16'), 'blinkR'),
    reverse: named(std('#cfcfcf'), 'reverse'),
    plate: named(std('#2e6b46'), 'plateGreen'), // green plate: commercial vehicle (緑ナンバー)
  };
}

function textTexture(w: number, h: number, bg: string | null, draw: (g: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  if (bg) {
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);
  }
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  draw(g);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

const FONT = '"Hiragino Sans", "Yu Gothic", "Noto Sans JP", sans-serif';

function wheel(r: number, w: number, tyre: THREE.Material, rim: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(r, r, w, 20).rotateZ(Math.PI / 2), tyre));
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(r * 0.58, r * 0.58, w + 0.02, 16).rotateZ(Math.PI / 2), rim));
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(r * 0.2, r * 0.24, w + 0.08, 10).rotateZ(Math.PI / 2), tyre));
  return g;
}

/** 路線バス: medium one-step city bus, 9 m, doors on the left, LED destination signs. */
export function buildRouteBus(): THREE.Group {
  const root = new THREE.Group();
  const L = 9;
  const W = 2.3;
  const m = lamps();
  const cream = std('#f3f0e6', 0.4);
  const dark = std('#1b1d20', 0.6);
  const grey = std('#8d9297', 0.6);
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number) => {
    const o = new THREE.Mesh(geo, mat);
    o.position.set(x, y, z);
    root.add(o);
    return o;
  };
  const box = (w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number) => add(new THREE.BoxGeometry(w, h, d), mat, x, y, z);

  // Shell, y 0.35–2.9, open between belt and roof so that one sees in through the windows.
  add(new RoundedBoxGeometry(W, 1.1, L, 3, 0.12), cream, 0, 0.9, 0);
  add(new RoundedBoxGeometry(W, 0.6, L, 3, 0.14), cream, 0, 2.6, 0);
  const inside = std('#30343a', 0.9);
  const seat = std('#34508a', 0.95);
  box(W - 0.16, 0.02, L - 0.16, inside, 0, 1.46, 0);
  for (const s of [1, -1]) {
    box(0.1, 0.95, 0.12, cream, s * (W / 2 - 0.06), 1.85, L / 2 - 0.08);
    box(0.1, 0.95, 0.36, cream, s * (W / 2 - 0.06), 1.85, -L / 2 + 0.2);
    for (let i = 0; i < 7; i++) if (s < 0 || i < 3 || i > 4) box(0.82, 0.42, 0.1, seat, s * 0.66, 1.66, -L / 2 + 0.9 + i * 0.95);
  }
  box(W - 0.3, 0.3, 0.02, dark, 0, 1.31, L / 2 + 0.006); // dashboard behind the lower windscreen
  box(W - 0.3, 0.1, 0.4, dark, 0, 1.5, L / 2 - 0.3);
  add(new RoundedBoxGeometry(W + 0.02, 0.62, L + 0.02, 2, 0.12), m.paint, 0, 0.72, 0); // coloured skirt
  box(W + 0.022, 0.07, L - 0.3, m.paint, 0, 1.2, 0); // waist stripe
  add(new RoundedBoxGeometry(W - 0.1, 0.12, L - 0.4, 2, 0.05), m.paint, 0, 2.9, 0); // roof
  add(new RoundedBoxGeometry(1.5, 0.2, 2.2, 2, 0.06), cream, 0, 3.02, -1.2); // air conditioner
  box(W - 0.3, 0.2, L - 1.2, dark, 0, 0.36, 0); // underframe

  // Side windows: a dark band split by body-coloured pillars.
  const zf = L / 2;
  for (const s of [1, -1]) {
    box(0.03, 0.86, L - 1.3, m.glass, (s * W) / 2, 1.88, -0.3);
    for (let i = 0; i <= 6; i++) box(0.045, 0.86, 0.07, dark, (s * W) / 2, 1.88, -zf + 0.75 + i * 1.2);
    box(0.046, 0.03, L - 1.3, dark, (s * W) / 2, 2.1, -0.3); // sliding-pane rail
  }
  // Doors on the left: front exit and middle entrance.
  for (const [z, w] of [
    [zf - 0.75, 0.85],
    [-0.35, 1.05],
  ]) {
    box(0.05, 1.95, w, dark, W / 2, 1.38, z);
    box(0.06, 1.75, w / 2 - 0.08, m.glass, W / 2, 1.4, z + w / 4);
    box(0.06, 1.75, w / 2 - 0.08, m.glass, W / 2, 1.4, z - w / 4);
  }
  box(0.04, 0.75, 0.95, m.glass, -W / 2, 1.8, zf - 0.75); // driver's window
  // Windscreen and rear window.
  box(W - 0.24, 1.15, 0.04, m.glass, 0, 1.75, zf);
  box(0.05, 1.15, 0.05, dark, 0, 1.75, zf + 0.002);
  box(W - 0.5, 0.75, 0.04, m.glass, 0, 1.95, -zf);

  const led = (txt: string, w: number, h: number) =>
    new THREE.MeshStandardMaterial({
      map: textTexture(512, Math.round((512 * h) / w), '#0c0d0e', (g) => {
        g.fillStyle = '#ffa02e';
        g.font = `bold ${Math.round((512 * h) / w) * 0.62}px ${FONT}`;
        g.fillText(txt, 256, (512 * h) / w / 2 + 2, 490);
      }),
      roughness: 0.4,
      emissive: '#ffffff',
      emissiveIntensity: 0.0,
    });
  const front = add(new THREE.PlaneGeometry(1.7, 0.32), led('01  桜ヶ丘駅', 1.7, 0.32), 0, 2.56, zf + 0.025);
  front.name = 'led';
  add(new THREE.PlaneGeometry(1.2, 0.26), led('01 桜ヶ丘駅', 1.2, 0.26), 0, 2.56, -zf - 0.025).rotation.y = Math.PI;
  add(new THREE.PlaneGeometry(0.9, 0.24), led('01 病院→駅', 0.9, 0.24), W / 2 + 0.035, 2.42, 0.75).rotation.y = Math.PI / 2;
  const name = new THREE.MeshStandardMaterial({
    map: textTexture(512, 80, '#f3f0e6', (g) => {
      g.fillStyle = '#34404c';
      g.font = `bold 50px ${FONT}`;
      g.fillText('さくらバス  SAKURA BUS', 256, 42, 500);
    }),
    roughness: 0.5,
  });
  for (const s of [1, -1]) add(new THREE.PlaneGeometry(1.15, 0.18), name, s * (W / 2 + 0.006), 1.32, -2.9).rotation.y = (s * Math.PI) / 2;

  // Lights, bumpers, plates, mirrors.
  for (const s of [1, -1]) {
    add(new RoundedBoxGeometry(0.4, 0.2, 0.05, 2, 0.02), m.head, s * 0.8, 0.82, zf + 0.012);
    box(0.13, 0.18, 0.05, s > 0 ? m.blinkL : m.blinkR, s * 1.06, 0.82, zf + 0.008);
    box(0.16, 0.34, 0.05, m.tail, s * 0.98, 0.95, -zf - 0.008);
    box(0.16, 0.14, 0.05, s > 0 ? m.blinkL : m.blinkR, s * 0.98, 1.22, -zf - 0.008);
    box(0.16, 0.12, 0.05, m.reverse, s * 0.98, 0.7, -zf - 0.008);
    box(0.05, 0.05, 0.36, dark, s * (W / 2 + 0.02), 2.35, zf + 0.12);
    add(new RoundedBoxGeometry(0.2, 0.38, 0.09, 2, 0.03), dark, s * (W / 2 + 0.06), 2.12, zf + 0.26);
  }
  box(W - 0.05, 0.2, 0.08, grey, 0, 0.5, zf);
  box(W - 0.05, 0.2, 0.08, grey, 0, 0.5, -zf);
  box(0.44, 0.22, 0.02, m.plate, 0, 0.62, zf + 0.05);
  box(0.44, 0.22, 0.02, m.plate, 0, 0.82, -zf - 0.03);

  // Wheels in dark arches (dual rear tyres).
  const r = 0.46;
  const tyre = std('#17181a', 0.92);
  const rim = std('#c4c8cc', 0.35, 0.7);
  for (const [z, w] of [
    [2.25, 0.27],
    [-2.2, 0.52],
  ])
    for (const s of [1, -1]) {
      const arch = new THREE.Mesh(new THREE.CylinderGeometry(r + 0.11, r + 0.11, 0.05, 24, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateX(-Math.PI / 2), dark);
      arch.position.set(s * (W / 2 - 0.004), r, z);
      root.add(arch);
      const wh = wheel(r, w, tyre, rim);
      wh.position.set(s * (W / 2 - w / 2 + 0.03), r, z);
      root.add(wh);
    }
  return root;
}

/** Splits a triangle-soup geometry by a key of each triangle's centroid; `mirrorX` also mirrors it about that x. */
function splitBy(g: THREE.BufferGeometry, key: (x: number, y: number, z: number) => string, mirrorX?: number): Map<string, THREE.BufferGeometry> {
  const p = g.attributes.position.array as Float32Array;
  const n = g.attributes.normal.array as Float32Array;
  const by = new Map<string, number[]>();
  for (let t = 0; t < p.length; t += 9) {
    const k = key((p[t] + p[t + 3] + p[t + 6]) / 3, (p[t + 1] + p[t + 4] + p[t + 7]) / 3, (p[t + 2] + p[t + 5] + p[t + 8]) / 3);
    (by.get(k) ?? by.set(k, []).get(k)!).push(t);
  }
  const out = new Map<string, THREE.BufferGeometry>();
  for (const [k, list] of by) {
    const P = new Float32Array(list.length * 9);
    const N = new Float32Array(list.length * 9);
    list.forEach((t, i) => {
      P.set(p.subarray(t, t + 9), i * 9);
      N.set(n.subarray(t, t + 9), i * 9);
    });
    if (mirrorX !== undefined) {
      for (let i = 0; i < P.length; i += 3) {
        P[i] = 2 * mirrorX - P[i];
        N[i] = -N[i];
      }
      // Keep the outside facing out: swap two corners of every triangle.
      for (const A of [P, N])
        for (let i = 0; i < A.length; i += 9)
          for (let c = 0; c < 3; c++) [A[i + 3 + c], A[i + 6 + c]] = [A[i + 6 + c], A[i + 3 + c]];
    }
    const o = new THREE.BufferGeometry();
    o.setAttribute('position', new THREE.BufferAttribute(P, 3));
    o.setAttribute('normal', new THREE.BufferAttribute(N, 3));
    out.set(k, o);
  }
  return out;
}

/** Downloaded minibus / truck, coloured by part, or null while its model is missing. */
function buildReal(style: 'minibus' | 'truck'): THREE.Group | null {
  const p = realVehicle(style === 'minibus' ? 'rosa' : 'canter', true);
  if (!p) return null;
  const m = lamps();
  const mats: Record<string, THREE.Material> = {
    paint: m.paint,
    glass: m.glass,
    white: std('#f1f1ec', 0.45),
    dark: std('#1d1f22', 0.7),
    grey: std('#aab0b5', 0.4, 0.5),
    seat: std('#3b4a63', 0.9),
  };
  const wb = style === 'minibus' ? 3.99 : 3.35;
  const fit = fitReal(p, wb / 2, -wb / 2, { paint: m.paint, glass: m.glass, head: m.head, tail: m.tail }, true);
  const { min, max } = p.box;
  const u = (v: number, a: number, b: number) => (v - a) / (b - a);
  const xc = (min.x + max.x) / 2;
  const partKey = (name: string) => (x: number, y: number, z: number) => {
    const Y = u(y, min.y, max.y);
    const Z = u(z, min.z, max.z);
    const X = Math.abs(x - xc) / ((max.x - min.x) / 2);
    if (style === 'minibus') {
      if (name === 'PAINT') return 'white';
      if (name === 'Material.013') return 'paint';
      if (name === 'GLASS') return 'glass';
      if (name === 'Material.009') return 'seat';
      if (name === 'Material.007' || name === 'Material.012') return 'grey';
      return Y < 0.2 ? 'dark' : name === 'BLACK' ? 'dark' : 'grey';
    }
    if (Z < 0.735) return Y > 0.3 ? 'white' : 'dark'; // cargo box / chassis
    if (Y < 0.2) return 'dark';
    return X > 0.78 || Z > 0.93 || Y > 0.6 ? 'paint' : 'dark'; // cab panels / cab interior
  };
  const inner = fit.group.children[0];
  // The minibus is an export model with its door on the right: mirrored for Japan.
  for (const c of [...inner.children]) {
    const mesh = c as THREE.Mesh;
    inner.remove(mesh);
    for (const [k, g] of splitBy(mesh.geometry, partKey((mesh.material as THREE.Material).name), style === 'minibus' ? xc : undefined)) inner.add(new THREE.Mesh(g, mats[k]));
  }
  for (const mat of Object.values(mats)) mat.side = THREE.DoubleSide;
  const g = new THREE.Group();
  g.add(fit.group);
  for (const w of fit.wheels) {
    w.group.position.copy(w.hub);
    w.group.traverse((o) => {
      const q = o as THREE.Mesh;
      if (q.isMesh) q.material = (q.material as THREE.Material).name === 'Material.007' ? mats.grey : mats.dark;
    });
    g.add(w.group);
  }
  // The files leave the side windows (and the truck's windscreen) open: tinted panes close them.
  const size = fit.box.getSize(new THREE.Vector3());
  const pane = (w: number, h: number, d: number, y: number, z: number) => {
    const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mats.glass);
    o.position.set(0, y, z);
    g.add(o);
  };
  if (style === 'minibus') pane(1.93, size.y * 0.3, size.z * 0.86, size.y * 0.72, (fit.box.min.z + fit.box.max.z) / 2 - size.z * 0.015);
  else pane(1.56, size.y * 0.21, size.z * 0.15, size.y * 0.52, fit.box.max.z - size.z * 0.155);
  addLamps(fit.group, fit.box, 0.62, { blinkL: m.blinkL, blinkR: m.blinkR, reverse: m.reverse, plate: m.plate, glass: m.glass }, true);
  const lamp = (mat: THREE.Material, x: number, y: number, z: number, w: number, h: number) => {
    const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.05), mat);
    o.position.set(x, y, z);
    g.add(o);
  };
  for (const s of [1, -1]) {
    lamp(m.head, s * 0.72, style === 'truck' ? 0.72 : 0.78, fit.box.max.z - 0.03, 0.26, 0.16);
    lamp(m.tail, s * 0.8, style === 'truck' ? 0.62 : 0.85, fit.box.min.z + 0.01, 0.2, 0.16);
  }
  // Centre the body on the origin (traffic poses are body centres).
  g.position.z = -(fit.box.min.z + fit.box.max.z) / 2;
  const root = new THREE.Group();
  root.add(g);
  return root;
}

/** The driver's eyes (vehicle frame). */
export function heavyEyeOf(style: HeavyStyle): THREE.Vector3 {
  return style === 'bus' ? new THREE.Vector3(-0.62, 1.95, 3.6) : style === 'minibus' ? new THREE.Vector3(-0.5, 1.75, 2.1) : new THREE.Vector3(-0.42, 1.7, 2.1);
}

/** A bus, minibus or truck body. Falls back to the built-in bus body, shortened, if a model is missing. */
export function buildHeavy(style: HeavyStyle): THREE.Group {
  if (style !== 'bus') {
    const g = buildReal(style);
    if (g) return g;
  }
  const g = buildRouteBus();
  if (style !== 'bus') g.scale.set(0.9, 0.85, style === 'minibus' ? 0.78 : 0.69);
  return g;
}

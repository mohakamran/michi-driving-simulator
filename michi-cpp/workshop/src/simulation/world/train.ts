import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** 色: the lines of Japanese cities have their own colours. `band` runs along the side, `trim` below it; `full`: painted all over. */
interface Paint { band: string; trim: string; base: string; name: string; full?: boolean }
const METRO: Record<string, Paint> = {
  green: { band: '#1f8f5f', trim: '#f0a020', base: '#c9cdd1', name: 'MICHI LINE  道線' },
  orange: { band: '#f07a1e', trim: '#ffffff', base: '#c9cdd1', name: 'MOMIJI LINE  紅葉線' },
  sky: { band: '#35b4ea', trim: '#1c5fa8', base: '#dfe5ea', name: 'SORA LINE  空線' },
  yellow: { band: '#1d3f8f', trim: '#1d3f8f', base: '#f2c51d', name: 'HIMAWARI LINE', full: true },
  red: { band: '#ffffff', trim: '#ffffff', base: '#c8261f', name: 'AKANE LINE  茜線', full: true },
  purple: { band: '#8a4fd0', trim: '#e58ac0', base: '#cfd2d8', name: 'FUJI LINE  藤線' },
  shonan: { band: '#f08a24', trim: '#2f8a4c', base: '#cfd3d6', name: 'JR  湘南色' },
  crimson: { band: '#b5253a', trim: '#ffffff', base: '#d5d8db', name: 'JR  普通' },
  blue: { band: '#1f63c0', trim: '#7fb4ea', base: '#dfe3e8', name: 'JR  快速  RAPID' },
  retro: { band: '#b3232f', trim: '#b3232f', base: '#efe2c0', name: 'JR  特急  LIMITED EXPRESS', full: true },
  express: { band: '#17449b', trim: '#e8b93a', base: '#f3f6fa', name: 'LIMITED EXPRESS  特急 はやかぜ', full: true },
};
const RURAL: Record<string, Paint> = {
  cream: { base: '#efe3c4', band: '#c8402a', trim: '#b93a26', name: '' },
  lake: { base: '#eef3f6', band: '#2f7fc4', trim: '#286daa', name: '' },
  leaf: { base: '#f3efda', band: '#4c9a3f', trim: '#40843a', name: '' },
};
/** 新幹線: a long nose, small windows and one door. `upper` above the stripe, `lower` below it, `skirt` down to the rails. */
const SHINKANSEN: Record<string, { upper: string; stripe: string; lower: string; skirt: string; nose: number; name: string }> = {
  shinkansen: { upper: '#f5f7f9', stripe: '#1c4fa3', lower: '#f5f7f9', skirt: '#c9ced3', nose: 7.6, name: 'JR  ひかり' },
  hayate: { upper: '#0f8a72', stripe: '#e0559a', lower: '#f3f5f6', skirt: '#cfd4d8', nose: 8.8, name: 'JR  はやて' },
  komachi: { upper: '#b8192b', stripe: '#c9ccd0', lower: '#f3f4f5', skirt: '#8f959b', nose: 7, name: 'JR  こまち' },
};
/** Every model in train.pk. The game's list of trains is Railway::liveries() in src/sim/train.cpp. */
export const TRAINS: string[] = [...Object.keys(METRO).flatMap((k) => [`${k}_cab`, `${k}_mid`]), ...Object.keys(SHINKANSEN).flatMap((k) => [`${k}_cab`, `${k}_mid`]), ...Object.keys(RURAL).map((k) => `${k}_cab`), 'steam', 'coach', 'loco', 'wagon0', 'wagon1', 'wagon2'];
/** Carriage length, width and the height of its roof above the rails. */
export const TRAIN = { length: 19.5, width: 2.8, roof: 3.75 };

const canvas = (w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): THREE.Texture => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
};
const FONT = '"Hiragino Sans", "Yu Gothic", "Noto Sans JP", sans-serif';

/** One side of a carriage, 1950 × 260 px (1 cm each); `lit`: only the windows, for the night. */
function side(rural: boolean, lit: boolean, c: Paint): THREE.Texture {
  return canvas(1950, 260, (g) => {
    g.fillStyle = lit ? '#000' : c.base;
    g.fillRect(0, 0, 1950, 260);
    if (!lit) {
      if (rural) {
        g.fillStyle = c.band;
        g.fillRect(0, 165, 1950, 95);
        g.fillRect(0, 0, 1950, 26);
      } else {
        g.fillStyle = '#b4b9be'; // ribs in the stainless steel
        if (!c.full) for (let y = 172; y < 250; y += 12) g.fillRect(0, y, 1950, 3);
        g.fillStyle = c.band;
        g.fillRect(0, 140, 1950, 20);
        g.fillStyle = c.trim;
        g.fillRect(0, 160, 1950, 6);
        g.fillStyle = c.band;
        g.fillRect(0, 14, 1950, 10);
      }
    }
    const glass = (x: number, y: number, w: number, h: number) => {
      if (lit) g.fillStyle = '#ffe9c0';
      else {
        const k = g.createLinearGradient(0, y, 0, y + h);
        k.addColorStop(0, '#5d7383');
        k.addColorStop(0.5, '#26323b');
        k.addColorStop(1, '#1a2229');
        g.fillStyle = k;
      }
      g.beginPath();
      g.roundRect(x, y, w, h, 8);
      g.fill();
    };
    const doors = rural ? [250, 1600] : c === METRO.express ? [90, 1710] : [210, 670, 1130, 1590];
    for (const x of doors) {
      if (!lit) {
        g.fillStyle = rural || c.full ? c.base : '#d8dcdf';
        g.fillRect(x, 30, 150, 230);
        if (rural) (g.fillStyle = c.trim), g.fillRect(x, 165, 150, 95);
        g.strokeStyle = '#4a5057';
        g.lineWidth = 4;
        g.strokeRect(x, 30, 150, 230);
        g.beginPath();
        g.moveTo(x + 75, 30);
        g.lineTo(x + 75, 260);
        g.stroke();
      }
      glass(x + 12, 46, 52, 92);
      glass(x + 86, 46, 52, 92);
    }
    let from = rural ? 60 : 40;
    for (const x of [...doors, 1950 - (rural ? 40 : 20)]) {
      const w = x - 20 - from;
      const n = Math.max(1, Math.round(w / 150));
      if (w > 60) for (let i = 0; i < n; i++) glass(from + (w / n) * i + 5, 46, w / n - 10, 84);
      from = x + 170;
    }
    if (!lit && !rural) {
      g.fillStyle = c.base === '#c8261f' ? '#ffffff' : '#1b1f24';
      g.font = `bold 26px ${FONT}`;
      g.fillText(c.name, 460, 205);
    }
  });
}

function front(rural: boolean, lit: boolean, c: Paint): THREE.Texture {
  return canvas(560, 560, (g) => {
    g.fillStyle = lit ? '#000' : rural || c.full ? c.base : '#d3d7da';
    g.fillRect(0, 0, 560, 560);
    if (!lit) {
      g.fillStyle = c.band;
      g.fillRect(0, 340, 560, rural ? 220 : 60);
      if (!rural) (g.fillStyle = c.trim), g.fillRect(0, 400, 560, 16);
    }
    const pane = (x: number, w: number) => {
      const k = g.createLinearGradient(0, 110, 0, 320);
      k.addColorStop(0, lit ? '#6b5c40' : '#4f6474');
      k.addColorStop(1, lit ? '#2a2418' : '#141b20');
      g.fillStyle = k;
      g.beginPath();
      g.roundRect(x, 110, w, 210, 14);
      g.fill();
    };
    pane(28, 160);
    pane(204, 152);
    pane(372, 160);
    g.fillStyle = '#101214';
    g.fillRect(170, 30, 220, 60);
    g.fillStyle = '#ff9a2e';
    g.font = `bold 44px ${FONT}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(rural ? 'ワンマン' : c === METRO.express ? '特急' : '普通  道', 280, 62, 210);
  });
}

/**
 * A carriage standing on the rails (y = 0), its front towards +Z. Materials the game lights: `trainHead`, `trainTail`,
 * and `trainWin` with the windows in its emissive picture.
 */
export function buildTrainCar(kind: string): THREE.Group {
  if (kind === 'loco' || kind.startsWith('wagon')) return freight(kind);
  if (kind === 'steam') return steam();
  if (kind === 'coach') return coach();
  const name = kind.split('_')[0];
  if (name in SHINKANSEN) return shinkansen(name, kind.endsWith('_cab'));
  const rural = name in RURAL;
  const paint = rural ? RURAL[name] : METRO[name];
  const cab = kind.endsWith('_cab');
  const express = name === 'express';
  const g = new THREE.Group();
  const { length: L, width: W, roof } = TRAIN;
  const add = (geo: THREE.BufferGeometry, m: THREE.Material) => {
    const me = new THREE.Mesh(geo, m);
    me.castShadow = me.receiveShadow = true;
    g.add(me);
  };
  const std = (p: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(p);
  const FLOOR = 1.05;
  // Body with rounded shoulders.
  const w = W / 2;
  const s = new THREE.Shape();
  s.moveTo(-w, FLOOR - 0.25);
  s.lineTo(w, FLOOR - 0.25);
  s.lineTo(w, roof - 0.42);
  s.quadraticCurveTo(w, roof - 0.08, w - 0.55, roof - 0.03);
  s.quadraticCurveTo(0, roof + 0.06, -w + 0.55, roof - 0.03);
  s.quadraticCurveTo(-w, roof - 0.08, -w, roof - 0.42);
  s.closePath();
  add(new THREE.ExtrudeGeometry(s, { depth: L, bevelEnabled: false, curveSegments: 8 }).translate(0, 0, -L / 2), std({ color: rural ? '#8d8f8a' : paint.full ? paint.base : '#a4a9ad', metalness: rural || paint.full ? 0.1 : 0.5, roughness: 0.45 }));
  const skin = std({ name: 'trainWin', map: side(rural, false, paint), emissiveMap: side(rural, true, paint), emissive: '#ffffff', emissiveIntensity: 0, metalness: rural ? 0.05 : 0.35, roughness: 0.4 });
  const H = roof - 0.42 - (FLOOR - 0.25);
  for (const k of [1, -1]) add(new THREE.PlaneGeometry(L, H).rotateY((k * Math.PI) / 2).translate(k * (w + 0.006), FLOOR - 0.25 + H / 2, 0), skin);
  // Ends
  const face = std({ name: 'trainWin', map: front(rural, false, paint), emissiveMap: front(rural, true, paint), emissive: '#ffffff', emissiveIntensity: 0, roughness: 0.4 });
  const dark = std({ color: '#24272a', roughness: 0.8 });
  const fh = roof - 0.2 - (FLOOR - 0.25);
  if (cab && express) {
    // A long sloping nose, dark glass over the top of it.
    const nose = (inset: number, y0: number, depth: number, top: number): THREE.BufferGeometry => {
      const n = 10;
      const pos: number[] = [];
      const P = (i: number, x: number): [number, number, number] => {
        const t = i / n; // from the roof down to the tip
        const y = top + (y0 - top) * Math.sin((t * Math.PI) / 2);
        const z = L / 2 - 0.02 + depth * (1 - Math.cos((t * Math.PI) / 2)) + inset;
        return [x * (w - 0.02 - 0.28 * t - (inset ? 0.2 : 0)), y, z];
      };
      for (let i = 0; i < n; i++) {
        const [a, b, c, d] = [P(i, -1), P(i, 1), P(i + 1, 1), P(i + 1, -1)];
        pos.push(...a, ...d, ...c, ...a, ...c, ...b);
        if (!inset) for (const [p, q, f] of [[a, d, 1], [b, c, -1]] as const) { // the cheeks
          const [e, g2] = [[p[0], y0, p[2]], [q[0], y0, q[2]]];
          pos.push(...(f > 0 ? [...p, ...e, ...g2, ...p, ...g2, ...q] : [...p, ...g2, ...e, ...p, ...q, ...g2]));
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
      geo.computeVertexNormals();
      return geo;
    };
    add(nose(0, FLOOR - 0.25, 2.1, roof - 0.12), std({ color: paint.base, roughness: 0.35, side: THREE.DoubleSide }));
    add(nose(0.03, 2.35, 0.62, roof - 0.35), std({ color: '#10161c', roughness: 0.15, metalness: 0.2, side: THREE.DoubleSide }));
    add(new THREE.BoxGeometry(2.2, 0.16, 0.12).translate(0, 1.15, L / 2 + 1.93), std({ color: paint.band }));
    for (const x of [-0.8, 0.8]) {
      add(new THREE.SphereGeometry(0.13, 12, 8).translate(x, 1.42, L / 2 + 1.72), std({ name: 'trainHead', color: '#e8e8e2', emissive: '#fff4dc', emissiveIntensity: 0 }));
      add(new THREE.SphereGeometry(0.08, 10, 8).translate(x * 0.66, 1.42, L / 2 + 1.78), std({ name: 'trainTail', color: '#5a0d0d', emissive: '#ff1c10', emissiveIntensity: 0 }));
    }
  } else if (cab) {
    const q = new THREE.PlaneGeometry(W - 0.16, fh, 8, 1);
    const p = q.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, 0.16 * (1 - (p.getX(i) / w) ** 2)); // a gently curved face
    q.computeVertexNormals();
    add(q.translate(0, FLOOR - 0.25 + fh / 2, L / 2 + 0.01), face);
    for (const x of [-0.95, 0.95]) {
      add(new THREE.CircleGeometry(0.11, 16).translate(x, 1.42, L / 2 + 0.105), std({ name: 'trainHead', color: '#e8e8e2', emissive: '#fff4dc', emissiveIntensity: 0 }));
      add(new THREE.CircleGeometry(0.075, 14).translate(x * 0.72, 1.42, L / 2 + 0.135), std({ name: 'trainTail', color: '#5a0d0d', emissive: '#ff1c10', emissiveIntensity: 0 }));
    }
    add(new THREE.BoxGeometry(2.2, 0.5, 0.12).translate(0, 0.5, L / 2 - 0.1), dark); // obstacle deflector
  } else add(new THREE.PlaneGeometry(1.1, 2).translate(0, 2.1, L / 2 + 0.01), dark);
  add(new THREE.PlaneGeometry(1.1, 2).rotateY(Math.PI).translate(0, 2.1, -L / 2 - 0.01), dark);
  add(new THREE.BoxGeometry(1.2, 2.2, 0.5).translate(0, 2.05, -L / 2 - 0.2), std({ color: '#3a3d40', roughness: 0.95 })); // gangway bellows
  // Underneath: frames, wheels, boxes.
  const under: THREE.BufferGeometry[] = [];
  bogies(g, [-L / 2 + 3, L / 2 - 3]);
  for (const [z, l, x] of [[-3, 3, 0.7], [1.2, 2.4, -0.7], [3.4, 1.6, 0.7], [0, 5, 0]]) under.push(new THREE.BoxGeometry(0.9, 0.5, l).translate(x, 0.6, z));
  add(mergeGeometries(under.map((q) => q.toNonIndexed()))!, dark);
  // On the roof
  const grey = std({ color: '#80868a', roughness: 0.7 });
  for (const z of rural ? [0] : [-3.6, 3.6]) add(new THREE.BoxGeometry(1.7, 0.34, 3.2).translate(0, roof + 0.15, z), grey);
  if (!rural && !cab) {
    const bar = (a: [number, number], b: [number, number], t = 0.05) => {
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      return new THREE.BoxGeometry(t, len, t).rotateX(Math.atan2(b[0] - a[0], b[1] - a[1])).translate(0, (a[1] + b[1]) / 2, (a[0] + b[0]) / 2);
    };
    const top = 5.33;
    const panto = [bar([-0.9, roof + 0.1], [0.55, roof + 0.85], 0.07), bar([0.55, roof + 0.85], [-0.25, top], 0.06), new THREE.BoxGeometry(1.7, 0.05, 0.28).translate(0, top, -0.25), new THREE.BoxGeometry(1.2, 0.08, 1.7).translate(0, roof + 0.1, -0.2)];
    add(mergeGeometries(panto)!, std({ color: '#4c5054', metalness: 0.5, roughness: 0.5 }));
  }
  return g;
}

/** 貨物列車: a blue electric locomotive, container wagons and a tank wagon. */
function freight(kind: string): THREE.Group {
  const g = new THREE.Group();
  const { length: L, roof } = TRAIN;
  const std = (p: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(p);
  const add = (geo: THREE.BufferGeometry, m: THREE.Material) => {
    const me = new THREE.Mesh(geo, m);
    me.castShadow = me.receiveShadow = true;
    g.add(me);
  };
  const box = (w: number, h: number, l: number, x: number, y: number, z: number) => new THREE.BoxGeometry(w, h, l).translate(x, y, z);
  const dark = std({ color: '#24272a', roughness: 0.8 });
  const under: THREE.BufferGeometry[] = [box(2.5, 0.24, L - 0.4, 0, 0.98, 0)];
  bogies(g, [-L / 2 + 3, L / 2 - 3]);
  for (const s of [-1, 1]) under.push(box(0.4, 0.3, 0.7, 0, 0.75, s * (L / 2 + 0.05))); // couplers
  add(mergeGeometries(under.map((q) => q.toNonIndexed()))!, dark);
  const tail = std({ name: 'trainTail', color: '#5a0d0d', emissive: '#ff1c10', emissiveIntensity: 0 });
  if (kind === 'loco') {
    const blue = std({ color: '#1f4f9e', roughness: 0.45 });
    const cream = std({ color: '#ece6d2', roughness: 0.5 });
    add(box(2.78, 2.5, L - 1.2, 0, 2.3, 0), blue);
    add(box(2.8, 0.5, L - 1.18, 0, 1.45, 0), cream);
    add(box(2.5, 0.2, L - 1.6, 0, 3.62, 0), std({ color: '#7d8388', roughness: 0.7 }));
    const glass = std({ color: '#141b20', roughness: 0.15, metalness: 0.2 });
    for (const s of [-1, 1]) {
      for (const x of [-0.65, 0.65]) add(box(1.05, 0.75, 0.05, x, 2.95, s * (L / 2 - 0.58)), glass);
      for (const x of [-1.41, 1.41]) add(box(0.03, 0.7, 0.9, x, 2.95, s * (L / 2 - 1.5)), glass);
    }
    for (const x of [-1.41, 1.41]) for (let z = -5; z <= 5; z += 2.5) add(box(0.03, 0.7, 1.5, x, 2.7, z), std({ color: '#17386f', roughness: 0.7 }));
    for (const x of [-0.95, 0.95]) add(new THREE.CircleGeometry(0.14, 16).translate(x, 1.5, L / 2 - 0.55), std({ name: 'trainHead', color: '#e8e8e2', emissive: '#fff4dc', emissiveIntensity: 0 }));
    for (const z of [-5, 5]) {
      add(box(1.2, 0.08, 1.7, 0, roof + 0.08, z), dark);
      add(box(0.07, 1.5, 0.07, 0, 4.55, z), dark);
      add(box(1.7, 0.05, 0.28, 0, 5.33, z), dark);
    }
  } else if (kind === 'wagon2') {
    const grey = std({ color: '#3d4a52', roughness: 0.4, metalness: 0.3 });
    add(new THREE.CylinderGeometry(1.25, 1.25, L - 3, 24).rotateX(Math.PI / 2).translate(0, 2.4, 0), grey);
    for (const s of [-1, 1]) add(new THREE.SphereGeometry(1.25, 20, 10).scale(1, 1, 0.35).translate(0, 2.4, s * (L / 2 - 1.5)), grey);
    add(new THREE.CylinderGeometry(0.4, 0.4, 0.35, 14).translate(0, 3.72, 0), dark);
    add(new THREE.CylinderGeometry(1.262, 1.262, 1, 24, 1, true).rotateX(Math.PI / 2).translate(0, 2.4, 0), std({ color: '#e0a21c', roughness: 0.5 }));
  } else {
    // Five 12-foot containers, as on real Japanese freight trains.
    const colours = kind === 'wagon0' ? ['#8a2f3c', '#8a2f3c', '#2a5d9c', '#8a2f3c', '#c9ccc8'] : ['#2f7d5b', '#8a2f3c', '#8a2f3c', '#d0772a', '#2a5d9c'];
    const ribs: THREE.BufferGeometry[] = [];
    colours.forEach((c, i) => {
      const z = (i - 2) * 3.8;
      add(box(2.44, 2.5, 3.6, 0, 2.36, z), std({ color: c, roughness: 0.6 }));
      for (const x of [-1.235, 1.235]) for (let k = -1.5; k <= 1.5; k += 0.5) ribs.push(box(0.03, 2.2, 0.06, x, 2.36, z + k));
    });
    add(mergeGeometries(ribs)!, std({ color: '#5a5d60', roughness: 0.7 }));
  }
  if (kind !== 'loco') for (const x of [-0.9, 0.9]) add(new THREE.CircleGeometry(0.1, 14).rotateY(Math.PI).translate(x, 1.3, -L / 2 - 0.02), tail);
  return g;
}

const plain = (p: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(p);
const block = (w: number, h: number, l: number, x: number, y: number, z: number) => new THREE.BoxGeometry(w, h, l).translate(x, y, z);
/** A group whose parts cast and receive shadows. */
function parts(): { g: THREE.Group; add: (m: THREE.Material, ...geos: THREE.BufferGeometry[]) => void } {
  const g = new THREE.Group();
  return {
    g,
    add: (m, ...geos) => {
      const me = new THREE.Mesh(geos.length > 1 ? mergeGeometries(geos.map((q) => (q.index ? q.toNonIndexed() : q)))! : geos[0], m);
      me.castShadow = me.receiveShadow = true;
      g.add(me);
    },
  };
}
/** 車輪: a steel railway wheel at x, standing on its rail: a bright tread, the flange on the inner side, a thinner plate and the hub. */
const wheel = (r: number, x: number, z: number): THREE.BufferGeometry => {
  const side = Math.sign(x);
  const line = [[0.07, 0.1], [0.13, 0.1], [0.15, 0.035], [r - 0.09, 0.03], [r - 0.075, 0.065], [r, 0.065], [r + 0.004, -0.045], [r + 0.032, -0.055], [r + 0.028, -0.08], [r - 0.075, -0.08], [r - 0.09, -0.02], [0.15, -0.025], [0.13, -0.08], [0.07, -0.08]];
  const g = new THREE.LatheGeometry(line.map(([q, y]) => new THREE.Vector2(q, y)), 22).toNonIndexed();
  g.computeVertexNormals(); // hard edges, as turned on a lathe
  return g.rotateZ(-side * Math.PI / 2).translate(x, r, z);
};
const rod = (r: number, l: number, x: number, y: number, z: number) => new THREE.CylinderGeometry(r, r, l, 14).rotateZ(Math.PI / 2).translate(x, y, z);
/** 台車: at each z two axles with steel wheels, in a frame that rests on springs over the axle boxes. One shape for all trains. */
let bogie: THREE.Mesh[] = [];
function bogies(g: THREE.Group, zs: number[]): void {
  if (!bogie.length) bogie = makeBogie();
  for (const z of zs) for (const part of bogie) {
    const me = new THREE.Mesh(part.geometry, part.material);
    me.castShadow = me.receiveShadow = true;
    me.position.z = z;
    g.add(me);
  }
}
function makeBogie(): THREE.Mesh[] {
  const R = 0.43;
  const steel: THREE.BufferGeometry[] = [];
  const frame: THREE.BufferGeometry[] = [];
  for (const d of [-1.15, 1.15]) {
    steel.push(rod(0.075, 1.9, 0, R, d));
    for (const s of [-1, 1]) {
      steel.push(wheel(R, s * 0.53, d), rod(0.1, 0.05, s * 1.02, R, d));
      frame.push(block(0.2, 0.26, 0.34, s * 0.9, R, d), ...[-0.24, 0.24].map((k) => new THREE.CylinderGeometry(0.06, 0.06, 0.24, 10).translate(s * 0.9, 0.52, d + k)));
    }
  }
  for (const s of [-1, 1]) {
    frame.push(block(0.17, 0.16, 3.1, s * 0.9, 0.72, 0), block(0.17, 0.2, 1.2, s * 0.9, 0.6, 0)); // the side beam, deeper in the middle
    steel.push(new THREE.CylinderGeometry(0.2, 0.2, 0.2, 16).translate(s * 0.9, 0.88, 0)); // air spring
  }
  frame.push(block(1.7, 0.2, 0.5, 0, 0.66, 0));
  const { g, add } = parts();
  add(plain({ color: '#aeb4b9', metalness: 0.85, roughness: 0.34 }), ...steel);
  add(plain({ color: '#6f767c', metalness: 0.3, roughness: 0.6 }), ...frame);
  return g.children as THREE.Mesh[];
}

/** 新幹線: the body is drawn as rings that shrink towards the tip of the nose. */
function shinkansen(name: string, cab: boolean): THREE.Group {
  const c = SHINKANSEN[name];
  const { g, add } = parts();
  const { length: L, width: W, roof } = TRAIN;
  const w = W / 2;
  // Half of the outline, from below the floor up to the middle of the roof, in bands of one colour each.
  const low = 0.42;
  const roofLine = Array.from({ length: 9 }, (_, i): [number, number] => {
    const a = (i / 8) * (Math.PI / 2);
    return [(w - 0.05) * Math.cos(a) ** 0.62, 2.95 + (roof - 2.95) * Math.sin(a) ** 0.9];
  });
  const bands: [string, [number, number][]][] = [
    [c.skirt, [[w - 0.22, low], [w - 0.08, 0.95]]],
    [c.lower, [[w - 0.08, 0.95], [w, 1.2], [w, 1.72]]],
    [c.stripe, [[w, 1.72], [w, 1.94]]],
    [c.upper, [[w, 1.94], [w - 0.02, 2.6], ...roofLine]],
  ];
  const from = -L / 2 + 0.12;
  const base = L / 2 - (cab ? c.nose : 0.12);
  const N = cab ? 26 : 0;
  const rings = [{ z: from, h: 1, k: 1 }, { z: base, h: 1, k: 1 }];
  for (let i = 1; i <= N; i++) {
    const t = i / N;
    const e = t * t * (3 - 2 * t);
    rings.push({ z: base + c.nose * (1 - (1 - t) ** 1.25), h: 1 - 0.8 * (0.35 * t + 0.65 * e), k: 1 - 0.62 * t ** 2.6 });
  }
  const at = ([x, y]: [number, number], q: { h: number; k: number }, side: number, out = 0): [number, number] => [side * (x * q.k + out), low + (y - low) * q.h + out];
  const loft = (line: [number, number][], rs: { z: number; h: number; k: number }[], out = 0) => {
    const pos: number[] = [];
    const idx: number[] = [];
    for (const side of [1, -1]) {
      const at0 = pos.length / 3;
      for (const q of rs) for (const p of line) { const [x, y] = at(p, q, side, out); pos.push(x, y, q.z); }
      const m = line.length;
      for (let i = 0; i + 1 < rs.length; i++) for (let j = 0; j + 1 < m; j++) {
        const [a, b, d, e] = [at0 + i * m + j, at0 + i * m + j + 1, at0 + (i + 1) * m + j, at0 + (i + 1) * m + j + 1];
        idx.push(...(side > 0 ? [a, b, e, a, e, d] : [a, e, b, a, d, e]));
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    return geo;
  };
  // The skirt is open around the bogies, so that their wheels can be seen.
  const under = [-L / 2 + 3, L / 2 - 3 - (cab ? 2.2 : 0)];
  const OPEN = 1.75;
  const ring = (z: number) => { // the outline at any z
    const i = Math.max(1, rings.findIndex((q) => q.z >= z));
    const [p, q] = [rings[i - 1], rings[i]];
    const t = (z - p.z) / (q.z - p.z);
    return { z, h: p.h + (q.h - p.h) * t, k: p.k + (q.k - p.k) * t };
  };
  const pieces = [[from, under[0] - OPEN], [under[0] + OPEN, under[1] - OPEN], [under[1] + OPEN, rings[rings.length - 1].z]];
  for (const [colour, line] of bands)
    for (const [a, b] of colour === c.skirt && line === bands[0][1] ? pieces : [[from, rings[rings.length - 1].z]])
      add(plain({ color: colour, roughness: 0.3, metalness: 0.1 }), loft(line, [ring(a), ...rings.filter((q) => q.z > a && q.z < b), ring(b)]));
  const outline = bands.flatMap(([, l]) => l);
  const cap = (q: { z: number; h: number; k: number }) => // a flat wall that closes the body
    new THREE.ShapeGeometry(new THREE.Shape(outline.map((p) => new THREE.Vector2(...at(p, q, 1))).concat([...outline].reverse().map((p) => new THREE.Vector2(...at(p, q, -1)))))).translate(0, 0, q.z);
  for (const q of cab ? [rings[0]] : rings) add(plain({ color: '#b9bfc4', roughness: 0.5, side: THREE.DoubleSide }), cap(q));
  const glass = plain({ color: '#0f151a', roughness: 0.12, metalness: 0.25 });
  if (cab) {
    add(glass, loft(roofLine.slice(2), rings.slice(8, 14), 0.02)); // the windscreen, over the top of the nose
    const tip = rings[rings.length - 1];
    add(plain({ color: c.lower, roughness: 0.3 }), cap(tip));
    for (const x of [-1, 1]) {
      const q = rings[17];
      const [px, py] = at([w * 0.72, 3.1], q, x, 0.02);
      add(plain({ name: 'trainHead', color: '#f2f3f0', emissive: '#fff4dc', emissiveIntensity: 0 }), new THREE.SphereGeometry(0.17, 12, 8).scale(1, 0.6, 1.9).translate(px, py, q.z));
      add(plain({ name: 'trainTail', color: '#5a0d0d', emissive: '#ff1c10', emissiveIntensity: 0 }), new THREE.SphereGeometry(0.1, 10, 8).scale(1, 0.7, 1.9).translate(px * 0.98, py - 0.2, q.z + 0.35));
    }
  }
  // Small windows and one door, on both sides
  const len = base - from - (cab ? 0.6 : 0.3);
  const px = Math.round(len * 100);
  const picture = (lit: boolean) => canvas(px, 110, (q) => {
    q.fillStyle = lit ? '#000' : c.upper;
    q.fillRect(0, 0, px, 110);
    q.fillStyle = lit ? '#ffe9c0' : '#1a232b';
    for (let x = 190; x < px - 60; x += 96) q.beginPath(), q.roundRect(x, 24, 58, 62, 16), q.fill();
    q.beginPath(), q.roundRect(66, 26, 40, 54, 14), q.fill();
    if (!lit) (q.strokeStyle = '#7d858c'), (q.lineWidth = 3), q.strokeRect(40, 4, 92, 104);
  });
  const skin = plain({ name: 'trainWin', map: picture(false), emissiveMap: picture(true), emissive: '#ffffff', emissiveIntensity: 0, roughness: 0.3 });
  for (const k of [1, -1]) add(skin, new THREE.PlaneGeometry(len, 0.92).rotateY((k * Math.PI) / 2).translate(k * (w + 0.008), 2.46, from + 0.15 + len / 2));
  const sign = canvas(512, 64, (q) => {
    q.fillStyle = c.lower;
    q.fillRect(0, 0, 512, 64);
    q.fillStyle = '#26323b';
    q.font = `bold 44px ${FONT}`;
    q.textBaseline = 'middle';
    q.fillText(c.name, 8, 34);
  });
  for (const k of [1, -1]) add(plain({ map: sign, roughness: 0.4 }), new THREE.PlaneGeometry(2.6, 0.32).rotateY((k * Math.PI) / 2).translate(k * (w + 0.008), 1.45, -2));
  const dark = plain({ color: '#24272a', roughness: 0.85 });
  bogies(g, under);
  add(dark, block(1.7, 2.3, 0.5, 0, 2, -L / 2 - 0.05), ...under.map((z, i) => block(2.3, 0.05, 2 * OPEN, 0, i && cab ? 0.9 : 1, z)), block(2.2, 0.3, under[1] - under[0] - 2 * OPEN, 0, 0.72, (under[0] + under[1]) / 2), ...(cab ? [] : [block(1.7, 2.3, 0.2, 0, 2, L / 2 - 0.05)]));
  if (!cab) add(plain({ color: '#d9dde0', roughness: 0.6 }), block(1.9, 0.3, 4.5, 0, roof + 0.1, 0), block(0.08, 1.35, 0.3, 0, 4.7, 0), block(1.8, 0.06, 0.4, 0, 5.33, 0));
  return g;
}

/** 蒸気機関車: a black tank of steam on big wheels, the driver's cab, and the tender with coal. */
function steam(): THREE.Group {
  const { g, add } = parts();
  const black = plain({ color: '#17191b', roughness: 0.42, metalness: 0.5 });
  const cyl = (r: number, l: number, y: number, z: number) => new THREE.CylinderGeometry(r, r, l, 28).rotateX(Math.PI / 2).translate(0, y, z);
  const up = (r: number, h: number, y: number, z: number, x = 0) => new THREE.CylinderGeometry(r, r, h, 18).translate(x, y, z);
  add(black, cyl(0.86, 7.6, 2.35, 5), cyl(0.92, 1.5, 2.35, 8.7), up(0.24, 0.95, 3.6, 8.8), up(0.36, 0.55, 3.35, 6.6), up(0.3, 0.45, 3.32, 4.4),
    block(2.7, 0.08, 8.6, 0, 1.62, 5.1), block(2.7, 0.3, 0.3, 0, 1.05, 9.5), block(1.5, 0.5, 9, 0, 1.1, 4.8),
    block(2.7, 2.3, 0.1, 0, 2.5, 1.2), block(0.08, 1.2, 2.3, -1.33, 1.9, 0.05), block(0.08, 1.2, 2.3, 1.33, 1.9, 0.05), block(2.8, 0.12, 2.7, 0, 3.7, 0),
    ...[-1.31, 1.31].flatMap((x) => [block(0.08, 1.2, 0.12, x, 3.05, 1.1), block(0.08, 1.2, 0.12, x, 3.05, -1.05), block(0.07, 1.3, 1.6, x, 2.25, 8.8)]),
    block(2.6, 1.55, 6.6, 0, 1.95, -5.6), block(2.4, 0.3, 7.6, 0, 1.05, -5.6), block(0.5, 0.3, 0.8, 0, 0.9, -9.55));
  add(plain({ color: '#0c0d0e', roughness: 1 }), new THREE.SphereGeometry(1.1, 12, 8).scale(1.05, 0.5, 2.2).translate(0, 2.72, -5)); // coal
  add(plain({ color: '#c9a34a', roughness: 0.3, metalness: 0.8 }), cyl(0.875, 0.07, 2.35, 3.2), cyl(0.875, 0.07, 2.35, 6), block(0.9, 0.2, 0.03, 0, 2.35, 9.47));
  add(plain({ color: '#24272a', roughness: 0.6, metalness: 0.4 }), ...[2.4, 4.15, 5.9].flatMap((z) => [-0.53, 0.53].map((x) => wheel(0.76, x, z))), ...[0.4, 7.9].flatMap((z) => [-0.53, 0.53].map((x) => wheel(0.42, x, z))));
  bogies(g, [-3.8, -7.4]);
  add(plain({ color: '#b9bec2', roughness: 0.3, metalness: 0.9 }), ...[-0.78, 0.78].flatMap((x) => [block(0.07, 0.12, 4.2, x, 0.62, 4.15), block(0.07, 0.1, 2.6, x, 0.95, 6.6)]));
  add(plain({ color: '#1d2022', metalness: 0.5, roughness: 0.4 }), ...[-1.05, 1.05].map((x) => new THREE.CylinderGeometry(0.34, 0.34, 1.2, 18).rotateX(Math.PI / 2).translate(x, 1.0, 8.2)));
  add(plain({ name: 'trainHead', color: '#f2efe2', emissive: '#fff0c8', emissiveIntensity: 0 }), new THREE.CylinderGeometry(0.17, 0.17, 0.22, 16).rotateX(Math.PI / 2).translate(0, 3.42, 9.3));
  return g;
}

/** 旧型客車: an old brown carriage for the steam train. */
function coach(): THREE.Group {
  const { g, add } = parts();
  const { length: L, width: W, roof } = TRAIN;
  const picture = (lit: boolean) => canvas(1900, 230, (q) => {
    q.fillStyle = lit ? '#000' : '#5b2f22';
    q.fillRect(0, 0, 1900, 230);
    if (!lit) (q.fillStyle = '#d9c38a'), q.fillRect(0, 124, 1900, 5);
    q.fillStyle = lit ? '#ffdf9e' : '#1c2329';
    for (let x = 170; x < 1700; x += 118) q.fillRect(x, 36, 78, 72);
    for (const x of [46, 1796]) q.fillRect(x, 36, 56, 72);
  });
  const skin = plain({ name: 'trainWin', map: picture(false), emissiveMap: picture(true), emissive: '#ffffff', emissiveIntensity: 0, roughness: 0.55 });
  const brown = plain({ color: '#532a1e', roughness: 0.55 });
  add(brown, block(W, 2.3, L - 0.5, 0, 2.15, 0));
  for (const k of [1, -1]) add(skin, new THREE.PlaneGeometry(L - 0.5, 2.3).rotateY((k * Math.PI) / 2).translate(k * (W / 2 + 0.006), 2.15, 0));
  add(plain({ color: '#4b4e50', roughness: 0.8 }), new THREE.CylinderGeometry(1.5, 1.5, L - 0.4, 28, 1, false, -Math.PI / 2, Math.PI).rotateX(-Math.PI / 2).scale(0.95, 0.32, 1).translate(0, 3.28, 0), ...[-6, -2, 2, 6].map((z) => new THREE.CylinderGeometry(0.16, 0.2, 0.25, 12).translate(0, roof + 0.05, z)));
  bogies(g, [-L / 2 + 3, L / 2 - 3]);
  add(plain({ color: '#24272a', roughness: 0.85 }), block(1, 2, 0.3, 0, 2, -L / 2 + 0.15), block(1, 2, 0.3, 0, 2, L / 2 - 0.15), block(1.8, 0.4, 5, 0, 0.7, 0));
  for (const x of [-1.1, 1.1]) add(plain({ name: 'trainTail', color: '#5a0d0d', emissive: '#ff1c10', emissiveIntensity: 0 }), new THREE.CircleGeometry(0.1, 14).translate(x, 1.35, L / 2 - 0.24)); // the last one runs backwards
  return g;
}

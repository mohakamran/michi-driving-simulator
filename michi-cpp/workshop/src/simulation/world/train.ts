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
  express: { band: '#17449b', trim: '#e8b93a', base: '#f3f6fa', name: 'LIMITED EXPRESS  特急 はやかぜ', full: true },
};
const RURAL: Record<string, Paint> = {
  cream: { base: '#efe3c4', band: '#c8402a', trim: '#b93a26', name: '' },
  lake: { base: '#eef3f6', band: '#2f7fc4', trim: '#286daa', name: '' },
  leaf: { base: '#f3efda', band: '#4c9a3f', trim: '#40843a', name: '' },
};
/** Every model in train.pk. The game's list of trains is Railway::liveries() in src/sim/train.cpp. */
export const TRAINS: string[] = [...Object.keys(METRO).flatMap((k) => [`${k}_cab`, `${k}_mid`]), ...Object.keys(RURAL).map((k) => `${k}_cab`), 'loco', 'wagon0', 'wagon1', 'wagon2'];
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
  const name = kind.split('_')[0];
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
  for (const z of [-L / 2 + 3, L / 2 - 3]) {
    for (const x of [-0.85, 0.85]) under.push(new THREE.BoxGeometry(0.16, 0.34, 2.9).translate(x, 0.55, z));
    under.push(new THREE.BoxGeometry(1.7, 0.2, 0.5).translate(0, 0.62, z));
    for (const dz of [-1, 1]) for (const x of [-0.53, 0.53]) under.push(new THREE.CylinderGeometry(0.42, 0.42, 0.12, 18).rotateZ(Math.PI / 2).translate(x, 0.42, z + dz));
  }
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
  for (const z of [-L / 2 + 3, L / 2 - 3]) {
    for (const x of [-0.85, 0.85]) under.push(box(0.16, 0.34, 2.9, x, 0.55, z));
    for (const dz of [-1, 1]) for (const x of [-0.53, 0.53]) under.push(new THREE.CylinderGeometry(0.42, 0.42, 0.12, 18).rotateZ(Math.PI / 2).translate(x, 0.42, z + dz));
  }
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

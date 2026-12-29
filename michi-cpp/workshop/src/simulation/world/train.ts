import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

export type TrainKind = 'metro_cab' | 'metro_mid' | 'rural_cab';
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
function side(rural: boolean, lit: boolean): THREE.Texture {
  return canvas(1950, 260, (g) => {
    g.fillStyle = lit ? '#000' : rural ? '#efe3c4' : '#c9cdd1';
    g.fillRect(0, 0, 1950, 260);
    if (!lit) {
      if (rural) {
        g.fillStyle = '#c8402a';
        g.fillRect(0, 165, 1950, 95);
        g.fillRect(0, 0, 1950, 26);
      } else {
        g.fillStyle = '#b4b9be'; // ribs in the stainless steel
        for (let y = 172; y < 250; y += 12) g.fillRect(0, y, 1950, 3);
        g.fillStyle = '#1f8f5f';
        g.fillRect(0, 140, 1950, 20);
        g.fillStyle = '#f0a020';
        g.fillRect(0, 160, 1950, 6);
        g.fillStyle = '#1f8f5f';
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
    const doors = rural ? [250, 1600] : [210, 670, 1130, 1590];
    for (const x of doors) {
      if (!lit) {
        g.fillStyle = rural ? '#e4d6b2' : '#d8dcdf';
        g.fillRect(x, 30, 150, 230);
        if (rural) (g.fillStyle = '#b93a26'), g.fillRect(x, 165, 150, 95);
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
      g.fillStyle = '#1b1f24';
      g.font = `bold 26px ${FONT}`;
      g.fillText('MICHI LINE  道線', 460, 205);
    }
  });
}

function front(rural: boolean, lit: boolean): THREE.Texture {
  return canvas(560, 560, (g) => {
    g.fillStyle = lit ? '#000' : rural ? '#efe3c4' : '#d3d7da';
    g.fillRect(0, 0, 560, 560);
    if (!lit) {
      g.fillStyle = rural ? '#c8402a' : '#1f8f5f';
      g.fillRect(0, 340, 560, rural ? 220 : 60);
      if (!rural) (g.fillStyle = '#f0a020'), g.fillRect(0, 400, 560, 16);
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
    g.fillText(rural ? 'ワンマン' : '普通  道', 280, 62, 210);
  });
}

/**
 * A carriage standing on the rails (y = 0), its front towards +Z. Materials the game lights: `trainHead`, `trainTail`,
 * and `trainWin` with the windows in its emissive picture.
 */
export function buildTrainCar(kind: TrainKind): THREE.Group {
  const rural = kind === 'rural_cab';
  const cab = kind !== 'metro_mid';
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
  add(new THREE.ExtrudeGeometry(s, { depth: L, bevelEnabled: false, curveSegments: 8 }).translate(0, 0, -L / 2), std({ color: rural ? '#8d8f8a' : '#a4a9ad', metalness: rural ? 0.1 : 0.5, roughness: 0.45 }));
  const skin = std({ name: 'trainWin', map: side(rural, false), emissiveMap: side(rural, true), emissive: '#ffffff', emissiveIntensity: 0, metalness: rural ? 0.05 : 0.35, roughness: 0.4 });
  const H = roof - 0.42 - (FLOOR - 0.25);
  for (const k of [1, -1]) add(new THREE.PlaneGeometry(L, H).rotateY((k * Math.PI) / 2).translate(k * (w + 0.006), FLOOR - 0.25 + H / 2, 0), skin);
  // Ends
  const face = std({ name: 'trainWin', map: front(rural, false), emissiveMap: front(rural, true), emissive: '#ffffff', emissiveIntensity: 0, roughness: 0.4 });
  const dark = std({ color: '#24272a', roughness: 0.8 });
  const fh = roof - 0.2 - (FLOOR - 0.25);
  if (cab) {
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
  if (kind === 'metro_mid') {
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

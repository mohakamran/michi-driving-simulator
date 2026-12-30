import * as THREE from 'three';
import { CURB_HEIGHT } from '../maps/RoadNetwork';
import type { Building, Prop } from './layout';
import { BLADES, TUBES, drawBoard, signAtlas, type Uv } from './signAtlas';

/** Buildings with a character of their own: wooden townhouses, storehouses, bars and clubs, chain stores, a cinema, temples. */
const facingYaw = (f: Building['facing']) => (f === '+z' ? 0 : f === '-z' ? Math.PI : f === '+x' ? Math.PI / 2 : -Math.PI / 2);
type V = [number, number, number];
const PLAIN: Uv = [0.02, 0.02, 0.02, 0.02];
const hash = (n: number) => {
  const s = Math.sin(n * 127.1 + 11.7) * 43758.5453;
  return s - Math.floor(s);
};
/** Faces of one material: positions, normals, uvs and colours. */
class Faces {
  private pos: number[] = [];
  private nor: number[] = [];
  private uv: number[] = [];
  private col: number[] = [];
  m = new THREE.Matrix4();
  private n = new THREE.Matrix3();
  at(m: THREE.Matrix4) {
    this.m = m;
    this.n.getNormalMatrix(m);
  }
  /** Bottom left, bottom right, top right, top left, as seen from outside. */
  quad(a: V, b: V, c: V, d: V, uv: Uv = PLAIN, color = '#ffffff') {
    const [p, q, r, s] = [a, b, c, d].map((v) => new THREE.Vector3(...v).applyMatrix4(this.m));
    const nn = q.clone().sub(p).cross(s.clone().sub(p)).normalize();
    if (nn.lengthSq() < 0.5) nn.copy(r.clone().sub(q).cross(s.clone().sub(q)).normalize());
    const k = new THREE.Color(color);
    const u = [[uv[0], uv[1]], [uv[2], uv[1]], [uv[2], uv[3]], [uv[0], uv[3]]];
    const v = [p, q, r, s];
    for (const i of [0, 1, 2, 0, 2, 3]) {
      this.pos.push(v[i].x, v[i].y, v[i].z);
      this.nor.push(nn.x, nn.y, nn.z);
      this.uv.push(...u[i]);
      this.col.push(k.r, k.g, k.b);
    }
  }
  tri(a: V, b: V, c: V, uv: Uv = PLAIN, color = '#ffffff') {
    this.quad(a, b, c, c, uv, color);
  }
  /** A box; `tile`: metres that one picture covers (0: plain colour). */
  box(x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, color: string, tile = 0) {
    const t = (w: number, h: number): Uv => (tile ? [0, 0, w / tile, h / tile] : PLAIN);
    const [w, h, d] = [x1 - x0, y1 - y0, z1 - z0];
    this.quad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], t(w, h), color);
    this.quad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], t(w, h), color);
    this.quad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], t(d, h), color);
    this.quad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], t(d, h), color);
    this.quad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], t(w, d), color);
    this.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], t(w, d), color);
  }
  build(): THREE.BufferGeometry | null {
    if (!this.pos.length) return null;
    const g = new THREE.BufferGeometry();
    for (const [k, a, n] of [['position', this.pos, 3], ['normal', this.nor, 3], ['uv', this.uv, 2], ['color', this.col, 3]] as const) g.setAttribute(k, new THREE.Float32BufferAttribute(a, n));
    return g;
  }
}

const picture = (w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, repeat = true) => {
  const c = document.createElement('canvas');
  [c.width, c.height] = [w, h];
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
};
/** Weathered boards, 2 m wide: the colour comes from the wall. */
const planks = () => picture(512, 512, (g) => {
  for (let i = 0; i < 12; i++) {
    const [x, w] = [(i * 512) / 12, 512 / 12];
    const v = 205 + hash(i) * 45;
    g.fillStyle = `rgb(${v},${v},${v})`;
    g.fillRect(x, 0, w, 512);
    for (let k = 0; k < 26; k++) {
      g.fillStyle = `rgba(60,45,30,${0.04 + hash(i * 40 + k) * 0.1})`;
      g.fillRect(x + hash(i * 9 + k) * w, hash(k * 7 + i) * 512, 1.5, 60 + hash(k + i) * 200);
    }
    g.fillStyle = 'rgba(20,14,8,0.75)';
    g.fillRect(x, 0, 3, 512);
  }
});
/** 瓦: rows of roof tiles, 1.2 m. */
const tiles = () => picture(256, 256, (g) => {
  g.fillStyle = '#c9ccd0';
  g.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 4; y++) for (let x = 0; x < 5; x++) {
    const s = g.createLinearGradient(x * 51.2, 0, (x + 1) * 51.2, 0);
    s.addColorStop(0, '#6f7478'), s.addColorStop(0.35, '#e2e5e8'), s.addColorStop(0.75, '#a9adb1'), s.addColorStop(1, '#5a5f63');
    g.fillStyle = s;
    g.fillRect(x * 51.2, y * 64, 51.2, 64);
    g.fillStyle = 'rgba(15,18,20,0.6)';
    g.fillRect(x * 51.2, y * 64 + 57, 51.2, 7);
  }
});
/** なまこ壁: dark tiles with raised white joints, 1.6 m. */
const namako = () => picture(256, 256, (g) => {
  g.fillStyle = '#4b5257';
  g.fillRect(0, 0, 256, 256);
  g.strokeStyle = '#f2f1ec';
  g.lineWidth = 15;
  for (let k = -4; k < 9; k++) for (const s of [1, -1]) {
    g.beginPath();
    g.moveTo(k * 64 * 1, s > 0 ? 0 : 256);
    g.lineTo(k * 64 + 256, s > 0 ? 256 : 0);
    g.stroke();
  }
});
const brick = () => picture(512, 512, (g) => { // 4 m: brick with a tall arched window
  g.fillStyle = '#c9b8a8';
  g.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 48; y++) for (let x = -1; x < 18; x++) {
    const v = hash(x * 3 + y * 17);
    g.fillStyle = `rgb(${140 + v * 45},${58 + v * 26},${44 + v * 18})`;
    g.fillRect(x * 30 + (y % 2) * 15, y * 10.67, 28, 9);
  }
  g.fillStyle = '#e6dccb';
  g.beginPath(), g.arc(256, 230, 92, Math.PI, 0), g.lineTo(348, 420), g.lineTo(164, 420), g.fill();
  g.fillStyle = '#26323a';
  g.beginPath(), g.arc(256, 230, 76, Math.PI, 0), g.lineTo(332, 404), g.lineTo(180, 404), g.fill();
  g.fillStyle = '#d9cdb8';
  for (const x of [215, 252, 289]) g.fillRect(x, 156, 7, 248);
  for (const y of [230, 290, 350]) g.fillRect(180, y, 152, 6);
});
/** The fronts of the wooden houses, four kinds, by day (night = false) and the light in them after dark. */
const fronts = (night: boolean) => picture(2048, 1024, (g) => {
  g.fillStyle = night ? '#000' : '#fff';
  g.fillRect(0, 0, 2048, 1024);
  const wood = ['#4b3626', '#5a4230', '#392a20', '#6a4c33'];
  for (let i = 0; i < 4; i++) {
    const x = i * 512;
    const paper = night ? '#ffc877' : '#efe5cc';
    const bar = night ? '#1d120a' : ['#2c1f16', '#3a2a1d', '#1f1712', '#442f1f'][i];
    if (!night) {
      g.fillStyle = wood[i];
      g.fillRect(x, 512, 512, 512);
      g.fillStyle = ['#e3dac4', '#cdbd9c', '#5a4230', '#efe9dc'][i]; // upstairs: plaster or boards
      g.fillRect(x, 0, 512, 512);
      g.fillStyle = bar;
      for (const y of [0, 240, 486]) g.fillRect(x, y, 512, 26);
      for (const k of [0, 166, 330, 492]) g.fillRect(x + k, 0, 20, 512);
    }
    // Upstairs: low windows with thick wooden bars (むしこ窓) or paper screens.
    for (const k of [0, 1, 2]) {
      const [wx, wy, ww, wh] = [x + 34 + k * 164, 90, 118, i % 2 ? 130 : 96];
      if (night && (k + i) % 3 === 0) continue;
      g.fillStyle = paper;
      g.fillRect(wx, wy, ww, wh);
      g.fillStyle = bar;
      for (let q = 0; q <= 7; q++) g.fillRect(wx + (q * (ww - 8)) / 7, wy, 8, wh);
      if (i % 2) g.fillRect(wx, wy + wh / 2, ww, 6);
    }
    // Downstairs: a sliding door with paper panes and a long lattice (格子) beside it.
    const door = i % 2 ? 30 : 330;
    const lat = i % 2 ? 220 : 24;
    g.fillStyle = paper;
    g.fillRect(x + door, 610, 152, 370);
    g.fillRect(x + lat, 640, 270, 250);
    g.fillStyle = bar;
    for (let q = 0; q <= 4; q++) g.fillRect(x + door + q * 36, 610, 8, 370);
    for (let q = 0; q <= 5; q++) g.fillRect(x + door, 610 + q * 72, 152, 7);
    g.fillRect(x + door, 900, 152, 80);
    for (let q = 0; q <= 20; q++) g.fillRect(x + lat + q * 13.2, 640, 7, 250);
    for (const y of [634, 760, 884]) g.fillRect(x + lat - 4, y, 278, 10);
    if (!night) {
      g.fillStyle = '#8b877d'; // a stone sill
      g.fillRect(x, 988, 512, 36);
    }
  }
}, false);
/** The glass front of a shop or a restaurant with its light on, 12 m wide. */
const glassFront = (night: boolean) => picture(1024, 256, (g) => {
  g.fillStyle = night ? '#ffe9c0' : '#b8c7cc';
  g.fillRect(0, 0, 1024, 256);
  for (let i = 0; i < 60; i++) {
    g.fillStyle = `hsla(${hash(i) * 360},45%,${night ? 60 : 45}%,0.55)`;
    g.fillRect(hash(i * 3) * 1000, 100 + hash(i * 5) * 100, 14 + hash(i * 7) * 40, 20 + hash(i * 11) * 50);
  }
  g.fillStyle = night ? '#fff6e0' : '#dfe9ec';
  for (let i = 0; i < 8; i++) g.fillRect(40 + i * 128, 18, 80, 8);
  g.fillStyle = '#3c4246';
  for (let i = 0; i <= 8; i++) g.fillRect(Math.min(1016, i * 127), 0, 8, 256);
  for (const y of [0, 72, 246]) g.fillRect(0, y, 1024, 9);
  g.fillRect(508, 72, 6, 180);
});

export interface StreetBuildings {
  group: THREE.Group;
  /** Materials that light up at night: [material, day, night]. */
  night: [THREE.MeshStandardMaterial, number, number][];
}

export function buildStreetBuildings(buildings: Building[], shadows: boolean): StreetBuildings {
  const group = new THREE.Group();
  const [plain, wood, roof, grid, bricks, front, glass, signs] = Array.from({ length: 8 }, () => new Faces());
  const all = [plain, wood, roof, grid, bricks, front, glass, signs];
  const atlas = signAtlas();
  /** A saddle roof over x0…x1, z0…z1 from height y: ridge along x (or along z). */
  const saddle = (x0: number, x1: number, z0: number, z1: number, y: number, rise: number, over: number, color: string, wall: Faces, wallColor: string, alongZ = false) => {
    const f = (x: number, h: number, z: number): V => (alongZ ? [z, h, -x] : [x, h, z]);
    const [a0, a1, b0, b1] = alongZ ? [-z1, -z0, x0, x1] : [x0, x1, z0, z1];
    const mid = (b0 + b1) / 2;
    const half = (b1 - b0) / 2;
    const drop = (over * rise) / half;
    const [e0, e1] = [a0 - over * 0.5, a1 + over * 0.5];
    const uv: Uv = [0, 0, (e1 - e0) / 1.2, Math.hypot(half + over, rise + drop) / 1.2];
    const [lo, top] = [y - drop, y + rise];
    roof.quad(f(e0, lo, b1 + over), f(e1, lo, b1 + over), f(e1, top, mid), f(e0, top, mid), uv, color);
    roof.quad(f(e1, lo, b0 - over), f(e0, lo, b0 - over), f(e0, top, mid), f(e1, top, mid), uv, color);
    // Underside and edges, so that the eaves have a body.
    const t = 0.16;
    plain.quad(f(e1, lo - t, b1 + over), f(e0, lo - t, b1 + over), f(e0, top - t, mid), f(e1, top - t, mid), PLAIN, '#4a3a2c');
    plain.quad(f(e0, lo - t, b0 - over), f(e1, lo - t, b0 - over), f(e1, top - t, mid), f(e0, top - t, mid), PLAIN, '#4a3a2c');
    plain.quad(f(e0, lo - t, b1 + over), f(e1, lo - t, b1 + over), f(e1, lo, b1 + over), f(e0, lo, b1 + over), PLAIN, '#3a3f43');
    plain.quad(f(e1, lo - t, b0 - over), f(e0, lo - t, b0 - over), f(e0, lo, b0 - over), f(e1, lo, b0 - over), PLAIN, '#3a3f43');
    for (const [e, s] of [[e1, 1], [e0, -1]] as const) for (const [b, k] of [[b1 + over, 1], [b0 - over, -1]] as const) {
      const q: [V, V, V, V] = [f(e, lo - t, b), f(e, top - t, mid), f(e, top, mid), f(e, lo, b)];
      if (s * k > 0) plain.quad(...q, PLAIN, '#3a3f43');
      else plain.quad(q[1], q[0], q[3], q[2], PLAIN, '#3a3f43');
    }
    // Ridge and the triangles of the end walls.
    const r = 0.16;
    if (alongZ) plain.box(mid - r, mid + r, top - 0.05, top + 0.2, -e1, -e0, '#33383c');
    else plain.box(e0, e1, top - 0.05, top + 0.2, mid - r, mid + r, '#33383c');
    wall.tri(f(a1, y, b1), f(a1, y, b0), f(a1, top, mid), [0, 0, (b1 - b0) / 2, rise / 2], wallColor);
    wall.tri(f(a0, y, b0), f(a0, y, b1), f(a0, top, mid), [0, 0, (b1 - b0) / 2, rise / 2], wallColor);
  };
  /** A sign from the big picture, facing out (+z) at z; `both`: a board that sticks out, to be read from both sides. */
  const face = (uv: Uv, x: number, y: number, w: number, h: number, z: number) => signs.quad([x - w / 2, y - h / 2, z], [x + w / 2, y - h / 2, z], [x + w / 2, y + h / 2, z], [x - w / 2, y + h / 2, z], uv);
  const blade = (uv: Uv, x: number, y: number, w: number, h: number, z0: number) => {
    const t = 0.12;
    signs.quad([x + t, y, z0 + w], [x + t, y, z0], [x + t, y + h, z0], [x + t, y + h, z0 + w], uv);
    signs.quad([x - t, y, z0], [x - t, y, z0 + w], [x - t, y + h, z0 + w], [x - t, y + h, z0], uv);
    plain.quad([x - t, y, z0 + w], [x + t, y, z0 + w], [x + t, y + h, z0 + w], [x - t, y + h, z0 + w], PLAIN, '#d7d7d2');
  };
  const tube = (k: number, x0: number, x1: number, y0: number, y1: number, z: number) => signs.quad([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], atlas.tube[k % TUBES.length]);
  const lantern = (x: number, y: number, z: number) => {
    for (let i = 0; i < 8; i++) {
      const p = (k: number, h: number): V => [x + Math.sin((k * Math.PI) / 4) * 0.2, y + h, z + Math.cos((k * Math.PI) / 4) * 0.2];
      signs.quad(p(i, 0), p(i + 1, 0), p(i + 1, 0.5), p(i, 0.5), atlas.tube[4]);
    }
    plain.box(x - 0.13, x + 0.13, y + 0.5, y + 0.56, z - 0.13, z + 0.13, '#1a1a1a');
    plain.box(x - 0.13, x + 0.13, y - 0.05, y, z - 0.13, z + 0.13, '#1a1a1a');
  };
  /** 屋上広告塔: a board on a steel frame on the roof. */
  const roofBoard = (key: string, w: number, y: number, z: number) => {
    const h = w * 0.3125;
    for (const x of [-w * 0.4, -w * 0.13, w * 0.13, w * 0.4]) plain.box(x - 0.08, x + 0.08, y, y + 1 + h, z - 0.5, z - 0.34, '#5d6266');
    plain.box(-w / 2 - 0.12, w / 2 + 0.12, y + 0.9, y + 1.1 + h, z - 0.3, z - 0.02, '#34383b');
    face(atlas.board.get(key)!, 0, y + 1 + h / 2, w, h, z);
    face(atlas.board.get(key)!, 0, y + 1 + h / 2, w, h, z);
  };

  for (const b of buildings) {
    if (b.type !== 'special') continue;
    const yaw = facingYaw(b.facing);
    const side = b.facing === '+x' || b.facing === '-x';
    const [W, D] = side ? [b.maxZ - b.minZ, b.maxX - b.minX] : [b.maxX - b.minX, b.maxZ - b.minZ];
    const [hw, hd, H] = [W / 2, D / 2, b.height];
    const m = new THREE.Matrix4().makeRotationY(yaw).setPosition((b.minX + b.maxX) / 2, CURB_HEIGHT - 0.01, (b.minZ + b.maxZ) / 2);
    for (const f of all) f.at(m);
    const [look, detail] = (b.look ?? '').split(':');
    const h = (k: number) => hash(b.id * 7.3 + k);
    if (look === 'machiya') {
      const i = Math.floor(h(1) * 4);
      const dark = ['#5d4634', '#6d5340', '#4a382b', '#7a5a40'][i];
      wood.box(-hw, hw, 0, H, -hd, hd, dark, 2);
      const z = hd + 0.03;
      const q = i * 0.25;
      front.quad([-hw, 2.85, z], [hw, 2.85, z], [hw, H, z], [-hw, H, z], [q + 0.001, 0.5, q + 0.249, 1]);
      front.quad([-hw, 0, z], [hw, 0, z], [hw, 2.85, z], [-hw, 2.85, z], [q + 0.001, 0, q + 0.249, 0.5]);
      // 庇: the small roof between the storeys.
      const [y0, y1, out] = [2.72, 3.2, 1.0];
      const tone = ['#4c5156', '#565b5e', '#43494f'][Math.floor(h(2) * 3)];
      roof.quad([-hw - 0.05, y0, z + out], [hw + 0.05, y0, z + out], [hw + 0.05, y1, z], [-hw - 0.05, y1, z], [0, 0, W / 1.2, 0.9], tone);
      plain.quad([hw + 0.05, y0 - 0.1, z + out], [-hw - 0.05, y0 - 0.1, z + out], [-hw - 0.05, y1 - 0.12, z], [hw + 0.05, y1 - 0.12, z], PLAIN, '#3b2d21');
      plain.quad([-hw - 0.05, y0 - 0.1, z + out], [hw + 0.05, y0 - 0.1, z + out], [hw + 0.05, y0, z + out], [-hw - 0.05, y0, z + out], PLAIN, '#33383c');
      saddle(-hw, hw, -hd, hd, H, D * 0.23, 0.55, tone, wood, dark);
      const shop = h(3);
      if (shop < 0.62) { // a shop or an eating house: curtain, wooden board, lantern
        const door = i % 2 ? -hw + W * 0.205 : -hw + W * 0.793;
        const colour = ['#1d2b4f', '#7a1f1f', '#3b2d21', '#e8e1cf', '#2f5d3a'][Math.floor(h(4) * 5)];
        const w = W * 0.3;
        for (let k = 0; k < 3; k++) plain.quad([door - w / 2 + (k * w) / 3 + 0.02, 1.62, z + 0.12], [door - w / 2 + ((k + 1) * w) / 3 - 0.02, 1.62, z + 0.12], [door - w / 2 + ((k + 1) * w) / 3 - 0.02, 2.3, z + 0.12], [door - w / 2 + (k * w) / 3 + 0.02, 2.3, z + 0.12], PLAIN, colour);
        plain.box(door - w / 2 - 0.1, door + w / 2 + 0.1, 2.3, 2.34, z + 0.1, z + 0.14, '#2a1f16');
        if (shop < 0.4) lantern(door + (i % 2 ? 1 : -1) * (w / 2 + 0.35), 1.75, z + 0.45);
        if (shop < 0.25) blade(atlas.blade[[2, 12, 19, 22, 25, 30][Math.floor(h(5) * 6)]], i % 2 ? hw - 0.4 : -hw + 0.4, 3.35, 0.55, 1.1, z + 0.12);
      }
      if (h(6) < 0.5) plain.box(-0.35, 0.35, 0, 0.5, z + 0.2, z + 0.55, '#6b5a46'); // a bench or a box by the wall
    } else if (look === 'kura') {
      plain.box(-hw, hw, 1.7, H, -hd, hd, '#efece2');
      grid.box(-hw - 0.03, hw + 0.03, 0, 1.7, -hd - 0.03, hd + 0.03, '#ffffff', 1.6);
      plain.box(-hw - 0.08, hw + 0.08, H - 0.35, H, -hd - 0.08, hd + 0.08, '#e2ded1');
      saddle(-hw, hw, -hd, hd, H, W * 0.26, 0.4, '#4a4f54', plain, '#efece2', true);
      plain.box(-0.85, 0.85, 0, 2.5, hd, hd + 0.12, '#d8d3c4');
      plain.box(-0.6, 0.6, 0, 2.25, hd + 0.1, hd + 0.16, '#23201d');
      for (const s of [-1, 1]) plain.box(s * 1.15 - 0.28, s * 1.15 + 0.28, 0.1, 2.35, hd + 0.02, hd + 0.2, '#2f2c28');
      plain.box(-0.45, 0.45, H - 1.5, H - 0.7, hd, hd + 0.1, '#d8d3c4');
      plain.box(-0.3, 0.3, H - 1.38, H - 0.82, hd + 0.08, hd + 0.14, '#23201d');
    } else if (look === 'bar') { // 雑居ビル: a narrow house with a bar on every floor
      const wall = ['#3b3d42', '#5a4a46', '#6f6a62', '#2d3440', '#7d6f63', '#484048'][Math.floor(h(1) * 6)];
      const fh = H / b.floors;
      plain.box(-hw, hw, 0, H, -hd, hd, wall);
      plain.box(-hw - 0.05, hw + 0.05, H, H + 0.7, -hd - 0.05, hd + 0.05, '#2a2c30');
      const s = h(2) < 0.5 ? 1 : -1;
      for (let f = 0; f < b.floors; f++) {
        const y = f * fh;
        if (f) signs.quad([-hw + 0.5, y + 0.2, hd + 0.03], [hw - 0.5, y + 0.2, hd + 0.03], [hw - 0.5, y + fh - 0.2, hd + 0.03], [-hw + 0.5, y + fh - 0.2, hd + 0.03], atlas.windows[Math.floor(h(10 + f) * 8)]);
        if (f) blade(atlas.blade[Math.floor(h(30 + f) * BLADES.length)], s * (hw - 0.25), y + 0.15, 1.1, Math.min(fh - 0.25, 2.5), hd + 0.12);
        if (f && h(50 + f) < 0.4) blade(atlas.blade[Math.floor(h(60 + f) * BLADES.length)], -s * (hw - 0.25), y + 0.15, 0.95, Math.min(fh - 0.25, 2.3), hd + 0.12);
      }
      glass.quad([-hw + 0.4, 0.05, hd + 0.04], [hw - 0.4, 0.05, hd + 0.04], [hw - 0.4, 2.45, hd + 0.04], [-hw + 0.4, 2.45, hd + 0.04], [0, 0, W / 12, 1]);
      const key = ['izakaya', 'karaoke', 'ramen', 'yakiniku', 'game', 'izakaya'][Math.floor(h(3) * 6)];
      face(atlas.board.get(key)!, 0, 3, Math.min(W - 0.4, 5.2), Math.min(W - 0.4, 5.2) * 0.26, hd + 0.12);
      tube(Math.floor(h(4) * 6), -hw + 0.1, hw - 0.1, 2.5, 2.58, hd + 0.14);
      for (const k of [-1, 0, 1]) if (h(5) < 0.6) lantern(k * (hw - 1), 1.85, hd + 0.5);
      if (b.floors >= 5 && W > 7.5 && h(7) < 0.7) roofBoard(['adPhone', 'adTea', 'adBeer', 'adOnsen'][Math.floor(h(8) * 4)], W - 0.4, H + 0.7, hd - 0.5);
    } else if (look === 'club') {
      const key = detail || 'club';
      const c = key === 'club' ? 0 : 1;
      plain.box(-hw, hw, 0, H, -hd, hd, '#121218');
      const z = hd + 0.05;
      for (let k = 0; k < 4; k++) { // frames of neon tubes, one inside the other
        const [x, y0, y1] = [hw - 0.4 - k * 0.55, 0.3 + k * 0.1, H - 0.4 - k * 0.5];
        for (const q of [-1, 1]) tube(c + k, q * x - 0.05, q * x + 0.05, y0, y1, z);
        tube(c + k, -x, x, y1 - 0.05, y1 + 0.05, z);
      }
      face(atlas.board.get(key)!, 0, H * 0.58, W * 0.66, W * 0.66 * 0.3125, z + 0.1);
      plain.box(-1.3, 1.3, 0, 2.5, hd, hd + 0.1, '#050507');
      tube(6, -1.4, 1.4, 2.5, 2.6, hd + 0.14);
      plain.box(-1.8, 1.8, 2.75, 2.9, hd, hd + 1.3, '#25252d');
      blade(atlas.blade[c ? 13 : 5], hw - 0.3, H * 0.3, 1.2, H * 0.6, hd + 0.12);
    } else if (look === 'store') { // a roadside shop or restaurant with its big sign and glass front
      const [bg, wall, band] = ({
        hama: ['hama', '#f3efe6', '#17337a'], second: ['second', '#f2f2ee', '#111111'], hardoff: ['hardoff', '#eef1f4', '#0a4fa3'], mcd: ['mcd', '#5a3f2e', '#c8102e'],
        kfc: ['kfc', '#f5f1ea', '#c4122f'], family: ['family', '#f1ead9', '#2f7d32'], ramen: ['ramen', '#40302a', '#b71c1c'], udon: ['udon', '#e9dfc8', '#263238'], yakiniku: ['yakiniku', '#2c2624', '#8f1c0c'],
      } as Record<string, [string, string, string]>)[detail] ?? ['family', '#f1ead9', '#2f7d32'];
      plain.box(-hw, hw, 0, H, -hd, hd, wall);
      const low = Math.min(H - 1.5, 3.1);
      glass.quad([-hw + 0.8, 0.1, hd + 0.03], [hw - 0.8, 0.1, hd + 0.03], [hw - 0.8, low - 0.25, hd + 0.03], [-hw + 0.8, low - 0.25, hd + 0.03], [0, 0, W / 12, 1]);
      glass.quad([hw + 0.03, 0.9, hd - 0.8], [hw + 0.03, 0.9, -hd * 0.2], [hw + 0.03, low - 0.25, -hd * 0.2], [hw + 0.03, low - 0.25, hd - 0.8], [0, 0.3, D / 20, 1]);
      plain.box(-hw - 0.05, hw + 0.05, low, H + 0.35, hd - 0.1, hd + 0.25, band);
      plain.box(-hw - 0.05, hw + 0.05, H, H + 0.35, -hd - 0.05, hd, band);
      const sh = Math.min(H + 0.1 - low, W * 0.62 * 0.3125);
      face(atlas.board.get(bg)!, 0, low + (H + 0.35 - low) / 2, sh / 0.3125, sh, hd + 0.29);
      plain.box(-1.7, 1.7, low - 0.35, low - 0.2, hd, hd + 1.5, band);
      if (detail === 'udon' || detail === 'ramen' || detail === 'hama') for (const x of [-hw + 1, hw - 1]) lantern(x, 1.9, hd + 0.5);
    } else if (look === 'cinema') {
      const old = detail === 'meiga';
      plain.box(-hw, hw, 0, H, -hd, hd, old ? '#cbb893' : '#3a3f55');
      glass.quad([-hw + 1, 0.05, hd + 0.03], [hw - 1, 0.05, hd + 0.03], [hw - 1, 3, hd + 0.03], [-hw + 1, 3, hd + 0.03], [0, 0, W / 12, 1]);
      plain.box(-hw + 0.5, hw - 0.5, 3.2, 3.6, hd, hd + 2.2, old ? '#7a1c14' : '#22253a');
      for (let k = 0; k < Math.floor(W / 0.7) - 2; k++) tube(2, -hw + 0.8 + k * 0.7, -hw + 1.0 + k * 0.7, 3.32, 3.48, hd + 2.21); // the row of bulbs
      const w = Math.min(W * 0.7, 16);
      face(atlas.board.get(old ? 'meiga' : 'cinema')!, 0, H - 0.5 - w * 0.156, w, w * 0.3125, hd + 0.1);
      const n = Math.floor((W - 3) / 3.4); // film posters
      for (let k = 0; k < n; k++) {
        const x = (k - (n - 1) / 2) * 3.4;
        plain.box(x - 1.15, x + 1.15, 3.9, 3.9 + 2.9, hd, hd + 0.08, ['#8c1c2b', '#1c4b8c', '#c98a1b', '#2b6b4a', '#5a2b7a'][(k + b.id) % 5]);
        plain.box(x - 0.95, x + 0.95, 5.0, 6.6, hd + 0.08, hd + 0.1, ['#f0d9b5', '#d9ecff', '#26180b', '#f7f7f0', '#ffd6ef'][(k + b.id) % 5]);
      }
    } else if (look === 'station') {
      wood.box(-hw, hw, 0, H, -hd, hd, '#8a6a4c', 2);
      plain.box(-hw - 0.03, hw + 0.03, H - 1.1, H, -hd - 0.03, hd + 0.03, '#e8dfc9');
      saddle(-hw, hw, -hd, hd, H, D * 0.3, 1, '#4a5055', wood, '#8a6a4c');
      glass.quad([-hw + 3, 0.1, hd + 0.05], [hw - 3, 0.1, hd + 0.05], [hw - 3, 2.6, hd + 0.05], [-hw + 3, 2.6, hd + 0.05], [0, 0, W / 12, 1]);
      // The porch with its own little gable, the name on it and a clock.
      for (const x of [-3.4, 3.4]) plain.box(x - 0.14, x + 0.14, 0, 3.3, hd + 3, hd + 3.28, '#4b3626');
      saddle(-3.8, 3.8, hd - 0.5, hd + 3.4, 3.3, 1.5, 0.4, '#4a5055', wood, '#8a6a4c', true);
      face(atlas.board.get('station')!, 0, 2.85, 3.6, 1.1, hd + 3.45);
      plain.box(-1.85, 1.85, 2.25, 3.45, hd + 3.3, hd + 3.43, '#4b3626');
    } else if (look === 'brick') {
      bricks.box(-hw, hw, 0, H, -hd, hd, '#ffffff', H);
      plain.box(-hw - 0.15, hw + 0.15, 0, 0.6, -hd - 0.15, hd + 0.15, '#b8ab97');
      plain.box(-hw - 0.12, hw + 0.12, H - 0.3, H, -hd - 0.12, hd + 0.12, '#d9cdb8');
      saddle(-hw, hw, -hd, hd, H, D * 0.32, 0.4, '#565c60', plain, '#9c4a38');
      face(atlas.board.get('pump')!, 0, 1.6, 3, 0.94, hd + 0.2);
    } else if (look === 'temple') { // 本堂: a broad hall on a stone base under a heavy, sweeping roof
      const dark = '#4c3626';
      plain.box(-hw, hw, 0, 0.9, -hd, hd, '#a9a59a');
      wood.box(-hw + 2, hw - 2, 0.9, H, -hd + 2, hd - 2.4, '#7a5a40', 2);
      for (let k = 0; k <= 6; k++) plain.box(-hw + 1.2 + (k * (W - 2.4)) / 6 - 0.17, -hw + 1.2 + (k * (W - 2.4)) / 6 + 0.17, 0.9, H, hd - 1.4, hd - 1.06, dark);
      const [w3, z] = [(W - 6) / 2, hd - 2.36];
      front.quad([-w3, 0.95, z], [w3, 0.95, z], [w3, H - 0.5, z], [-w3, H - 0.5, z], [0.005, 0.12, 0.13, 0.38]);
      plain.box(-hw + 1, hw - 1, H - 0.45, H, hd - 1.5, hd - 0.95, dark);
      // 入母屋: the lower skirt goes round, the saddle stands on it.
      const [e, y0, y1, r] = [1.4, H - 0.2, H + 1.9, 3.2];
      const [xo, zo, xi, zi] = [hw + e, hd + e, hw - r, hd - r];
      const c = '#4d5357';
      const up: Uv = [0, 0, W / 1.2, 4];
      roof.quad([-xo, y0, zo], [xo, y0, zo], [xi, y1, zi], [-xi, y1, zi], up, c);
      roof.quad([xo, y0, -zo], [-xo, y0, -zo], [-xi, y1, -zi], [xi, y1, -zi], up, c);
      roof.quad([xo, y0, zo], [xo, y0, -zo], [xi, y1, -zi], [xi, y1, zi], up, c);
      roof.quad([-xo, y0, -zo], [-xo, y0, zo], [-xi, y1, zi], [-xi, y1, -zi], up, c);
      plain.box(-xo + 0.05, xo - 0.05, y0 - 0.3, y0 - 0.02, -zo + 0.05, zo - 0.05, dark);
      saddle(-xi, xi, -zi, zi, y1, (zi * 2) * 0.36, 0.7, c, plain, '#e6dfcd');
      for (let k = 0; k < 5; k++) plain.box(-2.6, 2.6, 0, 0.9 - k * 0.18, hd + k * 0.36, hd + (k + 1) * 0.36, '#b4b0a5');
      plain.box(-0.8, 0.8, 0.9, 1.6, hd - 0.9, hd - 0.2, dark);
    } else if (look === 'yatai') { // 屋台: a street stall on wheels
      plain.box(-hw, hw, 0.35, 1.05, -hd + 0.2, hd - 0.3, '#7d5a3c');
      for (const x of [-hw + 0.1, hw - 0.1]) for (const z of [-hd + 0.1, hd - 0.1]) plain.box(x - 0.05, x + 0.05, 0, 2.3, z - 0.05, z + 0.05, '#5a4230');
      saddle(-hw, hw, -hd, hd, 2.3, 0.5, 0.35, '#b5b8ba', plain, '#a22c1d');
      for (let k = 0; k < 5; k++) plain.quad([-hw + (k * W) / 5 + 0.02, 1.7, hd + 0.05], [-hw + ((k + 1) * W) / 5 - 0.02, 1.7, hd + 0.05], [-hw + ((k + 1) * W) / 5 - 0.02, 2.25, hd + 0.05], [-hw + (k * W) / 5 + 0.02, 2.25, hd + 0.05], PLAIN, k % 2 ? '#c22a12' : '#f0e6d2');
      for (const x of [-hw + 0.4, 0, hw - 0.4]) lantern(x, 1.7, hd + 0.32);
      tube(7, -hw + 0.2, hw - 0.2, 2.15, 2.22, -hd + 0.4);
      for (const x of [-0.8, 0, 0.8]) plain.box(x - 0.16, x + 0.16, 0, 0.45, hd + 0.25, hd + 0.55, '#8b2d1c');
    }
  }
  const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ roughness: 0.85, vertexColors: true, ...o });
  const night: StreetBuildings['night'] = [];
  const add = (f: Faces, make: () => THREE.MeshStandardMaterial, glow?: [number, number], cast = true) => {
    const g = f.build();
    if (!g) return;
    const mat = make();
    if (glow) night.push([mat, ...glow]);
    const me = new THREE.Mesh(g, mat);
    me.castShadow = shadows && cast;
    me.receiveShadow = shadows;
    group.add(me);
  };
  add(plain, () => std({}));
  add(wood, () => std({ map: planks(), roughness: 0.9 }));
  add(roof, () => std({ map: tiles(), roughness: 0.6 }));
  add(grid, () => std({ map: namako(), roughness: 0.7 }));
  add(bricks, () => std({ map: brick(), roughness: 0.9 }));
  add(front, () => std({ map: fronts(false), emissive: '#ffffff', emissiveMap: fronts(true), emissiveIntensity: 0 }), [0, 0.9], false);
  add(glass, () => std({ map: glassFront(false), emissive: '#ffffff', emissiveMap: glassFront(true), emissiveIntensity: 0.1, roughness: 0.25 }), [0.1, 1], false);
  add(signs, () => std({ map: atlas.tex, emissive: '#ffffff', emissiveMap: atlas.tex, emissiveIntensity: 0.12, roughness: 0.5 }), [0.12, 1.5], false);
  return { group, night };
}

const steel = () => new THREE.MeshStandardMaterial({ color: '#7f868b', metalness: 0.4, roughness: 0.5 });
/** 野立て看板 (variant 0: on posts beside the road) and the tall sign of a shop (1). `text`: [board, "300 m" or ""]. */
export function buildBillboard(p: Prop): { group: THREE.Group; glow: THREE.MeshStandardMaterial } {
  const group = new THREE.Group();
  group.position.set(p.pos.x, CURB_HEIGHT, p.pos.z);
  group.rotation.y = p.yaw;
  const [key, far] = p.text!;
  const tall = p.variant === 1;
  const tex = picture(768, far ? 340 : 240, (g) => {
    drawBoard(g, 0, 0, 768, 240, key);
    if (!far) return;
    g.fillStyle = '#ffd400';
    g.fillRect(0, 240, 768, 100);
    g.fillStyle = '#1a1a1a';
    g.font = `900 62px "Hiragino Sans", "Noto Sans JP", sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(`この先 ${far}  ↑`, 384, 292);
  }, false);
  const [w, h] = tall ? [3.8, 1.19] : [4.6, far ? 2.04 : 1.44];
  const y = tall ? 6.4 : 2.5 + h / 2;
  const metal = steel();
  const glow = new THREE.MeshStandardMaterial({ map: tex, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.08, roughness: 0.5 });
  const post = (x: number, r: number, H: number) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, H, 10), metal);
    m.position.set(x, H / 2, -0.12);
    m.castShadow = true;
    group.add(m);
  };
  if (tall) post(0, 0.16, y + h / 2);
  else for (const x of [-w * 0.36, w * 0.36]) post(x, 0.08, y + h / 2);
  const back = new THREE.Mesh(new THREE.BoxGeometry(w + 0.12, h + 0.12, tall ? 0.3 : 0.08), metal);
  back.position.set(0, y, tall ? 0 : -0.05);
  back.castShadow = true;
  group.add(back);
  for (const s of tall ? [0, Math.PI] : [0]) {
    const f = new THREE.Mesh(new THREE.PlaneGeometry(w, h), glow);
    f.rotation.y = s;
    f.position.set(0, y, (tall ? 0.16 : 0) * (s ? -1 : 1));
    group.add(f);
  }
  return { group, glow };
}

/** 駐輪場の屋根: the roof over a row of bicycles, `length` along its local x. */
export function buildBikeShelter(p: Prop): THREE.Group {
  const g = new THREE.Group();
  g.position.set(p.pos.x, CURB_HEIGHT, p.pos.z);
  g.rotation.y = p.yaw;
  const L = p.length ?? 6;
  const metal = steel();
  const sheet = new THREE.MeshStandardMaterial({ color: '#cfe0e6', transparent: true, opacity: 0.6, roughness: 0.3, side: THREE.DoubleSide });
  const n = Math.max(2, Math.round(L / 3) + 1);
  for (let i = 0; i < n; i++) {
    const x = -L / 2 + (i * L) / (n - 1);
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.09, 2.2, 0.09), metal);
    post.position.set(x, 1.1, 0.95);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 2.2), metal);
    arm.position.set(x, 2.2, -0.05);
    arm.rotation.x = -0.09;
    g.add(post, arm);
  }
  const pos: number[] = [];
  const edge = (k: number): [number, number] => [-1.2 + k * 0.3, 2.28 + 0.24 * Math.cos(((k - 4) / 4) * 1.3)];
  for (let k = 0; k < 8; k++) {
    const [[z0, y0], [z1, y1]] = [edge(k), edge(k + 1)];
    const [a, b] = [-L / 2 - 0.2, L / 2 + 0.2];
    pos.push(a, y0, z0, a, y1, z1, b, y1, z1, a, y0, z0, b, y1, z1, b, y0, z0);
  }
  const roof = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  roof.computeVertexNormals();
  g.add(new THREE.Mesh(roof, sheet));
  g.traverse((o) => (o.castShadow = true));
  return g;
}

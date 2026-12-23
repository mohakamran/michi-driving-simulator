import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { SeededRandom } from '../../utils/rng';
import { COUNTER, FRIDGE, PRODUCT_BY_ID, ROOM, SHELVES, SPOTS, type Product, type Shop } from '../player/shops';

/**
 * The inside of a shop. It is lit by its own colours (shading baked into the vertices), so it looks the
 * same by day and night and costs next to nothing to draw. The room stands far below the street.
 */
export const ROOM_Y = -60;

const UP = new THREE.Vector3(0.25, 1, 0.45).normalize();
/** Shade a geometry as if lit from the ceiling. */
function baked(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const n = g.attributes.normal;
  const c = new Float32Array(n.count * 3);
  const v = new THREE.Vector3();
  for (let i = 0; i < n.count; i++) c.fill(0.66 + 0.3 * v.fromBufferAttribute(n, i).dot(UP), i * 3, i * 3 + 3);
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g;
}
function picture(w: number, h: number, draw: (x: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
const JA = '"Hiragino Sans","Yu Gothic","Noto Sans JP",sans-serif';

/** One product as a small model, about life size; `scale` for the one that can be taken. */
const shapes: Record<Product['shape'], THREE.BufferGeometry> = {
  box: baked(new RoundedBoxGeometry(0.17, 0.2, 0.12, 2, 0.012).translate(0, 0.1, 0)),
  bottle: baked(new THREE.LatheGeometry([[0, 0], [0.034, 0], [0.034, 0.14], [0.03, 0.165], [0.014, 0.195], [0.014, 0.22], [0, 0.22]].map(([x, y]) => new THREE.Vector2(x, y)), 14)),
  triangle: baked(new THREE.ExtrudeGeometry(new THREE.Shape([[-0.055, 0.012], [-0.045, 0], [0.045, 0], [0.055, 0.012], [0.01, 0.092], [-0.01, 0.092]].map(([x, y]) => new THREE.Vector2(x, y))), { depth: 0.03, bevelSize: 0.006, bevelThickness: 0.006, bevelSegments: 2 }).translate(0, 0.006, -0.015)),
  round: baked(new THREE.SphereGeometry(0.06, 14, 10).translate(0, 0.055, 0)),
  bag: baked(new RoundedBoxGeometry(0.2, 0.22, 0.09, 3, 0.04).translate(0, 0.11, 0)),
};

/** Printed packaging, multiplied by the product's colour. */
function packaging(shape: Product['shape']): THREE.Texture | undefined {
  if (shape === 'round' || shape === 'triangle') return undefined;
  return picture(128, 160, (x) => {
    x.fillStyle = '#ffffff';
    x.fillRect(0, 0, 128, 160);
    if (shape === 'bottle') {
      x.fillStyle = '#f4f6ee';
      x.fillRect(0, 62, 128, 58);
      x.fillStyle = 'rgba(20,40,30,.75)';
      for (let i = 0; i < 4; i++) x.fillRect(i * 32 + 4, 74, 20, 30);
      x.fillStyle = '#d8dcd8';
      x.fillRect(0, 0, 128, 14);
      return;
    }
    x.fillStyle = 'rgba(0,0,0,.28)';
    x.fillRect(0, 0, 128, 16);
    x.fillRect(0, 138, 128, 22);
    x.fillStyle = 'rgba(255,255,255,.95)';
    x.beginPath();
    x.ellipse(64, 62, 48, 32, 0, 0, Math.PI * 2);
    x.fill();
    x.fillStyle = 'rgba(25,20,18,.85)';
    x.textAlign = 'center';
    x.font = `800 32px ${JA}`;
    x.fillText('おいしい', 64, 73, 84);
    x.fillStyle = 'rgba(0,0,0,.45)';
    for (let k = 0; k < 3; k++) x.fillRect(22, 106 + k * 9, 84 - k * 14, 4);
  });
}
/** Packets that fill the shelves; they are not for sale one by one. */
const FILLER = ['#c94135', '#e3a126', '#3d7fb8', '#5a9a52', '#8a5aa0', '#e6dcc6', '#d96a8b', '#2e4c6d'];

export class ShopRoom {
  readonly group = new THREE.Group();
  private readonly own: { dispose(): void }[] = [];

  constructor(shop: Shop) {
    const g = this.group;
    const { halfW, depth, height } = ROOM;
    const mat = (color: string, map?: THREE.Texture) => {
      const m = new THREE.MeshBasicMaterial({ color, map, vertexColors: true });
      this.own.push(m);
      if (map) this.own.push(map);
      return m;
    };
    const flat = (map: THREE.Texture) => {
      const m = new THREE.MeshBasicMaterial({ map });
      this.own.push(m, map);
      return m;
    };
    const add = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, ry = 0) => {
      const mesh = new THREE.Mesh(geo, m);
      mesh.position.set(x, y, z);
      mesh.rotation.y = ry;
      g.add(mesh);
      this.own.push(geo);
      return mesh;
    };
    const boxOf = (w: number, h: number, d: number) => baked(new THREE.BoxGeometry(w, h, d));

    // Floor with soft contact shadows under the furniture.
    const floor = picture(1024, 1024, (x) => {
      x.fillStyle = '#d9d7d0';
      x.fillRect(0, 0, 1024, 1024);
      const sx = 1024 / (halfW * 2);
      const sz = 1024 / depth;
      x.strokeStyle = 'rgba(120,115,105,.35)';
      for (let i = 0; i * 0.6 < halfW * 2; i++) x.strokeRect(i * 0.6 * sx, -5, 0.6 * sx, 1034);
      for (let i = 0; i * 0.6 < depth; i++) x.strokeRect(-5, i * 0.6 * sz, 1034, 0.6 * sz);
      x.shadowColor = 'rgba(30,28,24,.75)';
      x.shadowBlur = 34;
      x.fillStyle = '#8a877f';
      for (const b of [...SHELVES, FRIDGE, COUNTER]) x.fillRect((b.x - b.halfX + halfW) * sx, (b.z - b.halfZ) * sz, b.halfX * 2 * sx, b.halfZ * 2 * sz);
      x.shadowBlur = 0;
      x.fillStyle = shop.colour;
      x.fillRect((halfW - 1) * sx, 0.1 * sz, 2 * sx, 1.1 * sz);
      x.fillStyle = '#fff';
      x.font = `700 44px ${JA}`;
      x.textAlign = 'center';
      x.save();
      x.translate(512, 0.75 * sz);
      x.scale(-1, 1);
      x.fillText('いらっしゃいませ', 0, 0, 1.8 * sx);
      x.restore();
    });
    floor.flipY = false;
    const plane = new THREE.PlaneGeometry(halfW * 2, depth);
    plane.rotateX(-Math.PI / 2);
    // u along +x, v along +z (matches the canvas).
    const p = plane.attributes.position;
    const uv = plane.attributes.uv;
    for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) + halfW) / (halfW * 2), (p.getZ(i) + depth / 2) / depth);
    add(plane, flat(floor), 0, 0, depth / 2);

    // Ceiling with rows of lights.
    const ceiling = picture(512, 512, (x) => {
      x.fillStyle = '#c9cbca';
      x.fillRect(0, 0, 512, 512);
      x.strokeStyle = 'rgba(90,95,98,.35)';
      for (let i = 0; i < 9; i++) x.strokeRect(i * 64, 0, 64, 512), x.strokeRect(0, i * 64, 512, 64);
      for (const cx of [100, 256, 412]) for (let k = 0; k < 4; k++) {
        x.shadowColor = '#fff';
        x.shadowBlur = 26;
        x.fillStyle = '#fdfefe';
        x.fillRect(cx - 14, 24 + k * 124, 28, 92);
      }
    });
    const ceil = new THREE.PlaneGeometry(halfW * 2, depth);
    ceil.rotateX(Math.PI / 2);
    add(ceil, flat(ceiling), 0, height, depth / 2);

    // Walls: a brand stripe near the top, posters on the free wall, the glass front at the door.
    const wall = (w: number, posters: boolean) =>
      picture(1024, 300, (x) => {
        const s = x.createLinearGradient(0, 0, 0, 300);
        s.addColorStop(0, '#d2d3cf');
        s.addColorStop(1, '#b9b8b2');
        x.fillStyle = s;
        x.fillRect(0, 0, 1024, 300);
        x.fillStyle = shop.colour;
        x.fillRect(0, 26, 1024, 20);
        if (!posters) return;
        const ads: [string, string, string][] = [['#c23b2e', '新発売', 'お弁当'], ['#e2a21a', '温かい', 'コーヒー'], ['#2f7d4a', '地元の', '野菜'], ['#33628f', '毎日', 'お買得']];
        ads.forEach(([c, a, b], i) => {
          const px = 60 + i * 240;
          x.fillStyle = '#f7f6f1';
          x.fillRect(px, 70, 170, 200);
          x.fillStyle = c;
          x.fillRect(px + 8, 78, 154, 120);
          x.fillStyle = '#fff';
          x.textAlign = 'center';
          x.font = `800 34px ${JA}`;
          x.fillText(a, px + 85, 126);
          x.fillText(b, px + 85, 172, 146);
          x.fillStyle = '#222';
          x.font = `700 24px ${JA}`;
          x.fillText(['598円', '130円', '220円', '100円'][i], px + 85, 240);
        });
        void w;
      });
    add(new THREE.PlaneGeometry(depth, height), flat(wall(depth, true)), -halfW, height / 2, depth / 2, Math.PI / 2);
    add(new THREE.PlaneGeometry(depth, height), flat(wall(depth, false)), halfW, height / 2, depth / 2, -Math.PI / 2);
    add(new THREE.PlaneGeometry(halfW * 2, height), flat(wall(halfW * 2, false)), 0, height / 2, depth, Math.PI);
    const front = picture(1024, 268, (x) => {
      const s = x.createLinearGradient(0, 0, 0, 268);
      s.addColorStop(0, '#9fb6c4');
      s.addColorStop(0.62, '#c9d3d6');
      s.addColorStop(0.64, '#6b6e70');
      s.addColorStop(1, '#8b8d8c');
      x.fillStyle = s;
      x.fillRect(0, 0, 1024, 268);
      x.fillStyle = '#4c5154';
      for (let i = 0; i <= 8; i++) x.fillRect(i * 128 - 4, 0, 8, 268);
      x.fillStyle = shop.colour;
      x.fillRect(0, 0, 1024, 34);
      x.strokeStyle = '#2c3032';
      x.lineWidth = 10;
      x.strokeRect(422, 44, 90, 224);
      x.strokeRect(512, 44, 90, 224);
      x.fillStyle = '#1d8a4a';
      x.fillRect(462, 4, 100, 28);
      x.fillStyle = '#fff';
      x.font = `800 22px ${JA}`;
      x.textAlign = 'center';
      x.fillText('出口 EXIT', 512, 26);
    });
    add(new THREE.PlaneGeometry(halfW * 2, height), flat(front), 0, height / 2, 0);

    // Shelves: five boards between end panels, with a price strip on each board.
    const metal = mat('#e6e7e4');
    const strip = mat('#f2c230');
    for (const b of SHELVES) {
      add(boxOf(0.05, 1.7, b.halfZ * 2), metal, b.x, 0.85, b.z);
      for (const e of [-1, 1]) add(boxOf(b.halfX * 2, 1.7, 0.04), metal, b.x, 0.85, b.z + e * b.halfZ);
      for (let k = 0; k < 4; k++) {
        const y = 0.16 + k * 0.42;
        add(boxOf(b.halfX * 2, 0.03, b.halfZ * 2), metal, b.x, y, b.z);
        for (const e of [-1, 1]) add(boxOf(0.012, 0.045, b.halfZ * 2), strip, b.x + e * b.halfX, y, b.z);
      }
    }
    // The wall of fridges.
    const dark = mat('#33383b');
    const inside = mat('#f3fbff');
    add(boxOf(FRIDGE.halfX * 2, 2.1, 0.06), inside, FRIDGE.x, 1.05, FRIDGE.z + FRIDGE.halfZ - 0.03);
    add(boxOf(FRIDGE.halfX * 2 + 0.1, 0.24, FRIDGE.halfZ * 2), mat(shop.colour), FRIDGE.x, 2.2, FRIDGE.z);
    for (let i = 0; i <= 6; i++) add(boxOf(0.05, 2.1, FRIDGE.halfZ * 2), dark, FRIDGE.x - FRIDGE.halfX + (i * FRIDGE.halfX) / 3, 1.05, FRIDGE.z);
    for (let k = 0; k < 5; k++) add(boxOf(FRIDGE.halfX * 2, 0.025, FRIDGE.halfZ * 1.7), metal, FRIDGE.x, 0.12 + k * 0.42, FRIDGE.z);
    // The counter with its till.
    add(boxOf(COUNTER.halfX * 2, 0.95, COUNTER.halfZ * 2), mat(shop.colour), COUNTER.x, 0.475, COUNTER.z);
    add(boxOf(COUNTER.halfX * 2 + 0.08, 0.05, COUNTER.halfZ * 2 + 0.08), mat('#f1efe8'), COUNTER.x, 0.97, COUNTER.z);
    add(boxOf(0.3, 0.16, 0.36), dark, COUNTER.x + 0.05, 1.08, COUNTER.z);
    add(boxOf(0.03, 0.24, 0.34), dark, COUNTER.x + 0.12, 1.32, COUNTER.z);
    const sign = picture(512, 128, (x) => {
      x.fillStyle = shop.colour;
      x.fillRect(0, 0, 512, 128);
      x.fillStyle = '#fff';
      x.textAlign = 'center';
      x.font = `800 58px ${JA}`;
      x.fillText('レジ  Pay here', 256, 84);
    });
    add(new THREE.PlaneGeometry(1.7, 0.42), flat(sign), COUNTER.x - 0.3, 2.35, COUNTER.z, -Math.PI / 2);

    // Goods: every shelf and fridge filled, neatly in rows of the same product.
    const rng = new SeededRandom(shop.id.length * 77 + shop.stock.length);
    const list: { product: Product; x: number; y: number; z: number; ry: number }[] = [];
    const goods = Object.values(PRODUCT_BY_ID);
    const own = shop.stock.map((id) => PRODUCT_BY_ID[id]);
    const dry = [...own.filter((q) => q.shape !== 'bottle' && q.id !== 'milk'), ...FILLER.map((colour, i): Product => ({ ...PRODUCT_BY_ID.bento, colour, shape: i % 3 ? 'box' : 'bag' }))];
    const cold = goods.filter((q) => (q.shape === 'bottle' && q.id !== 'honey') || q.id === 'milk');
    for (const b of SHELVES)
      for (const e of [-1, 1])
        for (let k = 0; k < 4; k++) {
          const y = 0.18 + k * 0.42;
          let z = b.z - b.halfZ + 0.16;
          while (z < b.z + b.halfZ - 0.12) {
            const spot = SPOTS.findIndex((s) => Math.sign(s.at.x - b.x) === e && Math.abs(s.at.x - b.x) < 0.5 && Math.abs(s.at.z - z) < 0.42);
            const product = k === 2 && spot >= 0 ? own[spot] : rng.pick(dry);
            for (let c = 0; c < 3 && z < b.z + b.halfZ - 0.12; c++, z += 0.23) for (const row of [0.33, 0.17]) list.push({ product, x: b.x + e * row, y, z, ry: (e * Math.PI) / 2 });
          }
        }
    for (let k = 0; k < 5; k++) {
      let x = FRIDGE.x - FRIDGE.halfX + 0.18;
      while (x < FRIDGE.x + FRIDGE.halfX - 0.14) {
        const spot = SPOTS.findIndex((s) => s.at.z > 8 && Math.abs(s.at.x - x) < 0.5);
        const product = k >= 2 && k <= 3 && spot >= 0 ? own[spot] : rng.pick(cold);
        const step = product.shape === 'bottle' ? 0.1 : 0.21;
        for (let c = 0; c < Math.round(0.6 / step) && x < FRIDGE.x + FRIDGE.halfX - 0.14; c++, x += step) list.push({ product, x, y: 0.14 + k * 0.42, z: FRIDGE.z - 0.2, ry: Math.PI });
      }
    }
    const m = new THREE.Matrix4();
    const tint = new THREE.Color();
    for (const shape of Object.keys(shapes) as Product['shape'][]) {
      const of = list.filter((q) => q.product.shape === shape);
      if (!of.length) continue;
      const im = new THREE.InstancedMesh(shapes[shape], mat('#ffffff', packaging(shape)), of.length);
      im.frustumCulled = false;
      of.forEach((q, i) => {
        im.setMatrixAt(i, m.makeRotationY(q.ry).setPosition(q.x, q.y, q.z));
        im.setColorAt(i, tint.set(q.product.colour).offsetHSL(rng.range(-0.012, 0.012), 0, rng.range(-0.03, 0.03)));
      });
      g.add(im);
    }
    // A name and price card at each product that can be taken.
    SPOTS.forEach((s, i) => {
      const q = own[i];
      const card = picture(256, 128, (x) => {
        x.fillStyle = '#fffdf2';
        x.fillRect(0, 0, 256, 128);
        x.fillStyle = shop.colour;
        x.fillRect(0, 0, 256, 12);
        x.fillStyle = '#1d1d1d';
        x.textAlign = 'center';
        x.font = `800 34px ${JA}`;
        x.fillText(q.ja, 128, 52, 240);
        x.font = `600 22px ${JA}`;
        x.fillText(q.en, 128, 78, 240);
        x.fillStyle = '#c2241b';
        x.font = `800 34px ${JA}`;
        x.fillText(`¥${q.price.toLocaleString('ja-JP')}`, 128, 116);
      });
      const cold2 = s.at.z > 8;
      const dx = Math.sign(s.stand.x - s.at.x);
      add(new THREE.PlaneGeometry(0.4, 0.2), flat(card), cold2 ? s.at.x : s.at.x + dx * 0.06, cold2 ? 1.02 : 1.52, cold2 ? s.at.z - 0.14 : s.at.z, cold2 ? Math.PI : (dx * Math.PI) / 2);
    });
    g.position.set(shop.door.x, ROOM_Y, shop.door.z);
  }

  dispose(): void {
    for (const o of this.own) o.dispose();
  }
}

import * as THREE from 'three';
import { junctionPlateTexture } from './roadSigns';
import { CURB_HEIGHT } from '../maps/RoadNetwork';
import { realProp } from './realProps';
import type { Prop } from './layout';
import { FB, stairX } from './footbridge';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { guideSignTexture, phoneBoothSignTexture } from './textures';

/**
 * Bespoke models for one-off Japanese street features. Each returns a group
 * placed at the prop's position with local +Z = forward(yaw).
 */
const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ roughness: 0.8, ...o });
const VERMILION = std({ color: '#d2432b', roughness: 0.6 });
const BLACK_LACQUER = std({ color: '#1c1a19', roughness: 0.5 });
const STONE = std({ color: '#9b978c', roughness: 0.95, flatShading: true });
const WOOD = std({ color: '#7b5a3c', roughness: 0.85 });
const ROOF_COPPER = std({ color: '#3f6f62', roughness: 0.6, metalness: 0.2 });
const ORANGE = std({ color: '#e8741c', roughness: 0.5 });
const MIRROR = std({ color: '#cfd8df', metalness: 0.95, roughness: 0.05 });
const STEEL_BLUE = std({ color: '#7f97a8', metalness: 0.4, roughness: 0.5 });
const CONCRETE = std({ color: '#b3b0a8' });
const WALK_SURFACE = std({ color: '#6d7a72', roughness: 0.95 });
const POST_RED = std({ color: '#d1202a', roughness: 0.45, metalness: 0.2 });

function base(p: Prop): THREE.Group {
  const g = new THREE.Group();
  g.position.set(p.pos.x, CURB_HEIGHT, p.pos.z);
  g.rotation.y = p.yaw;
  return g;
}

function add(g: THREE.Group, geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  m.castShadow = true;
  m.receiveShadow = true;
  g.add(m);
  return m;
}

export function buildTorii(p: Prop): THREE.Group {
  const g = base(p);
  const pillar = new THREE.CylinderGeometry(0.2, 0.24, 4.4, 14);
  for (const x of [-1.6, 1.6]) {
    add(g, pillar, VERMILION, x, 2.2, 0);
    add(g, new THREE.CylinderGeometry(0.27, 0.27, 0.35, 14), BLACK_LACQUER, x, 0.17, 0);
  }
  // Kasagi (top lintel, upswept) and nuki (tie beam).
  add(g, new THREE.BoxGeometry(5.0, 0.28, 0.5), BLACK_LACQUER, 0, 4.62, 0);
  add(g, new THREE.BoxGeometry(4.6, 0.26, 0.42), VERMILION, 0, 4.38, 0);
  for (const sx of [-1, 1]) add(g, new THREE.BoxGeometry(0.6, 0.22, 0.5), BLACK_LACQUER, sx * 2.55, 4.7, 0, 0, 0, sx * 0.18);
  add(g, new THREE.BoxGeometry(4.0, 0.22, 0.28), VERMILION, 0, 3.6, 0);
  add(g, new THREE.BoxGeometry(0.22, 0.7, 0.24), VERMILION, 0, 4.0, 0);
  return g;
}

export function buildShrine(p: Prop): THREE.Group {
  const g = base(p);
  // Stone base and wooden hall with a sweeping copper roof.
  add(g, new THREE.BoxGeometry(7.0, 0.5, 6.2), STONE, 0, 0.25, 0);
  add(g, new THREE.BoxGeometry(5.2, 2.6, 4.4), WOOD, 0, 1.8, -0.3);
  for (const x of [-2.5, 2.5]) for (const z of [1.9, -2.5]) add(g, new THREE.CylinderGeometry(0.13, 0.13, 2.6, 8), BLACK_LACQUER, x, 1.8, z);
  // Lattice doors on the front (+Z) face.
  add(g, new THREE.BoxGeometry(3.6, 1.9, 0.06), std({ color: '#c9b48c' }), 0, 1.65, 1.95);
  // Roof: two slopes with upturned eaves.
  const slope = new THREE.BoxGeometry(6.6, 0.18, 3.6);
  add(g, slope, ROOF_COPPER, 0, 3.75, 1.2, 0.5);
  add(g, slope, ROOF_COPPER, 0, 3.75, -1.8, -0.5);
  add(g, new THREE.BoxGeometry(6.8, 0.22, 0.3), ROOF_COPPER, 0, 4.55, -0.3);
  // Offertory box and shimenawa rope with shide.
  add(g, new THREE.BoxGeometry(1.4, 0.7, 0.7), WOOD, 0, 0.85, 2.9);
  add(g, new THREE.CylinderGeometry(0.08, 0.08, 3.8, 8), std({ color: '#d8c99a' }), 0, 2.95, 2.05, 0, 0, Math.PI / 2);
  for (const x of [-1.2, 0, 1.2]) add(g, new THREE.BoxGeometry(0.12, 0.35, 0.02), std({ color: '#ffffff' }), x, 2.7, 2.08);
  // Steps.
  for (let i = 0; i < 3; i++) add(g, new THREE.BoxGeometry(3, 0.16, 0.4), STONE, 0, 0.08 + i * 0.16, 3.9 - i * 0.35);
  return g;
}

export function buildStoneLantern(p: Prop): THREE.Group {
  const g = base(p);
  add(g, new THREE.CylinderGeometry(0.45, 0.55, 0.3, 6), STONE, 0, 0.15, 0);
  add(g, new THREE.CylinderGeometry(0.16, 0.2, 1.1, 8), STONE, 0, 0.85, 0);
  add(g, new THREE.CylinderGeometry(0.4, 0.3, 0.2, 6), STONE, 0, 1.5, 0);
  add(g, new THREE.BoxGeometry(0.46, 0.42, 0.46), STONE, 0, 1.81, 0);
  add(g, new THREE.ConeGeometry(0.6, 0.45, 6), STONE, 0, 2.25, 0);
  add(g, new THREE.SphereGeometry(0.12, 8, 6), STONE, 0, 2.55, 0);
  return g;
}

/**
 * Convex mirror face filling the 80 cm ring: a shallow spherical cap (rim radius 0.37 m) with
 * planar UVs, so a live reflection rendered from the mirror can be laid on it. U runs mirrored,
 * as a reflection does.
 */
const CURVE_FACE = (() => {
  const R = 0.95;
  const theta = Math.asin(0.37 / R);
  const g = new THREE.SphereGeometry(R, 24, 8, 0, Math.PI * 2, 0, theta);
  g.translate(0, -R * Math.cos(theta), 0); // rim at y = 0, pole bulging to +y
  const pos = g.attributes.position as THREE.BufferAttribute;
  const uv = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    // After the mesh's rotation.x = π/2, local +x stays +x and local −z becomes world-up (+y).
    uv.setXY(i, 0.5 - pos.getX(i) / 0.74, 0.5 - pos.getZ(i) / 0.74);
  }
  uv.needsUpdate = true;
  return g;
})();

export function buildCurveMirror(p: Prop): THREE.Group {
  const g = base(p);
  add(g, new THREE.CylinderGeometry(0.06, 0.07, 3.2, 8), ORANGE, 0, 1.6, 0);
  add(g, new THREE.BoxGeometry(1.7, 0.08, 0.08), ORANGE, 0, 3.1, 0);
  for (const sx of [-1, 1]) {
    const head = new THREE.Group();
    head.position.set(sx * 0.62, 3.35, 0.05);
    head.rotation.y = sx * 0.55; // angled to show the major road in each direction
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.4, 0.06, 8, 24), ORANGE);
    head.add(ring);
    const face = new THREE.Mesh(CURVE_FACE, MIRROR);
    face.rotation.x = Math.PI / 2; // the cap bulges toward the road (+Z)
    face.userData.curveMirror = true;
    head.add(face);
    const back = new THREE.Mesh(new THREE.CircleGeometry(0.42, 20), ORANGE);
    back.position.z = -0.03;
    back.rotation.y = Math.PI;
    head.add(back);
    g.add(head);
  }
  return g;
}

export function buildPostBox(p: Prop): THREE.Group {
  const g = base(p);
  const real = realProp('post-box');
  if (real) {
    for (const q of real.parts) add(g, q.geometry, q.material, 0, 0, 0);
    return g;
  }
  add(g, new THREE.BoxGeometry(0.16, 0.5, 0.16), std({ color: '#333' }), 0, 0.25, 0);
  add(g, new THREE.BoxGeometry(0.55, 0.9, 0.42), POST_RED, 0, 0.95, 0);
  add(g, new THREE.BoxGeometry(0.6, 0.06, 0.48), POST_RED, 0, 1.43, 0);
  add(g, new THREE.BoxGeometry(0.34, 0.05, 0.02), std({ color: '#111' }), 0, 1.22, 0.22);
  // 〒 mark plate.
  add(g, new THREE.BoxGeometry(0.2, 0.2, 0.01), std({ color: '#f2f2f2' }), 0, 0.92, 0.215);
  return g;
}

/** 歩道橋: every town paints its own. */
const BRIDGE_PAINT = [STEEL_BLUE, ...['#2fa9e0', '#6f9a86', '#c9d3cf'].map((color) => std({ color, metalness: 0.3, roughness: 0.5 }))];
export function buildFootbridge(p: Prop): THREE.Group {
  // Local frame: X = across the road (the deck), +Z = along the road. Sizes shared with the walkers'
  // route and the solid parts (footbridge.ts), so people climb exactly these stairs.
  const g = base(p);
  const steel = BRIDGE_PAINT[(p.variant ?? 0) % BRIDGE_PAINT.length];
  const span = p.span ?? 19.6;
  const sx = stairX(p);
  const top = FB.deckTop;
  const deckLen = span + 0.4;
  const zc = FB.deckZ;
  const W = FB.deckWidth;
  // Deck: two steel girders and a walking surface; above it only thin railings, so you see through.
  add(g, new THREE.BoxGeometry(deckLen, 0.16, W), steel, 0, top - 0.08, zc);
  add(g, new THREE.BoxGeometry(deckLen, 0.03, W - 0.12), WALK_SURFACE, 0, top + 0.015, zc);
  const bars: THREE.BufferGeometry[] = [];
  /** A railing from a to b (x, y, z of its foot): posts, upright bars, a rail above and one below. */
  const railing = (a: number[], b: number[]) => {
    const L = Math.hypot(b[0] - a[0], b[2] - a[2]);
    const n = Math.max(1, Math.round(L / 0.14));
    const at = (t: number) => a.map((v, k) => v + (b[k] - v) * t);
    for (let k = 0; k <= n; k++) {
      const [x, y, z] = at(k / n);
      const post = k === 0 || k === n || k % 12 === 0;
      const bar = new THREE.BoxGeometry(post ? 0.06 : 0.022, post ? 1.12 : 0.94, post ? 0.06 : 0.022);
      bars.push(bar.translate(x, y + (post ? 0.56 : 0.59), z));
    }
    const len = Math.hypot(L, b[1] - a[1]);
    const [mx, my, mz] = at(0.5);
    for (const [h, thick] of [[1.12, 0.07], [0.12, 0.05]]) {
      const alongX = Math.abs(b[0] - a[0]) > Math.abs(b[2] - a[2]);
      const rail = alongX ? new THREE.BoxGeometry(len, thick, thick) : new THREE.BoxGeometry(thick, thick, len);
      if (!alongX) rail.rotateX(-Math.atan2(b[1] - a[1], b[2] - a[2]));
      bars.push(rail.translate(mx, my + h, mz));
    }
  };
  const [z0, z1] = [zc - W / 2 + 0.05, zc + W / 2 - 0.05];
  const hs = FB.stairWidth / 2;
  for (const sz of [-1, 1]) add(g, new THREE.BoxGeometry(deckLen, FB.girderDepth, 0.14), steel, 0, top - FB.girderDepth / 2, zc + sz * (W / 2 - 0.05));
  railing([-deckLen / 2, top, z1], [deckLen / 2, top, z1]);
  railing([-sx + hs, top, z0], [sx - hs, top, z0]);
  // The name of the bridge on both sides, over the lanes that drive towards it.
  if (p.text) {
    const tex = junctionPlateTexture(p.text as [string, string]);
    for (const sz of [-1, 1]) {
      const m = add(g, new THREE.PlaneGeometry(3.2, 1.0), std({ map: tex, roughness: 0.5 }), (sz * span) / 6, top + 0.12, zc + sz * (W / 2 + 0.06), 0, sz > 0 ? 0 : Math.PI);
      m.castShadow = false;
    }
  }
  for (const side of [-1, 1]) {
    const x = side * sx;
    // Steel columns under the deck end, with a cross beam.
    for (const z of FB.columnZ) add(g, new THREE.BoxGeometry(0.3, top - FB.girderDepth, 0.3), steel, x, (top - FB.girderDepth) / 2, z);
    add(g, new THREE.BoxGeometry(0.25, 0.3, FB.columnZ[1] - FB.columnZ[0] + 0.3), steel, x, top - FB.girderDepth - 0.15, (FB.columnZ[0] + FB.columnZ[1]) / 2);
    // Top landing joining the stairs to the deck.
    const landLen = zc - W / 2 - FB.stairTopZ + 0.05;
    add(g, new THREE.BoxGeometry(FB.stairWidth + 0.1, 0.2, landLen), steel, x, top - 0.1, FB.stairTopZ + landLen / 2);
    railing([(side * deckLen) / 2 - side * 0.03, top, z0], [(side * deckLen) / 2 - side * 0.03, top, z1]);
    // The staircase: real steps between two sloping girders that end on the pavement.
    const bottomZ = FB.stairTopZ - FB.stairRun;
    const n = Math.round(top / 0.17);
    const rise = top / n;
    const run = FB.stairRun / n;
    const steps: THREE.BufferGeometry[] = [];
    for (let k = 0; k < n; k++) {
      // Step k: its tread top is at (k + 1) · rise, starting run · k from the bottom.
      const tread = new THREE.BoxGeometry(FB.stairWidth - 0.04, rise, run + 0.02);
      tread.translate(0, (k + 0.5) * rise, bottomZ + (k + 0.5) * run);
      steps.push(tread);
    }
    add(g, mergeGeometries(steps)!, WALK_SURFACE, x, 0, 0);
    // Seen from the side: along the ground, up beside the steps, and back under them.
    const slope = top / FB.stairRun;
    const shape = new THREE.Shape([[bottomZ - 0.1, 0], [bottomZ - 0.1, 0.16], [FB.stairTopZ, top + 0.12], [FB.stairTopZ, top - 0.42], [bottomZ + 0.42 / slope, 0]].map(([q, y]) => new THREE.Vector2(-q, y)));
    for (const ss of [-1, 1]) {
      const px = x + ss * (hs + 0.02);
      const plate = new THREE.ExtrudeGeometry(shape, { depth: 0.06, bevelEnabled: false });
      add(g, plate, steel, px - 0.03, 0, 0, 0, Math.PI / 2);
      railing([px, rise, bottomZ], [px, top, FB.stairTopZ]);
      railing([px, top, FB.stairTopZ], [px, top, z0]);
    }
    // Support legs under the stair flight.
    for (const f of [0.33, 0.66]) {
      const h = top * f - 0.3;
      add(g, new THREE.BoxGeometry(0.22, h, 0.22), steel, x, h / 2, bottomZ + FB.stairRun * f);
    }
  }
  add(g, mergeGeometries(bars.map((b) => b.toNonIndexed()))!, steel, 0, 0, 0);
  return g;
}

export function buildGuideSign(p: Prop): THREE.Group {
  // Gantry across the road; board above the carriageway half used by traffic
  // that faces the sign (local −Z is toward oncoming traffic after the yaw).
  const g = base(p);
  const span = p.span ?? 16;
  const half = span / 2;
  const grey = std({ color: '#8d9399', metalness: 0.5, roughness: 0.4 });
  for (const x of [-half, half]) add(g, new THREE.CylinderGeometry(0.16, 0.2, 7.2, 10), grey, x, 3.6, 0);
  add(g, new THREE.BoxGeometry(span, 0.25, 0.25), grey, 0, 6.6, 0);
  add(g, new THREE.BoxGeometry(span, 0.18, 0.18), grey, 0, 5.4, 0);
  const tex = guideSignTexture(p.text ?? ['', '', '']);
  const board = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 2.4), std({ map: tex, roughness: 0.5, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.08 }));
  // Traffic keeping left: the board hangs over the lanes on the sign's local +X side.
  board.position.set(half / 2, 6.0, -0.15);
  board.rotation.y = Math.PI;
  g.add(board);
  const back = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 2.4), grey);
  back.position.set(half / 2, 6.0, -0.13);
  g.add(back);
  return g;
}

/**
 * 公衆電話: glass phone booth with a green roof band and a green phone on a
 * shelf inside. Door on the local +Z side.
 */
export function buildPhoneBooth(p: Prop): THREE.Group {
  const g = base(p);
  const green = std({ color: '#1e8a4c', roughness: 0.5 });
  const frame = std({ color: '#d9ddd8', metalness: 0.5, roughness: 0.35 });
  const glassMat = new THREE.MeshPhysicalMaterial({ color: '#cfe3df', transparent: true, opacity: 0.28, roughness: 0.05, metalness: 0.1, depthWrite: false, side: THREE.DoubleSide });
  const W = 0.95;
  const H = 2.1;
  add(g, new THREE.BoxGeometry(W + 0.1, 0.1, W + 0.1), CONCRETE, 0, 0.05, 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) add(g, new THREE.BoxGeometry(0.05, H, 0.05), frame, (sx * W) / 2, 0.1 + H / 2, (sz * W) / 2);
  // Glass walls.
  for (const [x, z, ry] of [
    [0, -W / 2, 0],
    [0, W / 2, 0],
    [-W / 2, 0, Math.PI / 2],
    [W / 2, 0, Math.PI / 2],
  ] as number[][]) {
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.05, H - 0.35), glassMat);
    pane.position.set(x, 0.1 + (H - 0.35) / 2 + 0.05, z);
    pane.rotation.y = ry;
    pane.renderOrder = 2;
    g.add(pane);
  }
  // Green roof band with 公衆電話 on all four sides, and the roof cap.
  const signMat = std({ map: phoneBoothSignTexture(), emissive: '#ffffff', emissiveMap: phoneBoothSignTexture(), emissiveIntensity: 0.35 });
  const band = new THREE.Mesh(new THREE.BoxGeometry(W + 0.06, 0.28, W + 0.06), [signMat, signMat, green, green, signMat, signMat]);
  band.position.y = H - 0.05;
  g.add(band);
  add(g, new THREE.BoxGeometry(W + 0.16, 0.06, W + 0.16), frame, 0, H + 0.12, 0);
  // Door handle bar.
  add(g, new THREE.BoxGeometry(0.03, 0.5, 0.03), frame, W / 2 - 0.12, 1.05, W / 2 + 0.03);
  // Shelf, phone and directory inside (against the back wall).
  add(g, new THREE.BoxGeometry(W - 0.15, 0.04, 0.32), frame, 0, 1.0, -W / 2 + 0.2);
  const phone = realProp('payphone');
  if (phone) {
    for (const q of phone.parts) add(g, q.geometry, q.material, -0.08, 1.02, -W / 2 + 0.2);
    add(g, new THREE.BoxGeometry(0.16, 0.05, 0.22), std({ color: '#efe6c8' }), 0.3, 1.045, -W / 2 + 0.2);
    return g;
  }
  add(g, new THREE.BoxGeometry(0.26, 0.34, 0.2), green, 0, 1.2, -W / 2 + 0.16);
  add(g, new THREE.BoxGeometry(0.22, 0.06, 0.08), std({ color: '#155f35' }), 0, 1.4, -W / 2 + 0.22);
  add(g, new THREE.BoxGeometry(0.12, 0.08, 0.02), std({ color: '#d8f0dc', emissive: '#9be8b0', emissiveIntensity: 0.3 }), 0, 1.25, -W / 2 + 0.265);
  add(g, new THREE.BoxGeometry(0.22, 0.04, 0.28), std({ color: '#efe6c8' }), 0.28, 1.04, -W / 2 + 0.2);
  return g;
}

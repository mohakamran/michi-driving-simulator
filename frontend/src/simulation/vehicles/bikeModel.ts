import * as THREE from 'three';
import type { CarModel } from './carModel';
import { fitReal, realVehicle, type RealId } from './realVehicles';

/** Realistic downloaded model for the motorised kinds (used once loaded); bicycles keep their own design. */
export const REAL_FOR_BIKE: Partial<Record<BikeKind, RealId>> = {
  scooter: 'vino',
  motorcycle: 'zx10r',
  sport: 'zx10r',
  cruiser: 'hayabusa',
};

/** Riding position on models whose shape differs from the kind's own design (body frame; left side given, m). */
type P3 = [number, number, number];
export interface RealFit {
  seat?: P3;
  grip: P3;
  /** `grip` is exact (otherwise it is refined on the model's own vertices, see snapGrips). */
  exact?: boolean;
  foot?: P3;
  lean?: number;
  /**
   * Centre and size (w, h) of the model's own mirror glass and the way it faces (`n`, measured on the model);
   * `round` discs; `stalk` builds a mirror the model lacks, its foot given from the grip. `bars`: it turns with the
   * bars (a mirror on the fairing stays still).
   */
  mirror?: { at: P3; w: number; h: number; n?: P3; round?: boolean; stalk?: P3; bars?: boolean };
  /** Where the add-on display sits (otherwise between the grips). */
  display?: P3;
  /** The model's own speedometer: centre, radius and tilt from level (rad); null = leave the model's dials alone. */
  gauge?: { at: P3; r: number; tilt: number } | null;
}
const REAL_POSE: Partial<Record<RealId, RealFit>> = {
  hayabusa: { seat: [0, 0.83, -0.42], grip: [0.34, 0.985, 0.42], exact: true, foot: [0.2, 0.42, -0.24], lean: 0.6, mirror: { at: [0.395, 1.212, 0.661], w: 0.128, h: 0.094, n: [-0.288, 0.101, -0.952] }, gauge: null },
  zx10r: { grip: [0.32, 0.86, 0.42], mirror: { at: [0.36, 1.09, 0.42], w: 0.12, h: 0.07, stalk: [-0.075, 0.005, 0.035], bars: true } },
  vino: { grip: [0.27, 0.888, 0.2], mirror: { at: [0.348, 1.159, 0.159], w: 0.092, h: 0.092, n: [-0.208, -0.036, -0.978], round: true, bars: true }, gauge: { at: [0, 1.012, 0.262], r: 0.047, tilt: 0.47 } },
  ebike: { grip: [0.34, 0.91, 0.23], display: [0, 0.95, 0.31] },
};

/**
 * Two-wheelers, ORIGINAL unbranded designs typical of Japanese streets:
 *  - bicycle: ママチャリ city bike (step-through frame, front basket, mudguards);
 *  - scooter: 原付 50 cc scooter (step-through, floorboard, under-seat engine);
 *  - motorcycle: 250 cc naked bike (tank, single-cylinder-look engine, upright bars).
 * Built in the vehicle frame (y up, +z forward, +x left; origin on the ground under the CG),
 * with a seated rider. Returned in the same shape as a car so the scene, instancing and
 * lights code can treat them alike.
 */
export type BikeKind = 'bicycle' | 'ebike' | 'scooter' | 'motorcycle' | 'sport' | 'cruiser';
const isCycle = (k: BikeKind) => k === 'bicycle' || k === 'ebike';

export interface BikeDims {
  wheelRadius: number;
  /** Front / rear axle positions along z (m). */
  zFront: number;
  zRear: number;
}

const named = <M extends THREE.Material>(m: M, name: string): M => {
  m.name = name;
  return m;
};

const UP = new THREE.Vector3(0, 1, 0);
/** A round tube from a to b. */
function tube(a: THREE.Vector3, b: THREE.Vector3, r: number, mat: THREE.Material, seg = 8): THREE.Mesh {
  const d = new THREE.Vector3().subVectors(b, a);
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, d.length(), seg), mat);
  m.position.copy(a).addScaledVector(d, 0.5);
  m.quaternion.setFromUnitVectors(UP, d.normalize());
  return m;
}
function box(w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number, rx = 0): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.rotation.x = rx;
  return m;
}
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** A wheel (spins about x): tyre, rim and spokes / disc. */
function wheel(R: number, tyre: number, kind: BikeKind, mats: { tyre: THREE.Material; metal: THREE.Material; dark: THREE.Material }): THREE.Group {
  const g = new THREE.Group();
  const t = new THREE.Mesh(new THREE.TorusGeometry(R - tyre, tyre, 8, 28), mats.tyre);
  t.rotation.y = Math.PI / 2;
  g.add(t);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(R - tyre * 2, tyre * 0.35, 6, 28), mats.metal);
  rim.rotation.y = Math.PI / 2;
  g.add(rim);
  if (isCycle(kind)) {
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      g.add(tube(V(0, 0, 0), V(0, Math.sin(a) * (R - tyre * 2), Math.cos(a) * (R - tyre * 2)), 0.004, mats.metal, 4));
    }
  } else {
    // Cast wheel: a dark disc with five spokes.
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(R - tyre * 2, R - tyre * 2, 0.04, 20), mats.dark);
    disc.rotation.z = Math.PI / 2;
    g.add(disc);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      g.add(tube(V(0, 0, 0), V(0, Math.sin(a) * (R - tyre * 2), Math.cos(a) * (R - tyre * 2)), 0.018, mats.metal, 5));
    }
  }
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, isCycle(kind) ? 0.1 : 0.16, 10), mats.metal);
  hub.rotation.z = Math.PI / 2;
  g.add(hub);
  return g;
}

/** The line the handlebars and front wheel turn about (body frame): a point on it and its upward direction. */
export interface SteerAxis {
  p: THREE.Vector3;
  d: THREE.Vector3;
}

/**
 * Real parts do not stretch: every separate piece of a model (points joined by triangles, or lying on the same spot)
 * turns with the bars as a whole or not at all, by the average share of its points. Changes `w` in place.
 */
export function wholePieces(points: ArrayLike<number>, index: ArrayLike<number> | null, w: Float32Array, limit: number, never?: (centre: THREE.Vector3, width: number) => boolean): void {
  const n = w.length;
  const parent = new Int32Array(n).map((_, i) => i);
  const find = (i: number) => {
    while (parent[i] !== i) i = parent[i] = parent[parent[i]];
    return i;
  };
  const at = new Map<string, number>();
  for (let i = 0; i < n; i++) {
    const key = `${Math.round(points[i * 3] * 2000)},${Math.round(points[i * 3 + 1] * 2000)},${Math.round(points[i * 3 + 2] * 2000)}`;
    const first = at.get(key);
    if (first === undefined) at.set(key, i);
    else parent[find(i)] = find(first);
  }
  const count = index ? index.length : n;
  for (let t = 0; t + 2 < count; t += 3) {
    const [a, b, c] = index ? [index[t], index[t + 1], index[t + 2]] : [t, t + 1, t + 2];
    parent[find(a)] = find(b);
    parent[find(b)] = find(c);
  }
  const pieces = new Map<number, { n: number; share: number; box: THREE.Box3; turns: number }>();
  const v = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    const root = find(i);
    let p = pieces.get(root);
    if (!p) pieces.set(root, (p = { n: 0, share: 0, box: new THREE.Box3(), turns: 0 }));
    p.n++;
    p.share += w[i];
    p.box.expandByPoint(v.set(points[i * 3], points[i * 3 + 1], points[i * 3 + 2]));
  }
  for (const p of pieces.values()) p.turns = p.share / p.n >= limit && !never?.(p.box.getCenter(v), p.box.max.x - p.box.min.x) ? 1 : 0;
  for (let i = 0; i < n; i++) w[i] = pieces.get(find(i))!.turns;
}

/**
 * Downloaded bikes are one solid mesh. This makes their front end (wheel, fork, bars, basket) turn about the
 * steering axis: every vertex gets a share of the turn by where it lies, then each separate piece turns whole.
 */
function steerable(group: THREE.Object3D, kind: BikeKind, axis: SteerAxis, grip: THREE.Vector3, zFront: number, R: number, angle: () => number, own: Set<THREE.Material>): void {
  const step = THREE.MathUtils.smoothstep;
  const fairing = kind === 'motorcycle' || kind === 'sport' || kind === 'cruiser';
  const share = (x: number, y: number, z: number): number => {
    const zAxis = axis.p.z + (axis.d.z / axis.d.y) * (y - axis.p.y);
    const wheel = Math.abs(x) < 0.15 ? 1 - step(Math.hypot(y - R, z - zFront), R * 1.08, R * 1.2) : 0;
    const fork = y < grip.y && Math.abs(x) < 0.17 ? 1 - step(Math.abs(z - zAxis), 0.05, 0.09) : 0;
    let bars: number;
    if (fairing) bars = step(Math.abs(x), 0.15, 0.17) * (1 - step(Math.abs(y - grip.y), 0.08, 0.12)) * step(z, grip.z - 0.14, grip.z - 0.1) * (1 - step(z, grip.z + 0.15, grip.z + 0.19));
    else bars = step(y, grip.y - 0.14, grip.y - 0.09) * step(z, grip.z - 0.2, grip.z - 0.15) * (1 - step(z, grip.z + 0.42, grip.z + 0.5));
    // A bicycle's frame lies wholly behind the head tube: whatever is in front of it (basket, lamp) steers.
    const ahead = isCycle(kind) ? step(z - zAxis, 0.0, 0.03) : 0;
    return Math.max(wheel, fork, bars, ahead);
  };
  const turn = { value: 0 };
  group.updateMatrixWorld(true);
  const toGroup = new THREE.Matrix4().copy(group.matrixWorld).invert();
  const done = new Map<THREE.Material, THREE.Material>();
  const v = new THREE.Vector3();
  group.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const m = toGroup.clone().multiply(mesh.matrixWorld);
    const pos = mesh.geometry.attributes.position as THREE.BufferAttribute;
    const w = new Float32Array(pos.count);
    const points = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(m);
      w[i] = share(v.x, v.y, v.z);
      v.toArray(points, i * 3);
    }
    // A scooter's leg shield (its indicators, key and lamp too) and the inside of a fairing stay with the frame.
    wholePieces(points, mesh.geometry.index?.array ?? null, w, fairing ? 0.53 : 0.7, (c, width) => c.y < grip.y - 0.12 && (kind === 'scooter' ? Math.abs(c.x) > 0.105 : fairing && width > 0.32));
    mesh.geometry.setAttribute('aSteer', new THREE.BufferAttribute(w, 1));
    mesh.frustumCulled = false;
    mesh.onBeforeRender = () => {
      turn.value = angle();
    };
    const shared = mesh.material as THREE.Material;
    const ready = done.get(shared);
    if (ready) {
      mesh.material = ready;
      return;
    }
    // The model's own materials serve every copy of it: this bike steers by itself, so it gets its own.
    const mat = own.has(shared) ? shared : shared.clone();
    mesh.material = mat;
    done.set(shared, mat);
    const inv = m.clone().invert();
    const uniforms = { uTurn: turn, uAxisP: { value: axis.p.clone().applyMatrix4(inv) }, uAxisD: { value: axis.d.clone().transformDirection(inv) } };
    const before = mat.onBeforeCompile;
    mat.onBeforeCompile = (shader, renderer) => {
      before.call(mat, shader, renderer);
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', `#include <common>
attribute float aSteer; uniform float uTurn; uniform vec3 uAxisP; uniform vec3 uAxisD;
vec3 steered(vec3 q) { float a = uTurn * aSteer; float c = cos(a); return q * c + cross(uAxisD, q) * sin(a) + uAxisD * dot(uAxisD, q) * (1.0 - c); }`)
        .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal = steered(objectNormal);')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = uAxisP + steered(transformed - uAxisP);');
    };
    const key = mat.customProgramCacheKey.bind(mat);
    mat.customProgramCacheKey = () => `${key()}|steer`;
    mat.needsUpdate = true;
  });
}

/** Seated rider: hips at `seat`, hands on `grips`, feet at `feet`. */
function rider(
  seat: THREE.Vector3,
  grips: [THREE.Vector3, THREE.Vector3],
  feet: [THREE.Vector3, THREE.Vector3],
  lean: number,
  mats: { top: THREE.Material; trousers: THREE.Material; skin: THREE.Material; helmet: THREE.Material | null; shoes: THREE.Material; hair: THREE.Material; gloves: THREE.Material },
  fullFace: boolean,
  pedalling = false,
): THREE.Group {
  const g = new THREE.Group();
  const torsoLen = 0.56;
  const shoulder = V(0, seat.y + 0.08 + torsoLen * Math.cos(lean), seat.z + torsoLen * Math.sin(lean));
  const hip = V(0, seat.y + 0.08, seat.z);
  // Torso
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.15, torsoLen - 0.22, 4, 10), mats.top);
  torso.scale.set(1.15, 1, 0.75);
  torso.position.copy(hip).lerp(shoulder, 0.5);
  torso.rotation.x = lean;
  g.add(torso);
  // Neck, head (slightly taller than wide) and, without a helmet, hair.
  const head = V(0, shoulder.y + 0.2, shoulder.z + 0.04);
  g.add(tube(shoulder.clone().add(V(0, 0.02, 0)), head.clone().add(V(0, -0.08, -0.01)), 0.045, mats.skin, 8));
  const h = new THREE.Mesh(new THREE.SphereGeometry(0.1, 16, 12), mats.skin);
  h.scale.set(0.92, 1.1, 1);
  h.position.copy(head);
  g.add(h);
  // Nose and ears so the head reads as a face, not a ball.
  g.add(box(0.03, 0.04, 0.03, mats.skin, 0, head.y - 0.01, head.z + 0.1));
  for (const sx of [1, -1]) g.add(box(0.02, 0.05, 0.03, mats.skin, sx * 0.093, head.y, head.z - 0.005));
  if (!mats.helmet) {
    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.107, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), mats.hair);
    hair.scale.set(0.95, 1.1, 1.04);
    hair.rotation.x = -0.35;
    hair.position.copy(head).add(V(0, 0.012, -0.012));
    g.add(hair);
  }
  // Shoulders, so the arms join the body.
  for (const sx of [1, -1]) {
    const j = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), mats.top);
    j.position.set(sx * 0.19, shoulder.y - 0.04, shoulder.z);
    g.add(j);
  }
  if (mats.helmet) {
    const hel = new THREE.Mesh(new THREE.SphereGeometry(fullFace ? 0.15 : 0.135, 16, 12, 0, Math.PI * 2, 0, fullFace ? Math.PI * 0.8 : Math.PI * 0.55), mats.helmet);
    hel.position.copy(head).add(V(0, 0.02, 0));
    g.add(hel);
    if (fullFace) {
      const visor = new THREE.Mesh(new THREE.SphereGeometry(0.152, 14, 8, Math.PI / 2 - 0.9, 1.8, 1.05, 0.55), new THREE.MeshStandardMaterial({ color: '#1d2a33', metalness: 0.6, roughness: 0.1 }));
      // three.js measures the sphere's phi from −X; +Z (the rider's front) is at phi = π/2.
      visor.position.copy(head).add(V(0, 0.02, 0));
      g.add(visor);
    }
  }
  // Arms: shoulder → elbow → grip.
  for (let i = 0; i < 2; i++) {
    const side = i === 0 ? 1 : -1;
    const sh = V(side * 0.2, shoulder.y - 0.04, shoulder.z);
    const gp = grips[i];
    const el = sh.clone().lerp(gp, 0.5).add(V(side * 0.06, -0.06, 0));
    g.add(tube(sh, el, 0.05, mats.top, 8), tube(el, gp, 0.042, mats.top, 8));
    const elbow = new THREE.Mesh(new THREE.SphereGeometry(0.046, 8, 6), mats.top);
    elbow.position.copy(el);
    // Hand wrapped round the grip (gloves on a motorbike).
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.048, 10, 8), fullFace || mats.helmet ? mats.gloves : mats.skin);
    hand.scale.set(0.9, 0.8, 1.25);
    hand.position.copy(gp);
    g.add(elbow, hand);
  }
  // Legs: hip → knee → foot. Pedalling legs (bicycle) are posed every frame by `pedal()`.
  if (pedalling) {
    const unit = (r: number) => new THREE.Mesh(new THREE.CylinderGeometry(r, r, 1, 7), mats.trousers);
    const legs: PedalLeg[] = [];
    for (let i = 0; i < 2; i++) {
      const side = i === 0 ? 1 : -1;
      const leg: PedalLeg = { hip: V(side * 0.1, hip.y, hip.z), thigh: unit(0.07), shin: unit(0.055), shoe: box(0.09, 0.07, 0.22, mats.shoes, 0, 0, 0), side };
      g.add(leg.thigh, leg.shin, leg.shoe);
      legs.push(leg);
    }
    g.userData.legs = legs;
  } else for (let i = 0; i < 2; i++) {
    const side = i === 0 ? 1 : -1;
    const hp = V(side * 0.1, hip.y, hip.z);
    const ft = feet[i];
    const kn = V(side * 0.15, Math.max(hp.y, ft.y) + 0.06, (hp.z + ft.z) / 2 + 0.18);
    g.add(tube(hp, kn, 0.07, mats.trousers, 7), tube(kn, ft, 0.055, mats.trousers, 7));
    const shoe = box(0.09, 0.07, 0.22, mats.shoes, ft.x, ft.y, ft.z + 0.05);
    g.add(shoe);
  }
  g.userData.rider = true;
  return g;
}

interface PedalLeg {
  hip: THREE.Vector3;
  thigh: THREE.Mesh;
  shin: THREE.Mesh;
  shoe: THREE.Mesh;
  side: number;
}

/** Bottom bracket (crank centre) and crank length of the bicycle. */
const BB = new THREE.Vector3(0, 0.3, 0.02);
const CRANK = 0.17;
const THIGH = 0.47;
const SHIN = 0.47;

function place(m: THREE.Mesh, a: THREE.Vector3, b: THREE.Vector3): void {
  const d = new THREE.Vector3().subVectors(b, a);
  const len = d.length();
  m.position.copy(a).addScaledVector(d, 0.5);
  m.scale.set(1, len, 1);
  m.quaternion.setFromUnitVectors(UP, d.divideScalar(len || 1));
}

/**
 * Turn the bicycle's cranks to `angle` (rad) and pose the rider's legs on the pedals
 * (two-bone leg, knee forward). Does nothing for other vehicles.
 */
export function pedal(model: CarModel, angle: number): void {
  const crank = model.root.userData.crank as THREE.Group | undefined;
  if (!crank) return;
  // Forward pedalling: seen from the right (+z ahead) each foot goes top → front → bottom → back,
  // i.e. the pedal at the front of the stroke moves down as `angle` increases.
  crank.rotation.x = angle;
  const legs = model.root.userData.legs as PedalLeg[] | undefined;
  if (!legs) return;
  for (const L of legs) {
    const a = angle + (L.side > 0 ? 0 : Math.PI);
    const foot = V(L.side * 0.14, BB.y - Math.sin(a) * CRANK, BB.z + Math.cos(a) * CRANK);
    const dz = foot.z - L.hip.z;
    const dy = foot.y - L.hip.y;
    const d = Math.min(Math.hypot(dz, dy), THIGH + SHIN - 0.005);
    const ux = dz / Math.hypot(dz, dy);
    const uy = dy / Math.hypot(dz, dy);
    const along = (THIGH * THIGH - SHIN * SHIN + d * d) / (2 * d);
    const h = Math.sqrt(Math.max(0, THIGH * THIGH - along * along));
    // Perpendicular pointing forward (+z) for the knee.
    let px = -uy;
    let py = ux;
    if (px < 0) {
      px = -px;
      py = -py;
    }
    const knee = V(L.side * 0.13, L.hip.y + uy * along + py * h, L.hip.z + ux * along + px * h);
    const ankle = V(foot.x, L.hip.y + uy * d, L.hip.z + ux * d);
    place(L.thigh, L.hip, knee);
    place(L.shin, knee, ankle);
    L.shoe.position.set(foot.x, ankle.y + 0.02, ankle.z + 0.04);
  }
}

/** Axle positions and wheel size of each kind (must match the vehicle params). */
export const BIKE_DIMS: Record<BikeKind, BikeDims> = {
  bicycle: { wheelRadius: 0.33, zFront: 0.55, zRear: -0.55 },
  ebike: { wheelRadius: 0.33, zFront: 0.55, zRear: -0.55 },
  scooter: { wheelRadius: 0.26, zFront: 0.6, zRear: -0.6 },
  motorcycle: { wheelRadius: 0.31, zFront: 0.7, zRear: -0.7 },
  sport: { wheelRadius: 0.31, zFront: 0.72, zRear: -0.72 },
  cruiser: { wheelRadius: 0.33, zFront: 0.86, zRear: -0.82 },
};

export function buildBikeModel(
  kind: BikeKind,
  color: string,
  opts: { lights: boolean; rider?: boolean; riderTop?: string; helmet?: string; hair?: string; pedalling?: boolean; /** Use the light (traffic) copy of the realistic model. */ light?: boolean; /** Realistic model: a specific one (also for bicycles), or false for the procedural design. */ real?: RealId | false },
): CarModel {
  const D = BIKE_DIMS[kind];
  const R = D.wheelRadius;
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const paint = named(new THREE.MeshPhysicalMaterial({ color, metalness: 0.45, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.1 }), 'paint');
  const metal = new THREE.MeshStandardMaterial({ color: '#c9ccd0', metalness: 0.9, roughness: 0.25 });
  const dark = new THREE.MeshStandardMaterial({ color: '#26282b', metalness: 0.4, roughness: 0.55 });
  const tyreM = new THREE.MeshStandardMaterial({ color: '#151515', roughness: 0.9 });
  const seatM = new THREE.MeshStandardMaterial({ color: '#1b1b1d', roughness: 0.7 });
  const glass = named(new THREE.MeshPhysicalMaterial({ color: '#0b1218', transparent: true, opacity: 0.88, depthWrite: false }), 'glass');
  const headMat = named(new THREE.MeshStandardMaterial({ color: '#f4f6f8', emissive: '#fffbe8', emissiveIntensity: 0.25, metalness: 0.3, roughness: 0.1 }), 'head');
  const tailMat = named(new THREE.MeshStandardMaterial({ color: '#7a0b0e', emissive: '#ff1a1a', emissiveIntensity: 0.2, roughness: 0.2 }), 'tail');
  const blinkL = named(new THREE.MeshStandardMaterial({ color: '#c98a2a', emissive: '#ffa21a', emissiveIntensity: 0 }), 'blinkL');
  const blinkR = named(new THREE.MeshStandardMaterial({ color: '#c98a2a', emissive: '#ffa21a', emissiveIntensity: 0 }), 'blinkR');
  const wm = { tyre: tyreM, metal, dark };

  // Steering assembly turns about the head tube.
  const pivot = new THREE.Group();
  pivot.position.set(0, 0, D.zFront);
  body.add(pivot);
  const cycle = isCycle(kind);
  const fw = wheel(R, cycle ? 0.022 : kind === 'cruiser' ? 0.065 : 0.055, kind, wm);
  fw.position.set(0, R, 0);
  pivot.add(fw);
  const rw = wheel(R, cycle ? 0.022 : kind === 'scooter' ? 0.06 : kind === 'motorcycle' ? 0.065 : 0.085, kind, wm);
  rw.position.set(0, R, D.zRear);
  body.add(rw);
  const rel = (v: THREE.Vector3) => v.clone().sub(V(0, 0, D.zFront)); // body → pivot frame

  let seat: THREE.Vector3;
  let grips: [THREE.Vector3, THREE.Vector3];
  let feet: [THREE.Vector3, THREE.Vector3];
  let lean: number;
  const barMirrors: THREE.Vector3[] = [];

  if (cycle) {
    // ママチャリ: low step-through frame, upright bars, basket, mudguards, chain case.
    const head = V(0, 0.82, D.zFront - 0.1);
    const bb = V(0, 0.3, 0.02); // bottom bracket
    const seatTop = V(0, 0.9, -0.22);
    body.add(tube(head, V(0, 0.42, 0.05), 0.022, paint), tube(V(0, 0.42, 0.05), bb, 0.022, paint));
    body.add(tube(bb, seatTop, 0.02, paint), tube(bb, V(0, R, D.zRear), 0.012, paint), tube(seatTop.clone().add(V(0, -0.1, 0)), V(0, R, D.zRear), 0.012, paint));
    body.add(box(0.03, 0.12, 0.62, dark, 0.07, 0.31, -0.26)); // chain case
    // Cranks and pedals (turned by `pedal()`).
    const crank = new THREE.Group();
    crank.position.copy(BB);
    for (const s of [1, -1]) {
      const arm = new THREE.Group();
      arm.rotation.x = s > 0 ? 0 : Math.PI;
      arm.add(tube(V(s * 0.1, 0, 0), V(s * 0.1, 0, CRANK), 0.012, metal, 5), box(0.09, 0.02, 0.06, dark, s * 0.14, 0, CRANK));
      crank.add(arm);
    }
    const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.01, 18), metal);
    ring.rotation.z = Math.PI / 2;
    ring.position.x = 0.09;
    crank.add(ring);
    body.add(crank);
    root.userData.crank = crank;
    const saddle = box(0.17, 0.07, 0.27, seatM, 0, 0.95, -0.24);
    body.add(saddle);
    // Rear carrier and mudguard
    body.add(box(0.14, 0.015, 0.34, metal, 0, R + 0.4, D.zRear + 0.06), tube(V(0, R + 0.4, D.zRear + 0.2), V(0, R, D.zRear), 0.008, metal));
    const guard = new THREE.Mesh(new THREE.TorusGeometry(R + 0.03, 0.03, 4, 16, Math.PI * 0.9), metal);
    guard.rotation.y = Math.PI / 2;
    guard.position.set(0, R, D.zRear);
    guard.rotation.z = 0.25;
    body.add(guard);
    // Fork, stem, swept-back bars, basket, lamp (in the steering pivot)
    pivot.add(tube(rel(head), V(0, R, 0), 0.018, metal), tube(rel(head), rel(head).add(V(0, 0.2, -0.02)), 0.016, metal));
    const barC = rel(head).add(V(0, 0.2, -0.02));
    const gl = barC.clone().add(V(0.27, 0.02, -0.18));
    const gr = barC.clone().add(V(-0.27, 0.02, -0.18));
    pivot.add(tube(barC, gl, 0.013, metal), tube(barC, gr, 0.013, metal));
    const basket = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.24, 0.28), new THREE.MeshStandardMaterial({ color: '#b9bcc0', metalness: 0.7, roughness: 0.4, wireframe: true }));
    basket.position.set(0, R + 0.5, 0.15);
    pivot.add(basket);
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.035, 0.07, 10), headMat);
    lamp.rotation.x = Math.PI / 2;
    lamp.position.set(0, R + 0.32, 0.18);
    pivot.add(lamp);
    const fguard = new THREE.Mesh(new THREE.TorusGeometry(R + 0.03, 0.03, 4, 16, Math.PI * 0.7), metal);
    fguard.rotation.y = Math.PI / 2;
    fguard.position.set(0, R, 0);
    fguard.rotation.z = 0.6;
    pivot.add(fguard);
    // Rear reflector / lamp
    body.add(box(0.06, 0.04, 0.02, tailMat, 0, R + 0.36, D.zRear - 0.13));
    if (kind === 'ebike') {
      // 電動アシスト: battery pack behind the seat tube (with a charge LED), hub motor, bar display,
      // and the child seat on the rear carrier that many Japanese parents fit.
      const pack = box(0.11, 0.34, 0.12, dark, 0, 0.62, -0.13, -0.38);
      body.add(pack, box(0.02, 0.02, 0.02, new THREE.MeshStandardMaterial({ color: '#2bd46b', emissive: '#2bd46b', emissiveIntensity: 1 }), 0.056, 0.7, -0.15));
      const motor = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.09, 16), dark);
      motor.rotation.z = Math.PI / 2;
      fw.add(motor);
      pivot.add(box(0.07, 0.04, 0.05, dark, 0.1, rel(head).y + 0.23, rel(head).z - 0.06));
      const child = new THREE.Group();
      child.add(box(0.3, 0.05, 0.3, seatM, 0, 0, 0), box(0.3, 0.32, 0.05, paint, 0, 0.16, -0.14), box(0.05, 0.18, 0.3, paint, 0.14, 0.09, 0), box(0.05, 0.18, 0.3, paint, -0.14, 0.09, 0));
      child.position.set(0, R + 0.44, D.zRear + 0.02);
      body.add(child);
    }
    seat = V(0, 0.95, -0.24);
    grips = [gl.clone().add(V(0, 0, D.zFront)), gr.clone().add(V(0, 0, D.zFront))];
    feet = [V(0.14, 0.42, 0.12), V(-0.14, 0.2, -0.06)];
    lean = 0.2;
  } else if (kind === 'scooter') {
    // 原付スクーター: apron, floorboard, rear body over the engine, seat, top box.
    body.add(box(0.36, 0.08, 0.6, paint, 0, 0.3, 0.02)); // floorboard
    const apron = box(0.42, 0.62, 0.14, paint, 0, 0.62, D.zFront - 0.2, -0.25);
    body.add(apron);
    const rear = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10), paint);
    rear.scale.set(0.2, 0.2, 0.45);
    rear.position.set(0, 0.52, -0.42);
    body.add(rear);
    body.add(box(0.28, 0.08, 0.56, seatM, 0, 0.75, -0.32));
    body.add(box(0.16, 0.18, 0.4, dark, -0.12, 0.28, -0.45)); // engine / swing arm
    body.add(tube(V(-0.14, 0.25, -0.3), V(-0.18, 0.35, -0.85), 0.03, metal)); // exhaust
    body.add(box(0.12, 0.05, 0.03, tailMat, 0, 0.62, -0.86));
    body.add(box(0.05, 0.035, 0.04, blinkL, 0.13, 0.6, -0.84), box(0.05, 0.035, 0.04, blinkR, -0.13, 0.6, -0.84));
    // Handlebar cowl with headlamp, mirrors, front fender, fork
    pivot.add(tube(V(0, 0.95, -0.24), V(0, R, 0), 0.025, metal));
    pivot.add(box(0.5, 0.12, 0.2, paint, 0, 1.0, -0.2));
    pivot.add(box(0.16, 0.07, 0.05, headMat, 0, 0.98, -0.09));
    pivot.add(box(0.05, 0.035, 0.05, blinkL, 0.22, 0.98, -0.11), box(0.05, 0.035, 0.05, blinkR, -0.22, 0.98, -0.11));
    pivot.add(box(0.14, 0.05, 0.4, paint, 0, R + 0.13, 0.02));
    for (const s of [1, -1]) {
      pivot.add(tube(V(s * 0.2, 1.03, -0.22), V(s * 0.3, 1.22, -0.25), 0.008, dark));
      const mg = box(0.12, 0.07, 0.02, dark, s * 0.31, 1.24, -0.25);
      pivot.add(mg);
      barMirrors.push(V(s * 0.31, 1.24, D.zFront - 0.25));
    }
    const gl = V(0.3, 1.0, -0.27);
    const gr = V(-0.3, 1.0, -0.27);
    pivot.add(tube(gl, gr, 0.016, dark));
    seat = V(0, 0.78, -0.3);
    grips = [gl.clone().add(V(0, 0, D.zFront)), gr.clone().add(V(0, 0, D.zFront))];
    feet = [V(0.12, 0.36, 0.12), V(-0.12, 0.36, 0.12)];
    lean = 0.02;
  } else if (kind === 'sport') {
    // 1000 cc sports bike: full fairing with screen, twin headlamps, clip-on bars, rear-set pegs.
    const fairing = box(0.36, 0.42, 0.92, paint, 0, 0.62, 0.1);
    body.add(fairing);
    const nose = box(0.34, 0.26, 0.3, paint, 0, 0.86, D.zFront - 0.12, -0.5);
    body.add(nose, box(0.24, 0.05, 0.04, headMat, 0, 0.82, D.zFront + 0.02));
    const screen = box(0.28, 0.2, 0.02, glass, 0, 1.02, D.zFront - 0.2, -0.75);
    body.add(screen);
    const tank = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10), paint);
    tank.scale.set(0.2, 0.13, 0.3);
    tank.position.set(0, 0.93, 0.02);
    body.add(tank);
    body.add(box(0.24, 0.08, 0.36, seatM, 0, 0.9, -0.3));
    body.add(box(0.18, 0.14, 0.38, paint, 0, 0.96, -0.62, 0.28)); // up-swept tail
    body.add(box(0.12, 0.04, 0.03, tailMat, 0, 0.99, -0.82));
    body.add(box(0.05, 0.035, 0.05, blinkL, 0.11, 0.9, -0.8), box(0.05, 0.035, 0.05, blinkR, -0.11, 0.9, -0.8));
    body.add(box(0.05, 0.035, 0.05, blinkL, 0.2, 0.8, D.zFront - 0.18), box(0.05, 0.035, 0.05, blinkR, -0.2, 0.8, D.zFront - 0.18));
    body.add(tube(V(-0.1, 0.35, -0.1), V(-0.13, 0.55, -0.7), 0.045, metal)); // exhaust
    body.add(tube(V(0, 0.55, -0.1), V(0, R, D.zRear), 0.035, dark)); // swing arm
    // Fairing-mounted mirrors (they do not turn with the clip-ons): a stalk from the fairing's
    // shoulder to a tapered head whose glass faces the rider.
    for (const s of [1, -1]) {
      const head = V(s * 0.29, 1.0, D.zFront - 0.24);
      body.add(tube(V(s * 0.17, 0.92, D.zFront - 0.17), head.clone().add(V(-s * 0.03, -0.01, 0.02)), 0.012, dark));
      const shell = box(0.13, 0.07, 0.045, paint, head.x, head.y, head.z + 0.012);
      body.add(shell);
      barMirrors.push(head);
    }
    // Instrument behind the screen, on the fairing's inner frame.
    body.add(box(0.2, 0.03, 0.14, dark, 0, 0.95, D.zFront - 0.33));
    root.userData.fixedCockpit = { display: V(0, 1.0, D.zFront - 0.33), tilt: 0.75, width: 0.15, height: 0.09 };
    const steer = V(0, 0.92, D.zFront - 0.24);
    for (const s of [1, -1]) pivot.add(tube(rel(steer).add(V(s * 0.08, 0, 0)), V(s * 0.08, R, 0), 0.028, metal));
    pivot.add(box(0.14, 0.04, 0.4, paint, 0, R + 0.1, 0.02));
    const gl = rel(steer).add(V(0.3, -0.02, -0.1));
    const gr = rel(steer).add(V(-0.3, -0.02, -0.1));
    pivot.add(tube(rel(steer).add(V(0.08, -0.02, -0.05)), gl, 0.016, dark), tube(rel(steer).add(V(-0.08, -0.02, -0.05)), gr, 0.016, dark));
    seat = V(0, 0.93, -0.28);
    grips = [gl.clone().add(V(0, 0, D.zFront)), gr.clone().add(V(0, 0, D.zFront))];
    feet = [V(0.15, 0.5, -0.22), V(-0.15, 0.5, -0.22)];
    lean = 0.78;
  } else if (kind === 'cruiser') {
    // 1300 cc cruiser: long and low, raked fork, V-twin, wide pull-back bars, feet forward.
    const tank = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10), paint);
    tank.scale.set(0.2, 0.13, 0.36);
    tank.position.set(0, 0.88, 0.28);
    body.add(tank);
    body.add(tube(V(0, 1.0, D.zFront - 0.32), V(0, 0.42, 0.25), 0.035, dark), tube(V(0, 0.42, 0.25), V(0, 0.42, -0.4), 0.035, dark)); // frame
    for (const [z, rx] of [[0.2, -0.45], [-0.05, 0.45]] as const) body.add(box(0.16, 0.34, 0.16, metal, 0, 0.62, z, rx)); // V-twin
    body.add(box(0.26, 0.22, 0.34, dark, 0, 0.42, 0.06)); // crankcase
    for (const y of [0.36, 0.48]) body.add(tube(V(-0.14, y, 0.2), V(-0.2, y - 0.04, -1.05), 0.04, metal)); // twin pipes
    body.add(box(0.36, 0.1, 0.46, seatM, 0, 0.72, -0.24), box(0.3, 0.16, 0.12, seatM, 0, 0.82, -0.48));
    const fender = new THREE.Mesh(new THREE.TorusGeometry(R + 0.05, 0.1, 6, 18, Math.PI * 0.85), paint);
    fender.rotation.y = Math.PI / 2;
    fender.rotation.z = 0.2;
    fender.position.set(0, R, D.zRear);
    body.add(fender);
    body.add(box(0.12, 0.05, 0.03, tailMat, 0, 0.78, -1.14));
    body.add(box(0.05, 0.04, 0.05, blinkL, 0.16, 0.72, -1.1), box(0.05, 0.04, 0.05, blinkR, -0.16, 0.72, -1.1));
    body.add(tube(V(0.22, 0.45, 0.42), V(-0.22, 0.45, 0.42), 0.02, metal)); // forward pegs
    const steer = V(0, 1.04, D.zFront - 0.34);
    for (const s of [1, -1]) pivot.add(tube(rel(steer).add(V(s * 0.1, 0, 0)), V(s * 0.1, R, 0.02), 0.03, metal));
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.1, 0.12, 18), headMat);
    lamp.rotation.x = Math.PI / 2;
    lamp.position.copy(rel(steer)).add(V(0, -0.12, 0.16));
    pivot.add(lamp);
    pivot.add(box(0.05, 0.04, 0.05, blinkL, 0.2, 0.9, -0.2), box(0.05, 0.04, 0.05, blinkR, -0.2, 0.9, -0.2));
    const ff = new THREE.Mesh(new THREE.TorusGeometry(R + 0.04, 0.08, 6, 16, Math.PI * 0.6), paint);
    ff.rotation.y = Math.PI / 2;
    ff.rotation.z = 0.9;
    ff.position.set(0, R, 0);
    pivot.add(ff);
    const gl = rel(steer).add(V(0.42, 0.2, -0.3));
    const gr = rel(steer).add(V(-0.42, 0.2, -0.3));
    pivot.add(tube(rel(steer).add(V(0.12, 0.12, 0)), gl, 0.016, metal), tube(rel(steer).add(V(-0.12, 0.12, 0)), gr, 0.016, metal), tube(rel(steer).add(V(0.12, 0.12, 0)), rel(steer).add(V(-0.12, 0.12, 0)), 0.016, metal));
    for (const s of [1, -1]) {
      pivot.add(tube(rel(steer).add(V(s * 0.3, 0.2, -0.22)), rel(steer).add(V(s * 0.36, 0.42, -0.22)), 0.008, metal));
      pivot.add(new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), metal).translateX(s * 0.36).translateY(rel(steer).y + 0.44).translateZ(rel(steer).z - 0.22));
      barMirrors.push(V(s * 0.36, steer.y + 0.44, steer.z - 0.22));
    }
    seat = V(0, 0.74, -0.22);
    grips = [gl.clone().add(V(0, 0, D.zFront)), gr.clone().add(V(0, 0, D.zFront))];
    feet = [V(0.22, 0.46, 0.46), V(-0.22, 0.46, 0.46)];
    lean = -0.06;
  } else {
    // 250 cc naked bike: tank, engine, seat, tail, upright bars.
    const tank = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10), paint);
    tank.scale.set(0.17, 0.12, 0.3);
    tank.position.set(0, 0.92, 0.18);
    body.add(tank);
    body.add(box(0.24, 0.3, 0.38, dark, 0, 0.48, 0.1)); // engine
    body.add(box(0.2, 0.18, 0.2, metal, 0, 0.66, 0.18)); // cylinder
    body.add(tube(V(0.06, 0.38, 0.28), V(0.1, 0.4, -0.75), 0.035, metal)); // exhaust
    body.add(tube(V(0, 0.9, 0.42), V(0, 0.58, -0.25), 0.03, dark), tube(V(0, 0.62, -0.1), V(0, R, D.zRear), 0.03, dark)); // frame, swing arm
    body.add(box(0.24, 0.08, 0.5, seatM, 0, 0.86, -0.25));
    const tail = box(0.16, 0.1, 0.36, paint, 0, 0.86, -0.62, 0.12);
    body.add(tail);
    body.add(box(0.12, 0.05, 0.03, tailMat, 0, 0.84, -0.82));
    body.add(box(0.05, 0.035, 0.05, blinkL, 0.12, 0.8, -0.8), box(0.05, 0.035, 0.05, blinkR, -0.12, 0.8, -0.8));
    body.add(box(0.22, 0.03, 0.03, metal, 0, 0.44, 0.0)); // foot pegs
    const steer = V(0, 1.0, D.zFront - 0.22);
    for (const s of [1, -1]) pivot.add(tube(rel(steer).add(V(s * 0.08, 0, 0)), V(s * 0.08, R, 0), 0.025, metal));
    const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.08, 0.1, 16), headMat);
    lamp.rotation.x = Math.PI / 2;
    lamp.position.copy(rel(steer)).add(V(0, -0.05, 0.13));
    pivot.add(lamp);
    pivot.add(box(0.05, 0.035, 0.05, blinkL, 0.16, 0.93, -0.12), box(0.05, 0.035, 0.05, blinkR, -0.16, 0.93, -0.12));
    pivot.add(box(0.14, 0.04, 0.42, paint, 0, R + 0.1, 0.02));
    const gl = rel(steer).add(V(0.33, 0.1, -0.08));
    const gr = rel(steer).add(V(-0.33, 0.1, -0.08));
    pivot.add(tube(gl, gr, 0.014, dark));
    for (const s of [1, -1]) {
      pivot.add(tube(rel(steer).add(V(s * 0.22, 0.1, -0.06)), rel(steer).add(V(s * 0.3, 0.3, -0.08)), 0.008, dark));
      pivot.add(box(0.11, 0.07, 0.02, dark, s * 0.31, rel(steer).y + 0.32, rel(steer).z - 0.08));
      barMirrors.push(V(s * 0.31, steer.y + 0.32, steer.z - 0.08));
    }
    seat = V(0, 0.88, -0.2);
    grips = [gl.clone().add(V(0, 0, D.zFront)), gr.clone().add(V(0, 0, D.zFront))];
    feet = [V(0.13, 0.44, -0.02), V(-0.13, 0.44, -0.02)];
    lean = 0.32;
  }
  // Licence plate (white for 原付 / bicycles have none; green-white for 250 cc)
  if (!cycle) body.add(box(0.2, 0.12, 0.01, named(new THREE.MeshStandardMaterial({ color: '#f1f1ea' }), 'plate'), 0, kind === 'scooter' ? 0.5 : kind === 'sport' ? 0.85 : 0.7, kind === 'cruiser' ? -1.12 : D.zRear - 0.28));

  // Realistic body: the downloaded bike replaces the procedural frame, wheels and bars. It is fitted
  // before the rider is built so the rider sits on the model's own seat with the hands on the model's
  // own handlebar ends (moving the finished rider up or down left the hands off the bars).
  const realId = opts.real === false ? undefined : (opts.real ?? REAL_FOR_BIKE[kind]);
  const real = realId ? realVehicle(realId, opts.light) : undefined;
  if (real) {
    const fit = fitReal(real, D.zFront, D.zRear, { paint, glass, head: headMat, tail: tailMat }, false);
    // Hide the procedural bike. The steering pivot itself stays (the first-person hands and arms are
    // attached to it later, and turn with the bars); only its procedural parts are hidden.
    for (const c of [...body.children]) {
      if (c === pivot) for (const pc of pivot.children) pc.visible = false;
      else c.visible = false;
    }
    body.add(fit.group);
    body.updateMatrixWorld(true);
    const ray = new THREE.Raycaster(V(0, 3, seat.z), V(0, -1, 0));
    const hit = ray.intersectObject(fit.group, true)[0];
    if (hit) {
      const dy = hit.point.y + 0.02 - seat.y;
      seat = seat.clone().setY(seat.y + dy);
      feet = [feet[0].clone().setY(Math.max(0.12, feet[0].y + dy * 0.5)), feet[1].clone().setY(Math.max(0.12, feet[1].y + dy * 0.5))];
    }
    const own = REAL_POSE[realId!];
    if (own) {
      const both = ([x, y, z]: P3): [THREE.Vector3, THREE.Vector3] => [V(x, y, z), V(-x, y, z)];
      if (own.seat) seat = V(...own.seat);
      if (own.foot) feet = both(own.foot);
      lean = own.lean ?? lean;
      grips = own.exact ? both(own.grip) : snapGrips(fit.group, body, both(own.grip));
      if (own.mirror) barMirrors.splice(0, 9, ...both(own.mirror.at));
      root.userData.realFit = own;
      if (own.display) root.userData.displayAt = V(...own.display);
    } else grips = findModelGrips(fit.group, body, grips);
  }

  // What the bars turn about: straight up through the axle on the simple bikes, the raked head tube on the real ones.
  const axis: SteerAxis = { p: V(0, 0, D.zFront), d: V(0, 1, 0) };
  // The pivot leans with the head tube. Parts on the bars go on `level`, whose axes are the body's.
  const leanPivot = (): THREE.Group => {
    const rake = new THREE.Group();
    rake.position.copy(axis.p);
    rake.quaternion.setFromUnitVectors(UP, axis.d);
    const level = new THREE.Group();
    level.quaternion.copy(rake.quaternion).invert();
    pivot.position.set(0, 0, 0);
    pivot.add(level);
    pivot.userData.level = level;
    pivot.userData.origin = axis.p;
    rake.add(pivot);
    body.add(rake);
    return level;
  };
  if (real && !opts.light) {
    const mid = grips[0].clone().add(grips[1]).multiplyScalar(0.5);
    axis.p.set(0, mid.y, mid.z + 0.07);
    axis.d.copy(axis.p).sub(V(0, R, D.zFront - 0.05)).normalize();
    steerable(body.getObjectByName('realShell')!, kind, axis, mid, D.zFront, R, () => pivot.rotation.y, new Set<THREE.Material>([paint, glass, headMat, tailMat]));
    leanPivot();
  } else if (cycle && !real && !opts.light) {
    // The simple bicycles too: about the line from the axle through the top of the fork, so fork and frame stay together.
    axis.p.set(0, 0.82, D.zFront - 0.1);
    axis.d.copy(axis.p).sub(V(0, R, D.zFront)).normalize();
    const parts = [...pivot.children];
    const level = leanPivot();
    const front = new THREE.Group();
    front.position.set(0, 0, D.zFront).sub(axis.p);
    front.add(...parts);
    level.add(front);
    root.userData.displayAt = V(0, 1.055, D.zFront - 0.13); // on the stem
  }

  if (opts.rider !== false) {
    const mats = {
      top: new THREE.MeshStandardMaterial({ color: opts.riderTop ?? (kind === 'motorcycle' || kind === 'sport' ? '#202227' : kind === 'cruiser' ? '#3a2a20' : kind === 'scooter' ? '#3b4f6b' : '#6c7f95'), roughness: 0.8 }),
      trousers: new THREE.MeshStandardMaterial({ color: '#2b2f3a', roughness: 0.85 }),
      skin: new THREE.MeshStandardMaterial({ color: '#e2b996', roughness: 0.7 }),
      shoes: new THREE.MeshStandardMaterial({ color: '#2a2422', roughness: 0.7 }),
      hair: new THREE.MeshStandardMaterial({ color: opts.hair ?? '#1c1714', roughness: 0.9 }),
      gloves: new THREE.MeshStandardMaterial({ color: '#1e1f22', roughness: 0.6 }),
      helmet: cycle ? (opts.helmet ? new THREE.MeshStandardMaterial({ color: opts.helmet, roughness: 0.4 }) : null) : new THREE.MeshStandardMaterial({ color: opts.helmet ?? (kind === 'motorcycle' ? '#e8e8e4' : '#f2f2ee'), metalness: 0.2, roughness: 0.25 }),
    };
    const r = rider(seat, grips, feet, lean, mats, kind === 'motorcycle' || kind === 'sport', cycle && opts.pedalling === true);
    body.add(r);
    // So that realistic riders can take over from this simple figure.
    r.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) ((o as THREE.Mesh).material as THREE.Material).userData.rider = true;
    });
    if (r.userData.legs) root.userData.legs = r.userData.legs;
  }

  // Shadows
  body.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh) {
      m.castShadow = true;
      m.receiveShadow = true;
    }
  });

  root.userData.bike = kind;
  root.userData.barMirrors = barMirrors;
  // For the rider's first-person view: where the add-on display sits (`displayAt`), the grips (body frame), the steering pivot and the bike kind.
  root.userData.grips = grips;
  root.userData.riderPose = { seat, grips, feet, lean, axis };
  root.userData.pivot = pivot;
  root.userData.bikeKind = kind;
  const zc = (D.zFront + D.zRear) / 2;
  const length = D.zFront - D.zRear + 2 * R;
  const model: CarModel = {
    root,
    body,
    wheels: [
      { mesh: fw, front: true, left: false },
      { mesh: rw, front: false, left: false },
    ],
    frontWheelPivots: [pivot],
    brakeLights: tailMat,
    reverseLights: null,
    headLights: headMat,
    blinkers: { left: blinkL, right: blinkR },
    glass,
    // Bar-end mirrors are modelled (see `barMirrors`) but not rendered live: the rider glances back instead.
    mirrors: [],
    // Car-shaped profile numbers for code that expects one (cameras and the unused cabin).
    profile: { yb: 0.2, bumperTop: 0.5, hoodFront: 0.6, belt: 0.9, roof: 1.5, uWs: 0.2, uRoofF: 0.03, uRoofR: -0.37, uRearBase: -0.47, tumble: 0.86, length, width: 0.7, zc },
    style: 'hatch',
  };
  pedal(model, 0.6);
  return model;
}

/** Every vertex of `model` (body frame) within `r` of one of the points. */
function verticesNear(model: THREE.Object3D, body: THREE.Object3D, at: THREE.Vector3[], r: number): THREE.Vector3[] {
  const toBody = new THREE.Matrix4().copy(body.matrixWorld).invert();
  const pts: THREE.Vector3[] = [];
  const m = new THREE.Matrix4();
  const v = new THREE.Vector3();
  model.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh || !mesh.visible) return;
    m.multiplyMatrices(toBody, mesh.matrixWorld);
    const pos = mesh.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).applyMatrix4(m);
      if (at.some((a) => v.distanceToSquared(a) < r * r)) pts.push(v.clone());
    }
  });
  return pts;
}

/**
 * Exact centre of the grips near approximate ones: the light and the detailed copy of a model differ by a
 * few centimetres. At the hand's width along the bar, the grip is the rearmost part (levers stand in front).
 */
function snapGrips(model: THREE.Object3D, body: THREE.Object3D, seed: [THREE.Vector3, THREE.Vector3]): [THREE.Vector3, THREE.Vector3] {
  const pts = verticesNear(model, body, seed, 0.13);
  return seed.map((sd) => {
    const near = pts.filter((p) => Math.abs(p.x - sd.x) < 0.035);
    if (near.length < 8) return sd;
    const back = Math.min(...near.map((p) => p.z));
    const box = new THREE.Box3().setFromPoints(near.filter((p) => p.z < back + 0.04));
    return box.getCenter(new THREE.Vector3()).setX(sd.x);
  }) as [THREE.Vector3, THREE.Vector3];
}

/**
 * The real model's handlebar grips, near the procedural ones (`seed`): the outer ends of the bar, found
 * from the model's vertices (in the body frame) within reach of each seed and not above it by much
 * (mirrors on stalks stand higher and further out). Returns the seeds where nothing suitable is found.
 */
function findModelGrips(model: THREE.Object3D, body: THREE.Object3D, seed: [THREE.Vector3, THREE.Vector3]): [THREE.Vector3, THREE.Vector3] {
  const pts = verticesNear(model, body, seed, 0.3);
  return seed.map((sd) => {
    const side = Math.sign(sd.x) || 1;
    const near = pts.filter((p) => Math.sign(p.x) === side && Math.abs(p.x) > 0.12 && p.y < sd.y + 0.1 && p.y > sd.y - 0.25 && Math.abs(p.z - sd.z) < 0.25);
    if (near.length < 6) return sd;
    // Bar end: the outermost points; the hand grips just inboard of it.
    const outer = Math.max(...near.map((p) => Math.abs(p.x)));
    const end = near.filter((p) => Math.abs(p.x) > outer - 0.05);
    const c = end.reduce((a, p) => a.add(p), new THREE.Vector3()).divideScalar(end.length);
    return new THREE.Vector3(side * (outer - 0.06), c.y, c.z);
  }) as [THREE.Vector3, THREE.Vector3];
}

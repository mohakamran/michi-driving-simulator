import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { VehicleParams } from './params';
import { licensePlateTexture } from '../world/textures';

/**
 * Procedural low-poly cars (original designs). Local frame: +Z forward,
 * +X = vehicle LEFT, +Y up; origin at the reference point on the ground
 * (CG for the player, body centre for AI cars). Right-hand drive: the
 * steering wheel sits on the −X (right) side.
 *
 * Light materials are named ('head', 'tail', 'reverse', 'blinkL', 'blinkR',
 * 'paint') so the AI renderer can drive them per instance.
 */
export type CarBodyStyle = 'hatch' | 'kei' | 'sedan' | 'taxi';

export interface CarSpec {
  style: CarBodyStyle;
  length: number;
  width: number;
  /** Body centre relative to the model origin along +Z. */
  bodyCentre: number;
  frontAxle: number;
  rearAxle: number;
  track: number;
  wheelRadius: number;
}

export interface CarModel {
  root: THREE.Group;
  body: THREE.Group; // pitch / roll applied here
  wheels: { mesh: THREE.Object3D; front: boolean; left: boolean }[];
  frontWheelPivots: THREE.Object3D[];
  steeringWheel: THREE.Object3D | null;
  brakeLights: THREE.MeshStandardMaterial | null;
  reverseLights: THREE.MeshStandardMaterial | null;
  headLights: THREE.MeshStandardMaterial;
  blinkers: { left: THREE.MeshStandardMaterial; right: THREE.MeshStandardMaterial };
}

export function specFromParams(p: VehicleParams): CarSpec {
  return {
    style: 'hatch',
    length: p.length,
    width: p.width,
    bodyCentre: p.bodyCentreOffset,
    frontAxle: p.cgToFront,
    rearAxle: -p.cgToRear,
    track: p.trackWidth,
    wheelRadius: p.wheelRadius,
  };
}

/** Spec for an AI car whose origin is the body centre. */
export function aiSpec(style: CarBodyStyle, length: number, width: number): CarSpec {
  return {
    style,
    length,
    width,
    bodyCentre: 0,
    frontAxle: length / 2 - (style === 'kei' ? 0.62 : 0.85),
    rearAxle: -length / 2 + (style === 'kei' ? 0.55 : 0.8),
    track: width - 0.22,
    wheelRadius: style === 'kei' ? 0.27 : 0.31,
  };
}

const wheelCache = new Map<number, { tyre: THREE.BufferGeometry; rim: THREE.BufferGeometry }>();
const tyreMat = new THREE.MeshStandardMaterial({ color: '#1b1b1c', roughness: 0.9 });
const rimMat = new THREE.MeshStandardMaterial({ color: '#b9bcc0', metalness: 0.6, roughness: 0.35 });

function wheelGeo(r: number) {
  let c = wheelCache.get(r);
  if (!c) {
    const tyre = new THREE.CylinderGeometry(r, r, 0.19, 18);
    tyre.rotateZ(Math.PI / 2);
    const rim = new THREE.CylinderGeometry(r * 0.63, r * 0.63, 0.2, 10);
    rim.rotateZ(Math.PI / 2);
    wheelCache.set(r, (c = { tyre, rim }));
  }
  return c;
}

const named = <T extends THREE.Material>(m: T, name: string): T => {
  m.name = name;
  return m;
};

export function buildCarModel(
  spec: CarSpec | VehicleParams,
  color: string,
  opts: { interior: boolean; lights: boolean; driverEye?: VehicleParams['driverEye'] },
): CarModel {
  const s: CarSpec = 'style' in spec ? spec : specFromParams(spec);
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const paint = named(new THREE.MeshStandardMaterial({ color, metalness: 0.35, roughness: 0.38 }), 'paint');
  const glass = named(
    new THREE.MeshStandardMaterial({
      color: '#1b252d',
      metalness: 0.2,
      roughness: 0.1,
      transparent: opts.interior,
      opacity: opts.interior ? 0.82 : 1,
    }),
    'glass',
  );
  const trim = named(new THREE.MeshStandardMaterial({ color: '#202224', roughness: 0.7 }), 'trim');
  const L = s.length;
  const W = s.width;
  const zc = s.bodyCentre;
  const kei = s.style === 'kei';
  const sedan = s.style === 'sedan' || s.style === 'taxi';

  // Lower body.
  const lowerH = kei ? 0.6 : sedan ? 0.6 : 0.62;
  const lower = new THREE.Mesh(new RoundedBoxGeometry(W, lowerH, L, 3, 0.12), paint);
  lower.position.set(0, 0.31 + lowerH / 2, zc);
  body.add(lower);
  const beltY = 0.31 + lowerH;

  // Cabin.
  const cabinLen = kei ? L - 0.75 : sedan ? 2.25 : 2.35;
  const cabinH = kei ? 0.92 : sedan ? 0.54 : 0.62;
  const cabinZ = kei ? zc - 0.12 : sedan ? zc - 0.15 : zc - 0.28;
  const cabin = new THREE.Mesh(new RoundedBoxGeometry(W - 0.12, cabinH, cabinLen, 3, 0.1), glass);
  cabin.position.set(0, beltY + cabinH / 2 - 0.02, cabinZ);
  body.add(cabin);
  const roofY = beltY + cabinH;
  const roof = new THREE.Mesh(new RoundedBoxGeometry(W - 0.1, 0.08, cabinLen - 0.2, 2, 0.04), paint);
  roof.position.set(0, roofY, cabinZ - 0.04);
  body.add(roof);
  if (!kei) {
    const hood = new THREE.Mesh(new RoundedBoxGeometry(W - 0.06, 0.14, sedan ? 1.1 : 0.95, 2, 0.06), paint);
    hood.position.set(0, beltY + 0.03, zc + L / 2 - (sedan ? 0.7 : 0.62));
    hood.rotation.x = 0.08;
    body.add(hood);
  }
  // Pillars.
  const pillarGeo = new THREE.BoxGeometry(0.07, cabinH + 0.04, 0.08);
  for (const sx of [1, -1]) {
    for (const [dz, rx] of [
      [cabinLen / 2 - 0.12, kei ? -0.25 : -0.45],
      [-cabinLen / 2 + 0.06, 0],
      [0.05, 0],
    ] as [number, number][]) {
      const m = new THREE.Mesh(pillarGeo, paint);
      m.position.set(sx * (W / 2 - 0.08), beltY + cabinH / 2, cabinZ + dz);
      m.rotation.x = rx;
      body.add(m);
    }
  }
  // Bumpers & mirrors.
  for (const sz of [1, -1]) {
    const bumper = new THREE.Mesh(new RoundedBoxGeometry(W + 0.02, 0.22, 0.18, 2, 0.06), trim);
    bumper.position.set(0, 0.42, zc + sz * (L / 2 - 0.05));
    body.add(bumper);
  }
  for (const sx of [1, -1]) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.12, 0.1), paint);
    m.position.set(sx * (W / 2 + 0.08), beltY + 0.07, cabinZ + cabinLen / 2 - 0.1);
    body.add(m);
  }
  // Taxi roof lamp (andon) and door stripe.
  if (s.style === 'taxi') {
    const andon = new THREE.Mesh(
      new THREE.BoxGeometry(0.45, 0.22, 0.22),
      named(new THREE.MeshStandardMaterial({ color: '#f4efe0', emissive: '#ffcf6a', emissiveIntensity: 0.4 }), 'andon'),
    );
    andon.position.set(0, roofY + 0.15, cabinZ + 0.2);
    body.add(andon);
    for (const sx of [1, -1]) {
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.07, L - 0.6), named(new THREE.MeshStandardMaterial({ color: '#c8a03a' }), 'stripe'));
      stripe.position.set(sx * (W / 2 + 0.005), 0.72, zc);
      body.add(stripe);
    }
  }

  // Lights.
  const headMat = named(new THREE.MeshStandardMaterial({ color: '#f4f6f8', emissive: '#fffbe8', emissiveIntensity: 0.25 }), 'head');
  const tailMat = named(new THREE.MeshStandardMaterial({ color: '#8d0d10', emissive: '#ff1a1a', emissiveIntensity: 0.2 }), 'tail');
  const revMat = named(new THREE.MeshStandardMaterial({ color: '#dddddd', emissive: '#ffffff', emissiveIntensity: 0 }), 'reverse');
  const blinkL = named(new THREE.MeshStandardMaterial({ color: '#c98a2a', emissive: '#ffa21a', emissiveIntensity: 0 }), 'blinkL');
  const blinkR = named(new THREE.MeshStandardMaterial({ color: '#c98a2a', emissive: '#ffa21a', emissiveIntensity: 0 }), 'blinkR');
  for (const sx of [1, -1]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.14, 0.05), headMat);
    hl.position.set(sx * (W / 2 - 0.3), beltY - 0.12, zc + L / 2 + 0.005);
    body.add(hl);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.2, 0.05), tailMat);
    tl.position.set(sx * (W / 2 - 0.2), beltY - 0.05, zc - L / 2 - 0.005);
    body.add(tl);
    const rl = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 0.05), revMat);
    rl.position.set(sx * (W / 2 - 0.45), beltY - 0.1, zc - L / 2 - 0.006);
    body.add(rl);
    const bm = sx > 0 ? blinkL : blinkR; // +X is the vehicle's left
    const bf = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.05), bm);
    bf.position.set(sx * (W / 2 - 0.08), beltY - 0.12, zc + L / 2 + 0.004);
    body.add(bf);
    const br = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.09, 0.05), bm);
    br.position.set(sx * (W / 2 - 0.06), beltY - 0.17, zc - L / 2 - 0.006);
    body.add(br);
    const side = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.04, 0.1), bm);
    side.position.set(sx * (W / 2 + 0.01), beltY - 0.05, zc + L / 2 - 0.75);
    body.add(side);
  }
  // Number plates.
  const plateMat = named(new THREE.MeshStandardMaterial({ map: licensePlateTexture(), roughness: 0.5 }), 'plate');
  const plateGeo = new THREE.PlaneGeometry(0.33, 0.165);
  const pf = new THREE.Mesh(plateGeo, plateMat);
  pf.position.set(0, 0.45, zc + L / 2 + 0.1);
  body.add(pf);
  const pr = new THREE.Mesh(plateGeo, plateMat);
  pr.position.set(0, 0.62, zc - L / 2 - 0.035);
  pr.rotation.y = Math.PI;
  body.add(pr);

  // Interior (player only).
  let steeringWheel: THREE.Object3D | null = null;
  if (opts.interior) {
    const eye = opts.driverEye ?? { right: 0.36, up: 0.7, forward: -0.42 };
    const dashMat = new THREE.MeshStandardMaterial({ color: '#26282b', roughness: 0.85 });
    const dash = new THREE.Mesh(new THREE.BoxGeometry(W - 0.2, 0.2, 0.45), dashMat);
    dash.position.set(0, 0.9, zc + 0.72);
    body.add(dash);
    const floor = new THREE.Mesh(new THREE.BoxGeometry(W - 0.16, 0.03, 2.3), dashMat);
    floor.position.set(0, 0.945, zc - 0.3);
    body.add(floor);
    const hoodInner = new THREE.Mesh(new THREE.BoxGeometry(W - 0.2, 0.04, 0.35), dashMat);
    hoodInner.position.set(0, 1.01, zc + 0.9);
    hoodInner.rotation.x = 0.4;
    body.add(hoodInner);
    const clusterMat = new THREE.MeshStandardMaterial({ color: '#0d0f12', emissive: '#16324a', emissiveIntensity: 0.6 });
    const cluster = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.12, 0.05), clusterMat);
    cluster.position.set(-eye.right, 1.02, zc + 0.54);
    cluster.rotation.x = -0.35;
    body.add(cluster);
    const col = new THREE.Group();
    col.position.set(-eye.right, 0.9, zc + 0.38);
    col.rotation.x = -0.42;
    col.add(new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.022, 8, 24), dashMat));
    col.add(new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.035, 0.02), dashMat));
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.04, 10), dashMat);
    hub.rotation.x = Math.PI / 2;
    col.add(hub);
    body.add(col);
    steeringWheel = col;
    const seatMat = new THREE.MeshStandardMaterial({ color: '#3a3d42', roughness: 0.95 });
    for (const sx of [1, -1]) {
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.55, 0.12), seatMat);
      seat.position.set(sx * 0.36, 1.0, zc - 0.62);
      seat.rotation.x = -0.15;
      body.add(seat);
    }
    const rvm = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.055, 0.02), dashMat);
    rvm.position.set(0, 1.4, zc + 0.62);
    body.add(rvm);
  }

  // Wheels.
  const wg = wheelGeo(s.wheelRadius);
  const wheels: CarModel['wheels'] = [];
  const frontWheelPivots: THREE.Object3D[] = [];
  for (const front of [true, false]) {
    for (const left of [true, false]) {
      const pivot = new THREE.Group();
      pivot.position.set((left ? 1 : -1) * (s.track / 2), s.wheelRadius, front ? s.frontAxle : s.rearAxle);
      const spin = new THREE.Group();
      spin.add(new THREE.Mesh(wg.tyre, tyreMat));
      spin.add(new THREE.Mesh(wg.rim, rimMat));
      spin.add(new THREE.Mesh(new THREE.BoxGeometry(0.21, s.wheelRadius, 0.05), rimMat));
      pivot.add(spin);
      root.add(pivot);
      wheels.push({ mesh: spin, front, left });
      if (front) frontWheelPivots.push(pivot);
    }
  }

  root.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) o.castShadow = true;
  });
  return {
    root,
    body,
    wheels,
    frontWheelPivots,
    steeringWheel,
    brakeLights: opts.lights ? tailMat : null,
    reverseLights: opts.lights ? revMat : null,
    headLights: headMat,
    blinkers: { left: blinkL, right: blinkR },
  };
}

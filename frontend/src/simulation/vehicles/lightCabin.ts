import * as THREE from 'three';
import { VEHICLE_MODELS } from './catalog';
import type { CarBodyStyle, CarModel } from './carModel';

/**
 * What you see through the windows of AI and parked cars: a plain cabin (floor, doors, dashboard, steering
 * wheel, seats) around the seat position of the matching drivable car. The people sitting in it are drawn by
 * TrafficRenderer. The car you drive has the detailed cabin of interior.ts instead.
 */
const LIKE: Partial<Record<CarBodyStyle, [id: string, forward: number]>> = {
  hatch: ['compact-rhd', 0.12], kei: ['kei-wagon', 0], sedan: ['sedan-fr', 0.2], taxi: ['taxi', 0.2], minivan: ['minivan', 0.18], sports: ['sports-fr', 0.27],
  suv: ['suv', 0.12], wagon: ['wagon', 0.2], kei_truck: ['kei-truck', -0.1], kei_van: ['kei-van', 0.8], liftback: ['hybrid', 0.15],
};

/**
 * The driver's eyes in an AI car (its own frame, on the right-hand side: x < 0): as far back as in the drivable
 * car (less the given shift, clear of the door pillar), a little above the middle of the windows.
 */
export function driverEyeOf(style: CarBodyStyle, frontAxle: number, rearAxle: number, windows: THREE.Box3): THREE.Vector3 {
  const [id, forward] = LIKE[style] ?? ['', 0];
  const { params: p } = VEHICLE_MODELS.find((v) => v.id === id) ?? VEHICLE_MODELS[0];
  const k = (frontAxle - rearAxle) / (p.cgToFront + p.cgToRear);
  const y = windows.isEmpty() ? (p.cgHeight + p.driverEye.up) * k - 0.1 : THREE.MathUtils.lerp(windows.min.y, windows.max.y, 0.56);
  return new THREE.Vector3(-p.driverEye.right, y, frontAxle - (p.cgToFront - p.driverEye.forward) * k + forward);
}

/** Bounds of a car's windows in its own frame, leaving out lamp covers made of the same glass. */
export function windowBounds(car: Pick<CarModel, 'root' | 'glass' | 'exterior'>): THREE.Box3 {
  const { glass } = car;
  const root = car.exterior?.shell ?? car.root;
  car.root.updateMatrixWorld(true);
  const toCar = car.root.matrixWorld.clone().invert();
  const top = car.exterior?.top ?? new THREE.Box3().setFromObject(root).applyMatrix4(toCar).max.y;
  const b = new THREE.Box3();
  const v = new THREE.Vector3();
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || m.material !== glass) return;
    const a = m.geometry.attributes.position;
    for (let i = 0; i < a.count; i++) if (v.fromBufferAttribute(a, i).applyMatrix4(m.matrixWorld).applyMatrix4(toCar).y > top * 0.58) b.expandByPoint(v);
  });
  return b;
}

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const dark = new THREE.MeshStandardMaterial({ color: '#24272b', roughness: 0.9 });
const cloth = new THREE.MeshStandardMaterial({ color: '#4a4d53', roughness: 0.95 });

/** `glass`: the bounds of the car's windows; `half`: half the body width. */
export function lightCabin(eye: THREE.Vector3, glass: THREE.Box3, half: number, style: CarBodyStyle): THREE.Group {
  const g = new THREE.Group();
  g.name = 'lightCabin';
  const box = (m: THREE.Material, w: number, h: number, d: number, x: number, y: number, z: number, rx = 0) => {
    const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    o.position.set(x, y, z);
    o.rotation.x = rx;
    g.add(o);
  };
  if (glass.isEmpty()) glass = new THREE.Box3(V(-0.6, eye.y - 0.4, eye.z - 0.45), V(0.6, eye.y + 0.2, eye.z + 0.7));
  const single = style === 'kei_truck' || style === 'sports';
  const w = Math.min(half * (style === 'suv' ? 0.68 : 0.84), glass.max.x - 0.05);
  const belt = Math.min(glass.min.y + 0.04, eye.y - 0.2);
  const floor = belt - 0.34; // only as deep as one can see; the body hides the rest
  const front = eye.z + (style === 'kei_truck' ? 0.36 : style === 'kei_van' ? 0.2 : 0.62);
  const rear = Math.max(glass.min.z + 0.3, single ? eye.z - 0.75 : -Infinity);
  const mid = (front + rear) / 2;
  box(dark, w * 2, 0.04, front - rear, 0, floor, mid);
  for (const s of [1, -1]) box(dark, 0.04, belt - floor, front - rear, s * w, (belt + floor) / 2, mid);
  box(dark, w * 2, belt - floor, 0.04, 0, (belt + floor) / 2, rear);
  if (style !== 'kei_van') box(dark, w * 2, 0.3, style === 'kei_truck' ? 0.2 : 0.42, 0, belt - 0.15, front);
  const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.175, 0.016, 5, 16), dark);
  wheel.position.set(eye.x, eye.y - 0.36, eye.z + (style === 'kei_truck' ? 0.32 : 0.4));
  wheel.rotation.x = -0.4;
  g.add(wheel);
  const back = style === 'kei_truck' ? 0.13 : 0; // against the rear wall of the cab
  for (const x of [eye.x, -eye.x]) {
    box(cloth, 0.46, 0.14, 0.48, x, eye.y - 0.75, eye.z + 0.02);
    box(cloth, 0.44, 0.58, 0.11, x, eye.y - 0.4, eye.z - 0.31 + back, back ? -0.05 : -0.2);
    box(cloth, 0.24, 0.16, 0.08, x, eye.y + 0.0, eye.z - 0.37 + back * 1.4, -0.1);
  }
  const bench = eye.z - 1.05;
  if (!single && bench - 0.3 > rear) {
    box(cloth, w * 1.8, 0.14, 0.46, 0, eye.y - 0.75, bench);
    box(cloth, w * 1.8, 0.56, 0.12, 0, eye.y - 0.42, bench - 0.28, -0.2);
    for (const x of [eye.x, -eye.x]) box(cloth, 0.24, 0.14, 0.08, x, eye.y - 0.06, bench - 0.34, -0.1);
  }
  return g;
}

/** The car you drive, seen from outside: most downloaded bodies have their own cabin; these two do not. */
export function addMissingCabin(car: CarModel, eye: THREE.Vector3, windows: THREE.Box3): void {
  if (!car.exterior || (car.style !== 'suv' && car.style !== 'kei_truck') || car.exterior.shell.getObjectByName('lightCabin')) return;
  car.exterior.shell.add(lightCabin(eye, windows, car.exterior.halfWidth, car.style));
}

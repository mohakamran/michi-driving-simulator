import * as THREE from 'three';
import { OBJLoader } from 'three/examples/jsm/loaders/OBJLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import normalCar1 from '../../assets/vehicles/quaternius/NormalCar1.obj?raw';
import normalCar2 from '../../assets/vehicles/quaternius/NormalCar2.obj?raw';
import suv from '../../assets/vehicles/quaternius/SUV.obj?raw';
import taxi from '../../assets/vehicles/quaternius/Taxi.obj?raw';
import sportsCar from '../../assets/vehicles/quaternius/SportsCar.obj?raw';
import sportsCar2 from '../../assets/vehicles/quaternius/SportsCar2.obj?raw';
import cop from '../../assets/vehicles/quaternius/Cop.obj?raw';
import type { CarBodyStyle, CarSpec } from './carModel';

/**
 * Car bodies from the "Realistic Car Pack" by Quaternius (CC0 1.0, public domain; no brands), used for the
 * outside of the cars: AI traffic, parked cars, the patrol car and the player's car seen from outside.
 * The driver's-seat view keeps the procedural open shell built around the interior.
 *
 * Each body is fitted to the game's own geometry: scaled so its wheel arches sit on the spec's axles and
 * wheel size, and its materials are mapped onto the game's paint, glass and (working) light materials.
 */
const SOURCES = { NormalCar1: normalCar1, NormalCar2: normalCar2, SUV: suv, Taxi: taxi, SportsCar: sportsCar, SportsCar2: sportsCar2, Cop: cop } as const;
export type MeshCarId = keyof typeof SOURCES;

/** Which downloaded body a procedural style uses (styles without a good match keep their own model). */
export const MESH_FOR_STYLE: Partial<Record<CarBodyStyle, MeshCarId>> = {
  sedan: 'NormalCar1',
  hatch: 'NormalCar2',
  taxi: 'Taxi',
  suv: 'SUV',
  sports: 'SportsCar2',
  liftback: 'SportsCar',
};

/** Material role of each source material name. */
type Role = 'paint' | 'paint2' | 'glass' | 'head' | 'tail' | 'dark' | 'trim' | 'silver' | 'drop';
function roleOf(id: MeshCarId, name: string): Role {
  if (name === 'Windows') return 'glass';
  if (name === 'Headlights') return 'head';
  if (name === 'TailLights') return 'tail';
  if (name === 'BlueLights' || name === 'WhiteLights') return 'drop'; // foreign light bar: the game adds its own
  if (id === 'Cop') return name === 'White' ? 'paint2' : name === 'Black' ? 'paint' : name === 'Grey' ? 'trim' : 'dark';
  if (name === 'Black') return 'dark';
  if (name === 'Grey') return 'trim';
  if (name.startsWith('Material')) return 'silver';
  return 'paint'; // the body colour (Blue, Yellow, White, Orange, DarkOrange…)
}

interface Prepared {
  parts: { role: Role; geometry: THREE.BufferGeometry }[];
  /** Model-space wheel data: axle z (front / rear), wheel centre height, radius. */
  frontZ: number;
  rearZ: number;
  wheelY: number;
  radius: number;
  bodyWidth: number;
}

const prepared = new Map<MeshCarId, Prepared>();

/** Split an OBJ mesh's geometry into one geometry per material group. */
function splitByGroups(mesh: THREE.Mesh): { name: string; geometry: THREE.BufferGeometry }[] {
  const g = mesh.geometry;
  const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  const groups = g.groups.length ? g.groups : [{ start: 0, count: g.attributes.position.count, materialIndex: 0 }];
  const out: { name: string; geometry: THREE.BufferGeometry }[] = [];
  for (const gr of groups) {
    const part = new THREE.BufferGeometry();
    for (const attr of ['position', 'normal'] as const) {
      const a = g.getAttribute(attr) as THREE.BufferAttribute | undefined;
      if (!a) continue;
      part.setAttribute(attr, new THREE.BufferAttribute((a.array as Float32Array).slice(gr.start * 3, (gr.start + gr.count) * 3), 3));
    }
    out.push({ name: mats[gr.materialIndex ?? 0].name, geometry: part });
  }
  return out;
}

function prepare(id: MeshCarId): Prepared {
  const hit = prepared.get(id);
  if (hit) return hit;
  const obj = new OBJLoader().parse(SOURCES[id]);
  const byRole = new Map<Role, THREE.BufferGeometry[]>();
  let front = { z: 0, y: 0, r: 0 };
  let rear = { z: 0 };
  const bodyBox = new THREE.Box3();
  obj.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    m.geometry.computeBoundingBox();
    const b = m.geometry.boundingBox!;
    if (/FrontLeftWheel/.test(m.name)) front = { z: (b.min.z + b.max.z) / 2, y: (b.min.y + b.max.y) / 2, r: (b.max.y - b.min.y) / 2 };
    if (/BackWheels/.test(m.name)) rear = { z: (b.min.z + b.max.z) / 2 };
    if (/Wheel/.test(m.name)) return; // the game uses its own (spinning, steering) wheels
    bodyBox.union(b);
    for (const p of splitByGroups(m)) {
      const role = roleOf(id, p.name);
      if (role === 'drop') continue;
      (byRole.get(role) ?? byRole.set(role, []).get(role)!).push(p.geometry);
    }
  });
  const parts = [...byRole].map(([role, list]) => ({ role, geometry: mergeGeometries(list)! }));
  const p: Prepared = { parts, frontZ: front.z, rearZ: rear.z, wheelY: front.y, radius: front.r, bodyWidth: bodyBox.max.x - bodyBox.min.x };
  prepared.set(id, p);
  return p;
}

export interface ShellMaterials {
  paint: THREE.Material;
  paint2: THREE.Material;
  glass: THREE.Material;
  head: THREE.Material;
  tail: THREE.Material;
  reverse: THREE.Material;
  blinkL: THREE.Material;
  blinkR: THREE.Material;
  plate: THREE.Material;
}

export interface MeshShell {
  group: THREE.Group;
  /** Shell extent in the vehicle frame (after fitting). */
  top: number;
  front: number;
  rear: number;
  halfWidth: number;
}

const DARK = new THREE.MeshStandardMaterial({ color: '#101113', roughness: 0.6, name: 'dark' });
const TRIM = new THREE.MeshStandardMaterial({ color: '#2a2c30', roughness: 0.5, metalness: 0.2, name: 'trim' });
const SILVER = new THREE.MeshStandardMaterial({ color: '#b9bcc0', roughness: 0.3, metalness: 0.8, name: 'silver' });

/**
 * The outside body for `id`, fitted to the spec (axles, wheel size, width) in the vehicle frame
 * (+Z forward, +X left, ground at y = 0), with indicators, reverse lamps and number plates added.
 */
export function buildMeshShell(id: MeshCarId, s: CarSpec, mats: ShellMaterials): MeshShell {
  const p = prepare(id);
  const sz = (s.frontAxle - s.rearAxle) / (p.frontZ - p.rearZ);
  const clamp = (v: number) => Math.max(sz * 0.88, Math.min(sz * 1.12, v));
  const sy = clamp(s.wheelRadius / p.radius);
  const sx = clamp(s.width / p.bodyWidth);
  const oz = (s.frontAxle + s.rearAxle) / 2 - ((p.frontZ + p.rearZ) / 2) * sz;
  const oy = s.wheelRadius - p.wheelY * sy;
  const group = new THREE.Group();
  group.name = 'meshShell';
  const box = new THREE.Box3();
  const matFor: Record<Exclude<Role, 'drop'>, THREE.Material> = {
    paint: mats.paint,
    paint2: mats.paint2,
    glass: mats.glass,
    head: mats.head,
    tail: mats.tail,
    dark: DARK,
    trim: TRIM,
    silver: SILVER,
  };
  for (const part of p.parts) {
    const g = part.geometry.clone();
    g.scale(sx, sy, sz);
    g.translate(0, oy, oz);
    g.computeBoundingBox();
    box.union(g.boundingBox!);
    const mesh = new THREE.Mesh(g, matFor[part.role as Exclude<Role, 'drop'>]);
    mesh.castShadow = part.role !== 'glass';
    mesh.receiveShadow = true;
    if (part.role === 'glass') mesh.renderOrder = 1;
    group.add(mesh);
  }
  const wheelTop = oy + p.wheelY * sy;
  addLamps(group, box, wheelTop, mats, true);
  return { group, top: box.max.y, front: box.max.z, rear: box.min.z, halfWidth: (box.max.x - box.min.x) / 2 };
}

/**
 * Indicators, reverse lamps and (optionally) number plates on a body's surface: a ray is cast along ±Z
 * at each lamp's (x, y) and the lamp placed where it hits. `box` is the body's extent in the vehicle frame.
 */
export function addLamps(group: THREE.Group, box: THREE.Box3, wheelTop: number, mats: Pick<ShellMaterials, 'blinkL' | 'blinkR' | 'reverse' | 'plate' | 'glass'>, plates: boolean): void {
  const front = box.max.z;
  const rear = box.min.z;
  const hw = (box.max.x - box.min.x) / 2;
  const xc = (box.max.x + box.min.x) / 2;
  group.updateMatrixWorld(true);
  const solid: THREE.Object3D[] = [];
  group.traverse((c) => {
    const m = c as THREE.Mesh;
    if (m.isMesh && m.material !== mats.glass) solid.push(m);
  });
  const ray = new THREE.Raycaster();
  const inv = new THREE.Matrix4().copy(group.matrixWorld).invert();
  const onSurface = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, atFront: boolean, depth: number, follow = false) => {
    const o = new THREE.Vector3(x, y, atFront ? front + 1 : rear - 1).applyMatrix4(group.matrixWorld);
    const dir = new THREE.Vector3(0, 0, atFront ? -1 : 1).transformDirection(group.matrixWorld);
    ray.set(o, dir);
    const hit = ray.intersectObjects(solid, false)[0];
    if (!hit) return;
    const z = hit.point.clone().applyMatrix4(inv).z;
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z + (atFront ? 1 : -1) * (depth / 2 - 0.012));
    if (!atFront) m.rotation.y = Math.PI;
    // Lamps lie flat in the bodywork, following its curve and standing out only a few millimetres.
    if (follow && hit.face) {
      const n = hit.face.normal.clone().transformDirection(hit.object.matrixWorld).transformDirection(inv);
      if (n.z * (atFront ? 1 : -1) < 0) n.negate();
      m.quaternion.setFromRotationMatrix(new THREE.Matrix4().lookAt(n, new THREE.Vector3(), new THREE.Vector3(0, 1, 0)));
      m.position.set(x, y, z).addScaledVector(n, 0.004 - depth / 2);
    }
    group.add(m);
  };
  for (const side of [1, -1]) {
    const bm = side > 0 ? mats.blinkL : mats.blinkR; // +X is the vehicle's left
    onSurface(new THREE.BoxGeometry(0.09, 0.035, 0.02), bm, xc + side * (hw - 0.17), wheelTop + 0.3, true, 0.02, true);
    onSurface(new THREE.BoxGeometry(0.1, 0.035, 0.02), bm, xc + side * (hw - 0.16), wheelTop + 0.4, false, 0.02, true);
    onSurface(new THREE.BoxGeometry(0.07, 0.03, 0.02), mats.reverse, xc + side * (hw - 0.3), wheelTop + 0.4, false, 0.02, true);
  }
  if (plates) {
    const plate = new THREE.PlaneGeometry(0.33, 0.165);
    onSurface(plate, mats.plate, xc, wheelTop - 0.08, true, 0.03);
    onSurface(plate, mats.plate, xc, wheelTop + 0.02, false, 0.03);
  }
}

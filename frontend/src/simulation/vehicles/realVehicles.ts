import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { useEffect, useState } from 'react';

/**
 * Realistic vehicle bodies downloaded from Sketchfab and Poly Pizza (CC-BY; authors credited in
 * public/vehicles/<id>/license.txt and on the Docs page). Each model is loaded once, turned to the
 * vehicle frame (+Z forward, +X left, ground at y = 0), and measured: its axles and wheel size are
 * found from the geometry, so it can be fitted to the game's own axles. A car's own wheels are cut
 * out of the body so they can spin and steer; a two-wheeler stays in one piece (fork, spokes and
 * brake discs would otherwise turn with the tyre).
 */
export type RealId = 'prius' | 'crown' | 'wagonr' | 'carry' | 'hiace' | 'alphard' | 'vino' | 'zx10r' | 'hayabusa' | 'citybike' | 'ebike';

interface Def {
  file: string;
  /** Rotation about Y that turns the model's front to +Z. */
  yaw: number;
  kind: 'car' | 'bike';
  /** Meshes (by node or material name) to leave out entirely. */
  drop?: RegExp;
  /** Materials recoloured with the vehicle's colour. */
  paint?: RegExp;
  /** Drop the paint materials' own textures (when they bake in a fixed colour). */
  paintPlain?: boolean;
  glass?: RegExp;
  head?: RegExp;
  tail?: RegExp;
  /** Wheel radius as a share of the wheelbase, when the measured one is wrong. */
  wheelR?: number;
  /** Cabin parts left out of low-detail (traffic) copies. */
  interior?: RegExp;
}

const PI = Math.PI;
export const REAL_DEFS: Record<RealId, Def> = {
  prius: { file: 'prius/scene.gltf', yaw: PI, kind: 'car', paint: /^Color\.002$/, glass: /^(Glass0031Mtl|Windows\.002)$/, head: /^(Headlight|Head_light\.001)$/, tail: /^Brake\.005$/, interior: /^Interior/ },
  crown: { file: 'crown/scene.gltf', yaw: 0, kind: 'car', drop: /Shadow/, paint: /^(Fix0101Mtl|Part1Mtl|Crown(\.\d+)?)$/, paintPlain: true, glass: /^glass(\.001)?$/, head: /^f_light$/, interior: /Interior|Dashboard|SteeringWheel|Air_Filter/ },
  wagonr: { file: 'wagonr/scene.gltf', yaw: PI, kind: 'car', paint: /^primary$/, glass: /^glass\.00\d$/, head: /^headlights\.0$/, tail: /^taillights\.0$/, interior: /^interior/ },
  carry: { file: 'carry/scene.gltf', yaw: 0, kind: 'car' },
  hiace: { file: 'hiace/scene.gltf', yaw: PI, kind: 'car', wheelR: 0.125 },
  alphard: { file: 'alphard/scene.gltf', yaw: 0, kind: 'car', paint: /^Eucalyptus_Mica_6T2$/, glass: /^(Glass|glass7|Translucent_Glass_(Blue|Gray|Tinted))$/, interior: /internal|Wood_Veneer|cluster|Wheat|Bisque/ },
  vino: { file: 'vino/scene.gltf', yaw: 0, kind: 'bike', head: /^HlightTrans$/, tail: /^LightRed(\.001)?$/ },
  zx10r: { file: 'zx10r/scene.gltf', yaw: PI / 2, kind: 'bike' },
  citybike: { file: 'citybike/model.glb', yaw: 0, kind: 'bike', paint: /^Mat\.2$/, paintPlain: true },
  ebike: { file: 'ebike/scene.gltf', yaw: PI, kind: 'bike' },
  hayabusa: { file: 'hayabusa/scene.gltf', yaw: 0, kind: 'bike', drop: /Motion|glows/ },
};

type Role = 'paint' | 'glass' | 'head' | 'tail' | 'own';
interface Part {
  role: Role;
  material: THREE.Material;
  geometry: THREE.BufferGeometry;
  interior: boolean;
}
export interface Prepared {
  id: RealId;
  kind: 'car' | 'bike';
  body: Part[];
  /** Car wheels, each centred on its hub (model units). Order: FL, FR, RL, RR (L = +X). */
  wheels: { hub: THREE.Vector3; parts: Part[] }[];
  zFront: number;
  zRear: number;
  radius: number;
  box: THREE.Box3;
}

const ready = new Map<RealId, Prepared>();
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();

export function realVehicle(id: RealId): Prepared | undefined {
  return ready.get(id);
}
let done = false;
export function realVehiclesReady(): boolean {
  return done;
}

/** Load and prepare every model (once). Resolves even if some fail (those keep the older bodies). */
export function ensureRealVehicles(): Promise<void> {
  if (loading) return loading;
  const loader = new GLTFLoader();
  const base = `${import.meta.env.BASE_URL}vehicles/`;
  loading = Promise.all(
    (Object.keys(REAL_DEFS) as RealId[]).map(async (id) => {
      try {
        const g = await loader.loadAsync(base + REAL_DEFS[id].file);
        ready.set(id, prepare(id, g.scene));
      } catch (e) {
        console.warn(`vehicle model ${id} not loaded`, e);
      }
    }),
  ).then(() => {
    done = true;
    for (const l of listeners) l();
  });
  return loading;
}

/** React: true once the models are loaded (starts loading on first use). */
export function useRealVehicles(): boolean {
  const [ok, setOk] = useState(done);
  useEffect(() => {
    if (done) return setOk(true);
    const l = () => setOk(true);
    listeners.add(l);
    void ensureRealVehicles();
    return () => {
      listeners.delete(l);
    };
  }, []);
  return ok;
}

function roleOf(d: Def, name: string): Role {
  if (d.paint?.test(name)) return 'paint';
  if (d.glass?.test(name)) return 'glass';
  if (d.head?.test(name)) return 'head';
  if (d.tail?.test(name)) return 'tail';
  return 'own';
}

/** Bake the scene into world-space geometries, one per (mesh, material). */
function collect(id: RealId, scene: THREE.Object3D): Part[] {
  const d = REAL_DEFS[id];
  scene.rotation.y = d.yaw;
  scene.updateMatrixWorld(true);
  const out: Part[] = [];
  scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || (m as unknown as THREE.Line).isLine) return;
    for (let q: THREE.Object3D | null = m; q; q = q.parent) if (d.drop?.test(q.name)) return;
    const mats = Array.isArray(m.material) ? m.material : [m.material];
    const src = m.geometry;
    const groups = src.groups.length && Array.isArray(m.material) ? src.groups : [{ start: 0, count: src.index ? src.index.count : src.attributes.position.count, materialIndex: 0 }];
    for (const gr of groups) {
      const mat = mats[gr.materialIndex ?? 0];
      if (!mat || d.drop?.test(mat.name)) continue;
      let g = src.index ? src.toNonIndexed() : src.clone();
      if (groups.length > 1) {
        const s = gr.start; // index units (indexed) = vertex units after toNonIndexed
        const part = new THREE.BufferGeometry();
        for (const [k, a] of Object.entries(g.attributes)) {
          const at = a as THREE.BufferAttribute;
          part.setAttribute(k, new THREE.BufferAttribute(at.array.slice(s * at.itemSize, (s + gr.count) * at.itemSize), at.itemSize, at.normalized));
        }
        g = part;
      }
      // Keep only what the game's materials read.
      for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
      if (!g.attributes.normal) g.computeVertexNormals();
      g.applyMatrix4(m.matrixWorld);
      const name = mat.name || '';
      out.push({ role: roleOf(d, name), material: mat, geometry: g, interior: !!d.interior?.test(name) });
    }
  });
  return out;
}

/**
 * Axles and wheel radius from the geometry. Tyres are the parts touching the ground: the ground-level
 * vertices form clusters along z (front tyre, rear tyre, perhaps a kickstand); the outermost two are the
 * tyres. A tyre's chord at height h above the ground is 2·sqrt(2Rh − h²), which gives R.
 */
function measure(parts: Part[], box: THREE.Box3): { zFront: number; zRear: number; radius: number } {
  const y0 = box.min.y;
  const L = box.max.z - box.min.z;
  const H = box.max.y - box.min.y;
  const pts: number[] = []; // z, y pairs (sampled)
  for (const p of parts) {
    if (p.interior || p.role === 'glass') continue;
    const a = p.geometry.attributes.position.array as Float32Array;
    const step = Math.max(1, Math.floor(a.length / 3 / 60000)) * 3;
    for (let i = 0; i < a.length; i += step) pts.push(a[i + 2], a[i + 1]);
  }
  const low = (h: number) => {
    const z: number[] = [];
    for (let i = 0; i < pts.length; i += 2) if (pts[i + 1] <= y0 + h) z.push(pts[i]);
    return z.sort((x, y) => x - y);
  };
  // Clusters of ground contact (gaps over 4 % of the length split them).
  const g = low(0.02 * H);
  const clusters: [number, number][] = [];
  for (const z of g) {
    const c = clusters[clusters.length - 1];
    if (c && z - c[1] < 0.04 * L) c[1] = z;
    else clusters.push([z, z]);
  }
  const first = clusters[0] ?? [box.min.z, box.min.z];
  const last = clusters[clusters.length - 1] ?? [box.max.z, box.max.z];
  const zRear = (first[0] + first[1]) / 2;
  const zFront = (last[0] + last[1]) / 2;
  // Radius from chords at a few heights, for both tyres; the median.
  const est: number[] = [];
  for (const f of [0.04, 0.06, 0.08, 0.1, 0.12]) {
    const h = f * H;
    const zs = low(h);
    for (const z0 of [zFront, zRear]) {
      const near = zs.filter((z) => Math.abs(z - z0) < 0.2 * L);
      if (near.length < 4) continue;
      const c = near[Math.floor(near.length * 0.98) - 1] - near[Math.floor(near.length * 0.02)];
      est.push((c * c) / 4 / (2 * h) + h / 2);
    }
  }
  est.sort((x, y) => x - y);
  const radius = est[Math.floor(est.length / 2)] ?? 0.07 * L;
  return { zFront, zRear, radius };
}

/** Split car parts into body and the four wheels (triangles inside each tyre's circle, outboard). */
function splitWheels(parts: Part[], box: THREE.Box3, m: { zFront: number; zRear: number; radius: number }) {
  const y0 = box.min.y;
  const xc = (box.min.x + box.max.x) / 2;
  const hw = (box.max.x - box.min.x) / 2;
  const R = m.radius * 1.04;
  const hubs = [
    [1, m.zFront],
    [-1, m.zFront],
    [1, m.zRear],
    [-1, m.zRear],
  ] as const;
  const body: Part[] = [];
  const wheelParts: Part[][] = [[], [], [], []];
  const tmp = new THREE.Vector3();
  for (const p of parts) {
    const pos = p.geometry.attributes.position;
    const n = pos.count / 3;
    const owner = new Int8Array(n).fill(-1);
    for (let t = 0; t < n; t++) {
      tmp.set(0, 0, 0);
      for (let k = 0; k < 3; k++) tmp.add(new THREE.Vector3().fromBufferAttribute(pos, t * 3 + k));
      tmp.multiplyScalar(1 / 3);
      const side = tmp.x - xc;
      if (Math.abs(side) < 0.45 * hw) continue;
      for (let w = 0; w < 4; w++) {
        if (Math.sign(side) !== hubs[w][0]) continue;
        if (Math.hypot(tmp.z - hubs[w][1], tmp.y - (y0 + m.radius)) < R) owner[t] = w;
      }
    }
    for (let w = -1; w < 4; w++) {
      const idx: number[] = [];
      for (let t = 0; t < n; t++) if (owner[t] === w) idx.push(t);
      if (!idx.length) continue;
      const g = idx.length === n ? p.geometry : pick(p.geometry, idx);
      (w < 0 ? body : wheelParts[w]).push({ ...p, geometry: g });
    }
  }
  const wheels = wheelParts.map((list, w) => {
    const b = new THREE.Box3();
    for (const q of list) {
      q.geometry.computeBoundingBox();
      b.union(q.geometry.boundingBox!);
    }
    const hub = new THREE.Vector3(list.length ? (b.min.x + b.max.x) / 2 : xc + hubs[w][0] * hw * 0.8, y0 + m.radius, hubs[w][1]);
    for (const q of list) q.geometry.translate(-hub.x, -hub.y, -hub.z);
    return { hub, parts: list };
  });
  return { body, wheels };
}

function pick(g: THREE.BufferGeometry, tris: number[]): THREE.BufferGeometry {
  const out = new THREE.BufferGeometry();
  for (const [k, a] of Object.entries(g.attributes)) {
    const at = a as THREE.BufferAttribute;
    const s = at.itemSize * 3;
    const arr = new (at.array.constructor as Float32ArrayConstructor)(tris.length * s);
    tris.forEach((t, i) => arr.set((at.array as Float32Array).subarray(t * s, t * s + s), i * s));
    out.setAttribute(k, new THREE.BufferAttribute(arr, at.itemSize, at.normalized));
  }
  return out;
}

/** Merge parts that share a material (fewer draw calls). */
function mergeByMaterial(parts: Part[]): Part[] {
  const by = new Map<string, Part[]>();
  for (const p of parts) {
    const key = `${p.material.uuid}|${p.role}|${p.interior}|${p.geometry.attributes.uv ? 1 : 0}`;
    (by.get(key) ?? by.set(key, []).get(key)!).push(p);
  }
  const out: Part[] = [];
  for (const list of by.values()) {
    const g = list.length === 1 ? list[0].geometry : mergeGeometries(list.map((p) => p.geometry));
    if (g) out.push({ ...list[0], geometry: g });
  }
  return out;
}

function prepare(id: RealId, scene: THREE.Object3D): Prepared {
  const d = REAL_DEFS[id];
  const parts = collect(id, scene);
  const box = new THREE.Box3();
  for (const p of parts) {
    p.geometry.computeBoundingBox();
    if (!p.interior) box.union(p.geometry.boundingBox!);
  }
  const m = measure(parts, box);
  if (d.wheelR) m.radius = d.wheelR * (m.zFront - m.zRear);
  if (d.kind === 'bike') return { id, kind: 'bike', body: mergeByMaterial(parts), wheels: [], ...m, box };
  const { body, wheels } = splitWheels(parts, box, m);
  return { id, kind: 'car', body: mergeByMaterial(body), wheels: wheels.map((w) => ({ hub: w.hub, parts: mergeByMaterial(w.parts) })), ...m, box };
}

export interface RealMaterials {
  paint: THREE.Material;
  glass: THREE.Material;
  head: THREE.Material;
  tail: THREE.Material;
}

/** Material for a part: the game's own for paint / glass / lamps, otherwise the model's. */
function materialFor(p: Part, mats: RealMaterials, cache: Map<THREE.Material, THREE.Material>, plain: boolean): THREE.Material {
  if (p.role === 'glass') return mats.glass;
  if (p.role === 'head') return mats.head;
  if (p.role === 'tail') return mats.tail;
  if (p.role === 'paint') {
    const map = (p.material as THREE.MeshStandardMaterial).map;
    if (!map || plain) return mats.paint;
    const hit = cache.get(p.material);
    if (hit) return hit;
    const m = (mats.paint as THREE.MeshPhysicalMaterial).clone();
    m.map = map;
    m.name = 'paint';
    cache.set(p.material, m);
    return m;
  }
  return p.material;
}

export interface FittedShell {
  group: THREE.Group;
  /** Car wheels (FL, FR, RL, RR), each a group at its hub in the vehicle frame. */
  wheels: { hub: THREE.Vector3; group: THREE.Group }[];
  box: THREE.Box3;
  scale: number;
}

/**
 * The body fitted to the game's axles (`zFront`, `zRear` in the vehicle frame): uniformly scaled so its
 * wheelbase matches, centred on x, standing on the ground.
 */
export function fitReal(p: Prepared, zFront: number, zRear: number, mats: RealMaterials, low: boolean): FittedShell {
  const s = (zFront - zRear) / (p.zFront - p.zRear);
  const ox = -s * ((p.box.min.x + p.box.max.x) / 2);
  const oy = -s * p.box.min.y;
  const oz = (zFront + zRear) / 2 - s * ((p.zFront + p.zRear) / 2);
  const cache = new Map<THREE.Material, THREE.Material>();
  const place = (o: THREE.Object3D) => {
    o.scale.setScalar(s);
    o.position.set(ox, oy, oz);
  };
  const group = new THREE.Group();
  group.name = 'realShell';
  const inner = new THREE.Group();
  place(inner);
  group.add(inner);
  for (const part of p.body) {
    if (low && part.interior) continue;
    const mesh = new THREE.Mesh(part.geometry, materialFor(part, mats, cache, !!REAL_DEFS[p.id].paintPlain));
    mesh.castShadow = part.role !== 'glass';
    mesh.receiveShadow = true;
    if (part.role === 'glass') mesh.renderOrder = 1;
    inner.add(mesh);
  }
  const wheels = p.wheels.map((w) => {
    const g = new THREE.Group();
    g.scale.setScalar(s);
    for (const part of w.parts) {
      const mesh = new THREE.Mesh(part.geometry, materialFor(part, mats, cache, !!REAL_DEFS[p.id].paintPlain));
      mesh.castShadow = true;
      g.add(mesh);
    }
    return { hub: new THREE.Vector3(ox + s * w.hub.x, oy + s * w.hub.y, oz + s * w.hub.z), group: g };
  });
  const box = new THREE.Box3(
    new THREE.Vector3(ox + s * p.box.min.x, 0, oz + s * p.box.min.z),
    new THREE.Vector3(ox + s * p.box.max.x, oy + s * p.box.max.y, oz + s * p.box.max.z),
  );
  return { group, wheels, box, scale: s };
}

/** Debug: materials with their triangle counts and colours (dev console). */
export function describeReal(id: RealId): string[] {
  const p = ready.get(id);
  if (!p) return [];
  const all = [...p.body, ...p.wheels.flatMap((w) => w.parts)];
  return all.map((q) => {
    const m = q.material as THREE.MeshStandardMaterial;
    return `${m.name} ${q.role}${q.interior ? ' (int)' : ''} tris=${q.geometry.attributes.position.count / 3} #${m.color?.getHexString()}${m.map ? ' tex' : ''}`;
  });
}

import * as THREE from 'three';
import { loadRealProps } from '../world/realProps';
import { assetUrl } from '../../utils/assetUrl';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { useEffect, useState } from 'react';
import { findWheels } from './wheelPieces';

/**
 * Realistic vehicle bodies downloaded from Sketchfab and Poly Pizza (CC-BY; authors credited in
 * public/vehicles/<id>/license.txt and on the Docs page). Each model is loaded once, turned to the
 * vehicle frame (+Z forward, +X left, ground at y = 0), and measured: its axles and wheel size are
 * found from the geometry, so it can be fitted to the game's own axles. A car's own wheels are cut
 * out of the body so they can spin and steer; a two-wheeler stays in one piece (fork, spokes and
 * brake discs would otherwise turn with the tyre).
 */
export type RealId = 'prius' | 'crown' | 'wagonr' | 'carry' | 'hiace' | 'alphard' | 'vino' | 'zx10r' | 'hayabusa' | 'citybike' | 'ebike' | 'rosa' | 'canter' | 'silvia' | 'cx5' | 'swift' | 'mazda6' | 'mr2';

interface Def {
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
  /** The model's own number plates (by material or node name): replaced by Japanese ones in the same places. */
  plate?: RegExp;
  /** The painted panels are wound inside out in the file. */
  rewind?: boolean;
  /** A left-hand-drive model: mirrored for Japan. */
  mirror?: boolean;
  /** Left-hand drive inside, but with lettering outside: only the cabin parts are mirrored. */
  mirrorCabin?: boolean;
  /** Cabin parts left out of low-detail (traffic) copies. */
  interior?: RegExp;
}

const PI = Math.PI;
export const REAL_DEFS: Record<RealId, Def> = {
  prius: { yaw: PI, kind: 'car', mirrorCabin: true, paint: /^Color\.002$/, glass: /^(Glass0031Mtl|Windows\.002)$/, head: /^(Headlight|Head_light\.001)$/, tail: /^Brake\.005$/, interior: /^Interior/ },
  crown: { yaw: 0, kind: 'car', plate: /^LicensePlate/, drop: /Shadow/, paint: /^(Fix0101Mtl|Part1Mtl|Crown(\.\d+)?)$/, paintPlain: true, glass: /^(glass(\.001)?|Material\.00[2-7])$/, head: /^f_light$/, interior: /Interior|Dashboard|SteeringWheel|Air_Filter/ },
  wagonr: { yaw: PI, kind: 'car', plate: /^boot_ok\.8$/, paint: /^primary$/, glass: /^glass\.00\d$/, head: /^headlights\.0$/, tail: /^taillights\.0$/, interior: /^interior/ },
  carry: { yaw: 0, kind: 'car' },
  hiace: { yaw: PI, kind: 'car', glass: /0081Mtl$/, wheelR: 0.125 },
  alphard: { yaw: 0, kind: 'car', paint: /^Eucalyptus_Mica_6T2$/, glass: /^(Glass|glass7|Translucent_Glass_(Blue|Gray|Tinted))$/, interior: /internal|Wood_Veneer|cluster|Wheat|Bisque/ },
  vino: { yaw: 0, kind: 'bike', head: /^HlightTrans$/, tail: /^LightRed(\.001)?$/ },
  zx10r: { yaw: PI / 2, kind: 'bike' },
  citybike: { yaw: 0, kind: 'bike', paint: /^Mat\.2$/, paintPlain: true },
  ebike: { yaw: PI, kind: 'bike' },
  swift: { yaw: PI, kind: 'car', mirrorCabin: true, rewind: true, plate: /^number0?$/, paint: /^body_color/, glass: /^glass\d?$/, head: /^bulb$/, interior: /^(interior0?|speed|a_013|a_023|a_024|a_15)$/ },
  mazda6: { yaw: 0, kind: 'car', mirrorCabin: true, plate: /^rejestracja$/, paint: /^karoseria$/, glass: /^szyba$/, head: /^lampa$/, tail: /^Czerwony$/, interior: /^srodek$/ },
  mr2: { yaw: PI / 2, kind: 'car', drop: /^material_0$/, paint: /^body_paint$/, glass: /^Material\.00[14]$/ },
  // Traffic-only vehicles.
  rosa: { yaw: PI, kind: 'car' },
  canter: { yaw: -PI / 2, kind: 'car' },
  silvia: { yaw: 0, kind: 'car', mirror: true, plate: /^italian-anpr/, paint: /^Material\.003$/, glass: /^Material\.006$/ },
  cx5: { yaw: 0, kind: 'car', paint: /^Main$/, glass: /^Glass$/, head: /^Lights$/, tail: /^BackLights$/, wheelR: 0.13 },
  hayabusa: { yaw: 0, kind: 'bike', drop: /Motion|glows/ },
};

type Role = 'paint' | 'glass' | 'head' | 'tail' | 'plate' | 'own';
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
  /** Where the model carried its number plates (centre of the face, model units). */
  plates: { at: THREE.Vector3; front: boolean }[];
}

/** Light copies (all traffic) and detailed copies (the vehicle you drive). */
const low = new Map<RealId, Prepared>();
const full = new Map<RealId, Prepared>();
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();
let done = false;
let loadedCount = 0;

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
const url = (id: RealId, detail: 'low' | 'model') => assetUrl(`vehicles/${id}/${detail}.glb`);

/** The prepared model: the detailed copy if asked for and loaded, otherwise the light one. */
export function realVehicle(id: RealId, light = false): Prepared | undefined {
  return (light ? undefined : full.get(id)) ?? low.get(id);
}
export function realVehiclesReady(): boolean {
  return done;
}
const notify = () => {
  for (const l of listeners) l();
};

/** Window outlines on the kei truck's photo texture (512 × 256): side windows, windscreen, back of the cab. */
const CARRY_WINDOWS = [
  [[262, 153], [333, 152], [334, 180], [310, 222], [254, 228]],
  [[385, 152], [487, 160], [473, 222], [377, 221]],
  [[195, 197], [229, 193], [229, 230], [195, 235]],
];
/** The van's file comes with a crash-test dummy at the wheel, part of the cabin: take it out (its place, in wheelbases). */
function evictDummy(p: Prepared): Prepared {
  if (p.id !== 'hiace') return p;
  const wb = p.zFront - p.zRear;
  const cx = (p.box.min.x + p.box.max.x) / 2;
  const v = new THREE.Vector3();
  const body = p.body.map((q) => {
    if (!/0031Mtl$/.test(q.material.name)) return q;
    const src = q.geometry;
    const keep: number[] = [];
    for (let t = 0; t < src.attributes.position.count; t += 3) {
      const c = [0, 0, 0];
      for (let k = 0; k < 3; k++) v.fromBufferAttribute(src.attributes.position, t + k).toArray().forEach((n, i) => (c[i] += n / 3));
      const x = (c[0] - cx) / wb;
      const y = (c[1] - p.box.min.y) / wb;
      const z = (p.zFront - c[2]) / wb;
      if (!(x > -0.3 && x < -0.02 && y > 0.4 && y < 0.76 && z > 0.02 && z < 0.3)) keep.push(t, t + 1, t + 2);
    }
    const geometry = new THREE.BufferGeometry();
    for (const [name, a] of Object.entries(src.attributes)) {
      const out = new Float32Array(keep.length * a.itemSize);
      keep.forEach((s, i) => { for (let k = 0; k < a.itemSize; k++) out[i * a.itemSize + k] = a.getComponent(s, k); });
      geometry.setAttribute(name, new THREE.BufferAttribute(out, a.itemSize));
    }
    return { ...q, geometry };
  });
  return { ...p, body };
}

/** The kei truck's windows are only painted on: cut them out of the texture and put tinted panes there. */
function cutWindows(p: Prepared): Prepared {
  if (p.id !== 'carry') return evictDummy(p);
  const src = p.body.find((q) => (q.material as THREE.MeshStandardMaterial).map);
  if (!src) return p;
  const own = src.material as THREE.MeshStandardMaterial;
  const layer = (panes: boolean) => {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 256;
    const g = c.getContext('2d')!;
    if (!panes) g.drawImage(own.map!.image as CanvasImageSource, 0, 0, 512, 256);
    g.fillStyle = 'rgba(24,36,42,0.4)';
    g.globalCompositeOperation = panes ? 'source-over' : 'destination-out';
    for (const w of CARRY_WINDOWS) {
      if (!panes) g.fillStyle = '#000';
      g.beginPath();
      w.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
      g.closePath();
      g.fill();
    }
    const t = new THREE.CanvasTexture(c);
    t.flipY = false;
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = own.map!.wrapS;
    t.wrapT = own.map!.wrapT;
    return t;
  };
  const cut = own.clone();
  cut.map = layer(false);
  cut.alphaTest = 0.5;
  const panes = new THREE.MeshStandardMaterial({ map: layer(true), metalness: 0.5, roughness: 0.08, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  const body = p.body.map((q) => (q.material === own ? { ...q, material: cut } : q));
  return { ...p, body: [...body, ...p.body.filter((q) => q.material === own).map((q) => ({ ...q, material: panes }))] };
}

/** Load the light copy of every model (once, about 3 MB). Resolves even if some fail (those keep the older bodies). */
export function ensureRealVehicles(): Promise<void> {
  if (loading) return loading;
  loading = Promise.all([
    loadRealProps(),
    ...(Object.keys(REAL_DEFS) as RealId[]).map(async (id) => {
      try {
        low.set(id, cutWindows(prepare(id, (await loader.loadAsync(url(id, 'low'))).scene)));
      } catch (e) {
        console.warn(`vehicle model ${id} not loaded`, e);
      }
      loadedCount++;
      notify();
    }),
  ]).then(() => {
    done = true;
    notify();
  });
  return loading;
}

const fullLoading = new Map<RealId, Promise<void>>();
/** Load the detailed copy of one model (the vehicle the player looks at or drives). */
export function ensureDetailed(id: RealId): Promise<void> {
  let p = fullLoading.get(id);
  if (!p) {
    p = loader
      .loadAsync(url(id, 'model'))
      .then((g) => {
        full.set(id, cutWindows(prepare(id, g.scene)));
      })
      .catch((e) => {
        console.warn(`detailed model ${id} not loaded; using the light copy`, e);
      })
      .then(notify);
    fullLoading.set(id, p);
  }
  return p;
}

/** React: true once every light copy, and the detailed copy of `detail` (if given), has loaded or failed. */
export function useRealVehicles(detail?: RealId): boolean {
  return useRealVehicleProgress(detail) >= 1;
}

const settled = new Set<RealId>();
/** React: loading progress 0–1 (starts loading on first use). */
export function useRealVehicleProgress(detail?: RealId): number {
  const now = () => {
    const n = Object.keys(REAL_DEFS).length;
    return done && (!detail || settled.has(detail)) ? 1 : Math.min(0.99, (loadedCount + (detail && settled.has(detail) ? 3 : 0)) / (n + (detail ? 3 : 0)));
  };
  const [p, setP] = useState(now);
  useEffect(() => {
    const l = () => setP(now());
    listeners.add(l);
    void ensureRealVehicles();
    if (detail)
      void ensureDetailed(detail).then(() => {
        settled.add(detail);
        l();
      });
    l();
    return () => {
      listeners.delete(l);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [detail]);
  return p;
}

function roleOf(d: Def, name: string): Role {
  if (d.paint?.test(name)) return 'paint';
  if (d.glass?.test(name)) return 'glass';
  if (d.head?.test(name)) return 'head';
  if (d.tail?.test(name)) return 'tail';
  return 'own';
}

/** Triangle soup with plain float attributes (the files store quantised, interleaved ones). */
function expand(src: THREE.BufferGeometry): THREE.BufferGeometry {
  const out = new THREE.BufferGeometry();
  const n = src.index ? src.index.count : src.attributes.position.count;
  for (const k of ['position', 'normal', 'uv']) {
    const a = src.attributes[k];
    if (!a) continue;
    const s = a.itemSize;
    const arr = new Float32Array(n * s);
    for (let i = 0; i < n; i++) {
      const v = src.index ? src.index.getX(i) : i;
      for (let c = 0; c < s; c++) arr[i * s + c] = a.getComponent(v, c);
    }
    out.setAttribute(k, new THREE.BufferAttribute(arr, s));
  }
  return out;
}

/** Turn round the triangles whose winding disagrees with their normals. */
/** Turn every triangle over (after mirroring). */
function flip(g: THREE.BufferGeometry): void {
  for (const a of Object.values(g.attributes)) {
    const n = a.itemSize;
    const v = a.array;
    for (let i = 0; i + 3 * n <= v.length; i += 3 * n) for (let k = 0; k < n; k++) [v[i + n + k], v[i + 2 * n + k]] = [v[i + 2 * n + k], v[i + n + k]];
  }
}
function rewind(g: THREE.BufferGeometry): void {
  const [a, b, c, n] = [0, 0, 0, 0].map(() => new THREE.Vector3());
  const pos = g.attributes.position;
  const nor = g.attributes.normal;
  for (let t = 0; t < pos.count; t += 3) {
    a.fromBufferAttribute(pos, t);
    b.fromBufferAttribute(pos, t + 1).sub(a);
    c.fromBufferAttribute(pos, t + 2).sub(a);
    if (b.cross(c).dot(n.fromBufferAttribute(nor, t)) >= 0) continue;
    for (const at of Object.values(g.attributes) as THREE.BufferAttribute[]) {
      const s = at.itemSize;
      for (let k = 0; k < s; k++) {
        const v = at.array[(t + 1) * s + k];
        at.array[(t + 1) * s + k] = at.array[(t + 2) * s + k];
        at.array[(t + 2) * s + k] = v;
      }
    }
  }
}

/** Bake the scene into world-space geometries, one per (mesh, material). */
function collect(id: RealId, scene: THREE.Object3D): Part[] {
  const d = REAL_DEFS[id];
  scene.rotation.y = d.yaw;
  if (d.mirror) scene.scale.x *= -1;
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
      let g = expand(src);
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
      let onPlate = !!d.plate?.test(name);
      for (let q: THREE.Object3D | null = m; q && !onPlate; q = q.parent) onPlate = !!d.plate?.test(q.name);
      const role = onPlate ? 'plate' : roleOf(d, name);
      if (d.rewind && role === 'paint') rewind(g);
      if (d.mirror) flip(g);
      out.push({ role, material: mat, geometry: g, interior: !!d.interior?.test(name) });
    }
  });
  if (d.mirrorCabin) {
    const all = new THREE.Box3();
    for (const p of out) {
      p.geometry.computeBoundingBox();
      if (!p.interior) all.union(p.geometry.boundingBox!);
    }
    const about = new THREE.Matrix4().makeScale(-1, 1, 1).setPosition(all.min.x + all.max.x, 0, 0);
    for (const p of out) {
      if (!p.interior) continue;
      p.geometry.applyMatrix4(about);
      flip(p.geometry);
      p.geometry.boundingBox = null;
    }
  }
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

/** Split car parts into body and the four wheels, each about its own true centre. */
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
  const v = new THREE.Vector3();
  // Cars here have a wheelbase of about 2.55 m, which gives the model's scale.
  const found = findWheels(
    parts.map((p) => ({ positions: p.geometry.attributes.position.array, group: `${p.material.uuid}|${p.interior}` })),
    { xc, y0, zFront: m.zFront, zRear: m.zRear, unit: (m.zFront - m.zRear) / 2.55 },
  );
  for (const [pi, p] of parts.entries()) {
    const pos = p.geometry.attributes.position;
    const n = pos.count / 3;
    const owner = found?.owner[pi] ?? new Int8Array(n).fill(-1);
    // Models whose tyres are one piece with something else: by distance from the measured centre.
    for (let t = 0; !found && t < n; t++) {
      tmp.set(0, 0, 0);
      for (let k = 0; k < 3; k++) tmp.add(v.fromBufferAttribute(pos, t * 3 + k));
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
    if (found) {
      const hub = new THREE.Vector3(...found.wheels[w].hub);
      for (const q of list) q.geometry.translate(-hub.x, -hub.y, -hub.z);
      return { hub, parts: list };
    }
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
  const all = collect(id, scene);
  const parts = all.filter((p) => p.role !== 'plate');
  const box = new THREE.Box3();
  for (const p of parts) {
    p.geometry.computeBoundingBox();
    if (!p.interior) box.union(p.geometry.boundingBox!);
  }
  const m = measure(parts, box);
  if (d.wheelR) m.radius = d.wheelR * (m.zFront - m.zRear);
  const plates: Prepared['plates'] = [];
  const mid = (box.min.z + box.max.z) / 2;
  for (const front of [true, false]) {
    const b = new THREE.Box3();
    const v = new THREE.Vector3();
    for (const p of all) {
      if (p.role !== 'plate') continue;
      const pos = p.geometry.attributes.position;
      for (let i = 0; i < pos.count; i++) if (v.fromBufferAttribute(pos, i).z > mid === front) b.expandByPoint(v);
    }
    if (!b.isEmpty()) plates.push({ at: new THREE.Vector3((b.min.x + b.max.x) / 2, (b.min.y + b.max.y) / 2, front ? b.max.z : b.min.z), front });
  }
  if (d.kind === 'bike') return { id, plates, kind: 'bike', body: mergeByMaterial(parts), wheels: [], ...m, box };
  const { body, wheels } = splitWheels(parts, box, m);
  return { id, plates, kind: 'car', body: mergeByMaterial(body), wheels: wheels.map((w) => ({ hub: w.hub, parts: mergeByMaterial(w.parts) })), ...m, box };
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
  /** Number plate positions (vehicle frame). */
  plates: { at: THREE.Vector3; front: boolean }[];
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
  return { group, wheels, box, scale: s, plates: p.plates.map((q) => ({ front: q.front, at: new THREE.Vector3(ox + s * q.at.x, oy + s * q.at.y, oz + s * q.at.z) })) };
}

/** Debug: materials with their triangle counts and colours (dev console). */
export function describeReal(id: RealId): string[] {
  const p = realVehicle(id);
  if (!p) return [];
  const all = [...p.body, ...p.wheels.flatMap((w) => w.parts)];
  return all.map((q) => {
    const m = q.material as THREE.MeshStandardMaterial;
    return `${m.name} ${q.role}${q.interior ? ' (int)' : ''} tris=${q.geometry.attributes.position.count / 3} #${m.color?.getHexString()}${m.map ? ' tex' : ''}`;
  });
}

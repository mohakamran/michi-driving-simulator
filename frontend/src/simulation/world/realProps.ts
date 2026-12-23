import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { assetUrl } from '../../utils/assetUrl';
import type { Building } from './layout';
import { sway } from './trees';

/**
 * Downloaded street models: homes, blossoming cherry trees, drinks machines, the post box and the public
 * telephone (credits in vehicles/credits.ts). `scripts/optimize-models.mjs` makes the files in public/props.
 * Each is turned so that its front faces +Z, stands on y = 0 and is centred on its plot. Where a file cannot
 * be loaded, the older shapes drawn in code are used instead.
 */
export type PropId = 'house-tile' | 'house-frame' | 'house-old' | 'house-new' | 'flats' | 'farmhouse' | 'sakura' | 'weeping' | 'drinks-a' | 'drinks-b' | 'drinks-c' | 'post-box' | 'payphone';

interface Def {
  /** Height in metres. */
  height: number;
  /** Turn (rad) that brings the front to +Z. */
  yaw: number;
  tree?: boolean;
}

const DEFS: Record<PropId, Def> = {
  'house-tile': { height: 7.4, yaw: -Math.PI / 2 },
  'house-frame': { height: 6.4, yaw: -Math.PI / 2 },
  'house-old': { height: 6.6, yaw: 0 },
  'house-new': { height: 6.6, yaw: Math.PI },
  flats: { height: 6.6, yaw: Math.PI },
  farmhouse: { height: 9, yaw: -Math.PI / 2 },
  sakura: { height: 6.2, yaw: 0, tree: true },
  weeping: { height: 6, yaw: 0, tree: true },
  'drinks-a': { height: 1.83, yaw: 0 },
  'drinks-b': { height: 1.95, yaw: 0 },
  'drinks-c': { height: 1.83, yaw: 0 },
  'post-box': { height: 1.35, yaw: 0 },
  payphone: { height: 0.42, yaw: Math.PI },
};

export interface RealProp {
  parts: { geometry: THREE.BufferGeometry; material: THREE.MeshStandardMaterial; depth?: THREE.Material; lit?: 'window' | 'display' }[];
  size: THREE.Vector3;
}

const props = new Map<PropId, RealProp>();
let loading: Promise<void> | null = null;

export const realProp = (id: PropId): RealProp | undefined => props.get(id);

/** Loads every street model once (about 3 MB). Never fails: a missing file is reported and skipped. */
export function loadRealProps(): Promise<void> {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  loading ??= Promise.all(
    (Object.keys(DEFS) as PropId[]).map(async (id) => {
      try {
        props.set(id, prepare(id, (await loader.loadAsync(assetUrl(`props/${id}.glb`))).scene));
      } catch (e) {
        console.warn(`street model ${id} not loaded`, e);
      }
    }),
  ).then(() => undefined);
  return loading;
}

function prepare(id: PropId, scene: THREE.Object3D): RealProp {
  const def = DEFS[id];
  scene.updateMatrixWorld(true);
  const byMaterial = new Map<THREE.MeshStandardMaterial, THREE.BufferGeometry[]>();
  scene.traverse((o) => {
    const mesh = o as THREE.Mesh;
    if (!mesh.isMesh) return;
    const src = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry;
    const g = new THREE.BufferGeometry();
    const n = src.attributes.position.count;
    for (const [name, size] of [['position', 3], ['normal', 3], ['uv', 2]] as const) {
      const a = src.attributes[name] as THREE.BufferAttribute | undefined;
      const arr = new Float32Array(n * size);
      if (a) for (let i = 0; i < n; i++) for (let c = 0; c < size; c++) arr[i * size + c] = a.getComponent(i, c);
      g.setAttribute(name, new THREE.BufferAttribute(arr, size));
    }
    g.applyMatrix4(mesh.matrixWorld);
    const m = mesh.material as THREE.MeshStandardMaterial;
    (byMaterial.get(m) ?? byMaterial.set(m, []).get(m)!).push(g);
  });
  const geoms = [...byMaterial].map(([m, list]) => ({ m, g: mergeGeometries(list)! }));
  const turn = new THREE.Matrix4().makeRotationY(def.yaw);
  const box = new THREE.Box3();
  for (const { g } of geoms) {
    g.applyMatrix4(turn);
    g.computeBoundingBox();
    box.union(g.boundingBox!);
  }
  const s = def.height / (box.max.y - box.min.y);
  // A tree stands on its trunk; everything else is centred on its outline.
  const c = box.getCenter(new THREE.Vector3());
  if (def.tree) {
    const wood = geoms.find((x) => !leafy(x.m))!.g.attributes.position;
    const foot = new THREE.Box3();
    const v = new THREE.Vector3();
    for (let i = 0; i < wood.count; i++) if (v.fromBufferAttribute(wood, i).y < box.min.y + 0.25 / s) foot.expandByPoint(v);
    if (!foot.isEmpty()) foot.getCenter(c);
  }
  const place = new THREE.Matrix4().makeScale(s, s, s).multiply(new THREE.Matrix4().makeTranslation(-c.x, -box.min.y, -c.z));
  const parts = geoms.map(({ m, g }) => {
    g.applyMatrix4(place);
    const map = m.map;
    if (map) map.anisotropy = 8;
    if (leafy(m) && def.tree) return blossom(g, map!);
    const mat = new THREE.MeshStandardMaterial({ map, color: m.color, roughness: 0.85, side: m.side, emissive: m.emissive, emissiveMap: m.emissiveMap });
    if (id.startsWith('drinks')) {
      mat.roughness = 0.45;
      mat.emissive.set('#ffffff');
      mat.emissiveMap = map;
      mat.emissiveIntensity = 0.1;
      return { geometry: g, material: mat, lit: 'display' as const };
    }
    if (/Cristal|glass/i.test(m.name)) {
      mat.color.set('#39464f');
      mat.map = null;
      mat.roughness = 0.12;
      mat.metalness = 0.4;
      mat.emissive.set('#ffd9a0');
      mat.emissiveIntensity = 0;
      return { geometry: g, material: mat, lit: 'window' as const };
    }
    if (m.transparent || m.alphaTest > 0) mat.alphaTest = 0.5;
    return { geometry: g, material: mat };
  });
  return { parts, size: box.getSize(new THREE.Vector3()).multiplyScalar(s) };
}

const leafy = (m: THREE.Material) => /^DL2X2/.test(m.name);

/** Blossom: shaded as one airy volume, with sunlight coming through the petals. */
function blossom(g: THREE.BufferGeometry, map: THREE.Texture): RealProp['parts'][number] {
  g.computeBoundingBox();
  const c = g.boundingBox!.getCenter(new THREE.Vector3());
  c.y -= 1;
  const pos = g.attributes.position;
  const nor = g.attributes.normal;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).sub(c).normalize();
    nor.setXYZ(i, v.x, v.y, v.z);
  }
  const material = new THREE.MeshStandardMaterial({ map, color: new THREE.Color(1.75, 1.45, 1.55), alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.9, emissive: '#6b4a54', emissiveMap: map, emissiveIntensity: 0.6 });
  const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map, alphaTest: 0.4 });
  sway(material, false);
  sway(depth, true);
  return { geometry: g, material, depth };
}

/** Wall tints that keep a street of the same few houses from looking copied. */
const TINTS = ['#ffffff', '#f6ead6', '#e6e8ea', '#efe1cc', '#dfe6e4', '#f3e6e0'];
const hash = (n: number) => {
  const x = Math.sin(n * 91.7) * 43758.5453;
  return x - Math.floor(x);
};

/** Which model stands on a plot; undefined where none fits (it is then drawn in code). */
export function homeFor(b: Building, country: boolean): PropId | undefined {
  const pick = hash(b.id + 11);
  if (b.type === 'house') {
    if (country) return b.floors >= 2 && pick < 0.16 ? 'farmhouse' : pick < 0.72 ? 'house-old' : 'house-tile';
    if (b.floors < 2) return 'house-old';
    return pick < 0.36 ? 'house-tile' : pick < 0.62 ? 'house-new' : pick < 0.84 ? 'house-frame' : 'house-old';
  }
  return b.type === 'apartment' && b.floors === 2 ? 'flats' : undefined;
}

/** The homes of a map as instanced models, and the ids of the buildings they stand for. */
export function buildHomes(buildings: Building[], country: boolean, ground: number, shadows: boolean): { group: THREE.Group; placed: Set<number>; windows: THREE.MeshStandardMaterial[] } {
  const lots = new Map<PropId, { m: THREE.Matrix4; tint: THREE.Color }[]>();
  const placed = new Set<number>();
  for (const b of buildings) {
    const id = homeFor(b, country);
    const model = id && props.get(id);
    if (!id || !model) continue;
    const alongX = b.facing.endsWith('z');
    const [w, d] = alongX ? [b.maxX - b.minX, b.maxZ - b.minZ] : [b.maxZ - b.minZ, b.maxX - b.minX];
    // As large as the plot allows, near its real height, and stretched a little to fill the frontage.
    const sx = w / model.size.x;
    const sz = d / model.size.z;
    const s = Math.min(1.25, Math.min(sx, sz) * 1.06);
    if (s < 0.6) continue;
    const yaw = b.facing === '+z' ? 0 : b.facing === '-z' ? Math.PI : b.facing === '+x' ? Math.PI / 2 : -Math.PI / 2;
    const m = new THREE.Matrix4().compose(
      new THREE.Vector3((b.minX + b.maxX) / 2, ground, (b.minZ + b.maxZ) / 2),
      new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw),
      new THREE.Vector3(Math.min(sx, s * 1.12), s, Math.min(sz, s * 1.12)),
    );
    (lots.get(id) ?? lots.set(id, []).get(id)!).push({ m, tint: new THREE.Color(TINTS[Math.floor(hash(b.id + 3) * TINTS.length)]) });
    placed.add(b.id);
  }
  const group = new THREE.Group();
  const windows: THREE.MeshStandardMaterial[] = [];
  for (const [id, list] of lots)
    for (const part of props.get(id)!.parts) {
      const im = new THREE.InstancedMesh(part.geometry, part.material, list.length);
      list.forEach((q, i) => {
        im.setMatrixAt(i, q.m);
        if (part.lit !== 'window') im.setColorAt(i, q.tint);
      });
      im.castShadow = im.receiveShadow = shadows;
      im.computeBoundingSphere();
      group.add(im);
      if (part.lit === 'window') windows.push(part.material);
    }
  return { group, placed, windows };
}

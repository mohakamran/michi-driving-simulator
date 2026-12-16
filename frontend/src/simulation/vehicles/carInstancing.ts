import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { buildCarModel, type CarModel, type CarSpec } from './carModel';
import { buildBikeModel, type BikeKind } from './bikeModel';
import { realVehiclesReady, type RealId } from './realVehicles';

export type PartRole = 'paint' | 'head' | 'tail' | 'blinkL' | 'blinkR' | 'static';

export interface CarPart {
  role: PartRole;
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
}

const cache = new Map<string, CarPart[]>();

/**
 * Bake a procedural car into one merged geometry per material, so a whole
 * fleet renders as a handful of instanced draw calls. Paint and light parts
 * use white materials tinted per instance (light parts are unlit so their
 * colour reads as emitted light).
 */
export function carParts(spec: CarSpec): CarPart[] {
  const key = `${spec.style}:${spec.length}:${spec.width}:${spec.bodyCentre}:${realVehiclesReady()}`;
  return cache.get(key) ?? bake(key, buildCarModel(spec, '#ffffff', { lights: true, lod: 'low' }));
}

/** Instanced parts of an AI two-wheeler with its rider. */
export function bikeParts(kind: BikeKind, real?: RealId): CarPart[] {
  const key = `bike:${kind}:${real ?? ''}:${realVehiclesReady()}`;
  return cache.get(key) ?? bake(key, buildBikeModel(kind, '#ffffff', { lights: true, real }));
}

/** A parked two-wheeler (no rider), lights off: for bicycle racks and motorbike parking. */
export function parkedBikeParts(kind: BikeKind, real?: RealId): CarPart[] {
  const key = `parked:${kind}:${real ?? ''}:${realVehiclesReady()}`;
  return cache.get(key) ?? bake(key, buildBikeModel(kind, '#ffffff', { lights: false, real, rider: false }));
}

function bake(key: string, car: CarModel): CarPart[] {
  car.root.updateMatrixWorld(true);
  const byMat = new Map<THREE.Material, THREE.BufferGeometry[]>();
  car.root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || Array.isArray(m.material)) return;
    for (let q: THREE.Object3D | null = m; q; q = q.parent) if (!q.visible) return; // hidden (e.g. procedural body behind a mesh shell)
    const g = m.geometry.clone().applyMatrix4(m.matrixWorld);
    const ni = g.index ? g.toNonIndexed() : g;
    // Texture coordinates only where the material has a texture (downloaded models); the rest share a layout.
    const textured = !!(m.material as THREE.MeshStandardMaterial).map;
    for (const name of Object.keys(ni.attributes)) if (name !== 'position' && name !== 'normal' && !(textured && name === 'uv')) ni.deleteAttribute(name);
    if (textured && !ni.attributes.uv) ni.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(ni.attributes.position.count * 2), 2));
    (byMat.get(m.material) ?? byMat.set(m.material, []).get(m.material)!).push(ni);
  });
  const lightRoles: Record<string, PartRole> = { head: 'head', tail: 'tail', blinkL: 'blinkL', blinkR: 'blinkR' };
  const parts: CarPart[] = [];
  for (const [material, geoms] of byMat) {
    const merged = mergeGeometries(geoms);
    if (!merged) continue;
    const name = material.name;
    if (lightRoles[name]) {
      parts.push({ role: lightRoles[name], geometry: merged, material: new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false }) });
    } else if (name === 'glass') {
      parts.push({ role: 'static', geometry: merged, material: new THREE.MeshStandardMaterial({ color: '#141c22', metalness: 0.4, roughness: 0.1 }) });
    } else if (name === 'paint') {
      parts.push({ role: 'paint', geometry: merged, material });
    } else if (name === 'plate') {
      parts.push({ role: 'static', geometry: merged, material: new THREE.MeshStandardMaterial({ color: '#efefe6' }) });
    } else if (name === 'reverse') {
      parts.push({ role: 'static', geometry: merged, material: new THREE.MeshStandardMaterial({ color: '#cfcfcf' }) });
    } else {
      parts.push({ role: 'static', geometry: merged, material });
    }
  }
  cache.set(key, parts);
  return parts;
}

export const LIGHT_COLORS = {
  headDay: new THREE.Color('#d9dde0'),
  headNight: new THREE.Color('#fff6d6').multiplyScalar(3),
  tailOff: new THREE.Color('#5a0a0c'),
  tailNight: new THREE.Color('#ff2a1a').multiplyScalar(1.2),
  tailBrake: new THREE.Color('#ff2a1a').multiplyScalar(3),
  blinkOff: new THREE.Color('#7a5520'),
  blinkOn: new THREE.Color('#ffa21a').multiplyScalar(3),
};

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { driverEyeOf, lightCabin, windowBounds } from './lightCabin';
import { buildCarModel, type CarModel, type CarSpec } from './carModel';
import { buildBikeModel, type BikeKind } from './bikeModel';
import { buildHeavy, type HeavyStyle } from './heavyVehicles';
import { buildPatrolCar } from '../world/patrolCar';
import type { RealId } from './realVehicles';

export type PartRole = 'paint' | 'head' | 'tail' | 'blinkL' | 'blinkR' | 'bar' | 'static';

export interface CarPart {
  role: PartRole;
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
}

/** Lightly tinted, so the people inside can be seen. */
const tintedGlass = new THREE.MeshStandardMaterial({ name: 'glass', color: '#18242a', metalness: 0.5, roughness: 0.08, transparent: true, opacity: 0.4, depthWrite: false, side: THREE.DoubleSide });

const cache = new Map<string, CarPart[]>();

const carKey = (spec: CarSpec, real?: RealId) => `${spec.style}:${real ?? ''}:${spec.length}:${spec.width}:${spec.bodyCentre}`;
const eyes = new Map<string, THREE.Vector3>();
/** Where the driver's eyes are in this car (its own frame). */
export function carEye(spec: CarSpec, real?: RealId): THREE.Vector3 {
  carParts(spec, real);
  return eyes.get(carKey(spec, real))!;
}

/**
 * Bake a procedural car into one merged geometry per material, so a whole
 * fleet renders as a handful of instanced draw calls. Paint and light parts
 * use white materials tinted per instance (light parts are unlit so their
 * colour reads as emitted light).
 */
export function carParts(spec: CarSpec, real?: RealId): CarPart[] {
  const key = carKey(spec, real);
  const had = cache.get(key);
  if (had) return had;
  const car = buildCarModel(spec, '#ffffff', { lights: true, lod: 'low', real });
  // Behind the tinted windows: a simple cabin (the drivers are drawn by TrafficRenderer).
  const windows = windowBounds(car);
  const eye = driverEyeOf(spec.style, spec.frontAxle, spec.rearAxle, windows);
  car.root.add(lightCabin(eye, windows, car.exterior?.halfWidth ?? spec.width / 2, spec.style));
  eyes.set(key, eye);
  return bake(key, car);
}

/** A patrol car among the other traffic, its lamps off. */
export function patrolParts(): CarPart[] {
  return cache.get('patrol') ?? bake('patrol', buildPatrolCar(4.69, 1.8));
}

/** Instanced parts of a bus, minibus or truck. */
export function heavyParts(style: HeavyStyle): CarPart[] {
  const key = `heavy:${style}`;
  return cache.get(key) ?? bake(key, { root: buildHeavy(style) });
}

/** Instanced parts of an AI two-wheeler with its rider. */
export function bikeParts(kind: BikeKind, real?: RealId): CarPart[] {
  const key = `bike:${kind}:${real ?? ''}`;
  return cache.get(key) ?? bake(key, buildBikeModel(kind, '#ffffff', { lights: true, real, light: true }));
}

/** A parked two-wheeler (no rider), lights off: for bicycle racks and motorbike parking. */
export function parkedBikeParts(kind: BikeKind, real?: RealId): CarPart[] {
  const key = `parked:${kind}:${real ?? ''}`;
  return cache.get(key) ?? bake(key, buildBikeModel(kind, '#ffffff', { lights: false, real, rider: false, light: true }));
}

function bake(key: string, car: Pick<CarModel, 'root'>): CarPart[] {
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
  const lightRoles: Record<string, PartRole> = { head: 'head', tail: 'tail', blinkL: 'blinkL', blinkR: 'blinkR', bar: 'bar' };
  const parts: CarPart[] = [];
  for (const [material, geoms] of byMat) {
    const merged = mergeGeometries(geoms);
    if (!merged) continue;
    const name = material.name;
    if (lightRoles[name]) {
      parts.push({ role: lightRoles[name], geometry: merged, material: new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false }) });
    } else if (name === 'glass') {
      parts.push({ role: 'static', geometry: merged, material: tintedGlass });
    } else if (name === 'paint') {
      parts.push({ role: 'paint', geometry: merged, material });
    } else if (name === 'plate') {
      parts.push({ role: 'static', geometry: merged, material: (material as THREE.MeshStandardMaterial).map ? material : new THREE.MeshStandardMaterial({ color: '#efefe6' }) });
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

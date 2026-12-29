import * as THREE from 'three';
import type { RoadNetwork } from '../maps/RoadNetwork';
import { CURB_HEIGHT } from '../maps/RoadNetwork';
import type { Rect } from './layout';
import { TREE_WIND } from './trees';

/**
 * Real blades of grass around the viewer. One patch of tufts follows the camera: each tuft keeps its place
 * on the map (the pattern repeats every patch), sways in the wind and shrinks away towards the edge of the
 * patch, where the lawn's texture takes over. A small picture of the map says where grass may grow.
 */
const PATCH = 44;

export interface GrassField {
  mesh: THREE.Mesh;
  /** Centre the patch on the viewer (every frame). */
  follow(x: number, z: number): void;
  dispose(): void;
}

/** `odd`: the places where a lawn may be cut by something that is not a rectangle; only there every spot is looked at. */
function lawnMask(net: RoadNetwork, lawns: Rect[], bare: Rect[], odd: Rect[], paved: (x: number, z: number) => boolean): { tex: THREE.DataTexture; b: Rect; near(x: number, z: number): boolean } {
  const { min, max } = net.map.bounds;
  const b: Rect = { minX: min.x, minZ: min.z, maxX: max.x, maxZ: max.z };
  const [w, h] = [b.maxX - b.minX, b.maxZ - b.minZ];
  const res = Math.max(0.3, Math.max(w, h) / 1400);
  const nx = Math.ceil(w / res);
  const nz = Math.ceil(h / res);
  const data = new Uint8Array(nx * nz);
  const fill = (r: Rect, v: number) => {
    const x0 = Math.max(0, Math.ceil((r.minX - b.minX) / res));
    const x1 = Math.min(nx, Math.floor((r.maxX - b.minX) / res));
    for (let z = Math.max(0, Math.ceil((r.minZ - b.minZ) / res)); z < Math.min(nz, Math.floor((r.maxZ - b.minZ) / res)); z++) if (x1 > x0) data.fill(v, z * nx + x0, z * nx + x1);
  };
  for (const r of lawns) fill(r, 255);
  for (const r of bare) fill(r, 0);
  for (const r of odd) {
    const x1 = Math.min(nx, Math.ceil((r.maxX - b.minX) / res));
    const z1 = Math.min(nz, Math.ceil((r.maxZ - b.minZ) / res));
    for (let z = Math.max(0, Math.floor((r.minZ - b.minZ) / res)); z < z1; z++)
      for (let x = Math.max(0, Math.floor((r.minX - b.minX) / res)); x < x1; x++) if (data[z * nx + x] && paved(b.minX + (x + 0.5) * res, b.minZ + (z + 0.5) * res)) data[z * nx + x] = 0;
  }
  const tex = new THREE.DataTexture(data, nx, nz, THREE.RedFormat);
  tex.unpackAlignment = 1;
  tex.needsUpdate = true;
  /** Is any lawn within reach of the patch around (x, z)? */
  const near = (x: number, z: number) => {
    for (let dz = -PATCH / 2; dz <= PATCH / 2; dz += 1.4)
      for (let dx = -PATCH / 2; dx <= PATCH / 2; dx += 1.4) {
        const ix = Math.floor((x + dx - b.minX) / res);
        const iz = Math.floor((z + dz - b.minZ) / res);
        if (ix >= 0 && iz >= 0 && ix < nx && iz < nz && data[iz * nx + ix]) return true;
      }
    return false;
  };
  return { near, tex, b: { minX: b.minX, minZ: b.minZ, maxX: b.minX + nx * res, maxZ: b.minZ + nz * res } };
}

export function buildGrass(net: RoadNetwork, lawns: Rect[], bare: Rect[], odd: Rect[], paved: (x: number, z: number) => boolean, tufts: number, tint: string): GrassField {
  const { tex, b, near } = lawnMask(net, lawns, bare, odd, paved);
  // A tuft: six narrow blades leaning outwards.
  const pos: number[] = [];
  const bend: number[] = [];
  for (let i = 0; i < 6; i++) {
    const a = i * 2.4;
    const r = 0.03 + 0.1 * ((i * 0.37) % 1);
    const [cx, cz] = [Math.cos(a) * r, Math.sin(a) * r];
    const [sx, sz] = [-Math.sin(a) * 0.0075, Math.cos(a) * 0.0075];
    const h = 0.07 + 0.07 * ((i * 0.61) % 1);
    const out = 0.35 + 0.5 * ((i * 0.83) % 1);
    const at = (t: number, side: number) => {
      const lean = out * h * t * t;
      pos.push(cx + Math.cos(a) * lean + sx * side * (1 - t), h * t, cz + Math.sin(a) * lean + sz * side * (1 - t));
      bend.push(t);
    };
    at(0, -1); at(0, 1); at(0.55, -1);
    at(0.55, -1); at(0, 1); at(0.55, 1);
    at(0.55, -1); at(0.55, 1); at(1, 0);
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('bend', new THREE.Float32BufferAttribute(bend, 1));
  g.instanceCount = tufts;
  const seat = new Float32Array(tufts * 4);
  // Evenly spread without rows (a low-discrepancy sequence).
  for (let i = 0; i < tufts; i++) {
    seat[i * 4] = (0.5 + i * 0.7548776662466927) % 1;
    seat[i * 4 + 1] = (0.5 + i * 0.5698402909980532) % 1;
    seat[i * 4 + 2] = (i * 0.6180339887) % 1;
    seat[i * 4 + 3] = (i * 0.3247179572) % 1;
  }
  g.setAttribute('seat', new THREE.InstancedBufferAttribute(seat, 4));
  const uniforms = { uEye: { value: new THREE.Vector2() }, uMask: { value: tex }, uArea: { value: new THREE.Vector4(b.minX, b.minZ, b.maxX - b.minX, b.maxZ - b.minZ) }, uWind: TREE_WIND };
  const m = new THREE.MeshStandardMaterial({ color: tint, roughness: 0.9, side: THREE.DoubleSide });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
attribute float bend; attribute vec4 seat;
uniform vec2 uEye; uniform sampler2D uMask; uniform vec4 uArea; uniform float uWind;
varying vec2 vBlade;`)
      .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);')
      .replace('#include <begin_vertex>', `
  vec2 cell = seat.xy * ${PATCH.toFixed(1)};
  vec2 at = cell + floor((uEye - cell) / ${PATCH.toFixed(1)} + 0.5) * ${PATCH.toFixed(1)};
  vec2 muv = (at - uArea.xy) / uArea.zw;
  float grow = step(0.5, texture2D(uMask, muv).r) * step(0.0, muv.x) * step(0.0, muv.y) * step(muv.x, 1.0) * step(muv.y, 1.0);
  float d = distance(at, uEye);
  grow *= 1.0 - smoothstep(${(PATCH * 0.3).toFixed(1)}, ${(PATCH * 0.49).toFixed(1)}, d);
  float turn = seat.z * 6.2832;
  // Further out, fewer but broader blades read the same.
  float broad = 1.0 + d * 0.07;
  vec3 transformed = vec3(position.x * broad, position.y * (0.65 + 0.75 * seat.w), position.z * broad) * grow;
  transformed.xz = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * transformed.xz;
  float gust = sin(uWind * 1.6 + at.x * 0.5 + at.y * 0.35) * 0.022 + sin(uWind * 4.3 + at.x * 2.1) * 0.008;
  transformed.xz += vec2(gust, gust * 0.6) * bend * bend * grow;
  transformed += vec3(at.x, ${(CURB_HEIGHT + 0.004).toFixed(4)}, at.y);
  vBlade = vec2(bend, seat.w);`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vBlade;')
      .replace('#include <color_fragment>', '#include <color_fragment>\n  diffuseColor.rgb *= mix(0.42, 1.25, vBlade.x) * mix(vec3(0.88, 0.95, 0.8), vec3(1.16, 1.05, 0.85), vBlade.y);')
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n  normal *= faceDirection;');
  };
  const checked = new THREE.Vector2(Infinity, Infinity);
  const mesh = new THREE.Mesh(g, m);
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  mesh.userData.dynamic = true;
  mesh.name = 'grass';
  return {
    mesh,
    follow(x, z) {
      uniforms.uEye.value.set(x, z);
      if (Math.hypot(x - checked.x, z - checked.y) < 2) return;
      checked.set(x, z);
      g.instanceCount = near(x, z) ? tufts : 0;
    },
    dispose: () => {
      g.dispose();
      m.dispose();
      tex.dispose();
    },
  };
}

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Makes the finished, static world cheap to draw. Thousands of little meshes (signs, poles, window
 * frames…) become one mesh per material and map square, and props repeated over the whole map are split
 * into the same squares, so everything out of view is skipped as a whole.
 *
 * Leave a mesh alone by putting it (or a parent) in `keep`: anything that moves or is switched on and off.
 */
const CELL = 130;
/** Meshes above this many triangles are cut up by map square, even when they are the only one of their kind. */
const BIG = 3000;

const cellOf = (x: number, z: number) => `${Math.floor(x / CELL)},${Math.floor(z / CELL)}`;

/** Two materials that look the same (built separately for each sign or shop) share one key. */
function materialKey(m: THREE.Material, changing: Set<THREE.Material>): string {
  const s = m as THREE.MeshStandardMaterial;
  if (m.type !== 'MeshStandardMaterial' || changing.has(m) || m.userData.unique || s.normalMap || s.bumpMap || s.alphaMap || s.roughnessMap || s.aoMap) return m.uuid;
  return [s.color.getHex(), s.map?.uuid, s.roughness, s.metalness, s.emissive.getHex(), s.emissiveMap?.uuid, s.emissiveIntensity, s.transparent, s.opacity, s.alphaTest, s.side, s.depthWrite, s.polygonOffset && s.polygonOffsetFactor, s.vertexColors, s.envMapIntensity].join('|');
}

/** World-space copy with exactly the attributes in `names`, so that different shapes can be merged. */
function baked(g: THREE.BufferGeometry, m: THREE.Matrix4, names: string[]): THREE.BufferGeometry {
  const src = g.index ? g.toNonIndexed() : g;
  const out = new THREE.BufferGeometry();
  const n = src.attributes.position.count;
  for (const k of names) {
    const a = src.attributes[k] as THREE.BufferAttribute | undefined;
    const size = k === 'uv' ? 2 : 3;
    const arr = new Float32Array(n * size);
    if (a) for (let i = 0; i < n; i++) for (let c = 0; c < size; c++) arr[i * size + c] = a.getComponent(i, c);
    else if (k === 'color') arr.fill(1);
    out.setAttribute(k, new THREE.BufferAttribute(arr, size));
  }
  out.applyMatrix4(m);
  // A mirrored object would otherwise show its inside.
  if (m.determinant() < 0)
    for (const k of names) {
      const a = out.attributes[k] as THREE.BufferAttribute;
      for (let t = 0; t < n; t += 3)
        for (let c = 0; c < a.itemSize; c++) {
          const v = a.getComponent(t + 1, c);
          a.setComponent(t + 1, c, a.getComponent(t + 2, c));
          a.setComponent(t + 2, c, v);
        }
    }
  return out;
}

/** Cut a triangle soup into map squares. */
function split(g: THREE.BufferGeometry): THREE.BufferGeometry[] {
  const pos = g.attributes.position;
  const cells = new Map<string, number[]>();
  for (let t = 0; t < pos.count; t += 3) {
    const k = cellOf((pos.getX(t) + pos.getX(t + 1) + pos.getX(t + 2)) / 3, (pos.getZ(t) + pos.getZ(t + 1) + pos.getZ(t + 2)) / 3);
    (cells.get(k) ?? cells.set(k, []).get(k)!).push(t);
  }
  return [...cells.values()].map((tris) => {
    const out = new THREE.BufferGeometry();
    for (const [name, attr] of Object.entries(g.attributes)) {
      const a = attr as THREE.BufferAttribute;
      const s = a.itemSize;
      const arr = new Float32Array(tris.length * 3 * s);
      tris.forEach((t, i) => arr.set((a.array as Float32Array).subarray(t * s, (t + 3) * s), i * 3 * s));
      out.setAttribute(name, new THREE.BufferAttribute(arr, s));
    }
    return out;
  });
}

export function batchStatic(root: THREE.Group, keep: Set<THREE.Object3D>, changing: Set<THREE.Material>): { dispose(): void } {
  root.updateMatrixWorld(true);
  const made: { dispose(): void }[] = [];
  const singles = new Map<string, THREE.Mesh[]>();
  const instanced: THREE.InstancedMesh[] = [];
  const visit = (o: THREE.Object3D) => {
    if (keep.has(o) || !o.visible || o.userData.dynamic) return;
    for (const c of o.children) visit(c);
    const m = o as THREE.Mesh;
    if (!m.isMesh || m.children.length || m.renderOrder !== 0) return;
    if ((m as THREE.InstancedMesh).isInstancedMesh) instanced.push(m as THREE.InstancedMesh);
    else if (!Array.isArray(m.material) && !m.customDepthMaterial && !m.geometry.morphAttributes.position && m.material.type !== 'MeshPhysicalMaterial' && !(m.material as THREE.ShaderMaterial).isShaderMaterial) {
      const key = `${materialKey(m.material, changing)}#${m.castShadow}#${m.receiveShadow}`;
      (singles.get(key) ?? singles.set(key, []).get(key)!).push(m);
    }
  };
  for (const c of [...root.children]) visit(c);

  for (const list of singles.values()) {
    const tris = list.reduce((a, m) => a + (m.geometry.index?.count ?? m.geometry.attributes.position.count) / 3, 0);
    if (list.length < 2 && tris < BIG) continue;
    const first = list[0];
    const mat = first.material as THREE.MeshStandardMaterial;
    const names = ['position', 'normal', ...(mat.map || mat.emissiveMap ? ['uv'] : []), ...(mat.vertexColors ? ['color'] : [])];
    const all = mergeGeometries(list.map((m) => baked(m.geometry, m.matrixWorld, names)))!;
    for (const g of split(all)) {
      g.computeBoundingSphere();
      const mesh = new THREE.Mesh(g, mat);
      mesh.castShadow = first.castShadow;
      mesh.receiveShadow = first.receiveShadow;
      root.add(mesh);
      made.push(g);
    }
    all.dispose();
    for (const m of list) m.removeFromParent();
  }

  const M = new THREE.Matrix4();
  const C = new THREE.Color();
  for (const im of instanced) {
    if (im.count < 2) continue;
    const cells = new Map<string, number[]>();
    for (let i = 0; i < im.count; i++) {
      im.getMatrixAt(i, M);
      M.premultiply(im.matrixWorld);
      const k = cellOf(M.elements[12], M.elements[14]);
      (cells.get(k) ?? cells.set(k, []).get(k)!).push(i);
    }
    const tris = (im.geometry.index?.count ?? im.geometry.attributes.position.count) / 3;
    if (cells.size < 2 || tris * im.count < 5000) continue;
    for (const ids of cells.values()) {
      const part = new THREE.InstancedMesh(im.geometry, im.material, ids.length);
      ids.forEach((i, j) => {
        im.getMatrixAt(i, M);
        part.setMatrixAt(j, M.premultiply(im.matrixWorld));
        if (im.instanceColor) {
          im.getColorAt(i, C);
          part.setColorAt(j, C);
        }
      });
      part.castShadow = im.castShadow;
      part.receiveShadow = im.receiveShadow;
      part.customDepthMaterial = im.customDepthMaterial;
      part.computeBoundingSphere();
      root.add(part);
      made.push(part);
    }
    im.removeFromParent();
    im.dispose();
  }
  // Groups that are empty now would still be walked every frame.
  const prune = (o: THREE.Object3D) => {
    for (const c of [...o.children]) prune(c);
    if (o !== root && !o.children.length && o.type === 'Group' && !keep.has(o)) o.removeFromParent();
  };
  prune(root);
  root.traverse((o) => {
    o.matrixAutoUpdate = o.userData.dynamic === true || keep.has(o);
  });
  return { dispose: () => made.forEach((x) => x.dispose()) };
}

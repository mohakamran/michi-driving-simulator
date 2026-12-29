import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { assetUrl } from '../../utils/assetUrl';

/**
 * Realistic people: Microsoft Rocketbox avatars (MIT) with captured walking, running, waiting and phone
 * motions, made for the web by scripts/build-people.mjs. One instanced draw call per person type; bone
 * matrices are worked out here and read by the vertex shader from a small texture.
 */
/** Children, teenagers, adults, older people. */
const PEOPLE = [
  'Female_Child_01', 'Female_Child_02', 'Male_Child_01', 'Male_Child_02', 'Female_Adult_12', 'Female_Adult_03', 'Male_Adult_10', 'Female_Adult_05',
  'Business_Female_03', 'Business_Male_02', 'Male_Adult_02', 'Male_Adult_08', 'Business_Female_02', 'Female_Adult_14', 'Male_Adult_03', 'Business_Male_07',
];

export interface Clip {
  dur: number;
  n: number;
  /** Distance covered by one cycle (m), 0 for standing clips. */
  stride: number;
  y: number[];
  q: number[];
}
export interface Person {
  geometry: THREE.BufferGeometry;
  map: THREE.Texture;
  height: number;
  parent: number[];
  pos: THREE.Vector3[];
  /** Inverse rest matrices, with the mesh's de-quantising transform folded in. */
  inv: THREE.Matrix4[];
  /** Closed hands (left, right): the held bar's centre, its axis from index to little finger, and the knuckle direction, in the hand bone's frame. */
  grip?: { at: THREE.Vector3; axis: THREE.Vector3; dir: THREE.Vector3 }[];
}
export interface Assets {
  clips: Record<string, Clip>;
  people: Map<string, Person>;
}

export const N_BONES = 23;

async function loadPerson(id: string): Promise<Person> {
  const g = await new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).loadAsync(assetUrl(`people/${id}.glb`));
  let mesh: THREE.Mesh | undefined;
  g.scene.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) mesh = o as THREE.Mesh;
  });
  const u = mesh!.userData as { offset: number[]; scale: number; height: number; parent: number[]; pos: number[][]; quat: number[][]; grip?: { at: number[]; axis: number[]; dir: number[] }[] };
  const dequant = new THREE.Matrix4().makeScale(u.scale, u.scale, u.scale).setPosition(u.offset[0], u.offset[1], u.offset[2]);
  const world: THREE.Matrix4[] = [];
  const one = new THREE.Vector3(1, 1, 1);
  u.pos.forEach((p, i) => {
    const m = new THREE.Matrix4().compose(new THREE.Vector3().fromArray(p), new THREE.Quaternion().fromArray(u.quat[i]).normalize(), one);
    world.push(u.parent[i] < 0 ? m : m.premultiply(world[u.parent[i]]));
  });
  const v = (a: number[]) => new THREE.Vector3().fromArray(a);
  return {
    geometry: mesh!.geometry,
    map: (mesh!.material as THREE.MeshStandardMaterial).map!,
    height: u.height,
    parent: u.parent,
    pos: u.pos.map(v),
    inv: world.map((m) => m.clone().invert().multiply(dequant)),
    grip: u.grip?.map((q) => ({ at: v(q.at), axis: v(q.axis), dir: v(q.dir) })),
  };
}

let assets: Promise<Assets> | null = null;
/** Load the people (once, about 1.5 MB). */
export function loadPeople(): Promise<Assets> {
  assets ??= (async () => {
    const motion = new THREE.FileLoader().setResponseType('json').loadAsync(assetUrl('people/motion.json')) as Promise<unknown>;
    const people = new Map<string, Person>();
    await Promise.all(PEOPLE.map(async (id) => void people.set(id, await loadPerson(id))));
    return { clips: ((await motion) as { clips: Record<string, Clip> }).clips, people };
  })();
  return assets;
}

let own: Promise<Assets> | null = null;
/** The people plus 'Driver': your own body as seen from your eyes (no head, detailed hands closed round a grip). */
export function loadOwnBody(): Promise<Assets> {
  own ??= Promise.all([loadPeople(), loadPerson('Driver')]).then(([a, d]) => ({ clips: a.clips, people: new Map(a.people).set('Driver', d) }));
  return own;
}

const SKIN_PARS = /* glsl */ `
attribute vec4 skinIndex;
attribute vec4 skinWeight;
uniform highp sampler2D uBones;
mat4 personBone(float b) {
  int x = int(b + 0.5) * 3;
  vec4 r0 = texelFetch(uBones, ivec2(x, gl_InstanceID), 0);
  vec4 r1 = texelFetch(uBones, ivec2(x + 1, gl_InstanceID), 0);
  vec4 r2 = texelFetch(uBones, ivec2(x + 2, gl_InstanceID), 0);
  return mat4(r0.x, r1.x, r2.x, 0.0, r0.y, r1.y, r2.y, 0.0, r0.z, r1.z, r2.z, 0.0, r0.w, r1.w, r2.w, 1.0);
}
mat4 personMatrix() {
  return personBone(skinIndex.x) * skinWeight.x + personBone(skinIndex.y) * skinWeight.y + personBone(skinIndex.z) * skinWeight.z + personBone(skinIndex.w) * skinWeight.w;
}
`;

export function patchPerson(mat: THREE.Material, bones: THREE.DataTexture, tint: boolean, gloves = false): void {
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uBones = { value: bones };
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\n${SKIN_PARS}`)
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal = normalize(mat3(personMatrix()) * objectNormal);')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed = (personMatrix() * vec4(transformed, 1.0)).xyz;');
    if (gloves) sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      float bare = smoothstep(0.06, 0.12, diffuseColor.r - diffuseColor.b);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.035) * (0.6 + diffuseColor.r), bare);`);
    if (tint) {
      // Clothes are tinted per person; the left half of the texture is the body, and skin tones are left alone.
      sh.fragmentShader = sh.fragmentShader.replace(
        '#include <color_fragment>',
        `#ifdef USE_INSTANCING_COLOR
          float cloth = step(vMapUv.x, 0.5) * (1.0 - smoothstep(0.03, 0.12, diffuseColor.r - diffuseColor.b) * step(0.12, diffuseColor.r) * step(0.42 * diffuseColor.r, diffuseColor.g));
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vColor.rgb, cloth);
        #elif defined( USE_COLOR )
          float cloth = step(vMapUv.x, 0.5) * (1.0 - smoothstep(0.03, 0.12, diffuseColor.r - diffuseColor.b) * step(0.12, diffuseColor.r) * step(0.42 * diffuseColor.r, diffuseColor.g));
          diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vColor.rgb, cloth);
        #endif`,
      );
    }
  };
  mat.customProgramCacheKey = () => `person${tint}${gloves}`;
}


/** Bone rotation of a clip at a cycle position (0–1), into `out`. */
export function sampleClip(c: Clip, u: number, bone: number, out: THREE.Quaternion): THREE.Quaternion {
  const f = (((u % 1) + 1) % 1) * c.n;
  const i = Math.floor(f) % c.n;
  const j = (i + 1) % c.n;
  const t = f - Math.floor(f);
  const A = (i * N_BONES + bone) * 4;
  const B = (j * N_BONES + bone) * 4;
  const q = c.q;
  const s = q[A] * q[B] + q[A + 1] * q[B + 1] + q[A + 2] * q[B + 2] + q[A + 3] * q[B + 3] < 0 ? -t : t;
  return out.set(q[A] * (1 - t) + q[B] * s, q[A + 1] * (1 - t) + q[B + 1] * s, q[A + 2] * (1 - t) + q[B + 2] * s, q[A + 3] * (1 - t) + q[B + 3] * s).normalize();
}

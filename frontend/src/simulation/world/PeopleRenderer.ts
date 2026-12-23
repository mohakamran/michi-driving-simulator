import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { DART_SPEED } from '../pedestrians/PedestrianSystem';
import type { PedGender, PedKind, Pedestrian, PedestrianSystem } from '../pedestrians/PedestrianSystem';
import { CURB_HEIGHT } from '../maps/RoadNetwork';
import { clamp, wrapAngle } from '../../utils/math';
import { inRange, type ViewRange } from './TrafficRenderer';
import { assetUrl } from '../../utils/assetUrl';
import { PedestrianRenderer } from './PedestrianRenderer';

/**
 * Realistic people: Microsoft Rocketbox avatars (MIT) with captured walking, running, waiting and phone
 * motions, made for the web by scripts/build-people.mjs. One instanced draw call per person type; bone
 * matrices are worked out here and read by the vertex shader from a small texture.
 *
 * To add a person: convert the avatar with the script, then list it in CAST under its age and gender.
 */
const CAST: Record<PedKind, Record<PedGender, string[]>> = {
  child: { female: ['Female_Child_01', 'Female_Child_01', 'Female_Child_02'], male: ['Male_Child_01', 'Male_Child_01', 'Male_Child_02'] },
  teen: { female: ['Female_Adult_12', 'Female_Adult_03'], male: ['Male_Adult_10'] },
  adult: { female: ['Female_Adult_05', 'Business_Female_03', 'Female_Adult_03'], male: ['Business_Male_02', 'Male_Adult_02', 'Male_Adult_08'] },
  elderly: { female: ['Business_Female_02', 'Female_Adult_14'], male: ['Male_Adult_03', 'Business_Male_07'] },
};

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

const HEAD = 6;
const SPINE = 2;
const SPINE2 = 4;
const NECK = 5;
const R_HAND = 18;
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
    const names = [...new Set(Object.values(CAST).flatMap((g) => [...g.female, ...g.male]))];
    await Promise.all(names.map(async (id) => void people.set(id, await loadPerson(id))));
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

const TINTS = ['#ffffff', '#e2d7c8', '#c2cede', '#d9c4c4', '#c4d2c0', '#a9adb5', '#f1e6cf', '#b8c4d8'];
const RANDOSERU = ['#b01c22', '#1c1c1e', '#6b2a4a', '#24406b'];
const UMBRELLA = ['#1f2a44', '#e9e9e9', '#7a1e2b', '#2f5d3a', '#3b3b3b', '#c8d7e6', '#e9e1f2'];

interface Actor {
  ped: Pedestrian;
  batch: number;
  slot: number;
  tint: THREE.Color;
  bag: THREE.Color;
  umbrella: THREE.Color;
  person: Person;
  scale: number;
  sex: 'f' | 'm';
  yaw: number | null;
  phase: number;
  /** Blend weights: moving (0 standing – 1 walking) and running. */
  move: number;
  run: number;
  cane: boolean;
  /** Child's raised hand while crossing (0–1). */
  hand: number;
  tilt: number;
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

export class PeopleRenderer {
  readonly root = new THREE.Group();
  rain = false;
  private actors: Actor[] = [];
  private batches: { mesh: THREE.InstancedMesh; data: Float32Array; tex: THREE.DataTexture }[] = [];
  private props: Record<'bag' | 'cap' | 'cane' | 'phone' | 'umbrella', THREE.InstancedMesh>;
  private time = 0;
  // Scratch
  private Q = Array.from({ length: N_BONES }, () => new THREE.Quaternion());
  private P = Array.from({ length: N_BONES }, () => new THREE.Vector3());
  private W = Array.from({ length: N_BONES }, () => new THREE.Matrix4());
  private qa = new THREE.Quaternion();
  private qb = new THREE.Quaternion();
  private e = new THREE.Euler();
  private m = new THREE.Matrix4();
  private rootM = new THREE.Matrix4();
  private v = new THREE.Vector3();
  private one = new THREE.Vector3(1, 1, 1);
  private hidden = new THREE.Matrix4().makeScale(0, 0, 0);

  constructor(
    peds: PedestrianSystem,
    shadows: boolean,
    private readonly a: Assets,
  ) {
    const groups = new Map<string, Pedestrian[]>();
    const seen: Record<string, number> = {};
    for (const p of peds.peds) {
      const key = `${p.kind}-${p.gender}`;
      const cast = CAST[p.kind][p.gender];
      const id = cast[(seen[key] = (seen[key] ?? -1) + 1) % cast.length];
      (groups.get(id) ?? groups.set(id, []).get(id)!).push(p);
    }
    const c = new THREE.Color();
    for (const [id, list] of groups) {
      const person = a.people.get(id)!;
      const data = new Float32Array(N_BONES * 3 * 4 * list.length);
      const tex = new THREE.DataTexture(data, N_BONES * 3, list.length, THREE.RGBAFormat, THREE.FloatType);
      tex.needsUpdate = true;
      const mat = new THREE.MeshStandardMaterial({ map: person.map, roughness: 0.85, alphaTest: 0.4, side: THREE.DoubleSide });
      patchPerson(mat, tex, true);
      const mesh = new THREE.InstancedMesh(person.geometry, mat, list.length);
      const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: person.map, alphaTest: 0.4 });
      patchPerson(depth, tex, false);
      mesh.customDepthMaterial = depth;
      mesh.castShadow = shadows;
      mesh.receiveShadow = shadows;
      mesh.frustumCulled = false;
      list.forEach((ped, slot) => {
        mesh.setMatrixAt(slot, this.m.identity());
        mesh.setColorAt(slot, c.set(TINTS[(slot * 3 + ped.look) % TINTS.length]));
        this.actors.push({
          ped,
          batch: this.batches.length,
          slot,
          tint: c.clone(),
          bag: new THREE.Color(RANDOSERU[this.actors.length % RANDOSERU.length]),
          umbrella: new THREE.Color(UMBRELLA[this.actors.length % UMBRELLA.length]),
          person,
          scale: ped.height / person.height,
          sex: ped.gender === 'female' ? 'f' : 'm',
          yaw: null,
          phase: (ped.look % 100) / 100,
          move: 0,
          run: 0,
          hand: 0,
          // About a third of older people walk with a stick, and they stoop to different degrees.
          cane: ped.kind === 'elderly' && ped.look % 3 === 0,
          tilt: ped.kind === 'elderly' ? 0.1 + ((ped.look % 7) / 7) * 0.22 : 0,
        });
      });
      this.root.add(mesh);
      this.batches.push({ mesh, data, tex });
    }
    const n = this.actors.length;
    const mk = (geo: THREE.BufferGeometry, color: string, roughness: number, cast = true) => {
      const im = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color, roughness, side: THREE.DoubleSide }), n);
      im.castShadow = shadows && cast;
      im.frustumCulled = false;
      this.root.add(im);
      return im;
    };
    const cap = mergeGeometries([
      new THREE.SphereGeometry(0.112, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.5).scale(0.95, 0.85, 1.1),
      new THREE.CylinderGeometry(0.13, 0.135, 0.012, 18).scale(0.9, 1, 1.25).translate(0, 0.004, 0.035),
    ])!;
    const cane = mergeGeometries([new THREE.CylinderGeometry(0.009, 0.008, 0.8, 8).translate(0, -0.4, 0), new THREE.CylinderGeometry(0.011, 0.011, 0.11, 8).rotateX(Math.PI / 2)])!;
    const umbrella = mergeGeometries([new THREE.ConeGeometry(0.55, 0.24, 16, 1, true).translate(0, 0.86, 0), new THREE.CylinderGeometry(0.009, 0.009, 0.95, 6).translate(0, 0.42, 0)])!;
    this.props = {
      bag: mk(new RoundedBoxGeometry(0.24, 0.27, 0.15, 3, 0.04), '#ffffff', 0.45),
      cap: mk(cap, '#f5d21c', 0.6),
      cane: mk(cane, '#4a3423', 0.6),
      phone: mk(new THREE.BoxGeometry(0.068, 0.135, 0.01), '#101214', 0.3, false),
      umbrella: mk(umbrella, '#ffffff', 0.6),
    };
    this.actors.forEach((_, i) => {
      this.props.bag.setColorAt(i, c.set(RANDOSERU[i % RANDOSERU.length]));
      this.props.umbrella.setColorAt(i, c.set(UMBRELLA[i % UMBRELLA.length]));
    });
  }

  private height(c: Clip, u: number): number {
    const f = (((u % 1) + 1) % 1) * c.n;
    const i = Math.floor(f) % c.n;
    const t = f - Math.floor(f);
    return c.y[i] * (1 - t) + c.y[(i + 1) % c.n] * t;
  }

  update(alpha: number, dt = 1 / 60, view?: ViewRange): void {
    this.time += dt;
    const used = this.batches.map(() => 0);
    let n = 0;
    for (const s of this.actors) {
      if (view && !inRange(view, s.ped.pose.x, s.ped.pose.z)) {
        s.yaw = null;
        continue;
      }
      // Slots are handed out afresh each frame, so only the people in view are drawn.
      s.slot = used[s.batch]++;
      this.batches[s.batch].mesh.setColorAt(s.slot, s.tint);
      if (s.ped.kind === 'child') this.props.bag.setColorAt(n, s.bag);
      this.props.umbrella.setColorAt(n, s.umbrella);
      this.pose(s, n++, alpha, dt);
    }
    this.batches.forEach((b, k) => {
      b.mesh.count = used[k];
      b.mesh.visible = used[k] > 0;
      b.tex.needsUpdate = used[k] > 0;
      b.mesh.instanceColor!.needsUpdate = true;
    });
    for (const [k, p] of Object.entries(this.props)) {
      p.count = n;
      p.visible = n > 0 && (k !== 'umbrella' || this.rain);
      p.instanceMatrix.needsUpdate = true;
      if (p.instanceColor) p.instanceColor.needsUpdate = true;
    }
  }

  private pose(s: Actor, i: number, alpha: number, dt: number): void {
    const p = s.ped;
    const x = p.prev.x + (p.pose.x - p.prev.x) * alpha;
    const z = p.prev.z + (p.pose.z - p.prev.z) * alpha;
    const pathYaw = p.prev.yaw + wrapAngle(p.pose.yaw - p.prev.yaw) * alpha;
    const jumped = s.yaw === null || Math.hypot(p.pose.x - p.prev.x, p.pose.z - p.prev.z) > 2;
    // Turn at a human rate: corners are walked round, not snapped.
    const maxTurn = (p.mode === 'wait' ? 2 : 3.5) * dt;
    s.yaw = jumped || p.fall > 0.01 ? pathYaw : s.yaw! + clamp(wrapAngle(pathYaw - s.yaw!), -maxTurn, maxTurn);

    const moving = !p.blocked && (p.mode === 'walk' || p.mode === 'cross' || p.mode === 'return' || p.mode === 'bridge');
    const darting = p.mode === 'dart' && !!p.dart?.go && p.dart.pause === 0;
    const speed = darting ? DART_SPEED : moving ? p.speed * (p.mode === 'cross' && p.rushing ? p.traits.hurry : 1) : 0;
    const ease = Math.min(1, dt * 6);
    s.move += ((moving ? 1 : 0) - s.move) * ease;
    s.run += ((speed > 1.9 ? 1 : 0) - s.run) * ease;
    const C = this.a.clips;
    const walk = C[`${s.sex}_${p.kind === 'elderly' ? 'slow' : 'walk'}`];
    const run = C[`${s.sex}_run`];
    const stride = (walk.stride * (1 - s.run) + run.stride * s.run) * s.scale;
    s.phase += (speed * dt) / stride;
    const t = this.time + p.id * 3.7;
    const waiting = p.mode === 'wait';
    const umbrella = this.rain && p.id % 4 !== 0 && p.fall < 0.1;
    const onPhone = p.traits.distracted && !moving && !umbrella && p.fall < 0.1;
    const still = onPhone ? C[`${s.sex}_phone`] : waiting ? C[`${s.sex}_look`] : C[`${s.sex}_idle`];
    const su = t / still.dur;

    const P = this.P;
    const Q = this.Q;
    const person = s.person;
    // Extra lean: older people stoop; everyone looks right and left before crossing (traffic comes from the right first).
    const scan = Math.sin(t * 1.1);
    const look = waiting && !onPhone ? -Math.sign(scan) * Math.min(1, Math.abs(scan) * 1.6) * (p.kind === 'child' ? 0.45 : 0.75) : p.mode === 'cross' && !p.rushing ? Math.sin(t * 0.9) * 0.35 : 0;
    const stagger = p.mode === 'stagger' ? Math.max(0, 1 - p.modeTime / 1.2) : 0;
    s.hand += ((p.kind === 'child' && p.mode === 'cross' && !p.rushing && !umbrella ? 1 : 0) - s.hand) * Math.min(1, dt * 4);
    const handUp = s.hand;
    for (let b = 0; b < N_BONES; b++) {
      sampleClip(walk, s.phase, b, this.qa);
      if (s.run > 0.01) this.qa.slerp(sampleClip(run, s.phase, b, this.qb), s.run);
      if (s.move < 0.99) this.qa.slerp(sampleClip(still, su, b, this.qb), 1 - s.move);
      const par = person.parent[b];
      if (par < 0) {
        const y = (this.height(walk, s.phase) * (1 - s.run) + this.height(run, s.phase) * s.run) * s.move + this.height(still, su) * (1 - s.move);
        P[b].set(0, (person.pos[0].y * y) / (s.sex === 'f' ? 0.919 : 0.895), 0);
        Q[b].copy(this.qa);
        continue;
      }
      P[b].copy(person.pos[b]).applyQuaternion(Q[par]).add(P[par]);
      Q[b].multiplyQuaternions(Q[par], this.qa);
      // Adjustments in body space, before the children are placed.
      let rx = 0;
      let ry = 0;
      if (b === SPINE || b === SPINE2) rx = s.tilt * 0.6 + stagger * 0.25;
      else if (b === NECK) rx = -s.tilt * 0.7;
      else if (b === HEAD) ry = look;
      if (rx || ry) Q[b].premultiply(this.qb.setFromEuler(this.e.set(rx, ry, 0, 'YXZ')));
      // 手を挙げて横断: schoolchildren are taught to raise a hand while they cross.
      if (handUp > 0.01 && b === R_HAND - 2) Q[b].premultiply(this.qb.setFromEuler(this.e.set(-2.75 * handUp, 0, 0)));
      if (umbrella && b === R_HAND - 2) Q[b].premultiply(this.qb.setFromEuler(this.e.set(-0.45, 0, 0)));
      if (umbrella && b === R_HAND - 1) Q[b].premultiply(this.qb.setFromEuler(this.e.set(-1.7, 0, 0)));
    }

    // The body in the world: a fall tips it over in the direction of the push.
    const onRoad = (p.mode === 'dart' && !!p.dart?.go) || p.mode === 'cross' || p.mode === 'down' || p.mode === 'stagger' || p.mode === 'rising' || (p.mode === 'return' && p.crossing !== null);
    const ground = (onRoad ? 0 : CURB_HEIGHT) + p.elev;
    this.qa.setFromEuler(this.e.set(p.fall * (Math.PI / 2 - 0.05), p.fall > 0.01 ? p.fallYaw : s.yaw!, 0, 'YXZ'));
    this.rootM.compose(this.v.set(x, ground + p.fall * 0.13, z), this.qa, this.one.setScalar(s.scale));
    this.one.setScalar(1);

    const { data } = this.batches[s.batch];
    let o = s.slot * N_BONES * 12;
    for (let b = 0; b < N_BONES; b++) {
      const W = this.W[b].compose(P[b], Q[b], this.one).premultiply(this.rootM);
      const e = this.m.multiplyMatrices(W, person.inv[b]).elements;
      for (let r = 0; r < 3; r++) {
        data[o++] = e[r];
        data[o++] = e[r + 4];
        data[o++] = e[r + 8];
        data[o++] = e[r + 12];
      }
    }

    // Things people carry, placed in body space at the bone they belong to.
    const put = (im: THREE.InstancedMesh, on: boolean, bone: number, dx: number, dy: number, dz: number, rx = 0) => {
      if (!on) return im.setMatrixAt(i, this.hidden);
      this.m.compose(this.v.set(P[bone].x + dx, P[bone].y + dy, P[bone].z + dz), this.qa.setFromEuler(this.e.set(rx, 0, 0)), this.one).premultiply(this.rootM);
      im.setMatrixAt(i, this.m);
    };
    const child = p.kind === 'child';
    put(this.props.bag, child, SPINE2, 0, -0.02, -0.17, s.tilt);
    put(this.props.cap, child, HEAD, 0, 0.135, 0.02);
    put(this.props.cane, s.cane && p.fall < 0.1 && !umbrella, R_HAND, -0.02, -0.06, 0.05, -0.05 + Math.sin(s.phase * Math.PI * 2) * 0.12 * s.move);
    put(this.props.phone, onPhone, R_HAND, 0, 0.0, 0.07, -0.6);
    put(this.props.umbrella, umbrella, R_HAND, 0, 0, 0.03);
  }
}

/** Pedestrians for the scene: the light built-in figures at once, then the realistic people once they have loaded. */
export class CrowdRenderer {
  readonly root = new THREE.Group();
  rain = false;
  private simple: PedestrianRenderer | null;
  private people: PeopleRenderer | null = null;

  constructor(peds: PedestrianSystem, shadows: boolean) {
    this.simple = new PedestrianRenderer(peds, shadows);
    this.root.add(this.simple.root);
    if (!peds.peds.length) return;
    loadPeople()
      .then((a) => {
        this.people = new PeopleRenderer(peds, shadows, a);
        this.root.remove(this.simple!.root);
        this.simple = null;
        this.root.add(this.people.root);
      })
      .catch((e) => console.warn('people not loaded; keeping the simple figures', e));
  }

  update(alpha: number, dt?: number, view?: ViewRange): void {
    const r = this.people ?? this.simple;
    if (!r) return;
    r.rain = this.rain;
    r.update(alpha, dt, view);
  }
}

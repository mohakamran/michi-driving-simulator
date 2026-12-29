import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { N_BONES, patchPerson, sampleClip, type Assets, type Person } from './PeopleRenderer';
import type { BikeKind } from '../vehicles/bikeModel';

/**
 * Real people on two-wheelers: the same avatars as the pedestrians, seated. Hips go on the seat, hands
 * on the grips and feet on the pedals or pegs, whatever the bike, by bending elbows and knees to reach.
 * Cyclists pedal; at a stop everyone puts the left foot on the road. Helmets: always on motorbikes and
 * scooters (compulsory), on some cyclists (an effort duty in Japan since April 2023).
 */
export interface RiderPose {
  seat: THREE.Vector3;
  /** Left (+x) and right grip. */
  grips: [THREE.Vector3, THREE.Vector3];
  feet: [THREE.Vector3, THREE.Vector3];
  /** Forward lean of the upper body (rad). */
  lean: number;
  /** What the bars turn about; default: a vertical line through the front axle. */
  axis?: { p: THREE.Vector3; d: THREE.Vector3 };
}
/** A hand on a bar: the point held, the bar's direction from thumb side to little-finger side, and where the knuckles point. */
export interface HandTarget {
  at: THREE.Vector3;
  axis: THREE.Vector3;
  dir: THREE.Vector3;
}
export interface RiderSpec {
  kind: BikeKind | 'car';
  /** A particular person instead of one picked by `look` ('Driver' = your own body, headless). */
  person?: string;
  /** Put the eyes exactly here (body frame), rather than the hips on the seat: for the view from the seat. */
  eye?: THREE.Vector3;
  /** Gloves (motorbikes, own body). */
  gloves?: boolean;
  pose: RiderPose;
  /** Any number; picks the person, the clothes and the helmet. */
  look: number;
}
export interface RiderState {
  /** Bike pose in the world. */
  matrix: THREE.Matrix4;
  speed: number;
  /** Crank angle (rad), bicycles only. */
  crank: number;
  /** Handlebar angle (rad), + to the left. */
  steer?: number;
  /** Head turn (rad), + to the left. */
  look?: number;
  /** Where the hands are (left, right), e.g. on a steering wheel; otherwise on the grips. */
  hands?: [HandTarget, HandTarget];
}

const CYCLISTS = ['Female_Adult_05', 'Male_Adult_10', 'Business_Male_02', 'Female_Adult_12', 'Male_Adult_03', 'Female_Adult_03', 'Male_Adult_02', 'Female_Adult_14'];
const SCOOTERS = ['Male_Adult_02', 'Female_Adult_05', 'Male_Adult_03', 'Female_Adult_12'];
const BIKERS = ['Male_Adult_08', 'Male_Adult_02', 'Male_Adult_10', 'Female_Adult_03'];
const DRIVERS = ['Male_Adult_02', 'Female_Adult_05', 'Business_Male_07', 'Business_Female_03', 'Male_Adult_08', 'Female_Adult_14', 'Business_Male_02', 'Female_Adult_12', 'Male_Adult_03', 'Business_Female_02', 'Female_Adult_03'];
const CLOTHES = ['#ffffff', '#cfd8e6', '#e6d9c6', '#bcc8b8', '#d8bcbc', '#9fa6b2'];
const LEATHERS = ['#5a5c62', '#6b5a50', '#4d5a70', '#707276'];
const HELMETS = ['#f2f2ee', '#1c1d20', '#b3262b', '#d9dce0', '#24457a', '#e8e4d8'];

const PELVIS = 1;
const SPINE = 2;
const SPINE2 = 4;
const NECK = 5;
const HEAD = 6;
/** First bone of each side: clavicle, upper arm, forearm, hand, thigh, calf, foot, toe. */
const LEFT = 7;
const RIGHT = 15;

const DAZ = Math.PI / 20;
const DEL = Math.PI / 28;
/**
 * Part of a head-shaped shell: the sphere's cells that `keep` accepts, by azimuth from the front and
 * elevation (both in cells). The lower front is pushed out for the chin, the back rounded in to the neck.
 */
function shell(rx: number, ry: number, rz: number, keep: (az: number, el: number) => boolean, chin = 0): THREE.BufferGeometry {
  const pos: number[] = [];
  const at = (i: number, j: number) => {
    const az = i * DAZ;
    const el = j * DEL;
    const c = Math.cos(el);
    const front = Math.max(0, Math.cos(az)) * Math.max(0, -Math.sin(el)) * chin;
    const neck = 1 - Math.max(0, -Math.sin(el) - 0.35) * 0.35;
    return [Math.sin(az) * c * rx * neck, Math.sin(el) * ry, Math.cos(az) * c * rz * neck + front * rz * c];
  };
  for (let i = -20; i < 20; i++)
    for (let j = -14; j < 14; j++) {
      if (!keep(i < 0 ? -i - 1 : i, j)) continue;
      const [a, b, c, d] = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)];
      pos.push(...a, ...b, ...c, ...a, ...c, ...d);
    }
  const g = mergeVertices(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)), 1e-5);
  g.computeVertexNormals();
  return g.toNonIndexed();
}
type HelmetKind = 'full' | 'jet' | 'cycle';
/** Coloured shell and dark parts (visor, trim, vents). */
function helmet(kind: HelmetKind): [THREE.BufferGeometry, THREE.BufferGeometry] {
  const visor = (az: number, el: number) => az < 9 && el >= -2 && el < 3;
  if (kind === 'full')
    return [
      shell(0.125, 0.15, 0.152, (az, el) => el >= -8 && !visor(az, el), 0.3),
      mergeGeometries([shell(0.1265, 0.1515, 0.1545, visor, 0.3), shell(0.118, 0.142, 0.144, (_, el) => el < -7 && el >= -9, 0.3), shell(0.127, 0.152, 0.155, (az, el) => el === -5 && az < 2, 0.3)])!,
    ];
  if (kind === 'jet') return [shell(0.126, 0.148, 0.15, (az, el) => el >= 3 || (az >= 8 && el >= -6)), shell(0.128, 0.15, 0.153, (az, el) => (el === 3 && az < 8) || (el === -6 && az >= 8))];
  const vent = (az: number, el: number) => el >= 4 && el < 10 && az % 4 === 1;
  return [shell(0.126, 0.15, 0.156, (az, el) => el >= 2 && !vent(az, el)), shell(0.12, 0.143, 0.149, (az, el) => el >= 2 && vent(az, el))];
}

interface Rider {
  spec: RiderSpec;
  person: Person;
  batch: number;
  scale: number;
  tint: THREE.Color;
  sex: 'f' | 'm';
  helmet: HelmetKind | null;
  helmetColor: THREE.Color;
  lean: number;
  /** Own view: how far the (headless) body is moved from under the eyes so that the hands reach the bars. */
  slide: THREE.Vector3;
  step: THREE.Vector3;
  /** 0 riding – 1 foot on the ground. */
  stop: number;
}

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

const UPRIGHT = { p: V(0, 0, 0.6), d: V(0, 1, 0) };

/** A hand laid over a handlebar grip, fingers forward and down, turning with the bars. */
function barHand(pose: RiderPose, side: number, s: number, cycle: boolean, steer: number): HandTarget {
  const grip = pose.grips[side];
  const axis = cycle ? V(s * 0.83, 0.05, -0.55) : V(s, -0.06, -0.12);
  const dir = V(s * (cycle ? 0.45 : 0.05), -0.25, 0.9);
  const at = grip.clone();
  if (steer) {
    const { p, d: up } = pose.axis ?? UPRIGHT;
    at.sub(p).applyAxisAngle(up, steer).add(p);
    axis.applyAxisAngle(up, steer);
    dir.applyAxisAngle(up, steer);
  }
  return { at, axis: axis.normalize(), dir };
}

const mA = new THREE.Matrix4();
const mB = new THREE.Matrix4();
/** The rotation that takes directions (a, b) to (c, d); each pair is perpendicular and of unit length. */
function frameTurn(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, out: THREE.Quaternion): THREE.Quaternion {
  mA.makeBasis(a, b, a.clone().cross(b));
  mB.makeBasis(c, d, c.clone().cross(d));
  return out.setFromRotationMatrix(mB.multiply(mA.transpose()));
}

export class RiderRenderer {
  readonly root = new THREE.Group();
  private riders: Rider[] = [];
  private batches: { mesh: THREE.InstancedMesh; data: Float32Array; tex: THREE.DataTexture; n: number }[] = [];
  private helmets = {} as Record<HelmetKind, { shell: THREE.InstancedMesh; dark: THREE.InstancedMesh; n: number }>;
  private Q = Array.from({ length: N_BONES }, () => new THREE.Quaternion());
  private P = Array.from({ length: N_BONES }, () => new THREE.Vector3());
  private W = new THREE.Matrix4();
  private M = new THREE.Matrix4();
  private qa = new THREE.Quaternion();
  private qb = new THREE.Quaternion();
  private e = new THREE.Euler();
  private one = new THREE.Vector3(1, 1, 1);

  constructor(
    specs: RiderSpec[],
    shadows: boolean,
    private readonly a: Assets,
  ) {
    const count = new Map<string, number>();
    const batchOf = new Map<string, number>();
    const chosen = specs.map((s, i) => {
      const cycle = s.kind === 'bicycle' || s.kind === 'ebike';
      const cast = s.kind === 'car' ? DRIVERS : cycle ? CYCLISTS : s.kind === 'scooter' ? SCOOTERS : BIKERS;
      const id = s.person ?? cast[(s.look + i) % cast.length];
      count.set(id, (count.get(id) ?? 0) + 1);
      return { id, cycle };
    });
    for (const [id, n] of count) {
      const person = a.people.get(id)!;
      const data = new Float32Array(N_BONES * 12 * n);
      const tex = new THREE.DataTexture(data, N_BONES * 3, n, THREE.RGBAFormat, THREE.FloatType);
      const mat = new THREE.MeshStandardMaterial({ map: person.map, roughness: 0.85, alphaTest: 0.4, side: THREE.DoubleSide });
      patchPerson(mat, tex, true, specs.some((q) => q.gloves));
      const mesh = new THREE.InstancedMesh(person.geometry, mat, n);
      const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: person.map, alphaTest: 0.4 });
      patchPerson(depth, tex, false);
      mesh.customDepthMaterial = depth;
      mesh.castShadow = mesh.receiveShadow = shadows;
      mesh.frustumCulled = false;
      for (let i = 0; i < n; i++) mesh.setMatrixAt(i, this.M.identity());
      mesh.setColorAt(0, new THREE.Color('#fff'));
      batchOf.set(id, this.batches.length);
      this.batches.push({ mesh, data, tex, n: 0 });
      this.root.add(mesh);
    }
    specs.forEach((spec, i) => {
      const { id, cycle } = chosen[i];
      const person = a.people.get(id)!;
      const colours = spec.kind === 'motorcycle' || spec.kind === 'sport' || spec.kind === 'cruiser' ? LEATHERS : CLOTHES;
      this.riders.push({
        spec,
        person,
        batch: batchOf.get(id)!,
        scale: 0.98,
        tint: new THREE.Color(spec.person === 'Driver' ? '#ddd2ca' : spec.person ? '#ffffff' : colours[(spec.look + i * 3) % colours.length]),
        sex: /Female/.test(id) ? 'f' : 'm',
        helmet: spec.person || spec.kind === 'car' ? null : cycle ? ((spec.look + i) % 5 < 2 ? 'cycle' : null) : spec.kind === 'scooter' || spec.kind === 'cruiser' ? 'jet' : 'full',
        helmetColor: new THREE.Color(HELMETS[(spec.look + i) % HELMETS.length]),
        lean: spec.eye && spec.kind !== 'car' ? Math.min(0.3, spec.pose.lean) : spec.pose.lean,
        slide: new THREE.Vector3(),
        step: new THREE.Vector3(),
        stop: 0,
      });
    });
    for (const k of ['full', 'jet', 'cycle'] as const) {
      const n = Math.max(1, this.riders.filter((r) => r.helmet === k).length);
      const [s, d] = helmet(k);
      const mk = (g: THREE.BufferGeometry, m: THREE.Material) => {
        const im = new THREE.InstancedMesh(g, m, n);
        im.castShadow = shadows;
        im.frustumCulled = false;
        this.root.add(im);
        return im;
      };
      this.helmets[k] = {
        shell: mk(s, new THREE.MeshPhysicalMaterial({ color: '#fff', roughness: 0.3, clearcoat: k === 'cycle' ? 0.2 : 1, side: THREE.DoubleSide })),
        dark: mk(d, new THREE.MeshStandardMaterial({ color: '#0d1115', roughness: k === 'full' ? 0.08 : 0.6, metalness: k === 'full' ? 0.5 : 0, side: THREE.DoubleSide })),
        n: 0,
      };
      this.helmets[k].shell.setColorAt(0, new THREE.Color('#fff'));
    }
    // Lean each rider forward just enough for the hands to reach the bars.
    for (const r of this.riders) {
      if (r.spec.eye) {
        const [a, b] = r.spec.pose.grips;
        const step = a.clone().add(b).multiplyScalar(0.5).sub(r.spec.eye).normalize().multiplyScalar(0.02);
        r.step.copy(step);
        for (let i = 0; i < 25 && !this.solve(r, 0, 0, 0); i++) r.slide.add(step);
        r.slide.addScaledVector(step, 2).z += r.spec.kind === 'car' && r.spec.person === 'Driver' ? -0.05 : 0.1; // elbows bent, but in a car not so close that the forearms stand upright
        continue;
      }
      const max = r.spec.pose.lean + 0.6;
      for (; r.lean < max && !this.solve(r, 0, 0, 0); r.lean += 0.04);
    }
  }

  begin(): void {
    for (const b of this.batches) b.n = 0;
    for (const h of Object.values(this.helmets)) h.n = 0;
  }

  /** Draw rider `i` this frame. */
  draw(i: number, s: RiderState, dt: number): void {
    const r = this.riders[i];
    r.stop += ((s.speed < 0.4 ? 1 : 0) - r.stop) * Math.min(1, dt * 5);
    // Turning the bars takes one grip further away: lean in a little more until both hands reach again.
    this.reach = 0;
    while (!this.solve(r, s.crank, s.steer ?? 0, s.look ?? 0, s.hands) && this.reach < 24) this.reach += 1;
    const b = this.batches[r.batch];
    const slot = b.n++;
    b.mesh.setColorAt(slot, r.tint);
    this.M.makeScale(r.scale, r.scale, r.scale).premultiply(s.matrix);
    let o = slot * N_BONES * 12;
    for (let k = 0; k < N_BONES; k++) {
      const e = this.W.compose(this.P[k], this.Q[k], this.one).premultiply(this.M).multiply(r.person.inv[k]).elements;
      for (let c = 0; c < 3; c++) {
        b.data[o++] = e[c];
        b.data[o++] = e[c + 4];
        b.data[o++] = e[c + 8];
        b.data[o++] = e[c + 12];
      }
    }
    if (!r.helmet) return;
    const h = this.helmets[r.helmet];
    // The head bone's own axes are not the body's: use only its turn relative to the resting head.
    const turn = this.qa.setFromEuler(this.e.set(this.headTilt, s.look ?? 0, 0, 'YXZ'));
    const at = V(0, 0.092, 0.022).applyQuaternion(turn).add(this.P[HEAD]);
    this.W.compose(at, turn, this.one).premultiply(this.M);
    h.shell.setMatrixAt(h.n, this.W);
    h.dark.setMatrixAt(h.n, this.W);
    h.shell.setColorAt(h.n++, r.helmetColor);
  }

  end(): void {
    for (const b of this.batches) {
      b.mesh.count = b.n;
      b.mesh.visible = b.n > 0;
      b.tex.needsUpdate = b.n > 0;
      b.mesh.instanceColor!.needsUpdate = true;
    }
    for (const h of Object.values(this.helmets))
      for (const m of [h.shell, h.dark]) {
        m.count = h.n;
        m.visible = h.n > 0;
        m.instanceMatrix.needsUpdate = true;
        if (m.instanceColor) m.instanceColor.needsUpdate = true;
      }
  }

  private headTilt = 0;
  /** Extra leaning in (steps) for the pose being solved. */
  private reach = 0;

  /** Work out all bones, in the bike's frame divided by the person's scale. Returns whether the hands reach. */
  private solve(r: Rider, crank: number, steer: number, look: number, hands0?: [HandTarget, HandTarget]): boolean {
    const { P, Q } = this;
    const { person: p, spec } = r;
    const k = 1 / r.scale;
    const idle = this.a.clips[`${r.sex}_idle`];
    const lean = r.lean + (spec.eye ? 0 : this.reach * 0.02);
    const hip = spec.pose.seat.clone().multiplyScalar(k).add(V(0, 0.1, -0.02));
    // Whole-body rest posture first, sitting: the trunk leans, the head stays level.
    const tilt: Partial<Record<number, number>> = { [PELVIS]: lean * 0.35, [SPINE]: lean * 0.25, [SPINE + 1]: lean * 0.2, [SPINE2]: lean * 0.2, [NECK]: -lean * 0.45, [HEAD]: -lean * 0.4 };
    this.headTilt = Object.values(tilt).reduce((a: number, b) => a + (b ?? 0), 0);
    const feet: THREE.Quaternion[] = [];
    const hands: THREE.Quaternion[] = [];
    for (let b = 0; b < N_BONES; b++) {
      sampleClip(idle, 0, b, this.qa);
      const par = p.parent[b];
      if (par < 0) {
        P[b].set(0, 0, 0);
        Q[b].copy(this.qa);
        continue;
      }
      P[b].copy(p.pos[b]).applyQuaternion(Q[par]).add(P[par]);
      Q[b].multiplyQuaternions(Q[par], this.qa);
      if (b === LEFT + 6 || b === RIGHT + 6) feet.push(Q[b].clone().premultiply(this.qb.setFromEuler(this.e.set(-lean * 0.35, 0, 0))));
      if (b === LEFT + 3 || b === RIGHT + 3) hands.push(Q[b].clone().premultiply(this.qb.setFromEuler(this.e.set(-lean, 0, 0))));
      const x = tilt[b] ?? 0;
      // The shoulders turn with the bars, the head stays on the road.
      const twist = spec.kind === 'car' ? 0 : steer * 0.55;
      const y = b === HEAD ? look * 0.6 - twist * 0.6 : b === NECK ? look * 0.4 - twist * 0.4 : b >= SPINE && b <= SPINE2 ? twist / 3 : 0;
      if (x || y) Q[b].premultiply(this.qb.setFromEuler(this.e.set(x, y, 0, 'YXZ')));
    }
    const shift = hip.sub(P[PELVIS]);
    // From the seat: the eyes (just above and ahead of the head joint) go exactly where the camera is.
    if (spec.eye) shift.copy(spec.eye).multiplyScalar(k).sub(V(0, 0.085, 0.1)).sub(P[HEAD]).add(r.slide).addScaledVector(r.step, this.reach * 0.5);
    for (const v of P) v.add(shift);

    let reached = true;
    const cycle = spec.kind === 'bicycle' || spec.kind === 'ebike';
    for (const side of [0, 1]) {
      const s = side ? -1 : 1;
      const base = side ? RIGHT : LEFT;
      const own = p.grip?.[side];
      if (own) {
        const t = hands0?.[side] ?? barHand(spec.pose, side, s, cycle, steer);
        const dir = t.dir.clone().addScaledVector(t.axis, -t.dir.dot(t.axis)).normalize();
        frameTurn(own.axis, own.dir, t.axis, dir, this.qb);
        const hand = this.qb.clone();
        const wrist = t.at.clone().multiplyScalar(k).sub(own.at.clone().applyQuaternion(hand));
        reached = this.limb(p, base + 1, wrist, spec.kind === 'car' ? V(s * 0.12, -1, 0.1) /* elbows hang beside the body */ : V(s * 0.8, -1, -0.3), base + 3) && reached;
        // Half of the wrist's twist is taken up along the forearm, so the sleeve does not wring.
        const along = wrist.sub(P[base + 2]).normalize();
        const twist = Q[base + 3].clone().invert().premultiply(hand);
        const angle = 2 * Math.atan2(twist.x * along.x + twist.y * along.y + twist.z * along.z, twist.w);
        Q[base + 2].premultiply(this.qb.setFromAxisAngle(along, Math.atan2(Math.sin(angle), Math.cos(angle)) * 0.5));
        Q[base + 3].copy(hand);
      } else {
        // Hand: laid over the grip from behind, palm down, fingers wrapping forward round the bar.
        const grip = spec.pose.grips[side].clone();
        const fingers = cycle ? V(s * 0.42, -0.42, 0.8) : V(s * 0.05, -0.5, 0.86);
        const palm = V(0, -1, 0);
        if (steer) {
          const axis = spec.pose.axis ?? UPRIGHT;
          grip.sub(axis.p).applyAxisAngle(axis.d, steer).add(axis.p);
          fingers.applyAxisAngle(axis.d, steer);
        }
        fingers.normalize();
        palm.addScaledVector(fingers, -palm.dot(fingers)).normalize();
        const wrist = grip.multiplyScalar(k).addScaledVector(fingers, -0.085).addScaledVector(palm, -0.028);
        reached = this.limb(p, base + 1, wrist, V(s * 0.75, -1, -0.45), base + 3) && reached;
        Q[base + 2].premultiply(this.qb.setFromAxisAngle(wrist.sub(P[base + 2]).normalize(), s * 0.7));
        // In the resting clip the hand hangs with the fingers along the bone and the palm to the thigh.
        const f0 = p.pos[base + 3].clone().normalize().applyQuaternion(hands[side]);
        const p0 = V(-s, 0, 0);
        p0.addScaledVector(f0, -p0.dot(f0)).normalize();
        Q[base + 3].copy(hands[side]).premultiply(frameTurn(f0, p0, fingers, palm, this.qb));
      }

      // Foot: on the turning pedal, on the peg, or on the road at a stop.
      const foot = spec.pose.feet[side].clone();
      let point = 0;
      if (cycle) {
        const a = crank + (side ? Math.PI : 0);
        foot.set(s * 0.13, 0.33 - Math.sin(a) * 0.17, 0.02 + Math.cos(a) * 0.17);
        point = 0.18 + 0.22 * Math.sin(a - 0.6);
      } else foot.y += 0.02;
      if (side === 0 && r.stop > 0.01 && spec.kind !== 'car') {
        foot.lerp(V(0.34, 0.015, spec.pose.seat.z + 0.16), r.stop);
        point *= 1 - r.stop;
      }
      const heel = V(0, 0.1, -0.11).applyAxisAngle(V(1, 0, 0), point);
      const ankle = foot.multiplyScalar(k).add(heel);
      this.limb(p, base + 4, ankle, V(s * (side === 0 ? 0.12 + r.stop * 0.3 : 0.12), 0.35, 1), base + 6);
      Q[base + 6].copy(feet[side]).premultiply(this.qb.setFromEuler(this.e.set(point, 0, 0)));
      P[base + 7].copy(p.pos[base + 7]).applyQuaternion(Q[base + 6]).add(P[base + 6]);
      Q[base + 7].copy(Q[base + 6]).multiply(sampleClip(idle, 0, base + 7, this.qa));
    }
    return reached;
  }

  /** Bend the two-bone limb starting at bone `up` so that bone `end` lands on `target`; the joint points toward `pole`. */
  private limb(p: Person, up: number, target: THREE.Vector3, pole: THREE.Vector3, end: number): boolean {
    const { P, Q } = this;
    const lo = up + 1;
    const a = P[up];
    const l1 = p.pos[lo].length();
    const l2 = p.pos[end].length();
    const d = target.clone().sub(a);
    const far = d.length();
    const reach = Math.min(far, (l1 + l2) * 0.985);
    d.normalize();
    const along = (l1 * l1 - l2 * l2 + reach * reach) / (2 * reach);
    const h = Math.sqrt(Math.max(0, l1 * l1 - along * along));
    const side = pole.addScaledVector(d, -pole.dot(d)).normalize();
    const joint = a.clone().addScaledVector(d, along).addScaledVector(side, h);
    const tip = a.clone().addScaledVector(d, reach);
    const turn = this.qa.setFromUnitVectors(P[lo].clone().sub(a).normalize(), joint.clone().sub(a).normalize());
    Q[up].premultiply(turn);
    Q[lo].premultiply(turn);
    Q[end].premultiply(turn);
    const now = p.pos[end].clone().applyQuaternion(Q[lo]).normalize();
    const turn2 = this.qa.setFromUnitVectors(now, tip.clone().sub(joint).normalize());
    Q[lo].premultiply(turn2);
    Q[end].premultiply(turn2);
    P[lo].copy(joint);
    P[end].copy(tip);
    return far <= (l1 + l2) * 0.985;
  }
}

/** What the seated people need to know about a cabin (see CarInterior). */
interface Cabin {
  eye: THREE.Vector3;
  feet: [THREE.Vector3, THREE.Vector3];
  hands(): [HandTarget, HandTarget];
}
/** You, in the driver's seat, seen from your own eyes. */
export function driverSpec(c: Cabin): RiderSpec {
  const [l, r] = c.hands();
  return { kind: 'car', person: 'Driver', look: 0, eye: c.eye.clone(), pose: { seat: V(c.eye.x, c.eye.y - 0.66, c.eye.z - 0.12), grips: [l.at, r.at], feet: c.feet, lean: -0.12 } };
}
/** Whoever drives an AI car: `eye` is where their eyes are; both hands on the wheel. */
export function motoristSpec(eye: THREE.Vector3, look: number): RiderSpec {
  const { x, y, z } = eye;
  return {
    kind: 'car',
    look,
    eye: eye.clone(),
    pose: { seat: V(x, y - 0.66, z - 0.12), grips: [V(x + 0.16, y - 0.32, z + 0.39), V(x - 0.16, y - 0.32, z + 0.39)], feet: [V(x + 0.12, y - 0.98, z + 0.72), V(x - 0.1, y - 0.98, z + 0.74)], lean: -0.12 },
  };
}
/** The driving-school instructor (教官) in the left seat, hands on the knees, feet by the instructor's own brake. */
export function instructorSpec(c: Pick<Cabin, 'eye' | 'feet'>): RiderSpec {
  const x = -c.eye.x;
  const { y, z } = c.eye;
  const foot = (dx: number) => V(x + dx, c.feet[0].y, c.feet[0].z - 0.04);
  return {
    kind: 'car',
    person: 'Business_Male_02',
    look: 0,
    eye: V(x, y, z - 0.06),
    pose: { seat: V(x, y - 0.66, z - 0.18), grips: [V(x + 0.12, y - 0.5, z + 0.2), V(x - 0.12, y - 0.5, z + 0.2)], feet: [foot(0.11), foot(-0.11)], lean: -0.14 },
  };
}

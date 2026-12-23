import * as THREE from 'three';
import type { Pedestrian, PedestrianSystem } from '../pedestrians/PedestrianSystem';
import { CURB_HEIGHT } from '../maps/RoadNetwork';
import { wrapAngle } from '../../utils/math';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

const SKIN = ['#f3d6bd', '#e9c4a3', '#dcae88', '#c99872'];
const HAIR = ['#141110', '#231a14', '#3a2a1e', '#5b4a3a', '#8a8580', '#c9c4bd'];
const SHOES = ['#1a1a1a', '#f2f2f2', '#5a3a24', '#2b3a55'];
const UMBRELLA = ['#1f2a44', '#e9e9e9', '#7a1e2b', '#2f5d3a', '#3b3b3b', '#c8d7e6', '#e9e1f2'];
const RANDOSERU = ['#b01c22', '#1c1c1e', '#6b2a4a', '#24406b'];

/** Deterministic per-pedestrian appearance derived from its look seed. */
interface Look {
  skin: string;
  hair: string;
  hairStyle: 0 | 1 | 2; // short, long, bun
  skirt: boolean;
  jacket: boolean;
  bag: 0 | 1 | 2; // none, shoulder bag, backpack
  shoes: string;
  phone: boolean;
}

function lookOf(p: Pedestrian): Look {
  let h = p.look;
  const next = (n: number) => {
    h = (h * 1103515245 + 12345) >>> 0;
    return (h >>> 8) % n;
  };
  const elderly = p.kind === 'elderly';
  const child = p.kind === 'child';
  const female = p.gender === 'female';
  const teen = p.kind === 'teen';
  const skin = SKIN[next(SKIN.length)];
  const hair = elderly ? HAIR[4 + next(2)] : HAIR[next(4)];
  // Women: long hair or a bun more often, skirts sometimes; men: short hair, trousers.
  const hs = next(10);
  const hairStyle = (female ? (hs < 2 ? 0 : hs < 7 ? 1 : 2) : hs < 9 ? 0 : 2) as 0 | 1 | 2;
  const skirt = female && !child && next(elderly ? 4 : 2) === 0;
  const jacket = next(2) === 0;
  const b = next(20);
  // School children carry a randoseru; teens a school backpack or shoulder bag; adults sometimes a bag.
  const bag = (child ? 2 : teen ? (b < 12 ? 2 : 1) : female ? (b < 8 ? 1 : b < 10 ? 2 : 0) : b < 4 ? 1 : b < 7 ? 2 : 0) as 0 | 1 | 2;
  return { skin, hair, hairStyle, skirt, jacket, bag, shoes: SHOES[next(SHOES.length)], phone: p.traits.distracted };
}

type PartName =
  | 'pelvis'
  | 'torso'
  | 'neck'
  | 'head'
  | 'hairShort'
  | 'hairLong'
  | 'hairBun'
  | 'upperArmL'
  | 'upperArmR'
  | 'lowerArmL'
  | 'lowerArmR'
  | 'handL'
  | 'handR'
  | 'thighL'
  | 'thighR'
  | 'shinL'
  | 'shinR'
  | 'footL'
  | 'footR'
  | 'skirt'
  | 'bag'
  | 'backpack'
  | 'cap'
  | 'phone'
  | 'umbrella'
  | 'shaft'
  | 'eyes'
  | 'nose'
  | 'coat';

/**
 * Instanced articulated pedestrians: pelvis/torso/head, two-segment arms and
 * legs with a procedural gait (hip swing, knee flexion, counter-swinging arms
 * with elbow bend, pelvis twist, vertical bob). Idle pedestrians shift weight
 * and look around; some read their phone. Children wear the yellow school cap
 * and a randoseru. Pedestrians can stagger, fall and get up again.
 */
export class PedestrianRenderer {
  readonly root = new THREE.Group();
  private parts = {} as Record<PartName, THREE.InstancedMesh>;
  private looks: Look[];
  private M = new THREE.Matrix4();
  private tmp = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler();
  private v = new THREE.Vector3();
  private one = new THREE.Vector3(1, 1, 1);
  private hidden = new THREE.Matrix4().makeScale(0, 0, 0);
  private time = 0;
  /** Displayed heading per pedestrian, eased toward the path heading so corners are walked round, not snapped. */
  private shownYaw: number[] = [];
  private pool = Array.from({ length: 40 }, () => new THREE.Matrix4());
  private poolIdx = 0;
  private scaleV = new THREE.Vector3();
  private childHead = new THREE.Matrix4().makeScale(1.12, 1.12, 1.12);
  rain = false;

  constructor(private readonly peds: PedestrianSystem, shadows: boolean) {
    const n = peds.peds.length;
    const mat = (c = '#ffffff', rough = 0.85) => new THREE.MeshStandardMaterial({ color: c, roughness: rough });
    const mk = (name: PartName, geo: THREE.BufferGeometry, m: THREE.Material, cast = true) => {
      const im = new THREE.InstancedMesh(geo, m, n);
      im.castShadow = shadows && cast;
      im.frustumCulled = false;
      this.parts[name] = im;
      this.root.add(im);
    };
    // Geometries hang from their joint at the origin (−Y is "down the limb").
    /** Smooth tapered limb: a lathe profile from the joint (y = 0) down to `len`. */
    const limb = (rTop: number, rMid: number, rBot: number, len: number) => {
      const pts: THREE.Vector2[] = [new THREE.Vector2(0, 0.02)];
      for (let i = 0; i <= 10; i++) {
        const t = i / 10;
        const r = t < 0.35 ? rTop + (rMid - rTop) * (t / 0.35) : rMid + (rBot - rMid) * ((t - 0.35) / 0.65);
        pts.push(new THREE.Vector2(r * Math.sin(Math.min(1, (t + 0.08) * 6) * (Math.PI / 2)), -t * len));
      }
      pts.push(new THREE.Vector2(0, -len - 0.015));
      return new THREE.LatheGeometry(pts, 12);
    };
    /** Torso from hips to neck with waist, chest and shoulders. */
    const torsoProfile = [
      [0.0, 0.0],
      [0.13, 0.0],
      [0.125, 0.12],
      [0.135, 0.26],
      [0.16, 0.4],
      [0.165, 0.49],
      [0.12, 0.56],
      [0.05, 0.6],
      [0.0, 0.6],
    ].map(([r, y]) => new THREE.Vector2(r, y));
    mk('pelvis', new THREE.LatheGeometry([new THREE.Vector2(0, -0.09), new THREE.Vector2(0.12, -0.08), new THREE.Vector2(0.14, 0.0), new THREE.Vector2(0.13, 0.06), new THREE.Vector2(0, 0.06)], 14).scale(1, 1, 0.72), mat());
    mk('torso', new THREE.LatheGeometry(torsoProfile, 16).scale(1, 1, 0.62), mat());
    mk('neck', new THREE.CylinderGeometry(0.042, 0.05, 0.1, 10).translate(0, 0.05, 0), mat());
    mk('head', new THREE.SphereGeometry(0.105, 20, 16).scale(0.9, 1.12, 1.0).translate(0, 0.11, 0.005), mat('#ffffff', 0.65));
    mk('hairShort', new THREE.SphereGeometry(0.113, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.58).scale(0.95, 1.1, 1.05).translate(0, 0.125, -0.01), mat('#ffffff', 0.9));
    mk('hairLong', new THREE.CapsuleGeometry(0.1, 0.18, 6, 14).scale(1, 1, 0.6).translate(0, 0.07, -0.05), mat('#ffffff', 0.9));
    mk('hairBun', new THREE.SphereGeometry(0.05, 12, 10).translate(0, 0.22, -0.08), mat('#ffffff', 0.9));
    const eyeL = new THREE.SphereGeometry(0.012, 8, 6).translate(0.035, 0.125, 0.093);
    const eyeR = new THREE.SphereGeometry(0.012, 8, 6).translate(-0.035, 0.125, 0.093);
    mk('eyes', mergeGeometries([eyeL, eyeR])!, mat('#1a1410', 0.3), false);
    mk('nose', new THREE.ConeGeometry(0.014, 0.035, 6).rotateX(Math.PI / 2).translate(0, 0.1, 0.11), mat('#ffffff', 0.7), false);
    for (const s of ['L', 'R'] as const) {
      mk(`upperArm${s}`, limb(0.052, 0.046, 0.04, 0.3), mat());
      mk(`lowerArm${s}`, limb(0.04, 0.037, 0.03, 0.27), mat());
      mk(`hand${s}`, new THREE.SphereGeometry(0.036, 12, 10).scale(0.75, 1.3, 0.55).translate(0, -0.035, 0), mat());
      mk(`thigh${s}`, limb(0.088, 0.075, 0.056, 0.44), mat());
      mk(`shin${s}`, limb(0.056, 0.058, 0.038, 0.43), mat());
      mk(`foot${s}`, new THREE.CapsuleGeometry(0.042, 0.15, 6, 10).rotateX(Math.PI / 2).scale(1.05, 0.7, 1).translate(0, -0.035, 0.065), mat());
    }
    mk('skirt', new THREE.CylinderGeometry(0.15, 0.25, 0.48, 18, 1, true).translate(0, -0.22, 0), new THREE.MeshStandardMaterial({ color: '#ffffff', side: THREE.DoubleSide, roughness: 0.9 }));
    mk('coat', new THREE.CylinderGeometry(0.155, 0.19, 0.28, 18, 1, true).scale(1, 1, 0.75).translate(0, -0.1, 0), new THREE.MeshStandardMaterial({ color: '#ffffff', side: THREE.DoubleSide, roughness: 0.85 }));
    mk('bag', new RoundedBoxGeometry(0.08, 0.24, 0.3, 2, 0.02), mat('#ffffff', 0.6));
    mk('backpack', new RoundedBoxGeometry(0.28, 0.32, 0.17, 2, 0.03).translate(0, 0, -0.17), mat('#ffffff', 0.5));
    mk('cap', new THREE.SphereGeometry(0.118, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5).scale(1, 0.8, 1.05).translate(0, 0.15, 0), mat('#f5d21c', 0.6));
    mk('phone', new THREE.BoxGeometry(0.07, 0.13, 0.012), mat('#111', 0.3), false);
    mk('umbrella', new THREE.ConeGeometry(0.55, 0.26, 16, 1, true), new THREE.MeshStandardMaterial({ color: '#ffffff', side: THREE.DoubleSide, roughness: 0.6 }));
    mk('shaft', new THREE.CylinderGeometry(0.01, 0.01, 0.9, 5), mat('#333'), false);

    this.looks = peds.peds.map(lookOf);
    const c = new THREE.Color();
    const P = this.parts;
    peds.peds.forEach((p, i) => {
      const L = this.looks[i];
      const top = L.jacket ? shade(p.shirt, 0.75) : p.shirt;
      for (const k of ['pelvis', 'thighL', 'thighR', 'shinL', 'shinR'] as const) P[k].setColorAt(i, c.set(p.trousers));
      P.torso.setColorAt(i, c.set(top));
      P.upperArmL.setColorAt(i, c.set(top));
      P.upperArmR.setColorAt(i, c.set(top));
      const fore = L.jacket || p.kind === 'elderly' ? top : L.skin;
      P.lowerArmL.setColorAt(i, c.set(fore));
      P.lowerArmR.setColorAt(i, c.set(fore));
      for (const k of ['neck', 'head', 'handL', 'handR', 'nose'] as const) P[k].setColorAt(i, c.set(L.skin));
      P.eyes.setColorAt(i, c.set('#1a1410'));
      P.coat.setColorAt(i, c.set(top));
      for (const k of ['hairShort', 'hairLong', 'hairBun'] as const) P[k].setColorAt(i, c.set(L.hair));
      P.footL.setColorAt(i, c.set(L.shoes));
      P.footR.setColorAt(i, c.set(L.shoes));
      P.skirt.setColorAt(i, c.set(p.trousers === '#22262c' ? '#6b4f7a' : p.trousers));
      P.bag.setColorAt(i, c.set(i % 2 ? '#6b4a2e' : '#222'));
      P.backpack.setColorAt(i, c.set(p.kind === 'child' ? RANDOSERU[i % RANDOSERU.length] : '#2d3540'));
      P.cap.setColorAt(i, c.set('#f5d21c'));
      P.umbrella.setColorAt(i, c.set(UMBRELLA[i % UMBRELLA.length]));
      P.phone.setColorAt(i, c.set('#111111'));
      P.shaft.setColorAt(i, c.set('#333333'));
    });
  }

  private set(name: PartName, i: number, m: THREE.Matrix4) {
    this.parts[name].setMatrixAt(i, m);
  }

  private hide(name: PartName, i: number) {
    this.parts[name].setMatrixAt(i, this.hidden);
  }

  /** child = parent · T(x,y,z) · R(rx, ry, rz) */
  private joint(parent: THREE.Matrix4, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, out = this.pool[this.poolIdx++ % this.pool.length]): THREE.Matrix4 {
    this.e.set(rx, ry, rz, 'YXZ');
    this.q.setFromEuler(this.e);
    this.tmp.compose(this.v.set(x, y, z), this.q, this.one);
    return out.multiplyMatrices(parent, this.tmp);
  }

  update(alpha: number, dt = 1 / 60): void {
    this.time += dt;
    const P = this.parts;
    const peds = this.peds.peds;
    for (let i = 0; i < peds.length; i++) {
      const p = peds[i];
      const L = this.looks[i];
      this.poolIdx = 0;
      const x = p.prev.x + (p.pose.x - p.prev.x) * alpha;
      const z = p.prev.z + (p.pose.z - p.prev.z) * alpha;
      const pathYaw = p.prev.yaw + wrapAngle(p.pose.yaw - p.prev.yaw) * alpha;
      // Turn at a human rate (about 200°/s walking, slower when standing).
      const prevShown = this.shownYaw[i] ?? pathYaw;
      const maxTurn = (p.mode === 'wait' ? 2.0 : 3.5) * dt;
      const dy = wrapAngle(pathYaw - prevShown);
      const jumped = Math.hypot(p.pose.x - p.prev.x, p.pose.z - p.prev.z) > 2;
      const yaw = p.fall > 0.01 || jumped ? pathYaw : prevShown + Math.max(-maxTurn, Math.min(maxTurn, dy));
      this.shownYaw[i] = yaw;
      const k = p.height / 1.72;
      const child = p.kind === 'child';
      const elderly = p.kind === 'elderly';
      const moving = !p.blocked && (p.mode === 'walk' || p.mode === 'cross' || p.mode === 'return' || p.mode === 'bridge' || (p.mode === 'dart' && !!p.dart?.go && p.dart.pause === 0));
      const ph = p.phase;
      // Slight personal variation in stride so a crowd does not move in lockstep.
      const amp = moving ? (elderly ? 0.28 : child ? 0.5 : 0.42) * (0.9 + ((p.id * 7) % 5) * 0.05) : 0;
      const sinP = Math.sin(ph);
      const idle = !moving && p.fall < 0.05;
      const t = this.time + p.id * 1.7;

      // Ground: in the carriageway while crossing / after an incident, else kerb height.
      const onRoad = (p.mode === 'dart' && !!p.dart?.go) || p.mode === 'cross' || p.mode === 'down' || p.mode === 'stagger' || p.mode === 'rising' || (p.mode === 'return' && p.crossing !== null);
      // On a footbridge's stairs or deck: raised by their height above the pavement.
      const groundY = (onRoad ? 0 : CURB_HEIGHT) + p.elev;
      const hipH = 0.9;
      const bob = moving ? Math.abs(Math.cos(ph)) * 0.035 - 0.01 : 0;
      const sway = moving ? Math.sin(ph) * 0.025 : idle ? Math.sin(t * 0.7) * 0.015 : 0;
      const twist = moving ? sinP * 0.12 : 0;
      const stoop = elderly ? 0.18 : 0;
      const stagger = p.mode === 'stagger' ? Math.max(0, 1 - p.modeTime / 1.2) : 0;

      // Root: position, heading, scale; falling rotates the whole body.
      const fallYaw = p.fall > 0 ? p.fallYaw : yaw;
      this.e.set(0, p.fall > 0.01 ? fallYaw : yaw, 0, 'YXZ');
      this.q.setFromEuler(this.e);
      this.M.compose(this.v.set(x, groundY, z), this.q, this.scaleV.set(k, k, k));
      const fallAng = p.fall * (Math.PI / 2 - 0.08);
      const pelvis = this.joint(this.M, 0, hipH * (1 - p.fall * 0.88) + bob, 0, fallAng - stagger * 0.25, twist, sway);
      this.set('pelvis', i, pelvis);

      // Legs.
      const legs: ['L' | 'R', number][] = [
        ['L', 1],
        ['R', -1],
      ];
      for (const [s, side] of legs) {
        // Leg phase θ: foot forward when sin θ > 0 (negative hip angle = forward). Swing runs from
        // θ = −π/2 (toe-off, leg behind) to +π/2 (heel strike); stance from +π/2 round to 3π/2.
        const th = ph + (side > 0 ? 0 : Math.PI);
        const legPh = Math.sin(th);
        let hip = -legPh * amp;
        // Knee: big flexion early in swing (foot clears the ground), a small cushioning bend just
        // after heel strike, nearly straight at mid-stance — the shape of a real gait curve.
        const swingK = Math.exp(-(wrapAngle(th + 0.3) ** 2) / (2 * 0.6 * 0.6));
        const loadK = Math.exp(-(wrapAngle(th - Math.PI / 2 - 0.5) ** 2) / (2 * 0.35 * 0.35));
        let knee = moving ? 0.05 + swingK * amp * 2.3 + loadK * amp * 0.45 : 0.04;
        // Ankle: toes up at heel strike, push off (toes down) as the leg trails behind.
        const ankle = moving
          ? -0.18 * Math.exp(-(wrapAngle(th - Math.PI / 2) ** 2) / 0.12) + 0.35 * Math.exp(-(wrapAngle(th + Math.PI / 2 + 0.25) ** 2) / 0.1)
          : 0;
        if (p.fall > 0.5) {
          hip = 0.1 * side;
          knee = 0.3 + 0.2 * side;
        }
        if (idle && side < 0) knee = 0.06 + Math.max(0, Math.sin(t * 0.7)) * 0.08; // weight shift
        const thigh = this.joint(pelvis, side * 0.095, -0.02, 0, hip, 0, side * 0.02);
        this.set(`thigh${s}`, i, thigh);
        const shin = this.joint(thigh, 0, -0.44, 0, knee);
        this.set(`shin${s}`, i, shin);
        const foot = this.joint(shin, 0, -0.43, 0, -(hip + knee) * 0.85 + ankle);
        this.set(`foot${s}`, i, foot);
      }
      if (L.skirt) this.set('skirt', i, this.joint(pelvis, 0, 0.05, 0));
      else this.hide('skirt', i);
      if (L.jacket && !L.skirt && p.kind !== 'child') this.set('coat', i, this.joint(pelvis, 0, 0.06, 0));
      else this.hide('coat', i);

      // Upper body.
      const torso = this.joint(pelvis, 0, 0.04, 0, stoop + (moving ? 0.04 : 0) + stagger * 0.35, -twist * 1.6, -sway * 0.6);
      this.set('torso', i, torso);
      const neck = this.joint(torso, 0, 0.57, 0.01, elderly ? 0.15 : 0);
      this.set('neck', i, neck);
      // Waiting at the kerb: look right, left, right again (traffic comes from the right first in Japan).
      // Crossing: quick glances; idle elsewhere: an occasional look around; walking: slight head turn.
      const waiting = p.mode === 'wait';
      const scan = Math.sin(t * 1.1);
      const lookYaw = waiting
        ? (L.phone && Math.sin(t * 0.2) > 0.2 ? 0 : -Math.sign(scan) * Math.min(1, Math.abs(scan) * 1.6) * 0.85)
        : p.mode === 'cross'
          ? Math.sin(t * 0.9) * 0.45 * (Math.sin(t * 0.37) > 0 ? 1 : 0)
          : idle
            ? Math.sin(t * 0.35) * 0.55 * (Math.sin(t * 0.13) > 0.3 ? 1 : 0)
            : twist * 0.8 + Math.sin(t * 0.21) * 0.18 * (Math.sin(t * 0.09) > 0.6 ? 1 : 0);
      const headPitch = L.phone && idle && !(waiting && Math.sin(t * 0.2) <= 0.2) ? 0.45 : 0;
      const head = this.joint(neck, 0, 0.09, 0, headPitch, lookYaw, 0);
      const headM = child ? this.joint(head, 0, 0, 0).multiply(this.childHead) : head;
      this.set('head', i, headM);
      this.set('eyes', i, headM);
      this.set('nose', i, headM);
      this.set('hairShort', i, headM);
      if (L.hairStyle === 1 && !child) this.set('hairLong', i, headM);
      else this.hide('hairLong', i);
      if (L.hairStyle === 2 && !child) this.set('hairBun', i, headM);
      else this.hide('hairBun', i);
      if (child) this.set('cap', i, headM);
      else this.hide('cap', i);

      const umbrella = this.rain && i % 4 !== 0 && p.fall < 0.1;
      const phone = L.phone && idle && !umbrella;
      for (const [s, side] of legs) {
        // Arms swing opposite the same-side leg (left arm forward with the right leg), lagging a little,
        // and the elbow bends more on the forward swing.
        const armPh = Math.sin(ph + (side > 0 ? 0 : Math.PI) - 0.25);
        let shoulder = armPh * amp * 0.7 + (moving ? 0.03 : 0.04);
        let elbow = -(0.22 + (moving ? Math.max(0, -armPh) * 0.45 : 0.05));
        let spread = side * 0.08;
        if (umbrella && side < 0) {
          shoulder = -0.9;
          elbow = -1.1;
          spread = -0.25;
        }
        if (phone && side < 0) {
          shoulder = -0.55;
          elbow = -1.35;
          spread = 0.25;
        }
        if (p.fall > 0.5) {
          shoulder = -2.6;
          elbow = -0.3;
          spread = side * 0.5;
        } else if (stagger > 0) {
          shoulder = -1.2 * stagger;
          spread = side * 0.6 * stagger;
        }
        const up = this.joint(torso, side * 0.19, 0.5, 0, shoulder, 0, spread);
        this.set(`upperArm${s}`, i, up);
        const low = this.joint(up, 0, -0.3, 0, elbow);
        this.set(`lowerArm${s}`, i, low);
        const hand = this.joint(low, 0, -0.27, 0);
        this.set(`hand${s}`, i, hand);
        if (side < 0) {
          if (phone) this.set('phone', i, this.joint(hand, 0, -0.06, 0.03, -0.3));
          else this.hide('phone', i);
          if (umbrella) {
            this.set('shaft', i, this.joint(hand, 0, 0.42, 0, 0, 0, 0));
            this.set('umbrella', i, this.joint(hand, 0, 0.88, 0));
          } else {
            this.hide('shaft', i);
            this.hide('umbrella', i);
          }
        }
      }
      if (L.bag === 1 && p.fall < 0.5) this.set('bag', i, this.joint(torso, 0.22, 0.12, 0, 0, 0, 0.05));
      else this.hide('bag', i);
      if (L.bag === 2) this.set('backpack', i, this.joint(torso, 0, 0.32, 0));
      else this.hide('backpack', i);
    }
    for (const im of Object.values(P)) im.instanceMatrix.needsUpdate = true;
  }
}

function shade(hex: string, f: number): string {
  const c = new THREE.Color(hex).multiplyScalar(f);
  return `#${c.getHexString()}`;
}

import type { ObstacleTag, SpatialHash } from '../physics/collision';
import type { CrosswalkGeometry, RoadNetwork } from '../maps/RoadNetwork';
import { cornerArc, leftOf } from '../maps/RoadNetwork';
import type { SignalController, SignalGroup } from '../traffic-lights/SignalController';
import { PushButtonSignal } from '../traffic-lights/PushButtonSignal';
import { makePolyline, projectOnPolyline, samplePolyline, type PathPose, type Polyline } from '../traffic/polyline';
import { SeededRandom } from '../../utils/rng';
import { type Vec2, add, dot, scale, sub } from '../../utils/math';
import { footbridgeRoute, footbridgeSolids, stairFoot, type FootbridgeProp, type RoutePoint } from '../world/footbridge';

export type PedSignal = 'walk' | 'flash' | 'dont_walk';

interface SidewalkPath extends Polyline {
  id: number;
  closed: boolean;
}

/** A pedestrian crossing as seen by pedestrians: two kerb ends joined to sidewalk paths. */
export interface CrossingLink {
  crosswalk: CrosswalkGeometry;
  ends: { kerb: Vec2; path: number; s: number }[];
  /** Signalised crossings: controller and the group whose green lets pedestrians walk. */
  signal: { intersectionId: string; group: SignalGroup } | null;
}

/**
 * walk / wait / cross: normal behaviour. stagger: pushed at low speed;
 * down: knocked over (sliding, then lying); rising: getting up; return:
 * walking back to the sidewalk after an incident. bridge: walking over a footbridge (歩道橋): up the
 * stairs, across the deck, down the other side. dart: staged by the reaction test: a child at the kerb
 * who runs into the road after a ball, picks it up and goes back.
 */
export type PedMode = 'walk' | 'wait' | 'cross' | 'stagger' | 'down' | 'rising' | 'return' | 'bridge' | 'dart';
/** Age group: child (~6–12), teen (~13–19), adult (20–64), elderly (65+). */
export type PedKind = 'child' | 'teen' | 'adult' | 'elderly';
export type PedGender = 'female' | 'male';

export const PED_RADIUS = 0.28;
const POLE_TAGS = new Set<ObstacleTag>(['pole', 'signal_pole', 'sign', 'tree']);
/** Held up by a vehicle: wait this long, then step sideways round it (s, m/s). */
const SIDESTEP_AFTER = 1.5;
const SIDESTEP_SPEED = 0.7;
/** No room to step round after this long: squeeze past (otherwise a car waiting for them and they wait for ever). */
const SQUEEZE_AFTER = 5;
/** A child running after a ball (m/s). */
export const DART_SPEED = 3.2;
/** Usual sideways spread on the pavement, and how far someone steps out to get round a vehicle (m). */
const WALK_OFFSET = 0.45;
const WALK_SIDESTEP_MAX = 1.1;
export const PED_MASS = { adult: 70, teen: 58, child: 30, elderly: 62 } as const;

/**
 * Behavioural traits drawn per pedestrian from their age group and gender. Values follow common
 * findings in pedestrian research (e.g. younger people and men cross against the signal more
 * often and accept shorter gaps; older people walk slower and choose longer gaps; children are
 * impulsive and judge vehicle speed poorly; phone use delays starting and reduces checking).
 * They are plausible simulation settings, not measured data.
 */
export interface PedTraits {
  /** Seconds a pedestrian will wait at a red light before they might cross anyway. */
  patience: number;
  /** Probability, once patience runs out, of crossing against the red when no car is close. */
  redRisk: number;
  /** Shortest time gap to an approaching vehicle they accept at an unsignalised crossing (s). */
  gapS: number;
  /** Delay before starting to cross after the WALK signal (s). */
  reaction: number;
  /** Looking at a phone: slower, later to react, checks traffic less. */
  distracted: boolean;
  /** Children: may run onto an unsignalised crossing without looking. */
  dashChance: number;
  /** Speed factor when in a hurry on the crossing (flashing / red). */
  hurry: number;
}

/** A behaviour by a pedestrian that researchers may want to relate to the driver's response. */
export interface PedBehaviourEvent {
  type: 'ped_red_light_cross' | 'ped_flash_start' | 'ped_no_look_cross' | 'ped_distracted_cross';
  pedId: number;
  kind: PedKind;
  gender: PedGender;
  x: number;
  z: number;
  t: number;
}

export interface Pedestrian {
  id: number;
  mode: PedMode;
  path: number;
  s: number;
  dir: 1 | -1;
  speed: number;
  offset: number;
  pose: PathPose;
  prev: PathPose;
  shirt: string;
  trousers: string;
  height: number;
  phase: number; // walk-cycle phase (rad)
  crossing: { link: number; from: number; t: number } | null;
  cooldown: number;
  waitTime: number;
  kind: PedKind;
  gender: PedGender;
  traits: PedTraits;
  /** Decided at the kerb: will this person cross on red if they get impatient? */
  willRisk: boolean;
  /** Time since the WALK signal came on while waiting (s). */
  react: number;
  /** Crossing against the signal / without looking (runs or hurries). */
  rushing: boolean;
  /** Appearance variant seed (hair, clothing, accessories). */
  look: number;
  /** Velocity while being pushed / sliding (m/s, world). */
  vel: Vec2;
  /** Time spent in the current incident mode (s). */
  modeTime: number;
  /** Mode to resume after a stagger. */
  resume: PedMode | null;
  /** 0 = upright, 1 = lying (render blend). */
  fall: number;
  fallYaw: number;
  /** True when blocked by a vehicle this step (stands still). */
  blocked: boolean;
  /** How long the pedestrian has been held up by a vehicle in their way (s): after a moment they step round it. */
  blockedFor: number;
  /** Height above the pavement (m): > 0 on a footbridge's stairs or deck. */
  elev: number;
  /** Walking over a footbridge: the route and the distance along it (horizontal metres). */
  bridge: { pts: RoutePoint[]; cum: number[]; d: number } | null;
  /** Staged run into the road (reaction test): waiting at the kerb until `go`. */
  dart?: { out: Vec2; go: boolean; pause: number } | null;
}

/** Up on a footbridge (above the traffic): not in the road, cannot be hit by or block a vehicle. */
export const aboveRoad = (p: Pedestrian): boolean => p.elev > 1;
/** Chance someone walking past a footbridge's stairs uses it to cross the road. */
const BRIDGE_CHANCE = 0.55;

export interface VehicleState2D {
  pos: Vec2;
  /** World velocity. */
  vel: Vec2;
}

const SHIRTS = ['#f2f2f2', '#2b3a55', '#7a2e2e', '#3f5f45', '#d9c38f', '#5a5a5a', '#9fb7d1', '#c76b3c', '#1e1e1e', '#e8b7c0'];
const TROUSERS = ['#22262c', '#3b4552', '#6b5b45', '#2d2d2d', '#45506b'];

/**
 * Pedestrians walking along sidewalk centrelines, choosing to cross at
 * crosswalks. Signalised crossings follow pedestrian signals (walk while the
 * parallel vehicle group is green, flashing in the last 6 s); unsignalised
 * crossings use gap acceptance against approaching vehicles.
 */
export class PedestrianSystem {
  readonly paths: SidewalkPath[] = [];
  readonly links: CrossingLink[] = [];
  readonly peds: Pedestrian[] = [];
  private rng: SeededRandom;
  private busy = new Map<string, boolean>();

  constructor(
    readonly network: RoadNetwork,
    count: number,
    seed: number,
    private readonly crossingProbability: number,
  ) {
    this.rng = new SeededRandom(seed);
    this.buildPaths();
    this.buildLinks();
    const total = this.paths.reduce((a, p) => a + p.length, 0);
    for (let i = 0; i < count && total > 0; i++) {
      let r = this.rng.range(0, total);
      let path = this.paths[0];
      for (const p of this.paths) {
        r -= p.length;
        if (r <= 0) {
          path = p;
          break;
        }
      }
      const s = this.rng.range(0, path.length);
      // Japanese street mix: many older people (~29 % of Japan is 65+), school children and teens.
      const kr = this.rng.next();
      const kind: PedKind = kr < 0.13 ? 'child' : kr < 0.25 ? 'teen' : kr < 0.47 ? 'elderly' : 'adult';
      const gender: PedGender = this.rng.chance(0.5) ? 'female' : 'male';
      const traits = this.traitsFor(kind, gender);
      const ped: Pedestrian = {
        id: i,
        mode: 'walk',
        path: path.id,
        s,
        dir: this.rng.chance(0.5) ? 1 : -1,
        speed: this.walkSpeed(kind, gender) * (traits.distracted ? 0.88 : 1),
        offset: this.rng.range(-0.45, 0.45),
        pose: { x: 0, z: 0, yaw: 0 },
        prev: { x: 0, z: 0, yaw: 0 },
        shirt: this.rng.pick(SHIRTS),
        trousers: this.rng.pick(TROUSERS),
        height: this.heightOf(kind, gender),
        phase: this.rng.range(0, Math.PI * 2),
        crossing: null,
        cooldown: this.rng.range(0, 10),
        waitTime: 0,
        kind,
        gender,
        traits,
        willRisk: false,
        react: 0,
        rushing: false,
        look: this.rng.int(0, 1_000_000),
        vel: { x: 0, z: 0 },
        modeTime: 0,
        resume: null,
        fall: 0,
        fallYaw: 0,
        blocked: false,
        blockedFor: 0,
        elev: 0,
        bridge: null,
      };
      this.placeOnPath(ped);
      ped.prev = { ...ped.pose };
      this.peds.push(ped);
    }
  }

  private buildPaths(): void {
    for (const b of this.network.blocks) {
      const sw = b.sidewalk;
      const x0 = b.min.x + sw.minX / 2;
      const x1 = b.max.x - sw.maxX / 2;
      const z0 = b.min.z + sw.minZ / 2;
      const z1 = b.max.z - sw.maxZ / 2;
      if (sw.minX && sw.maxX && sw.minZ && sw.maxZ) {
        // Round each corner the kerb is rounded at, staying in the middle of the pavement.
        const round = (x: number, z: number, xFirst: boolean): Vec2[] => {
          const c = this.network.corners.find((k) => Math.hypot(k.centre.x - x, k.centre.z - z) < k.r * 1.5 && k.sx * (k.centre.x - x) > 0 && k.sz * (k.centre.z - z) > 0);
          if (!c) return [{ x, z }];
          const arc = cornerArc(c, Math.abs(c.centre.x - x), Math.abs(c.centre.z - z), 5);
          return xFirst ? arc : arc.reverse();
        };
        const pts = [...round(x0, z0, false), ...round(x1, z0, true), ...round(x1, z1, false), ...round(x0, z1, true)];
        this.addPath([...pts, pts[0]], true);
        continue;
      }
      const ax0 = b.min.x + 1;
      const ax1 = b.max.x - 1;
      const az0 = b.min.z + 1;
      const az1 = b.max.z - 1;
      if (sw.minZ) this.addPath([{ x: ax0, z: z0 }, { x: ax1, z: z0 }], false);
      if (sw.maxZ) this.addPath([{ x: ax0, z: z1 }, { x: ax1, z: z1 }], false);
      if (sw.minX) this.addPath([{ x: x0, z: az0 }, { x: x0, z: az1 }], false);
      if (sw.maxX) this.addPath([{ x: x1, z: az0 }, { x: x1, z: az1 }], false);
    }
  }

  private addPath(points: Vec2[], closed: boolean): void {
    const p = makePolyline(points);
    if (p.length < 5) return;
    this.paths.push({ ...p, id: this.paths.length, closed });
  }

  private buildLinks(): void {
    for (const c of this.network.crosswalks) {
      const road = this.network.road(c.roadId);
      const l = leftOf(c.roadDir);
      const ends: CrossingLink['ends'] = [];
      for (const side of [1, -1]) {
        const onWalk = add(c.center, scale(l, side * (c.halfSpan + road.def.sidewalkWidth / 2)));
        let best: { path: number; s: number; d: number } | null = null;
        for (const p of this.paths) {
          const pr = projectOnPolyline(p, onWalk);
          if (pr.dist < 1.2 && (!best || pr.dist < best.d)) best = { path: p.id, s: pr.s, d: pr.dist };
        }
        if (!best) break;
        ends.push({ kerb: add(c.center, scale(l, side * (c.halfSpan + 0.35))), path: best.path, s: best.s });
      }
      if (ends.length !== 2) continue;
      let signal: CrossingLink['signal'] = null;
      if (!c.midblock) {
        const ap = this.network.approaches.find((a) => a.roadId === c.roadId && a.intersectionId === c.intersectionId && a.control === 'signal');
        if (ap?.signalGroup) signal = { intersectionId: ap.intersectionId, group: ap.signalGroup === 'A' ? 'B' : 'A' };
      } else if (c.pushButton) {
        // 押しボタン式信号: the pedestrian phase is group B of the crossing's own controller.
        signal = { intersectionId: c.id, group: 'B' };
      }
      this.links.push({ crosswalk: c, ends, signal });
    }
  }

  /**
   * Where the pedestrian signal pole for end `e` of a signalised crossing stands: just behind the far
   * kerb, beside the crosswalk. Shared by the renderer and the collision world so the pole is solid.
   */
  static signalPolePos(link: CrossingLink, e: number): Vec2 {
    const here = link.ends[e].kerb;
    const there = link.ends[1 - e].kerb;
    const len = Math.hypot(there.x - here.x, there.z - here.z);
    const k = 0.6 / len;
    const w = link.crosswalk.width / 2 + 0.5;
    return { x: there.x + (there.x - here.x) * k + link.crosswalk.roadDir.x * w, z: there.z + (there.z - here.z) * k + link.crosswalk.roadDir.z * w };
  }

  /** Pedestrian signal aspect for a link at simulation time t. */
  signalFor(link: CrossingLink, signals: Map<string, SignalController>, t: number): PedSignal | null {
    if (!link.signal) return null;
    const ctrl = signals.get(link.signal.intersectionId);
    if (!ctrl) return null;
    if (ctrl.aspect(link.signal.group, t) !== 'green') return 'dont_walk';
    return ctrl.timeToChange(link.signal.group, t) > 6 ? 'walk' : 'flash';
  }

  crosswalkBusy(id: string): boolean {
    return this.busy.get(id) ?? false;
  }

  private placeOnPath(p: Pedestrian): void {
    const path = this.paths[p.path];
    samplePolyline(path, p.s, p.pose);
    const yaw = p.pose.yaw + (p.dir < 0 ? Math.PI : 0);
    const l = leftOf({ x: Math.sin(p.pose.yaw), z: Math.cos(p.pose.yaw) });
    p.pose.x += l.x * p.offset;
    p.pose.z += l.z * p.offset;
    p.pose.yaw = yaw;
  }

  update(
    dt: number,
    simTime: number,
    signals: Map<string, SignalController>,
    vehicles: VehicleState2D[],
    vehicleBoxes: { center: Vec2; halfU: number; halfV: number; yaw: number }[] = [],
  ): void {
    this.boxes = vehicleBoxes;
    for (const p of this.peds) {
      p.prev.x = p.pose.x;
      p.prev.z = p.pose.z;
      p.prev.yaw = p.pose.yaw;
    }
    for (const p of this.peds) {
      p.cooldown = Math.max(0, p.cooldown - dt);
      p.modeTime += dt;
      switch (p.mode) {
        case 'walk':
          this.walk(p, dt);
          break;
        case 'wait':
          this.waitAtKerb(p, dt, simTime, signals, vehicles);
          break;
        case 'cross':
          this.cross(p, dt, simTime, signals);
          break;
        case 'bridge':
          this.overBridge(p, dt);
          break;
        case 'dart':
          this.runOut(p, dt);
          break;
        default:
          this.incident(p, dt);
      }
      if (p.mode === 'walk' || p.mode === 'wait') {
        this.clearPoles(p);
        this.clearSolids(p);
      }
      p.fall = p.mode === 'down' ? Math.min(1, p.fall + dt * 3.5) : p.mode === 'rising' ? Math.max(0, p.fall - dt * 0.8) : Math.max(0, p.fall - dt * 3);
    }
    this.busy.clear();
    for (const p of this.peds) {
      if (p.crossing && (p.mode === 'cross' || (p.mode === 'wait' && !this.links[p.crossing.link].signal))) {
        this.busy.set(this.links[p.crossing.link].crosswalk.id, true);
      }
      // Anyone lying or getting up in the carriageway blocks the crossing they are on (or the road).
      if ((p.mode === 'down' || p.mode === 'rising' || p.mode === 'stagger') && p.crossing) {
        this.busy.set(this.links[p.crossing.link].crosswalk.id, true);
      }
    }
  }

  private boxes: { center: Vec2; halfU: number; halfV: number; yaw: number }[] = [];

  /**
   * Solid street furniture (signal poles, street lights, utility poles, trees, signs) people walk round,
   * kept in a small grid of its own (2 m cells) so the per-step check allocates nothing.
   */
  private poles: Map<number, { x: number; z: number; r: number }[]> | null = null;
  private static readonly POLE_CELL = 2;
  private static poleKey(i: number, j: number): number {
    return (i + 4096) * 8192 + (j + 4096);
  }
  setPoles(hash: SpatialHash): void {
    const grid = new Map<number, { x: number; z: number; r: number }[]>();
    const cs = PedestrianSystem.POLE_CELL;
    for (const o of hash.all) {
      if (o.shape.kind !== 'circle' || !POLE_TAGS.has(o.tag)) continue;
      // Listed in every cell it can push a walker in (pole radius + walker < one cell), so a step looks up one cell.
      const pole = { x: o.shape.center.x, z: o.shape.center.z, r: o.shape.radius };
      const ci = Math.floor(pole.x / cs);
      const cj = Math.floor(pole.z / cs);
      for (let i = ci - 1; i <= ci + 1; i++) {
        for (let j = cj - 1; j <= cj + 1; j++) {
          const k = PedestrianSystem.poleKey(i, j);
          (grid.get(k) ?? grid.set(k, []).get(k)!).push(pole);
        }
      }
    }
    this.poles = grid;
  }

  /** Footbridges: where people step on (each staircase foot) and the solid stairs / columns on the pavement. */
  private bridges: { prop: FootbridgeProp; feet: [Vec2, Vec2] }[] = [];
  private solids: { center: Vec2; halfU: number; halfV: number; yaw: number }[] = [];
  setFootbridges(props: FootbridgeProp[]): void {
    this.bridges = props.map((prop) => ({ prop, feet: [stairFoot(prop, 1), stairFoot(prop, -1)] }));
    this.solids = props.flatMap(footbridgeSolids);
  }

  /** Keep pavement walkers out of solid structures (a footbridge's stairs and columns): they walk round them. */
  private clearSolids(p: Pedestrian): void {
    for (const b of this.solids) {
      const dx = p.pose.x - b.center.x;
      const dz = p.pose.z - b.center.z;
      if (dx * dx + dz * dz > (b.halfU + 2) * (b.halfU + 2)) continue;
      const f = { x: Math.sin(b.yaw), z: Math.cos(b.yaw) };
      const l = { x: Math.cos(b.yaw), z: -Math.sin(b.yaw) };
      const u = dx * f.x + dz * f.z;
      const v = dx * l.x + dz * l.z;
      const mU = b.halfU + PED_RADIUS + 0.05;
      const mV = b.halfV + PED_RADIUS + 0.05;
      if (Math.abs(u) >= mU || Math.abs(v) >= mV) continue;
      // Step out across the box's short side (sideways on the pavement), or off its end if that is nearer.
      let push: Vec2;
      if (mV - Math.abs(v) <= mU - Math.abs(u)) {
        const k = (Math.sign(v) || 1) * mV - v;
        push = { x: l.x * k, z: l.z * k };
      } else {
        const k = (Math.sign(u) || 1) * mU - u;
        push = { x: f.x * k, z: f.z * k };
      }
      p.pose.x += push.x;
      p.pose.z += push.z;
      if (p.mode === 'walk') {
        // Keep the new line on the pavement (the offset relaxes back once past the structure).
        const tmp = { x: 0, z: 0, yaw: 0 };
        samplePolyline(this.paths[p.path], p.s, tmp);
        const left = leftOf({ x: Math.sin(tmp.yaw), z: Math.cos(tmp.yaw) });
        p.offset = Math.max(-1.6, Math.min(1.6, p.offset + push.x * left.x + push.z * left.z));
      }
    }
  }

  /** Walking along a sidewalk past the foot of a footbridge's stairs: maybe go over it. */
  private maybeTakeBridge(p: Pedestrian): boolean {
    for (const b of this.bridges) {
      for (let e = 0; e < 2; e++) {
        const foot = b.feet[e];
        // Anyone passing within a few metres of the foot of the stairs (the pavement is several metres wide).
        if (Math.hypot(p.pose.x - foot.x, p.pose.z - foot.z) > 3.2) continue;
        p.cooldown = 12;
        if (!this.rng.chance(BRIDGE_CHANCE)) return false;
        const pts = footbridgeRoute(b.prop, e === 0 ? 1 : -1);
        // Start from where they are, then step to the foot of the stairs.
        pts.unshift({ x: p.pose.x, z: p.pose.z, h: 0 });
        const cum = [0];
        for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z));
        p.bridge = { pts, cum, d: 0 };
        p.mode = 'bridge';
        p.modeTime = 0;
        return true;
      }
    }
    return false;
  }

  /** Up the stairs (slower), across the deck, down the far stairs, then back onto the nearest sidewalk. */
  private overBridge(p: Pedestrian, dt: number): void {
    const b = p.bridge!;
    const total = b.cum[b.cum.length - 1];
    let i = 0;
    while (i < b.cum.length - 2 && b.cum[i + 1] <= b.d) i++;
    const a = b.pts[i];
    const c = b.pts[i + 1];
    const seg = b.cum[i + 1] - b.cum[i];
    const stairs = seg > 0.01 && Math.abs(c.h - a.h) / seg > 0.2;
    const v = p.speed * (stairs ? (c.h > a.h ? 0.55 : 0.7) : 1);
    b.d = Math.min(total, b.d + v * dt);
    p.phase += (v * dt * 2 * Math.PI) / (strideOf(p) * (stairs ? 0.6 : 1));
    // Position on the current segment.
    while (i < b.cum.length - 2 && b.cum[i + 1] <= b.d) i++;
    const A = b.pts[i];
    const C = b.pts[i + 1];
    const L = b.cum[i + 1] - b.cum[i];
    const t = L > 1e-6 ? (b.d - b.cum[i]) / L : 1;
    p.pose.x = A.x + (C.x - A.x) * t;
    p.pose.z = A.z + (C.z - A.z) * t;
    p.elev = A.h + (C.h - A.h) * t;
    if (L > 1e-6) p.pose.yaw = Math.atan2(C.x - A.x, C.z - A.z);
    if (b.d < total) return;
    // Down on the far pavement: carry on along the nearest sidewalk path.
    p.elev = 0;
    p.bridge = null;
    p.mode = 'walk';
    p.cooldown = 15;
    const here = { x: p.pose.x, z: p.pose.z };
    let best: { path: number; s: number; d: number } | null = null;
    for (const path of this.paths) {
      const pr = projectOnPolyline(path, here);
      if (!best || pr.dist < best.d) best = { path: path.id, s: pr.s, d: pr.dist };
    }
    if (!best) return;
    p.path = best.path;
    p.s = best.s;
    const tmp = { x: 0, z: 0, yaw: 0 };
    samplePolyline(this.paths[p.path], p.s, tmp);
    const fwd = { x: Math.sin(tmp.yaw), z: Math.cos(tmp.yaw) };
    // Keep walking the way they came off the stairs.
    p.dir = fwd.x * Math.sin(p.pose.yaw) + fwd.z * Math.cos(p.pose.yaw) >= 0 ? 1 : -1;
    const left = leftOf(fwd);
    p.offset = Math.max(-1.6, Math.min(1.6, (here.x - tmp.x) * left.x + (here.z - tmp.z) * left.z));
  }

  /** Reaction test: make sure at least `n` of the pedestrians are children (call before anything is drawn). */
  ensureChildren(n: number): void {
    let have = this.peds.filter((p) => p.kind === 'child').length;
    for (const p of this.peds) {
      if (have >= n) return;
      if (p.kind === 'child') continue;
      p.kind = 'child';
      p.traits = this.traitsFor('child', p.gender);
      p.height = this.heightOf('child', p.gender);
      p.speed = this.walkSpeed('child', p.gender);
      have++;
    }
  }

  /**
   * Reaction test: bring a child to `kerb`, ready to run to `out`. Takes someone the driver cannot be
   * looking at (far away, or behind); returns the pedestrian's index, or null if there is nobody.
   */
  stageChild(kerb: Vec2, out: Vec2, driver: Vec2): number | null {
    let best = -1;
    let far = 70;
    this.peds.forEach((p, i) => {
      if (p.kind !== 'child' || (p.mode !== 'walk' && p.mode !== 'wait')) return;
      const d = Math.hypot(p.pose.x - driver.x, p.pose.z - driver.z);
      if (d > far) {
        far = d;
        best = i;
      }
    });
    if (best < 0) return null;
    const p = this.peds[best];
    p.mode = 'dart';
    p.crossing = null;
    p.bridge = null;
    p.elev = 0;
    p.offset = 0;
    p.dart = { out: { ...out }, go: false, pause: 0 };
    p.pose.x = p.prev.x = kerb.x;
    p.pose.z = p.prev.z = kerb.z;
    p.pose.yaw = p.prev.yaw = Math.atan2(out.x - kerb.x, out.z - kerb.z);
    // From here on this child belongs to the pavement they stand on.
    let near = Infinity;
    for (const path of this.paths) {
      const pr = projectOnPolyline(path, kerb);
      if (pr.dist < near) {
        near = pr.dist;
        p.path = path.id;
        p.s = pr.s;
      }
    }
    return best;
  }

  /** `run`: off into the road. Otherwise the child just walks on along the pavement. */
  releaseChild(i: number, run = false): void {
    const p = this.peds[i];
    if (p.mode !== 'dart' || !p.dart) return;
    if (run) p.dart.go = true;
    else {
      p.dart = null;
      p.resume = 'walk';
      p.mode = 'return';
    }
  }

  private runOut(p: Pedestrian, dt: number): void {
    const d = p.dart!;
    if (!d.go) return;
    const dx = d.out.x - p.pose.x;
    const dz = d.out.z - p.pose.z;
    const left = Math.hypot(dx, dz);
    if (left > 0.05) {
      const step = Math.min(left, DART_SPEED * dt);
      p.pose.x += (dx / left) * step;
      p.pose.z += (dz / left) * step;
      p.phase += (DART_SPEED * dt * 2 * Math.PI) / strideOf(p);
      return;
    }
    // Picks up the ball, then walks back to the pavement.
    d.pause += dt;
    if (d.pause < 2.2) return;
    p.dart = null;
    p.resume = 'walk';
    p.mode = 'return';
  }

  /** Step out round any pole the pedestrian is about to walk into (keeps them from passing through it). */
  private clearPoles(p: Pedestrian): void {
    if (!this.poles) return;
    const cs = PedestrianSystem.POLE_CELL;
    const list = this.poles.get(PedestrianSystem.poleKey(Math.floor(p.pose.x / cs), Math.floor(p.pose.z / cs)));
    if (list) for (const c of list) this.pushOffPole(p, c);
  }

  private pushOffPole(p: Pedestrian, c: { x: number; z: number; r: number }): void {
    const need = c.r + PED_RADIUS + 0.05;
    let dx = p.pose.x - c.x;
    let dz = p.pose.z - c.z;
    let d = Math.hypot(dx, dz);
    if (d >= need) return;
    if (d < 1e-3) {
      // Dead centre: step to the walker's left.
      dx = Math.cos(p.pose.yaw);
      dz = -Math.sin(p.pose.yaw);
      d = 1;
    }
    p.pose.x = c.x + (dx / d) * need;
    p.pose.z = c.z + (dz / d) * need;
  }

  /**
   * A vehicle in the pedestrian's way. They wait a moment, then step sideways round it (a stopped car
   * waiting for them would otherwise wait for ever, and so would they); if there is no room after a
   * few seconds they squeeze past. Returns true while they should stand still this step.
   */
  private heldUp(p: Pedestrian, ahead: Vec2, side: Vec2, maxOffset: number, dt: number): boolean {
    const b = this.blockerAt(ahead);
    if (!b) {
      p.blockedFor = 0;
      return false;
    }
    p.blockedFor += dt;
    if (p.blockedFor > SQUEEZE_AFTER) return false;
    if (p.blockedFor > SIDESTEP_AFTER) {
      // Step to the side of the vehicle's centre that is further from it.
      const away = Math.sign((p.pose.x - b.center.x) * side.x + (p.pose.z - b.center.z) * side.z) || 1;
      p.offset = Math.max(-maxOffset, Math.min(maxOffset, p.offset + away * SIDESTEP_SPEED * dt));
    }
    return true;
  }

  /** The vehicle a pedestrian at q would overlap (or nearly touch), if any. */
  private blockerAt(q: Vec2): { center: Vec2; halfU: number; halfV: number; yaw: number } | null {
    for (const b of this.boxes) {
      const dx = q.x - b.center.x;
      const dz = q.z - b.center.z;
      if (dx * dx + dz * dz > 36) continue;
      const f = { x: Math.sin(b.yaw), z: Math.cos(b.yaw) };
      const l = { x: Math.cos(b.yaw), z: -Math.sin(b.yaw) };
      const u = Math.abs(dx * f.x + dz * f.z) - b.halfU;
      const v = Math.abs(dx * l.x + dz * l.z) - b.halfV;
      const d = Math.hypot(Math.max(u, 0), Math.max(v, 0));
      if (d < PED_RADIUS + 0.25) return b;
    }
    return null;
  }

  /**
   * Apply an impulse from a vehicle impact (world velocity change in m/s).
   * Low-energy pushes make the pedestrian stagger; harder hits knock them down.
   */
  applyImpact(p: Pedestrian, dv: Vec2): 'stagger' | 'down' {
    p.vel.x += dv.x;
    p.vel.z += dv.z;
    const sp = Math.hypot(p.vel.x, p.vel.z);
    if (p.mode !== 'down' && p.mode !== 'stagger') p.resume = p.mode === 'return' || p.mode === 'rising' ? 'return' : p.mode;
    if (sp > 2.2 || p.mode === 'down') {
      if (p.mode !== 'down') p.fallYaw = Math.atan2(p.vel.x, p.vel.z);
      p.mode = 'down';
      p.modeTime = 0;
      return 'down';
    }
    p.mode = 'stagger';
    p.modeTime = 0;
    return 'stagger';
  }

  private incident(p: Pedestrian, dt: number): void {
    // Slide with friction (shoe/clothing on asphalt).
    const sp = Math.hypot(p.vel.x, p.vel.z);
    if (sp > 0) {
      const decel = p.mode === 'down' ? 6.5 : 4.5;
      const k = Math.max(0, sp - decel * dt) / sp;
      p.vel.x *= k;
      p.vel.z *= k;
      p.pose.x += p.vel.x * dt;
      p.pose.z += p.vel.z * dt;
    }
    if (p.mode === 'stagger' && p.modeTime > 1.2) {
      p.mode = 'return';
      p.modeTime = 0;
    } else if (p.mode === 'down' && p.modeTime > 12) {
      p.mode = 'rising';
      p.modeTime = 0;
    } else if (p.mode === 'rising' && p.modeTime > 2.5) {
      p.mode = 'return';
      p.modeTime = 0;
    } else if (p.mode === 'return') {
      // Walk back to the nearest point of the pedestrian's sidewalk path (or finish the crossing).
      if (p.resume === 'cross' && p.crossing) {
        p.mode = 'cross';
        return;
      }
      const path = this.paths[p.path];
      const pr = projectOnPolyline(path, p.pose);
      const target = samplePolyline(path, pr.s);
      const dx = target.x - p.pose.x;
      const dz = target.z - p.pose.z;
      const d = Math.hypot(dx, dz);
      if (d < 0.3) {
        p.s = pr.s;
        p.crossing = null;
        p.mode = 'walk';
        p.vel.x = p.vel.z = 0;
        return;
      }
      const step = Math.min(d, p.speed * dt);
      p.pose.x += (dx / d) * step;
      p.pose.z += (dz / d) * step;
      p.pose.yaw = Math.atan2(dx, dz);
      p.phase += (p.speed * dt * 2 * Math.PI) / strideOf(p);
    }
  }

  private walk(p: Pedestrian, dt: number): void {
    const path = this.paths[p.path];
    const ahead = { x: p.pose.x + Math.sin(p.pose.yaw) * 0.45, z: p.pose.z + Math.cos(p.pose.yaw) * 0.45 };
    // Sideways on the pavement is the walker's left (+offset).
    p.blocked = this.heldUp(p, ahead, { x: Math.cos(p.pose.yaw) * p.dir, z: -Math.sin(p.pose.yaw) * p.dir }, WALK_SIDESTEP_MAX, dt);
    if (p.blocked) return;
    if (p.blockedFor === 0 && Math.abs(p.offset) > WALK_OFFSET) p.offset -= Math.sign(p.offset) * Math.min(Math.abs(p.offset) - WALK_OFFSET, 0.3 * dt);
    const before = p.s;
    p.s += p.dir * p.speed * dt;
    p.phase += (p.speed * dt * 2 * Math.PI) / strideOf(p);
    if (path.closed) {
      p.s = ((p.s % path.length) + path.length) % path.length;
    } else if (p.s < 0 || p.s > path.length) {
      p.dir = (p.dir * -1) as 1 | -1;
      p.s = Math.max(0, Math.min(path.length, p.s));
    }
    // Passing the foot of a footbridge? Some go up and over.
    if (p.cooldown <= 0 && this.bridges.length && this.maybeTakeBridge(p)) return;
    // Passing a crossing end?
    if (p.cooldown <= 0) {
      for (let i = 0; i < this.links.length; i++) {
        const link = this.links[i];
        for (let e = 0; e < 2; e++) {
          const end = link.ends[e];
          if (end.path !== p.path) continue;
          const crossed = (before - end.s) * (p.s - end.s) <= 0 && Math.abs(before - p.s) < 5;
          if (!crossed) continue;
          p.cooldown = 10;
          if (this.rng.next() < this.crossingProbability) {
            p.mode = 'wait';
            p.waitTime = 0;
            p.crossing = { link: i, from: e, t: 0 };
            const to = link.ends[1 - e].kerb;
            p.pose.x = end.kerb.x;
            p.pose.z = end.kerb.z;
            p.pose.yaw = Math.atan2(to.x - end.kerb.x, to.z - end.kerb.z);
            return;
          }
        }
      }
    }
    this.placeOnPath(p);
  }

  private waitAtKerb(p: Pedestrian, dt: number, t: number, signals: Map<string, SignalController>, vehicles: VehicleState2D[]): void {
    const link = this.links[p.crossing!.link];
    const tr = p.traits;
    if (p.waitTime === 0) {
      p.willRisk = this.rng.chance(tr.redRisk);
      p.react = 0;
      p.rushing = false;
    }
    p.waitTime += dt;
    let go = false;
    if (link.signal) {
      const sig = this.signalFor(link, signals, t);
      if (sig === 'walk') {
        // Start after a personal reaction time (longer for older and distracted people).
        p.react += dt;
        go = p.react >= tr.reaction;
        if (go && tr.distracted) this.note(p, 'ped_distracted_cross', t);
      } else {
        p.react = 0;
        // Risk-takers start on the flashing signal; impatient ones cross on red when no car is close.
        if (sig === 'flash' && p.willRisk && p.waitTime < 1.5) {
          go = true;
          p.rushing = true;
          this.note(p, 'ped_flash_start', t);
        } else if (sig === 'dont_walk' && p.willRisk && p.waitTime > tr.patience && !this.vehicleApproaching(link.crosswalk, vehicles, tr.gapS + 1)) {
          go = true;
          p.rushing = true;
          this.note(p, 'ped_red_light_cross', t);
        }
      }
      // At a push-button crossing, press the button after a moment at the kerb.
      const ctrl = signals.get(link.signal.intersectionId);
      if (!go && ctrl instanceof PushButtonSignal && p.waitTime > 1 && !ctrl.pending(t)) ctrl.request(t);
    } else {
      // A child may run straight out without looking (decided once at the kerb).
      if (p.waitTime <= dt && this.rng.chance(tr.dashChance)) {
        go = true;
        p.rushing = true;
        this.note(p, 'ped_no_look_cross', t);
      } else go = !this.vehicleApproaching(link.crosswalk, vehicles, tr.gapS) || p.waitTime > 45;
    }
    if (go) p.mode = 'cross';
  }

  /** Walking speed (m/s) by age and gender (typical free walking speeds). */
  private walkSpeed(kind: PedKind, g: PedGender): number {
    const m = g === 'male';
    switch (kind) {
      case 'child':
        return this.rng.range(1.1, 1.45);
      case 'teen':
        return this.rng.range(m ? 1.3 : 1.25, m ? 1.6 : 1.5);
      case 'elderly':
        return this.rng.range(m ? 0.85 : 0.78, m ? 1.1 : 1.02);
      default:
        return this.rng.range(m ? 1.25 : 1.15, m ? 1.55 : 1.45);
    }
  }

  private heightOf(kind: PedKind, g: PedGender): number {
    const m = g === 'male';
    switch (kind) {
      case 'child':
        return this.rng.range(1.15, 1.45);
      case 'teen':
        return m ? this.rng.range(1.58, 1.78) : this.rng.range(1.5, 1.64);
      case 'elderly':
        return m ? this.rng.range(1.55, 1.7) : this.rng.range(1.45, 1.58);
      default:
        return m ? this.rng.range(1.63, 1.84) : this.rng.range(1.52, 1.68);
    }
  }

  private traitsFor(kind: PedKind, g: PedGender): PedTraits {
    const m = g === 'male';
    const r = this.rng;
    const phone = kind === 'teen' ? 0.35 : kind === 'adult' ? 0.22 : kind === 'elderly' ? 0.03 : 0;
    const distracted = r.chance(phone);
    const base: Record<PedKind, Omit<PedTraits, 'distracted'>> = {
      child: { patience: r.range(20, 60), redRisk: 0.08, gapS: r.range(2.8, 4), reaction: r.range(0.2, 0.6), dashChance: 0.25, hurry: 1.7 },
      teen: { patience: r.range(12, 35), redRisk: m ? 0.3 : 0.18, gapS: r.range(3, 4.2), reaction: r.range(0.3, 0.7), dashChance: 0, hurry: 1.5 },
      adult: { patience: r.range(18, 50), redRisk: m ? 0.16 : 0.08, gapS: r.range(3.8, 5.2), reaction: r.range(0.4, 0.9), dashChance: 0, hurry: 1.35 },
      elderly: { patience: r.range(40, 90), redRisk: m ? 0.05 : 0.03, gapS: r.range(5.5, 7.5), reaction: r.range(0.9, 1.6), dashChance: 0, hurry: 1.1 },
    };
    const t: PedTraits = { ...base[kind], distracted };
    if (distracted) {
      t.reaction += 1.2;
      t.gapS -= 0.8; // looks up late, misjudges the gap
    }
    return t;
  }

  /** Pedestrian behaviours since the last drain (for the research log). */
  readonly behaviour: PedBehaviourEvent[] = [];
  private note(p: Pedestrian, type: PedBehaviourEvent['type'], t: number): void {
    if (this.behaviour.length < 200) this.behaviour.push({ type, pedId: p.id, kind: p.kind, gender: p.gender, x: p.pose.x, z: p.pose.z, t });
  }

  private vehicleApproaching(c: CrosswalkGeometry, vehicles: VehicleState2D[], gapS = 5): boolean {
    for (const v of vehicles) {
      const rel = sub(c.center, v.pos);
      const lat = Math.abs(dot(rel, leftOf(c.roadDir)));
      if (lat > c.halfSpan + 1) continue;
      const along = dot(rel, c.roadDir);
      const speedToward = dot(v.vel, c.roadDir) * Math.sign(along || 1);
      const dist = Math.abs(along) - c.width / 2;
      if (dist < 4) return true;
      if (speedToward > 0.5 && dist < 45 && dist / speedToward < gapS) return true;
    }
    return false;
  }

  private cross(p: Pedestrian, dt: number, t: number, signals: Map<string, SignalController>): void {
    const cr = p.crossing!;
    const link = this.links[cr.link];
    const a = link.ends[cr.from].kerb;
    const b = link.ends[1 - cr.from].kerb;
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    const late = link.signal && this.signalFor(link, signals, t) !== 'walk';
    const hurry = p.rushing || late ? p.traits.hurry : 1;
    const ahead = { x: p.pose.x + Math.sin(p.pose.yaw) * 0.45, z: p.pose.z + Math.cos(p.pose.yaw) * 0.45 };
    p.blocked = cr.t > 0 && this.heldUp(p, ahead, link.crosswalk.roadDir, link.crosswalk.width / 2 + 1.2, dt);
    if (p.blocked) return;
    cr.t += (p.speed * hurry * dt) / len;
    p.phase += (p.speed * hurry * dt * 2 * Math.PI) / strideOf(p);
    const k = Math.min(cr.t, 1);
    p.pose.x = a.x + (b.x - a.x) * k + link.crosswalk.roadDir.x * p.offset;
    p.pose.z = a.z + (b.z - a.z) * k + link.crosswalk.roadDir.z * p.offset;
    p.pose.yaw = Math.atan2(b.x - a.x, b.z - a.z);
    if (cr.t >= 1) {
      const end = link.ends[1 - cr.from];
      p.path = end.path;
      p.s = end.s;
      p.dir = this.rng.chance(0.5) ? 1 : -1;
      p.mode = 'walk';
      p.crossing = null;
      p.cooldown = 12;
      p.offset = Math.max(-WALK_OFFSET, Math.min(WALK_OFFSET, p.offset));
      p.blockedFor = 0;
      this.placeOnPath(p);
    }
  }

  /** Pedestrians currently in the carriageway on a given crosswalk, or waiting to cross it. */
  pedsAt(crosswalkId: string): Pedestrian[] {
    // Includes pedestrians knocked over on the crossing.
    return this.peds.filter((p) => p.crossing && this.links[p.crossing.link].crosswalk.id === crosswalkId);
  }
}

/** Gait-cycle length (two steps, m): ≈ 0.83 × body height, a little longer when walking fast. */
function strideOf(p: { height: number; speed: number }): number {
  return p.height * (0.72 + 0.1 * Math.min(2, p.speed));
}

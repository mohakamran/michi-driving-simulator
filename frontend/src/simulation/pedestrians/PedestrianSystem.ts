import type { CrosswalkGeometry, RoadNetwork } from '../maps/RoadNetwork';
import { leftOf } from '../maps/RoadNetwork';
import type { SignalController, SignalGroup } from '../traffic-lights/SignalController';
import { PushButtonSignal } from '../traffic-lights/PushButtonSignal';
import { makePolyline, projectOnPolyline, samplePolyline, type PathPose, type Polyline } from '../traffic/polyline';
import { SeededRandom } from '../../utils/rng';
import { type Vec2, add, dot, scale, sub } from '../../utils/math';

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
 * walking back to the sidewalk after an incident.
 */
export type PedMode = 'walk' | 'wait' | 'cross' | 'stagger' | 'down' | 'rising' | 'return';
export type PedKind = 'adult' | 'child' | 'elderly';

export const PED_RADIUS = 0.28;
export const PED_MASS = { adult: 70, child: 30, elderly: 62 } as const;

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
}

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
      const kr = this.rng.next();
      const kind: PedKind = kr < 0.16 ? 'child' : kr < 0.3 ? 'elderly' : 'adult';
      const ped: Pedestrian = {
        id: i,
        mode: 'walk',
        path: path.id,
        s,
        dir: this.rng.chance(0.5) ? 1 : -1,
        speed: kind === 'elderly' ? this.rng.range(0.8, 1.05) : kind === 'child' ? this.rng.range(1.15, 1.45) : this.rng.range(1.1, 1.5),
        offset: this.rng.range(-0.45, 0.45),
        pose: { x: 0, z: 0, yaw: 0 },
        prev: { x: 0, z: 0, yaw: 0 },
        shirt: this.rng.pick(SHIRTS),
        trousers: this.rng.pick(TROUSERS),
        height: kind === 'child' ? this.rng.range(1.18, 1.38) : kind === 'elderly' ? this.rng.range(1.48, 1.64) : this.rng.range(1.55, 1.84),
        phase: this.rng.range(0, Math.PI * 2),
        crossing: null,
        cooldown: this.rng.range(0, 10),
        waitTime: 0,
        kind,
        look: this.rng.int(0, 1_000_000),
        vel: { x: 0, z: 0 },
        modeTime: 0,
        resume: null,
        fall: 0,
        fallYaw: 0,
        blocked: false,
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
        this.addPath(
          [
            { x: x0, z: z0 },
            { x: x1, z: z0 },
            { x: x1, z: z1 },
            { x: x0, z: z1 },
            { x: x0, z: z0 },
          ],
          true,
        );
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
        const ap = this.network.approaches.find((a) => a.roadId === c.roadId && a.control === 'signal');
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
        default:
          this.incident(p, dt);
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

  /** Would a pedestrian at q overlap (or nearly touch) a vehicle? Pedestrians wait rather than walk into cars. */
  private blockedAt(q: Vec2): boolean {
    for (const b of this.boxes) {
      const dx = q.x - b.center.x;
      const dz = q.z - b.center.z;
      if (dx * dx + dz * dz > 36) continue;
      const f = { x: Math.sin(b.yaw), z: Math.cos(b.yaw) };
      const l = { x: Math.cos(b.yaw), z: -Math.sin(b.yaw) };
      const u = Math.abs(dx * f.x + dz * f.z) - b.halfU;
      const v = Math.abs(dx * l.x + dz * l.z) - b.halfV;
      const d = Math.hypot(Math.max(u, 0), Math.max(v, 0));
      if (d < PED_RADIUS + 0.25) return true;
    }
    return false;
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
    p.blocked = this.blockedAt(ahead);
    if (p.blocked) return;
    const before = p.s;
    p.s += p.dir * p.speed * dt;
    p.phase += (p.speed * dt * 2 * Math.PI) / strideOf(p);
    if (path.closed) {
      p.s = ((p.s % path.length) + path.length) % path.length;
    } else if (p.s < 0 || p.s > path.length) {
      p.dir = (p.dir * -1) as 1 | -1;
      p.s = Math.max(0, Math.min(path.length, p.s));
    }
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
    p.waitTime += dt;
    let go: boolean;
    if (link.signal) {
      go = this.signalFor(link, signals, t) === 'walk';
      // At a push-button crossing, press the button after a moment at the kerb.
      const ctrl = signals.get(link.signal.intersectionId);
      if (!go && ctrl instanceof PushButtonSignal && p.waitTime > 1 && !ctrl.pending(t)) ctrl.request(t);
    } else {
      go = !this.vehicleApproaching(link.crosswalk, vehicles) || p.waitTime > 45;
    }
    if (go) p.mode = 'cross';
  }

  private vehicleApproaching(c: CrosswalkGeometry, vehicles: VehicleState2D[]): boolean {
    for (const v of vehicles) {
      const rel = sub(c.center, v.pos);
      const lat = Math.abs(dot(rel, leftOf(c.roadDir)));
      if (lat > c.halfSpan + 1) continue;
      const along = dot(rel, c.roadDir);
      const speedToward = dot(v.vel, c.roadDir) * Math.sign(along || 1);
      const dist = Math.abs(along) - c.width / 2;
      if (dist < 4) return true;
      if (speedToward > 0.5 && dist < 45 && dist / speedToward < 5) return true;
    }
    return false;
  }

  private cross(p: Pedestrian, dt: number, t: number, signals: Map<string, SignalController>): void {
    const cr = p.crossing!;
    const link = this.links[cr.link];
    const a = link.ends[cr.from].kerb;
    const b = link.ends[1 - cr.from].kerb;
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    const hurry = link.signal && this.signalFor(link, signals, t) !== 'walk' ? 1.35 : 1;
    const ahead = { x: p.pose.x + Math.sin(p.pose.yaw) * 0.45, z: p.pose.z + Math.cos(p.pose.yaw) * 0.45 };
    p.blocked = cr.t > 0 && this.blockedAt(ahead);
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

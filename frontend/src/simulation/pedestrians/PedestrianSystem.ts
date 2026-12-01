import type { CrosswalkGeometry, RoadNetwork } from '../maps/RoadNetwork';
import { leftOf } from '../maps/RoadNetwork';
import type { SignalController, SignalGroup } from '../traffic-lights/SignalController';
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

export type PedMode = 'walk' | 'wait' | 'cross' | 'stunned';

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
  stunned: number;
  waitTime: number;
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
      const ped: Pedestrian = {
        id: i,
        mode: 'walk',
        path: path.id,
        s,
        dir: this.rng.chance(0.5) ? 1 : -1,
        speed: this.rng.range(1.05, 1.5),
        offset: this.rng.range(-0.45, 0.45),
        pose: { x: 0, z: 0, yaw: 0 },
        prev: { x: 0, z: 0, yaw: 0 },
        shirt: this.rng.pick(SHIRTS),
        trousers: this.rng.pick(TROUSERS),
        height: this.rng.range(1.55, 1.82),
        phase: this.rng.range(0, Math.PI * 2),
        crossing: null,
        cooldown: this.rng.range(0, 10),
        stunned: 0,
        waitTime: 0,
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
      }
      this.links.push({ crosswalk: c, ends, signal });
    }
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

  update(dt: number, simTime: number, signals: Map<string, SignalController>, vehicles: VehicleState2D[]): void {
    for (const p of this.peds) {
      p.prev.x = p.pose.x;
      p.prev.z = p.pose.z;
      p.prev.yaw = p.pose.yaw;
    }
    for (const p of this.peds) {
      if (p.stunned > 0) {
        p.stunned -= dt;
        if (p.stunned <= 0) p.mode = p.crossing ? 'cross' : 'walk';
        continue;
      }
      p.cooldown = Math.max(0, p.cooldown - dt);
      if (p.mode === 'walk') this.walk(p, dt);
      else if (p.mode === 'wait') this.waitAtKerb(p, dt, simTime, signals, vehicles);
      else if (p.mode === 'cross') this.cross(p, dt, simTime, signals);
    }
    this.busy.clear();
    for (const p of this.peds) {
      if (!p.crossing || p.mode === 'walk') continue;
      const link = this.links[p.crossing.link];
      if (p.mode === 'cross' || p.mode === 'stunned' || (p.mode === 'wait' && !link.signal)) {
        this.busy.set(link.crosswalk.id, true);
      }
    }
  }

  private walk(p: Pedestrian, dt: number): void {
    const path = this.paths[p.path];
    const before = p.s;
    p.s += p.dir * p.speed * dt;
    p.phase += p.speed * dt * 5.2;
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
          p.cooldown = 25;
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
    cr.t += (p.speed * hurry * dt) / len;
    p.phase += p.speed * hurry * dt * 5.2;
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
      p.cooldown = 20;
      this.placeOnPath(p);
    }
  }

  /** Pedestrians currently in the carriageway on a given crosswalk, or waiting to cross it. */
  pedsAt(crosswalkId: string): Pedestrian[] {
    return this.peds.filter((p) => p.crossing && this.links[p.crossing.link].crosswalk.id === crosswalkId);
  }
}

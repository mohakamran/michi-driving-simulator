import { type Vec2, wrapAngle } from '../../utils/math';
import { SeededRandom } from '../../utils/rng';
import type { RoadNetwork, RoadGeometry } from '../maps/RoadNetwork';
import type { PedestrianSystem } from '../pedestrians/PedestrianSystem';
import { childSpot } from '../skilltest/hazardTest';
import type { BehaviourEventType, EventValue } from '../telemetry/types';
import type { PathElement } from '../traffic/LaneGraph';
import { projectOnPolyline, samplePolyline } from '../traffic/polyline';
import type { TrafficAgent, TrafficSystem } from '../traffic/TrafficSystem';
import type { WorldLayout } from '../world/layout';

/**
 * Road situations (道路の状況): the things that make every drive different. They are drawn from the
 * drive's seed, so each new drive has its own and the same seed gives the same ones again.
 *
 *  Standing on the road from the start (`sites`):
 *   - roadworks   工事: cones and a barrier close half of the kerb lane
 *   - breakdown   故障車: a broken-down car with its hazard lights and a warning triangle
 *   - cargo       落下物: boxes that fell off a truck
 *   - slippery    すべりやすい路面: a puddle, ice or sand with little grip
 *  Happening while driving:
 *   - child       子どもの飛び出し, lead_brake 前の車の急ブレーキ, animal 動物の飛び出し, ambulance 救急車の接近
 *
 * To add one: add it to SituationKind and SITUATION_TEXT, then place it in `placeSites` or start it in
 * `tryStart` and judge it in `judge`; draw it in world/SituationRenderer.ts.
 */
export type SiteKind = 'roadworks' | 'breakdown' | 'cargo' | 'slippery';
export type LiveKind = 'child' | 'lead_brake' | 'animal' | 'ambulance';
export type SituationKind = SiteKind | LiveKind;
export type SituationLevel = 'none' | 'some' | 'many';
/** good: handled well · fast: no contact, but too fast · hit: ended in a collision · blocked: did not make way. */
export type SituationOutcome = 'good' | 'fast' | 'hit' | 'blocked';
export type AnimalKind = 'cat' | 'tanuki' | 'deer';

export interface Site {
  id: number;
  kind: SiteKind;
  /** Kerb lane it is on, and from where to where along it (m). */
  lane: PathElement;
  s0: number;
  s1: number;
  /** Sideways from the lane centre (m, + = towards the kerb): the kerb, and the edge the traffic passes. */
  kerb: number;
  inner: number;
  /** Middle of the site at the kerb, and the direction of travel. */
  pos: Vec2;
  yaw: number;
  variant: 'puddle' | 'ice' | 'sand' | null;
  agent: TrafficAgent | null;
  told: boolean;
  state: 'waiting' | 'near' | 'done';
  topSpeed: number;
  hit: boolean;
}

export interface Animal {
  kind: AnimalKind;
  pos: Vec2;
  prev: Vec2;
  yaw: number;
  speed: number;
  /** Distance left to run (m). */
  left: number;
  /** Way to the car's line (m): it waits at the edge until the car is as far away as it needs. */
  toLine: number;
  at: number;
  touched: boolean;
}

export interface Ambulance {
  pose: { x: number; z: number; yaw: number };
  prev: { x: number; z: number; yaw: number };
  v: number;
  /** Distance left on its straight run (m). */
  left: number;
}
export const AMBULANCE = { length: 5.6, width: 1.9 } as const;

export interface SituationRecord {
  kind: SituationKind;
  startS: number;
  outcome: SituationOutcome;
  speedKmh: number;
}

export interface SituationFrame {
  simTime: number;
  dt: number;
  pos: Vec2;
  yaw: number;
  vx: number;
  front: Vec2;
  brake: number;
  steer: number;
  halfWidth: number;
  length: number;
  speedLimitKmh: number | null;
  lead: { gap: number; headway: number; agent: TrafficAgent } | null;
}

/** Metres of road per standing situation, and seconds between the ones that happen while driving. */
const LEVELS: Record<Exclude<SituationLevel, 'none'>, { metres: number; pause: [number, number] }> = {
  some: { metres: 480, pause: [35, 70] },
  many: { metres: 230, pause: [16, 34] },
};
/** How far the closed part reaches into the road from the kerb (m). */
const REACH: Record<SiteKind, number> = { roadworks: 1.6, breakdown: 1.55, cargo: 1.4, slippery: 0 };
const LENGTH: Record<SiteKind, number> = { roadworks: 16, breakdown: 4.2, cargo: 3.2, slippery: 11 };
/** Tyre grip on a slippery patch, as a share of the grip around it. */
const PATCH_GRIP = { puddle: 0.55, ice: 0.35, sand: 0.5 } as const;
/** The child sets off when the car is this many seconds away. */
const CHILD_TTC = 2.8;
const AMBULANCE_V = 15;
/** Passing a closed lane faster than this is too fast (km/h). */
export const PASS_KMH = 40;

export class SituationSystem {
  readonly sites: Site[] = [];
  readonly records: SituationRecord[] = [];
  animal: Animal | null = null;
  ambulance: Ambulance | null = null;
  /** The ball a child runs after (drawn by the scene). */
  ball: Vec2 | null = null;
  private readonly rng: SeededRandom;
  private readonly pause: [number, number];
  private nextAt: number;
  private bag: LiveKind[] = [];
  private triedSince = 0;
  private armed: { ped: number; out: Vec2; until: number } | null = null;
  private live: { kind: LiveKind; since: number; speedKmh: number; hit: boolean; blockedS: number; passed: boolean } | null = null;

  constructor(
    level: Exclude<SituationLevel, 'none'>,
    seed: number,
    private readonly network: RoadNetwork,
    layout: WorldLayout,
    lanes: PathElement[],
    private readonly peds: PedestrianSystem,
    private readonly traffic: TrafficSystem,
    spawn: Vec2,
    weather: string,
    private readonly emit: (type: BehaviourEventType, data: Record<string, EventValue>) => void,
  ) {
    this.rng = new SeededRandom(seed ^ 0x2f6e2b1);
    this.pause = LEVELS[level].pause;
    this.nextAt = this.rng.range(this.pause[0] * 0.6, this.pause[1] * 0.7);
    peds.ensureChildren(3);
    this.placeSites(LEVELS[level].metres, lanes, layout, spawn, weather);
    traffic.setObstructions(this.sites.filter((s) => s.kind !== 'slippery').map((s) => ({ el: s.lane.id, s0: s.s0 - (s.kind === 'roadworks' ? 8 : 0), s1: s.s1, inner: s.inner })));
  }

  get handled(): number {
    return this.records.filter((r) => r.outcome === 'good').length;
  }

  private placeSites(metres: number, lanes: PathElement[], layout: WorldLayout, spawn: Vec2, weather: string): void {
    const net = this.network;
    const fit = lanes.filter((l) => l.lane === 1 && l.length > 78);
    // One lane per road, in a random order.
    const order = [...fit];
    for (let i = order.length - 1; i > 0; i--) {
      const j = this.rng.int(0, i);
      [order[i], order[j]] = [order[j], order[i]];
    }
    const total = net.roads.reduce((a, r) => a + r.length, 0);
    const want = Math.max(3, Math.min(24, Math.round(total / metres)));
    const kinds: SiteKind[] = ['roadworks', 'breakdown', 'slippery', 'cargo'];
    const first = this.rng.int(0, 3);
    const keepClear = [
      ...layout.props.filter((p) => p.kind === 'bus_stop').map((p) => ({ p: p.pos, r: 22 })),
      ...layout.parkingBays.map((b) => ({ p: b.gate, r: 18 })),
      ...net.map.places.map((p) => ({ p: p.position, r: 16 })),
      { p: spawn, r: 45 },
    ];
    const used = new Set<string>();
    for (const lane of order) {
      if (this.sites.length >= want) break;
      if (used.has(lane.roadId!)) continue;
      const road = net.road(lane.roadId!);
      const kind = kinds[(first + this.sites.length) % kinds.length];
      const kerb = road.def.laneWidth / 2 + road.def.shoulderWidth;
      for (let attempt = 0; attempt < 6; attempt++) {
        const s0 = this.rng.range(30, lane.length - 30 - LENGTH[kind]);
        const s1 = s0 + LENGTH[kind];
        const mid = samplePolyline(lane, (s0 + s1) / 2);
        const clear =
          !lane.crosswalks.some((c) => s1 > c.s0 - 14 && s0 < c.s1 + 14) &&
          !keepClear.some((k) => Math.hypot(k.p.x - mid.x, k.p.z - mid.z) < k.r) &&
          !this.nearTracksOrTunnel(road, mid);
        if (!clear) continue;
        used.add(lane.roadId!);
        const at = this.at(lane, (s0 + s1) / 2, kerb);
        const site: Site = {
          id: this.sites.length, kind, lane, s0, s1, kerb, inner: kerb - REACH[kind], pos: at, yaw: mid.yaw,
          variant: kind !== 'slippery' ? null : weather === 'snow' ? 'ice' : weather === 'rain' ? 'puddle' : 'sand',
          agent: null, told: false, state: 'waiting', topSpeed: 0, hit: false,
        };
        this.build(site, layout);
        this.sites.push(site);
        break;
      }
    }
  }

  private nearTracksOrTunnel(road: RoadGeometry, p: Vec2): boolean {
    const s = (p.x - road.fullStart.x) * road.dir.x + (p.z - road.fullStart.z) * road.dir.z;
    const { railCrossings, tunnels } = this.network.map;
    return !!railCrossings?.some((r) => r.roadId === road.def.id && Math.abs(r.s - s) < 45) || !!tunnels?.some((u) => u.roadId === road.def.id && s > u.s0 - 40 && s < u.s1 + 40);
  }

  /** A point on a lane: `s` along it, `lat` towards the kerb. */
  at(lane: PathElement, s: number, lat: number): Vec2 {
    const p = samplePolyline(lane, s);
    return { x: p.x + Math.cos(p.yaw) * lat, z: p.z - Math.sin(p.yaw) * lat };
  }

  /** Where the cones of a roadworks site stand (also drawn by the scene). */
  cones(s: Site): Vec2[] {
    const out: Vec2[] = [];
    for (let i = 0; i <= 4; i++) out.push(this.at(s.lane, s.s0 - 8 + i * 2, s.kerb - 0.2 - (REACH.roadworks - 0.35) * (i / 4)));
    for (let d = 4; d <= LENGTH.roadworks; d += 4) out.push(this.at(s.lane, s.s0 + d, s.inner + 0.15));
    return out;
  }

  /** The boxes of a cargo site: middle, half-size and turn. */
  boxes(s: Site): { at: Vec2; half: number; yaw: number }[] {
    const mid = (s.s0 + s.s1) / 2;
    return [
      { at: this.at(s.lane, mid - 0.9, s.inner + 0.42), half: 0.34, yaw: s.yaw + 0.4 },
      { at: this.at(s.lane, mid + 0.5, s.inner + 0.75), half: 0.4, yaw: s.yaw - 0.25 },
      { at: this.at(s.lane, mid + 1.2, s.inner + 0.35), half: 0.26, yaw: s.yaw + 0.9 },
    ];
  }

  private build(s: Site, layout: WorldLayout): void {
    if (s.kind === 'roadworks') {
      const c = this.at(s.lane, (s.s0 + s.s1) / 2 + 0.6, (s.kerb + s.inner) / 2 + 0.15);
      layout.obstacles.insert('roadworks', { kind: 'obb', center: c, halfU: LENGTH.roadworks / 2 - 0.6, halfV: (s.kerb - s.inner) / 2 - 0.15, yaw: s.yaw });
      for (const p of this.cones(s)) layout.obstacles.insert('roadworks', { kind: 'circle', center: p, radius: 0.16 });
    } else if (s.kind === 'cargo') {
      for (const b of this.boxes(s)) layout.obstacles.insert('cargo', { kind: 'obb', center: b.at, halfU: b.half, halfV: b.half, yaw: b.yaw });
    } else if (s.kind === 'breakdown') {
      const p = this.at(s.lane, (s.s0 + s.s1) / 2, s.inner + 0.86);
      s.agent = this.traffic.addBrokenDown({ x: p.x, z: p.z, yaw: s.yaw });
    }
  }

  /** Grip multiplier where the car is (1 = normal road). */
  grip(p: Vec2): number {
    for (const s of this.sites) {
      if (!s.variant || Math.abs(s.pos.x - p.x) > 12 || Math.abs(s.pos.z - p.z) > 12) continue;
      const pr = projectOnPolyline(s.lane, p);
      if (pr.dist < s.kerb && pr.s > s.s0 && pr.s < s.s1) return PATCH_GRIP[s.variant];
    }
    return 1;
  }

  /** Going round something that blocks the lane: crossing the centre line is allowed there. */
  avoiding(p: Vec2): boolean {
    if (this.ambulance) return true;
    return this.sites.some((s) => {
      if (s.kind === 'slippery' || Math.hypot(s.pos.x - p.x, s.pos.z - p.z) > 45) return false;
      const pr = projectOnPolyline(s.lane, p);
      return pr.dist < 5 && pr.s > s.s0 - 25 && pr.s < s.s1 + 15;
    });
  }

  /** The engine reports every collision of the player's vehicle. */
  onCollision(tag: string, pos: Vec2): void {
    const l = this.live;
    if (l && ((l.kind === 'child' && tag === 'pedestrian') || (l.kind === 'lead_brake' && tag === 'vehicle') || (l.kind === 'animal' && tag === 'animal') || (l.kind === 'ambulance' && tag === 'ambulance'))) l.hit = true;
    for (const s of this.sites) if (s.state === 'near' && Math.hypot(s.pos.x - pos.x, s.pos.z - pos.z) < 22 && (tag === 'vehicle' || tag === 'roadworks' || tag === 'cargo')) s.hit = true;
  }

  update(f: SituationFrame): void {
    this.updateSites(f);
    if (this.animal) this.moveAnimal(f);
    if (this.ambulance) this.driveAmbulance(f);
    if (this.live) {
      this.judge(f);
      return;
    }
    if (this.armed) {
      this.watchChild(f);
      return;
    }
    if (f.simTime < this.nextAt) {
      this.triedSince = f.simTime;
      return;
    }
    // A calm moment only: moving, not already braking or turning, and nothing standing in the way just ahead.
    if (f.vx < 5 || f.brake > 0.02 || Math.abs(f.steer) > 0.3 || this.sites.some((s) => s.state === 'near')) return;
    if (!this.bag.length) this.refill();
    // Not possible here for a while (nobody in front, road too short…): try the next kind.
    if (f.simTime - this.triedSince > 12) {
      this.bag.push(this.bag.shift()!);
      this.triedSince = f.simTime;
    }
    this.tryStart(this.bag[0], f);
  }

  private refill(): void {
    this.bag = ['child', 'lead_brake', 'animal', 'ambulance'];
    for (let i = this.bag.length - 1; i > 0; i--) {
      const j = this.rng.int(0, i);
      [this.bag[i], this.bag[j]] = [this.bag[j], this.bag[i]];
    }
  }

  // ── Standing on the road ──────────────────────────────────────────────
  private updateSites(f: SituationFrame): void {
    for (const s of this.sites) {
      if (s.state === 'done') continue;
      const far = Math.hypot(s.pos.x - f.pos.x, s.pos.z - f.pos.z);
      if (far > 110) {
        s.state = 'waiting';
        continue;
      }
      const pr = projectOnPolyline(s.lane, f.front);
      const along = Math.cos(f.yaw - s.yaw);
      const onRoad = pr.dist < 5 && along > 0.6;
      if (s.state === 'waiting') {
        const d = s.s0 - pr.s;
        if (!onRoad || d < 4 || d > 70 || f.vx < 1) continue;
        s.state = 'near';
        s.topSpeed = 0;
        if (!s.told) this.start(s.kind, f, { distance_m: Math.round(d), surface: s.variant });
        s.told = true;
        continue;
      }
      if (pr.s > s.s0 - 6 && pr.s < s.s1 + f.length) s.topSpeed = Math.max(s.topSpeed, f.vx * 3.6);
      // Past it (or turned off before it: nothing to judge).
      if (pr.s > s.s1 + f.length + 2 || (far > 30 && !onRoad)) {
        if (s.topSpeed > 0 || s.hit) {
          s.state = 'done';
          this.finish(s.kind, f, s.hit ? 'hit' : s.topSpeed > PASS_KMH ? 'fast' : 'good', s.topSpeed);
        } else s.state = 'waiting';
      }
    }
  }

  // ── Happening while driving ───────────────────────────────────────────
  private tryStart(kind: LiveKind, f: SituationFrame): void {
    if (kind === 'lead_brake') {
      const l = f.lead;
      if (!l || l.headway < 1 || l.headway > 3.2 || l.gap < 7 || l.agent.v < 5 || l.agent.style === 'bicycle' || l.agent.park) return;
      l.agent.panic = 2.2;
      this.begin(kind, f, l.gap);
    } else if (kind === 'child') {
      const c = childSpot(this.network, f, f.lead?.gap ?? null);
      if (!c) return;
      const ped = this.peds.stageChild(c.kerb, c.out, f.pos);
      if (ped === null) {
        this.bag.shift();
        return;
      }
      this.armed = { ped, out: c.out, until: f.simTime + 14 };
      this.ball = c.ball;
    } else if (kind === 'animal') this.startAnimal(f);
    else this.startAmbulance(f);
  }

  private begin(kind: LiveKind, f: SituationFrame, distance: number, extra: Record<string, EventValue> = {}): void {
    this.live = { kind, since: f.simTime, speedKmh: f.vx * 3.6, hit: false, blockedS: 0, passed: false };
    this.start(kind, f, { distance_m: Math.round(distance), ...extra });
  }

  private watchChild(f: SituationFrame): void {
    const a = this.armed!;
    const d = (a.out.x - f.front.x) * Math.sin(f.yaw) + (a.out.z - f.front.z) * Math.cos(f.yaw);
    if (f.simTime > a.until || d < 4 || f.vx < 2) {
      this.peds.releaseChild(a.ped);
      this.armed = null;
      this.ball = null;
      this.nextAt = f.simTime + 4;
      return;
    }
    if (d / Math.max(f.vx, 0.1) > CHILD_TTC) return;
    this.peds.releaseChild(a.ped, true);
    this.ball = { ...a.out };
    this.armed = null;
    this.begin('child', f, d);
  }

  /** The straight stretch ahead of the car on its road, or null at junctions and when driving across. */
  private stretch(f: SituationFrame): { road: RoadGeometry; dir: Vec2; left: Vec2; s: number; length: number; at(s: number, lat: number): Vec2 } | null {
    const loc = this.network.locate(f.pos);
    if (loc.kind !== 'road' || !loc.roadId || !loc.side) return null;
    const road = this.network.road(loc.roadId);
    const k = loc.side === 'with' ? 1 : -1;
    const dir = { x: road.dir.x * k, z: road.dir.z * k };
    if (Math.sin(f.yaw) * dir.x + Math.cos(f.yaw) * dir.z < 0.95) return null;
    const start = k === 1 ? road.start : road.end;
    const left = { x: dir.z, z: -dir.x };
    return {
      road, dir, left, length: road.length,
      s: (f.pos.x - start.x) * dir.x + (f.pos.z - start.z) * dir.z,
      at: (s, lat) => ({ x: start.x + dir.x * s + left.x * lat, z: start.z + dir.z * s + left.z * lat }),
    };
  }

  private startAnimal(f: SituationFrame): void {
    const w = this.stretch(f);
    if (!w) return;
    const ahead = Math.max(26, f.vx * 3.1);
    if (w.s + ahead > w.length - 8 || (f.lead && f.lead.gap < ahead + 5)) return;
    const country = this.network.map.style === 'country';
    const kind: AnimalKind = country ? (this.rng.chance(0.5) ? 'deer' : 'tanuki') : this.rng.chance(0.7) ? 'cat' : 'tanuki';
    const side = this.rng.chance(0.5) ? 1 : -1;
    const edge = w.road.halfWidth + 1.2;
    const from = w.at(w.s + ahead, side * edge);
    this.animal = { kind, pos: from, prev: { ...from }, yaw: Math.atan2(-w.left.x * side, -w.left.z * side), speed: kind === 'cat' ? 4.6 : kind === 'deer' ? 4.2 : 3, left: 2 * edge + 1.5, toLine: edge - side * ((f.pos.x - w.at(0, 0).x) * w.left.x + (f.pos.z - w.at(0, 0).z) * w.left.z), at: -1, touched: false };
    this.begin('animal', f, ahead, { animal: kind });
  }

  private moveAnimal(f: SituationFrame): void {
    const a = this.animal!;
    const dt = f.dt;
    a.prev.x = a.pos.x;
    a.prev.z = a.pos.z;
    if (a.at < 0) {
      const d = (a.pos.x - f.front.x) * Math.sin(f.yaw) + (a.pos.z - f.front.z) * Math.cos(f.yaw);
      if (d > Math.max(f.vx, 0.1) * (a.toLine / a.speed + 0.15) && f.simTime - (this.live?.since ?? 0) < 4) return;
      a.at = f.simTime;
    }
    const step = (a.touched ? 7 : a.speed) * dt;
    a.pos.x += Math.sin(a.yaw) * step;
    a.pos.z += Math.cos(a.yaw) * step;
    a.left -= step;
    if (a.left <= 0) this.animal = null;
  }

  /** The straight road through the junctions, in front of and behind the car (m). */
  private straight(road: RoadGeometry, dir: Vec2): { from: number; to: number } {
    const reach = (sign: 1 | -1): number => {
      let r = road;
      let end = 0;
      for (let i = 0; i < 12; i++) {
        const with_ = (r.dir.x * dir.x + r.dir.z * dir.z) * sign > 0;
        const e = with_ ? r.end : r.start;
        end = e.x * dir.x + e.z * dir.z;
        const node = with_ ? r.def.to : r.def.from;
        const next = this.network.roads.find((q) => q !== r && (q.def.from === node || q.def.to === node) && Math.abs(q.dir.x * dir.x + q.dir.z * dir.z) > 0.99);
        if (!next) break;
        r = next;
      }
      return end;
    };
    return { from: reach(-1), to: reach(1) };
  }

  private startAmbulance(f: SituationFrame): void {
    const w = this.stretch(f);
    if (!w || w.s + 45 > w.length) return;
    const me = f.pos.x * w.dir.x + f.pos.z * w.dir.z;
    const { from, to } = this.straight(w.road, w.dir);
    // Room to come up from behind, and to go on well past the car.
    if (me - from < 70 || to - me < 150) return;
    const back = Math.min(me - from - 6, 120);
    const mid = w.at(w.s, 0);
    const pose = { x: mid.x - w.dir.x * back, z: mid.z - w.dir.z * back, yaw: Math.atan2(w.dir.x, w.dir.z) };
    this.ambulance = { pose, prev: { ...pose }, v: AMBULANCE_V, left: back + Math.min(to - me - 8, 330) };
    this.begin('ambulance', f, back);
  }

  private driveAmbulance(f: SituationFrame): void {
    const a = this.ambulance!;
    a.prev = { ...a.pose };
    const d = { x: Math.sin(a.pose.yaw), z: Math.cos(a.pose.yaw) };
    let gap = Infinity;
    let byPlayer = false;
    const see = (x: number, z: number, yaw: number, halfL: number, halfW: number, me: boolean) => {
      const along = (x - a.pose.x) * d.x + (z - a.pose.z) * d.z;
      if (along < 0 || along > 40) return;
      const c = Math.abs(Math.cos(yaw - a.pose.yaw));
      const s = Math.abs(Math.sin(yaw - a.pose.yaw));
      const side = Math.abs((x - a.pose.x) * d.z - (z - a.pose.z) * d.x) - (halfW * c + halfL * s);
      // Vehicles across the road ahead may be about to drive into the way.
      if (side > AMBULANCE.width / 2 + (s > 0.4 && along < 18 ? 2 : 0.08)) return;
      const g = along - (halfL * c + halfW * s) - AMBULANCE.length / 2;
      if (g < gap) {
        gap = g;
        byPlayer = me;
      }
    };
    see(f.pos.x, f.pos.z, f.yaw, f.length / 2, f.halfWidth, true);
    for (const o of this.traffic.agents) see(o.pose.x, o.pose.z, o.pose.yaw, o.length / 2, o.width / 2, false);
    const want = Math.min(AMBULANCE_V, Math.sqrt(2 * 3 * Math.max(0, gap - 3)));
    a.v += Math.max(-7 * f.dt, Math.min(2.2 * f.dt, want - a.v));
    a.v = Math.max(0, a.v);
    a.pose.x += d.x * a.v * f.dt;
    a.pose.z += d.z * a.v * f.dt;
    a.left -= a.v * f.dt;
    if (this.live?.kind === 'ambulance' && byPlayer && gap < 14 && a.v < 9) this.live.blockedS += f.dt;
    if (a.left <= 0) this.ambulance = null;
  }

  private judge(f: SituationFrame): void {
    const l = this.live!;
    const t = f.simTime - l.since;
    let done: SituationOutcome | null = null;
    if (l.kind === 'ambulance') {
      const a = this.ambulance;
      const rel = a && (a.pose.x - f.pos.x) * Math.sin(a.pose.yaw) + (a.pose.z - f.pos.z) * Math.cos(a.pose.yaw);
      if (!a || rel! > 9 || l.hit || l.blockedS > 5) done = l.hit ? 'hit' : l.blockedS > 5 ? 'blocked' : 'good';
      else if (t > 60) this.ambulance = null;
    } else if (l.hit && t > 0.5) done = 'hit';
    else if (t > 5) done = l.hit ? 'hit' : 'good';
    if (!done) return;
    this.live = null;
    this.ball = null;
    this.bag.shift();
    this.nextAt = f.simTime + this.rng.range(...this.pause);
    this.finish(l.kind, f, done, l.speedKmh);
  }

  private start(kind: SituationKind, f: SituationFrame, data: Record<string, EventValue>): void {
    this.emit('situation_start', { situation: kind, index: this.records.length + 1, speed_kmh: +(f.vx * 3.6).toFixed(1), ...data });
  }

  private finish(kind: SituationKind, f: SituationFrame, outcome: SituationOutcome, speedKmh: number): void {
    this.records.push({ kind, startS: f.simTime, outcome, speedKmh });
    this.emit('situation_result', { situation: kind, index: this.records.length, outcome, speed_kmh: +speedKmh.toFixed(1) });
  }

  /** Animals in the road, for the AI drivers to brake for. */
  hazards(): Vec2[] {
    return this.animal ? [this.animal.pos] : [];
  }

  /** Ambulance box against the player's, for the collision check. */
  ambulanceBox(): { kind: 'obb'; center: Vec2; halfU: number; halfV: number; yaw: number } | null {
    const a = this.ambulance;
    return a && { kind: 'obb', center: { x: a.pose.x, z: a.pose.z }, halfU: AMBULANCE.length / 2, halfV: AMBULANCE.width / 2, yaw: wrapAngle(a.pose.yaw) };
  }
}

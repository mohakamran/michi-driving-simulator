/**
 * Random goals for "Test my driving". Every test starts at a random place and gets a random goal
 * whose route suits the chosen length: a short trip for 2 minutes, a longer one for 5. A goal is
 * either a place to drive to (a building entrance or a roadside point) or — for cars — a marked
 * parking bay to park in (the school's 縦列駐車 / 方向変換 bays, the town's car parks).
 */
import type { RoadNetwork } from '../maps/RoadNetwork';
import type { ParkingBayDef, PlaceDef } from '../maps/types';
import type { Navigator } from '../navigation/Navigator';
import { insideBay } from '../lessons/LessonSystem';
import { type Vec2, wrapAngle, yawFromDir } from '../../utils/math';

export type TestGoalKind = 'point' | 'park';

/** One part of the test route: drive to this place. The last leg is the goal itself. */
export interface TestLeg {
  place: PlaceDef;
  en: string;
  ja: string;
  /** Route length of this leg (from the previous stop) when planned (m). */
  routeM: number;
}

export interface TestGoal {
  kind: TestGoalKind;
  /** Stops in order; the last one is the goal (for parking, the road by the car park). */
  legs: TestLeg[];
  /** Total planned route length (m). */
  routeM: number;
  /** Name of the final goal. */
  en: string;
  ja: string;
  bay?: ParkingBayDef;
  /** Index of the reserved town car-park spot (so AI drivers leave it free). */
  spot?: number;
}

export interface BayOption {
  bay: ParkingBayDef;
  en: string;
  ja: string;
  spot?: number;
}

/** Average speed a careful driver keeps including signals and junctions (m/s). */
const PACE = { school: 4, urban: 5.5 } as const;
/** Time kept back for the parking itself (s). */
const PARK_TIME = 45;

/** Ideal route length for a test of `durationS` (60 % of what a careful driver could cover). */
export function idealRouteM(durationS: number, mapKind: 'school' | 'urban', kind: TestGoalKind): number {
  const drive = Math.max(30, durationS - (kind === 'park' ? PARK_TIME : 0));
  return drive * PACE[mapKind] * 0.6;
}

/** Nearest kerb-lane point (either direction) of any road to `p`. */
export function roadPointNear(net: RoadNetwork, p: Vec2): { position: Vec2; roadId: string; d: number } | null {
  let best: { position: Vec2; roadId: string; d: number } | null = null;
  for (const r of net.roads) {
    if (r.length < 12) continue;
    const s = Math.max(5, Math.min(r.length - 5, (p.x - r.start.x) * r.dir.x + (p.z - r.start.z) * r.dir.z));
    for (const side of ['with', 'against'] as const) {
      const q = net.laneCentre(r.def.id, side, 1, s);
      const d = Math.hypot(q.x - p.x, q.z - p.z);
      if (!best || d < best.d) best = { position: q, roadId: r.def.id, d };
    }
  }
  return best;
}

interface Rng {
  next(): number;
}

/** Longest single leg that still reads as "one trip" on each map (m); longer tests get more stops. */
const LEG_MAX = { school: 300, urban: 420 } as const;

/** Heading of travel at a kerb-lane point (Japan: keep left, so the side of the road gives the direction). */
function headingAt(net: RoadNetwork, place: PlaceDef): number {
  const r = net.road(place.roadId);
  const onLeft = (place.position.x - r.start.x) * r.left.x + (place.position.z - r.start.z) * r.left.z >= 0;
  return yawFromDir(onLeft ? r.dir : { x: -r.dir.x, z: -r.dir.z });
}

type Cand = { place: PlaceDef; en: string; ja: string; bay?: ParkingBayDef; spot?: number };

export function pickTestGoal(ctx: {
  net: RoadNetwork;
  navigator: Navigator;
  start: { position: Vec2; yaw: number };
  durationS: number;
  mapKind: 'school' | 'urban';
  rng: Rng;
  places: PlaceDef[];
  bays: BayOption[];
  allowPark: boolean;
}): TestGoal | null {
  const { net, navigator, rng } = ctx;
  const pick = <T>(xs: T[]): T => xs[Math.floor(rng.next() * xs.length) % xs.length];

  const parkCands: Cand[] = ctx.allowPark
    ? ctx.bays.flatMap((b) => {
        const rp = roadPointNear(net, b.bay.center);
        if (!rp || rp.d > 45) return [];
        return [{ place: { id: 'test_goal', name: b.en, nameJa: b.ja, position: rp.position, roadId: rp.roadId }, en: b.en, ja: b.ja, bay: b.bay, spot: b.spot }];
      })
    : [];
  let kind: TestGoalKind = parkCands.length && rng.next() < 0.45 ? 'park' : 'point';

  // Named places (buildings) and random roadside points on every road.
  const pointCands = (): Cand[] => {
    const out: Cand[] = ctx.places.map((p) => ({ place: { ...p, id: 'test_goal' }, en: p.name, ja: p.nameJa }));
    for (const r of net.roads) {
      if (r.length < 40) continue;
      const side = rng.next() < 0.5 ? 'with' : 'against';
      const s = 15 + rng.next() * (r.length - 30);
      out.push({
        place: { id: 'test_goal', name: r.def.name, nameJa: r.def.name, position: net.laneCentre(r.def.id, side, 1, s), roadId: r.def.id },
        en: `Roadside on ${r.def.name}`,
        ja: `${r.def.name}の路肩`,
      });
    }
    return out;
  };

  const ideal = idealRouteM(ctx.durationS, ctx.mapKind, kind);
  const nLegs = Math.max(1, Math.min(3, Math.ceil(ideal / LEG_MAX[ctx.mapKind])));
  const legs: TestLeg[] = [];
  let from = ctx.start;
  let total = 0;
  let final: Cand | null = null;
  const used: Vec2[] = [ctx.start.position];
  for (let i = 0; i < nLegs; i++) {
    const last = i === nLegs - 1;
    const want = (ideal - total) / (nLegs - i);
    const plan = (cands: Cand[]) => cands
      .filter((c) => used.every((u) => Math.hypot(u.x - c.place.position.x, u.z - c.place.position.z) > 50))
      .map((c) => ({ c, m: navigator.plan(from.position, from.yaw, c.place)?.remainingM ?? null }))
      .filter((x): x is { c: Cand; m: number } => x.m !== null && x.m > 40);
    let scored = last && kind === 'park' ? plan(parkCands) : plan(pointCands());
    // No car park close enough for the time of the test: end at a place instead.
    if (last && kind === 'park' && !scored.some((x) => x.m <= want * 1.5)) {
      kind = 'point';
      scored = plan(pointCands());
    }
    if (!scored.length) break;
    const fit = scored.filter((x) => x.m >= want * 0.7 && x.m <= want * 1.2);
    const chosen = fit.length ? pick(fit) : scored.reduce((a, b) => (Math.abs(a.m - want) <= Math.abs(b.m - want) ? a : b));
    const n = legs.length + 1;
    const isGoal = last;
    legs.push({
      place: chosen.c.place,
      routeM: chosen.m,
      en: isGoal ? chosen.c.en : `Stop ${n}: ${chosen.c.en}`,
      ja: isGoal ? chosen.c.ja : `経由地${n}：${chosen.c.ja}`,
    });
    total += chosen.m;
    used.push(chosen.c.place.position);
    from = { position: chosen.c.place.position, yaw: headingAt(net, chosen.c.place) };
    if (last) final = chosen.c;
  }
  if (!final) {
    // The last leg failed (no reachable bay): end the trip at the last stop instead.
    const lastLeg = legs.pop();
    if (!lastLeg) return null;
    const en = lastLeg.en.replace(/^Stop \d+: /, '');
    const ja = lastLeg.ja.replace(/^経由地\d+：/, '');
    legs.push({ ...lastLeg, en, ja });
    return { kind: 'point', legs, routeM: total, en, ja };
  }
  return { kind, legs, routeM: total, en: final.en, ja: final.ja, bay: final.bay, spot: final.spot };
}

export interface ParkingStats {
  /** Reached the car park / bay area (within 25 m of the bay). */
  reachedBay: boolean;
  parked: boolean;
  /** Seconds from reaching the bay area to being parked. */
  timeS: number | null;
  /** Distance of the car's centre from the bay's centre line (m). */
  offsetM: number | null;
  /** Angle to the bay lines (deg). */
  angleDeg: number | null;
  /** Direction changes (forward ↔ reverse) after reaching the bay: 切り返し. */
  shunts: number;
  /** Ended facing out of the bay (reversed in). */
  reversedIn: boolean | null;
  /** The bay must be entered in reverse (driving-school 方向変換 garage). */
  requireReverse: boolean;
}

/** Watches the car around the goal bay and decides when it is neatly parked. */
export class ParkingJudge {
  stats: ParkingStats;
  private reachedAt = 0;
  private lastDir: 'F' | 'R' | null = null;
  private stillFor = 0;

  constructor(
    readonly bay: ParkingBayDef,
    requireReverse = false,
  ) {
    this.stats = { reachedBay: false, parked: false, timeS: null, offsetM: null, angleDeg: null, shunts: 0, reversedIn: null, requireReverse };
  }

  /** Returns true on the step the car counts as parked. */
  update(simTime: number, dt: number, car: { pos: Vec2; yaw: number; speed: number; reverse: boolean; corners: Vec2[] }): boolean {
    if (this.stats.parked) return false;
    const b = this.bay;
    const near = Math.hypot(car.pos.x - b.center.x, car.pos.z - b.center.z) < 25;
    if (near && !this.stats.reachedBay) {
      this.stats.reachedBay = true;
      this.reachedAt = simTime;
    }
    if (!this.stats.reachedBay) return false;
    if (car.speed > 0.3) {
      const dir = car.reverse ? 'R' : 'F';
      if (this.lastDir && dir !== this.lastDir) this.stats.shunts++;
      this.lastDir = dir;
    }
    const inside = car.corners.every((c) => insideBay(c, b, 0.15));
    const err = Math.abs(wrapAngle(car.yaw - b.yaw));
    const angle = Math.min(err, Math.PI - err);
    this.stillFor = inside && angle < 0.2 && car.speed < 0.15 ? this.stillFor + dt : 0;
    if (this.stillFor < 1.5) return false;
    const fx = Math.sin(b.yaw);
    const fz = Math.cos(b.yaw);
    const dx = car.pos.x - b.center.x;
    const dz = car.pos.z - b.center.z;
    this.stats.parked = true;
    this.stats.timeS = simTime - this.reachedAt;
    this.stats.offsetM = Math.abs(dx * fz - dz * fx);
    this.stats.angleDeg = (angle * 180) / Math.PI;
    // Town bays: `yaw` is the nose-in heading. School garages open to −Z of their axis (nose-in = yaw).
    this.stats.reversedIn = b.kind === 'parallel' ? null : Math.abs(wrapAngle(car.yaw - (b.yaw + Math.PI))) < 0.6;
    return true;
  }
}

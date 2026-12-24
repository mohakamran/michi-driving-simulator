import type { Vec2 } from '../../utils/math';
import { SeededRandom } from '../../utils/rng';
import type { RoadNetwork } from '../maps/RoadNetwork';
import type { PedestrianSystem } from '../pedestrians/PedestrianSystem';
import type { TrafficAgent } from '../traffic/TrafficSystem';
import type { BehaviourEventType, EventValue } from '../telemetry/types';

/**
 * Reaction test (危険反応テスト): an ordinary drive in which sudden hazards happen at moments the
 * driver cannot predict. For each one the test measures how long the driver took to lift off, brake
 * or steer, how much room was left and whether it ended in a collision.
 *
 *  - child: a child standing on the pavement runs into the road after a ball
 *  - lead:  the vehicle in front brakes hard
 *
 * To add a hazard: add it to HazardKind, start it in `tryStart` and measure the gap in `gapTo`.
 */
export type HazardKind = 'child' | 'lead';
export type HazardOutcome = 'stopped' | 'avoided' | 'collision';

export interface HazardRecord {
  kind: HazardKind;
  /** Simulation time the hazard became visible as a hazard (s). */
  onset: number;
  speedKmh: number;
  /** Distance to the hazard at onset (m). */
  gapM: number;
  /** Onset → brake, or a clear steering movement, whichever came first (s). null: no response, or already braking. */
  reactionS: number | null;
  response: 'brake' | 'steer' | 'none' | 'already_braking';
  /** Onset → accelerator released (s); null if it was not pressed or not released. */
  liftS: number | null;
  minGapM: number;
  outcome: HazardOutcome;
}

export const HAZARD_COUNT = 6;
/** Longest test (s), however few hazards were possible. */
const MAX_S = 420;
/** The child sets off when the car is this many seconds away: enough for an alert driver at a legal speed. */
const CHILD_TTC = 2.3;
/** Slowest speed at which a hazard starts (m/s). */
const MIN_SPEED = 5;
const WINDOW_S = 5;

export interface HazardFrame {
  simTime: number;
  dt: number;
  pos: Vec2;
  yaw: number;
  /** Speed along the vehicle (m/s). */
  vx: number;
  front: Vec2;
  throttle: number;
  brake: number;
  steer: number;
  lead: { gap: number; headway: number; agent: TrafficAgent } | null;
}

/**
 * Where a child can stand on the pavement and run out from, on a clear stretch of the road being
 * driven; null when there is none here. Straight into the driver's own line, so there is a real conflict.
 */
export function childSpot(network: RoadNetwork, f: { pos: Vec2; yaw: number; vx: number }, leadGap: number | null): { kerb: Vec2; out: Vec2; ball: Vec2 } | null {
  const loc = network.locate(f.pos);
  if (loc.kind !== 'road' || !loc.roadId || !loc.side) return null;
  const r = network.road(loc.roadId);
  const side = loc.side === 'with' ? 1 : -1;
  const along = { x: r.dir.x * side, z: r.dir.z * side };
  if (Math.sin(f.yaw) * along.x + Math.cos(f.yaw) * along.z < 0.95) return null;
  const start = side === 1 ? r.start : r.end;
  const s = (f.pos.x - start.x) * along.x + (f.pos.z - start.z) * along.z;
  const ahead = Math.max(42, Math.min(65, f.vx * 4.5));
  if (s + ahead > r.length - 14 || (leadGap !== null && leadGap < ahead + 6)) return null; // no vehicle in between
  const left = { x: along.z, z: -along.x };
  const at = (d: number, t: number): Vec2 => ({ x: start.x + along.x * d + left.x * t, z: start.z + along.z * d + left.z * t });
  const lateral = (f.pos.x - start.x) * left.x + (f.pos.z - start.z) * left.z;
  return { kerb: at(s + ahead, r.halfWidth + 0.7), out: at(s + ahead, lateral), ball: at(s + ahead + 0.3, r.halfWidth + 0.2) };
}

export class HazardTest {
  readonly records: HazardRecord[] = [];
  status: 'active' | 'done' = 'active';
  /** The ball the child runs after (drawn by the scene). */
  ball: Vec2 | null = null;
  private readonly rng: SeededRandom;
  private readonly order: HazardKind[];
  private nextAt: number;
  private armed: { ped: number; stop: Vec2; out: Vec2; until: number } | null = null;
  private live: { rec: HazardRecord; baseSteer: number; throttleOn: boolean; agent: TrafficAgent | null; ped: number | null } | null = null;
  private waitingSince = 0;

  constructor(
    seed: number,
    private readonly network: RoadNetwork,
    private readonly peds: PedestrianSystem,
    private readonly emit: (type: BehaviourEventType, data: Record<string, EventValue>) => void,
  ) {
    this.rng = new SeededRandom(seed ^ 0x51ab);
    peds.ensureChildren(4);
    // Balanced, shuffled order.
    this.order = Array.from({ length: HAZARD_COUNT }, (_, i) => (i % 2 ? 'lead' : 'child') as HazardKind);
    for (let i = this.order.length - 1; i > 0; i--) {
      const j = this.rng.int(0, i);
      [this.order[i], this.order[j]] = [this.order[j], this.order[i]];
    }
    this.nextAt = this.rng.range(10, 18);
  }

  /** Median of the measured reaction times (s). */
  get medianReactionS(): number | null {
    const v = this.records.map((r) => r.reactionS).filter((x): x is number => x !== null).sort((a, b) => a - b);
    if (!v.length) return null;
    const m = v.length >> 1;
    return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
  }

  end(): void {
    if (this.status === 'done') return;
    this.status = 'done';
    this.disarm();
    const n = (o: HazardOutcome) => this.records.filter((r) => r.outcome === o).length;
    this.emit('hazard_test_complete', {
      hazards: this.records.length,
      median_reaction_s: this.medianReactionS === null ? null : +this.medianReactionS.toFixed(3),
      collisions: n('collision'),
      stopped: n('stopped'),
      avoided: n('avoided'),
    });
  }

  /** The engine reports every collision, so a hit during a hazard is counted against it. */
  onCollision(withWhat: string): void {
    const l = this.live;
    if (l && (withWhat === 'pedestrian') === (l.rec.kind === 'child')) l.rec.outcome = 'collision';
  }

  update(f: HazardFrame): void {
    if (this.status === 'done') return;
    if (this.live) {
      this.measure(f);
      return;
    }
    if (this.records.length >= HAZARD_COUNT || f.simTime > MAX_S) {
      this.end();
      return;
    }
    if (this.armed) {
      this.watchArmed(f);
      return;
    }
    if (f.simTime < this.nextAt) {
      this.waitingSince = f.simTime;
      return;
    }
    // A calm moment only: moving, not already braking or turning.
    if (f.vx < MIN_SPEED || f.brake > 0.02 || Math.abs(f.steer) > 0.3) return;
    this.tryStart(f);
  }

  private tryStart(f: HazardFrame): void {
    let kind = this.order[this.records.length];
    // Nobody in front (or no room for a child) for a while: use the other hazard, so the test goes on.
    if (f.simTime - this.waitingSince > 20) kind = kind === 'lead' ? 'child' : 'lead';
    if (kind === 'lead') {
      const l = f.lead;
      if (!l || l.headway < 0.8 || l.headway > 3 || l.gap < 6 || l.agent.v < MIN_SPEED || l.agent.style === 'bicycle' || l.agent.park) return;
      l.agent.panic = 2.4;
      this.begin(f, 'lead', l.gap, l.agent, null);
      return;
    }
    this.arm(f);
  }

  /** Put a child on the pavement well ahead, on a clear stretch of the road being driven. */
  private arm(f: HazardFrame): void {
    const c = childSpot(this.network, f, f.lead?.gap ?? null);
    if (!c) return;
    const { kerb, out } = c;
    const ped = this.peds.stageChild(kerb, out, f.pos);
    if (ped === null) return;
    this.armed = { ped, stop: kerb, out, until: f.simTime + 14 };
    this.ball = c.ball;
  }

  private disarm(): void {
    if (this.armed) this.peds.releaseChild(this.armed.ped);
    this.armed = null;
    this.ball = null;
  }

  private watchArmed(f: HazardFrame): void {
    const a = this.armed!;
    const d = this.ahead(f, a.out);
    if (f.simTime > a.until || d < 4 || f.vx < 2) {
      // Turned off, stopped or too late: try again further on.
      this.disarm();
      this.nextAt = f.simTime + 3;
      return;
    }
    if (d / Math.max(f.vx, 0.1) > CHILD_TTC) return;
    this.peds.releaseChild(a.ped, true);
    this.ball = { ...a.out };
    this.armed = null;
    this.begin(f, 'child', d, null, a.ped);
  }

  private begin(f: HazardFrame, kind: HazardKind, gapM: number, agent: TrafficAgent | null, ped: number | null): void {
    const rec: HazardRecord = {
      kind, onset: f.simTime, speedKmh: f.vx * 3.6, gapM, reactionS: null,
      response: f.brake > 0.08 ? 'already_braking' : 'none', liftS: null, minGapM: gapM, outcome: 'avoided',
    };
    this.live = { rec, baseSteer: f.steer, throttleOn: f.throttle > 0.05, agent, ped };
    this.emit('hazard_onset', { hazard: kind, index: this.records.length + 1, speed_kmh: +rec.speedKmh.toFixed(1), gap_m: +gapM.toFixed(1), ttc_s: +(gapM / Math.max(f.vx, 0.1)).toFixed(2) });
  }

  private ahead(f: HazardFrame, p: Vec2): number {
    return (p.x - f.front.x) * Math.sin(f.yaw) + (p.z - f.front.z) * Math.cos(f.yaw);
  }

  private measure(f: HazardFrame): void {
    const { rec, agent, ped } = this.live!;
    const t = f.simTime - rec.onset;
    if (this.live!.throttleOn && rec.liftS === null && f.throttle < 0.05) rec.liftS = t;
    if (rec.response === 'none') {
      if (f.brake > 0.08) {
        rec.response = 'brake';
        rec.reactionS = t;
      } else if (Math.abs(f.steer - this.live!.baseSteer) > 0.35) {
        rec.response = 'steer';
        rec.reactionS = t;
      }
    }
    const target = agent ? agent.pose : ped !== null ? this.peds.peds[ped].pose : null;
    if (target) {
      const d = Math.hypot(target.x - f.front.x, target.z - f.front.z) - (agent ? agent.length / 2 : 0.3);
      rec.minGapM = Math.min(rec.minGapM, Math.max(0, d));
    }
    if (f.vx < 0.5 && rec.outcome === 'avoided') rec.outcome = 'stopped';
    if (t < WINDOW_S) return;
    this.records.push(rec);
    this.live = null;
    this.ball = null;
    this.nextAt = f.simTime + this.rng.range(9, 20);
    this.waitingSince = f.simTime;
    this.emit('hazard_response', {
      hazard: rec.kind, index: this.records.length, response: rec.response,
      reaction_s: rec.reactionS === null ? null : +rec.reactionS.toFixed(3),
      throttle_release_s: rec.liftS === null ? null : +rec.liftS.toFixed(3),
      speed_at_onset_kmh: +rec.speedKmh.toFixed(1), min_gap_m: +rec.minGapM.toFixed(2), outcome: rec.outcome,
    });
  }
}

import { LaneGraph, type PathElement } from './LaneGraph';
import { DRIVER_PROFILES, type DriverProfile } from './profiles';
import { projectOnPolyline, samplePolyline, type PathPose } from './polyline';
import type { SignalController } from '../traffic-lights/SignalController';
import type { DriverProfileName, TrafficConfig, Weather } from '../scenarios/types';
import { SeededRandom } from '../../utils/rng';
import type { Vec2 } from '../../utils/math';

export type CarStyle = 'hatch' | 'kei' | 'sedan' | 'taxi' | 'minivan' | 'suv' | 'wagon' | 'kei_truck' | 'kei_van' | 'liftback' | 'sports';

export const CAR_STYLE_DIMS: Record<CarStyle, { length: number; width: number }> = {
  hatch: { length: 3.99, width: 1.695 },
  kei: { length: 3.395, width: 1.475 },
  sedan: { length: 4.6, width: 1.75 },
  taxi: { length: 4.6, width: 1.75 },
  minivan: { length: 4.69, width: 1.695 },
  suv: { length: 4.6, width: 1.855 },
  wagon: { length: 4.65, width: 1.75 },
  kei_truck: { length: 3.395, width: 1.475 },
  kei_van: { length: 3.395, width: 1.475 },
  liftback: { length: 4.54, width: 1.76 },
  sports: { length: 4.3, width: 1.78 },
};

export interface TrafficAgent {
  id: number;
  /** Driving-school training car (roof sign). */
  trainer?: boolean;
  style: CarStyle;
  color: string;
  length: number;
  width: number;
  profile: DriverProfile;
  el: number;
  s: number;
  v: number;
  acc: number;
  /** Next connector chosen while on a lane. */
  planned: number | null;
  pose: PathPose;
  prev: PathPose;
  braking: boolean;
  indicator: 'left' | 'right' | null;
  /** Remaining time the agent stays stopped after being hit (s). */
  stunned: number;
  /** Stop-sign state for the current lane. */
  stopTimer: number;
  stopCleared: boolean;
  /** Yellow-light decision latched for the current lane. */
  yellowDecision: 'stop' | 'go' | null;
  /** Level crossing already stopped at on the current lane (and dwell timer). */
  railCleared: string | null;
  railTimer: number;
}

/** Information about the participant vehicle the traffic system needs. */
export interface PlayerInfo {
  pos: Vec2;
  yaw: number;
  speed: number;
  length: number;
  inIntersection: string | null;
}

export interface TrafficContext {
  simTime: number;
  signals: Map<string, SignalController>;
  player: PlayerInfo;
  /** True if pedestrians occupy (or, for unsignalised crossings, wait at) the crosswalk. */
  crosswalkBusy: (id: string) => boolean;
  /** Points to stop for (e.g. a fallen pedestrian in the road). */
  hazards?: Vec2[];
}

// A mixed fleet: every body type, with kei cars and hatchbacks most common (as on Japanese streets).
const STYLES: CarStyle[] = ['hatch', 'hatch', 'kei', 'kei', 'kei', 'kei_van', 'sedan', 'sedan', 'taxi', 'liftback', 'minivan', 'minivan', 'suv', 'suv', 'wagon', 'kei_truck', 'sports'];
// Mostly distinct colours: one white and one silver among many, so no single colour dominates the road.
const COLORS = [
  '#f2f2ef', '#17181b', '#a7adb3', '#5b6168', '#a3161c', '#c8282d', '#1f3463', '#2f6db5', '#7fb2d9', '#3d6b45',
  '#2a7a78', '#e7c13a', '#d9702a', '#e7a4b4', '#6b4a32', '#d6c9a8', '#5c1a2b', '#9fd3c0', '#4a3f6b', '#8a9a3a',
];
const TAXI_COLORS = ['#1b1c1f', '#e8c33a', '#2c5f3a'];
/** Driving-school fleet: white training sedans / hatchbacks with a roof sign. */
const SCHOOL_STYLES: CarStyle[] = ['sedan', 'sedan', 'hatch', 'hatch', 'liftback', 'wagon', 'kei'];
// Training cars come in several school colours (white, silver, blue, red, green).
const SCHOOL_COLORS = ['#f2f2ef', '#a7adb3', '#2f6db5', '#1f3463', '#a3161c', '#3d6b45', '#7fb2d9', '#e7c13a'];

/**
 * Autonomous traffic following the lane graph. Longitudinal control uses the
 * Intelligent Driver Model against the most restrictive of: vehicle ahead,
 * participant vehicle, stop line (red / yellow / 止まれ), pedestrians on a
 * crosswalk and intersection-entry blocking (occupied or yield conflicts).
 * Motion is kinematic along the path; vehicles do not leave their lane.
 */
export class TrafficSystem {
  readonly graph: LaneGraph;
  readonly agents: TrafficAgent[] = [];
  private rng: SeededRandom;
  private weather: Weather = 'clear';
  private onEl = new Map<number, TrafficAgent[]>();

  constructor(graph: LaneGraph, config: TrafficConfig, count: number, seed: number, avoid: Vec2[]) {
    this.graph = graph;
    this.rng = new SeededRandom(seed);
    const mix = config.profileMix;
    const names = Object.keys(mix) as DriverProfileName[];
    const total = names.reduce((a, n) => a + Math.max(0, mix[n]), 0) || 1;
    const lanes = graph.lanes;
    const totalLen = lanes.reduce((a, l) => a + l.length, 0);
    let attempts = 0;
    while (this.agents.length < count && attempts++ < count * 50) {
      // Lane weighted by length.
      let r = this.rng.range(0, totalLen);
      let lane = lanes[0];
      for (const l of lanes) {
        r -= l.length;
        if (r <= 0) {
          lane = l;
          break;
        }
      }
      if (lane.length < 30) continue;
      const s = this.rng.range(8, lane.length - 20);
      const pose = samplePolyline(lane, s);
      if (avoid.some((p) => Math.hypot(p.x - pose.x, p.z - pose.z) < 35)) continue;
      if (this.agents.some((a) => a.el === lane.id && Math.abs(a.s - s) < 14)) continue;
      let pick = this.rng.range(0, total);
      let profileName: DriverProfileName = 'normal';
      for (const n of names) {
        pick -= Math.max(0, mix[n]);
        if (pick <= 0) {
          profileName = n;
          break;
        }
      }
      const school = config.fleet === 'school';
      const style = this.rng.pick(school ? SCHOOL_STYLES : STYLES);
      const dims = CAR_STYLE_DIMS[style];
      const agent: TrafficAgent = {
        id: this.agents.length,
        style,
        color: school ? this.rng.pick(SCHOOL_COLORS) : style === 'taxi' ? this.rng.pick(TAXI_COLORS) : this.rng.pick(COLORS),
        trainer: school,
        length: dims.length,
        width: dims.width,
        profile: DRIVER_PROFILES[profileName],
        el: lane.id,
        s,
        v: lane.speedLimit * 0.5,
        acc: 0,
        planned: null,
        pose: { ...pose },
        prev: { ...pose },
        braking: false,
        indicator: null,
        stunned: 0,
        stopTimer: 0,
        stopCleared: false,
        yellowDecision: null,
        railCleared: null,
        railTimer: 0,
      };
      agent.planned = this.chooseNext(lane);
      this.agents.push(agent);
    }
  }

  private weatherIntensity = 0.5;
  setWeather(w: Weather, intensity = 0.5): void {
    this.weather = w;
    this.weatherIntensity = intensity;
  }

  private chooseNext(lane: PathElement): number {
    const opts = lane.next.map((id) => this.graph.el(id));
    const w = opts.map((c) => (c.turn === 'straight' ? 0.5 : 0.25));
    let r = this.rng.range(0, w.reduce((a, b) => a + b, 0));
    for (let i = 0; i < opts.length; i++) {
      r -= w[i];
      if (r <= 0) return opts[i].id;
    }
    return opts[opts.length - 1].id;
  }

  update(dt: number, ctx: TrafficContext): void {
    this.onEl.clear();
    for (const a of this.agents) {
      let list = this.onEl.get(a.el);
      if (!list) this.onEl.set(a.el, (list = []));
      list.push(a);
    }
    for (const a of this.agents) {
      a.prev.x = a.pose.x;
      a.prev.z = a.pose.z;
      a.prev.yaw = a.pose.yaw;
    }
    // Decide all accelerations first (synchronous update), then integrate.
    for (const a of this.agents) a.acc = this.decide(a, ctx);
    for (const a of this.agents) this.integrate(a, dt);
  }

  private desiredSpeed(a: TrafficAgent, el: PathElement): number {
    const k = this.weatherIntensity;
    // AI drivers slow down in bad weather — more so in heavy rain, thick fog and snow.
    const wf = this.weather === 'rain' ? 0.95 - 0.1 * k : this.weather === 'fog' ? 0.92 - 0.14 * k : this.weather === 'snow' ? 0.8 - 0.2 * k : 1;
    let v0 = el.speedLimit * a.profile.speedFactor * wf;
    if (el.kind === 'connector' && el.turn !== 'straight') v0 = Math.min(v0, a.profile.turnSpeed);
    // Respect zone limits (school zones), with the profile's usual margin.
    // Look ahead by the braking distance so the car is already slow when it enters the zone.
    const look = (a.v * a.v) / (2 * a.profile.decel) + 4;
    const ax = a.pose.x + Math.sin(a.pose.yaw) * look;
    const az = a.pose.z + Math.cos(a.pose.yaw) * look;
    for (const z of this.graph.network.map.zones ?? []) {
      const inside = (x: number, zz: number) => x >= z.min.x && x <= z.max.x && zz >= z.min.z && zz <= z.max.z;
      if (inside(a.pose.x, a.pose.z) || inside(ax, az)) {
        v0 = Math.min(v0, (z.speedLimitKmh / 3.6) * Math.min(a.profile.speedFactor, 1));
      }
    }
    return Math.max(v0, 1);
  }

  /** IDM acceleration toward an obstacle at `gap` metres closing at `dv` m/s. */
  private idm(a: TrafficAgent, v0: number, gap: number, dv: number): number {
    const p = a.profile;
    const T = p.headway * (this.weather === 'clear' ? 1 : this.weather === 'snow' ? 1.6 : 1.25);
    const sStar = p.minGap + Math.max(0, a.v * T + (a.v * dv) / (2 * Math.sqrt(p.accel * p.decel)));
    const g = Math.max(gap, 0.1);
    return p.accel * (1 - Math.pow(a.v / v0, 4) - (sStar / g) ** 2);
  }

  private decide(a: TrafficAgent, ctx: TrafficContext): number {
    if (a.stunned > 0) return -9;
    const el = this.graph.el(a.el);
    const v0 = this.desiredSpeed(a, el);
    let acc = a.profile.accel * (1 - Math.pow(a.v / v0, 4));
    const half = a.length / 2;
    a.indicator = null;

    // Path ahead: current element, planned connector, the lane after it.
    const seq: { el: PathElement; off: number }[] = [{ el, off: -a.s }];
    if (el.kind === 'lane' && a.planned !== null) {
      const c = this.graph.el(a.planned);
      seq.push({ el: c, off: el.length - a.s });
      seq.push({ el: this.graph.el(c.next[0]), off: el.length - a.s + c.length });
      if (c.turn !== 'straight' && el.length - a.s < 35) a.indicator = c.turn as 'left' | 'right';
    } else if (el.kind === 'connector') {
      const next = this.graph.el(el.next[0]);
      seq.push({ el: next, off: el.length - a.s });
      if (el.turn !== 'straight') a.indicator = el.turn as 'left' | 'right';
    }

    const consider = (gap: number, dv: number) => {
      acc = Math.min(acc, this.idm(a, v0, gap, dv));
    };
    /** Stationary virtual obstacle: stop with the front bumper ~0.5 m before `dist`. */
    const considerLine = (dist: number) => consider(dist + a.profile.minGap - 0.5, a.v);

    // Slow down ahead of a turn.
    if (el.kind === 'lane' && a.planned !== null) {
      const c = this.graph.el(a.planned);
      if (c.turn !== 'straight') {
        const d = el.length - a.s;
        const vAllow = Math.sqrt(a.profile.turnSpeed ** 2 + 2 * a.profile.decel * Math.max(0, d - 2));
        if (a.v > vAllow) acc = Math.min(acc, -a.profile.decel);
      }
    }

    // 1) Vehicles ahead along the path.
    for (const { el: e, off } of seq) {
      const list = this.onEl.get(e.id);
      if (!list) continue;
      for (const o of list) {
        if (o === a) continue;
        const along = off + o.s;
        if (along <= 0) continue;
        if (along > 80) continue;
        consider(along - half - o.length / 2, a.v - o.v);
      }
    }

    // 2) The participant's car if it sits on our path.
    const pl = ctx.player;
    for (const { el: e, off } of seq) {
      const pr = projectOnPolyline(e, pl.pos);
      if (pr.dist > 1.9) continue;
      const along = off + pr.s;
      if (along <= -half || along > 80) continue;
      const head = Math.cos(pl.yaw - samplePolyline(e, pr.s).yaw);
      consider(along - half - pl.length / 2, a.v - pl.speed * head);
      break;
    }

    // 2b) Hazards on the path (pedestrians in the road after an incident).
    for (const h of ctx.hazards ?? []) {
      if (Math.abs(h.x - a.pose.x) > 60 || Math.abs(h.z - a.pose.z) > 60) continue;
      for (const { el: e, off } of seq) {
        const pr = projectOnPolyline(e, h);
        if (pr.dist > 1.8) continue;
        const along = off + pr.s;
        if (along > -0.5 && along < 60) consider(along - half - 0.4, a.v);
        break;
      }
    }

    // 3) Stop lines (signals and 止まれ) on the current lane.
    if (el.kind === 'lane' && el.approach && el.stopS !== undefined) {
      const ap = el.approach;
      const toLine = el.stopS - a.s - half;
      if (toLine > -half) {
        let mustStop = false;
        if (ap.control === 'signal' && ap.signalGroup) {
          const ctrl = ctx.signals.get(ap.intersectionId)!;
          const aspect = ctrl.aspect(ap.signalGroup, ctx.simTime);
          if (aspect === 'green') a.yellowDecision = null;
          else if (aspect === 'red') {
            // Stop unless already committed on yellow (then clear the junction).
            mustStop = a.yellowDecision !== 'go' && toLine > -0.5;
          } else {
            if (a.yellowDecision === null) {
              const need = (a.v * a.v) / (2 * Math.max(toLine, 0.1));
              a.yellowDecision = toLine > 0 && need <= a.profile.yellowStopDecel ? 'stop' : 'go';
            }
            mustStop = a.yellowDecision === 'stop';
          }
        } else if (ap.control === 'stop' && !a.stopCleared) {
          mustStop = true;
        }
        if (mustStop) considerLine(toLine);
      }
    }

    // 3b) Level crossings (踏切): full stop before the line, then proceed.
    if (el.kind === 'lane') {
      for (const rc of this.graph.network.map.railCrossings ?? []) {
        if (rc.roadId !== el.roadId || a.railCleared === rc.id) continue;
        const road = this.graph.network.road(rc.roadId);
        const trimStart = road.fullLength - road.length - this.trimEnd(road);
        const sRoad = rc.s - trimStart;
        const sCentre = el.side === 'with' ? sRoad : road.length - sRoad;
        const stopS = sCentre - (rc.width / 2 + 3);
        const toLine = stopS - a.s - half;
        if (toLine < -1) continue;
        if (toLine < 2.5 && a.v < 0.3) {
          a.railTimer += 1 / 120;
          if (a.railTimer > 1.5) {
            a.railCleared = rc.id;
            a.railTimer = 0;
            continue;
          }
        }
        considerLine(toLine);
      }
    }

    // 4) Pedestrians on crosswalks ahead (or waiting at unsignalised ones).
    for (const { el: e, off } of seq) {
      if (e.kind !== 'lane') continue;
      for (const cw of e.crosswalks) {
        const front = off + cw.s0 - half - 1.0;
        if (front < -0.5 || front > 50) continue;
        if (ctx.crosswalkBusy(cw.id)) considerLine(front);
        // 押しボタン式信号: stop at the line (≈2 m before the stripes) on red, or on yellow if we can.
        const ctrl = ctx.signals.get(cw.id);
        if (ctrl) {
          const aspect = ctrl.aspect('A', ctx.simTime);
          const toLine = front - 1.5;
          if (aspect === 'red' && toLine > -0.5) considerLine(toLine);
          else if (aspect === 'yellow' && toLine > 0 && (a.v * a.v) / (2 * toLine) <= a.profile.yellowStopDecel) considerLine(toLine);
        }
      }
    }

    // 5) Intersection entry: occupied conflicts, yield rules, blocked exit.
    if (el.kind === 'lane' && a.planned !== null) {
      const c = this.graph.el(a.planned);
      const toEntry = el.length - a.s - half;
      const stopArmWaiting = el.approach?.control === 'stop' && !a.stopCleared;
      if (toEntry < 30 && !stopArmWaiting && this.entryBlocked(a, c, ctx)) {
        considerLine(Math.max(toEntry, 0.05));
      }
    }

    return Math.max(-9, Math.min(acc, a.profile.accel));
  }

  /** Whether a vehicle should hold before entering connector c. */
  private entryBlocked(a: TrafficAgent, c: PathElement, ctx: TrafficContext): boolean {
    for (const cid of c.conflicts) {
      const list = this.onEl.get(cid);
      if (list && list.some((o) => o !== a)) return true;
    }
    for (const cid of c.yieldsTo) {
      const cc = this.graph.el(cid);
      const src = this.graph.el(cc.fromLane!);
      const list = this.onEl.get(src.id);
      if (list) {
        for (const o of list) {
          if (o.planned !== cid) continue;
          const dist = src.length - o.s;
          if (dist < 60 && dist / Math.max(o.v, 0.5) < a.profile.gapAcceptance && o.v > 0.5) return true;
          if (dist < 6) return true;
        }
      }
      // The participant approaching on a lane we must yield to (intent unknown → assume conflict).
      const pl = ctx.player;
      const pr = projectOnPolyline(src, pl.pos);
      if (pr.dist < 1.9) {
        const dist = src.length - pr.s;
        const head = Math.cos(pl.yaw - samplePolyline(src, pr.s).yaw);
        if (head > 0.5 && dist < 60 && (dist < 6 || dist / Math.max(pl.speed, 0.5) < a.profile.gapAcceptance)) return true;
      }
    }
    // Participant inside the intersection near our path.
    if (ctx.player.inIntersection === c.intersectionId) {
      if (projectOnPolyline(c, ctx.player.pos).dist < 2.6) return true;
    }
    // Do not enter if the exit lane is backed up to the box edge.
    const exit = this.onEl.get(c.next[0]);
    if (exit && exit.some((o) => o.s < o.length / 2 + a.length + 1 && o.v < 1)) return true;
    return false;
  }

  private trimEnd(r: { def: { to: string }; dir: { x: number } }): number {
    const ix = this.graph.network.intersection(r.def.to);
    return Math.abs(r.dir.x) > 0.5 ? ix.halfX : ix.halfZ;
  }

  private integrate(a: TrafficAgent, dt: number): void {
    if (a.stunned > 0) {
      a.stunned = Math.max(0, a.stunned - dt);
      a.v = 0;
      a.braking = true;
      return;
    }
    const el0 = this.graph.el(a.el);
    // Stop-sign dwell: count time spent stopped at the line.
    if (el0.kind === 'lane' && el0.approach?.control === 'stop' && !a.stopCleared) {
      const toLine = (el0.stopS ?? el0.length) - a.s - a.length / 2;
      if (toLine < 2.5 && a.v < 0.3) {
        a.stopTimer += dt;
        if (a.stopTimer >= a.profile.stopDuration) {
          const c = a.planned !== null ? this.graph.el(a.planned) : null;
          if (!c || !this.entryBlockedForStop(a, c)) a.stopCleared = true;
        }
      }
    }
    a.braking = a.acc < -0.6 || (a.v < 0.1 && a.acc <= 0);
    a.v = Math.max(0, a.v + a.acc * dt);
    a.s += a.v * dt;
    let el = this.graph.el(a.el);
    while (a.s > el.length) {
      a.s -= el.length;
      if (el.kind === 'lane') {
        a.el = a.planned ?? el.next[0];
        a.planned = null;
      } else {
        a.el = el.next[0];
        const lane = this.graph.el(a.el);
        a.planned = this.chooseNext(lane);
        a.stopCleared = false;
        a.stopTimer = 0;
        a.yellowDecision = null;
        a.railCleared = null;
        a.railTimer = 0;
      }
      el = this.graph.el(a.el);
    }
    samplePolyline(el, a.s, a.pose);
  }

  private entryBlockedForStop(a: TrafficAgent, c: PathElement): boolean {
    for (const cid of c.conflicts) {
      const list = this.onEl.get(cid);
      if (list && list.some((o) => o !== a)) return true;
    }
    for (const cid of c.yieldsTo) {
      const src = this.graph.el(this.graph.el(cid).fromLane!);
      const list = this.onEl.get(src.id);
      if (list?.some((o) => o.planned === cid && (src.length - o.s) / Math.max(o.v, 0.5) < a.profile.gapAcceptance && src.length - o.s < 60)) {
        return true;
      }
    }
    return false;
  }
}

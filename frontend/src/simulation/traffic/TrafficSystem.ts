import { CURB_HEIGHT } from '../maps/RoadNetwork';
import { LaneGraph, type PathElement } from './LaneGraph';
import { DRIVER_PROFILES, type DriverProfile } from './profiles';
import { makePolyline, projectOnPolyline, samplePolyline, type PathPose, type Polyline } from './polyline';
import type { ParkingBay } from '../world/layout';
import type { SignalController } from '../traffic-lights/SignalController';
import type { DriverProfileName, TrafficConfig, Weather } from '../scenarios/types';
import { SeededRandom } from '../../utils/rng';
import { MS_TO_KMH, type Vec2 } from '../../utils/math';
import { guideGap } from '../telemetry/monitors';
import { isHeavy, type HeavyStyle } from '../vehicles/heavyVehicles';

export type CarStyle = 'hatch' | 'kei' | 'sedan' | 'taxi' | 'minivan' | 'suv' | 'wagon' | 'kei_truck' | 'kei_van' | 'liftback' | 'sports' | TwoWheelStyle | HeavyStyle;
/** AI two-wheelers: ride near the kerb in the left lane. */
export type TwoWheelStyle = 'bicycle' | 'scooter' | 'motorcycle' | 'sport' | 'cruiser';
export const isTwoWheel = (s: CarStyle): s is TwoWheelStyle => s === 'bicycle' || s === 'scooter' || s === 'motorcycle' || s === 'sport' || s === 'cruiser';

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
  bicycle: { length: 1.8, width: 0.6 },
  scooter: { length: 1.75, width: 0.68 },
  motorcycle: { length: 2.05, width: 0.8 },
  sport: { length: 2.1, width: 0.75 },
  cruiser: { length: 2.45, width: 0.95 },
  bus: { length: 9, width: 2.3 },
  minibus: { length: 7, width: 2 },
  truck: { length: 6.25, width: 1.9 },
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
  /** Emergency braking for this long (s): the reaction test's "vehicle ahead brakes" hazard. */
  panic?: number;
  /** Stop-sign state for the current lane. */
  stopTimer: number;
  stopCleared: boolean;
  /** Yellow-light decision latched for the current lane. */
  yellowDecision: 'stop' | 'go' | null;
  /** Level crossing already stopped at on the current lane (and dwell timer). */
  railCleared: string | null;
  railTimer: number;
  /** Sideways offset from the lane centre toward the kerb (m, + = left). Bikes keep left; cars move out to pass them. */
  lateral: number;
  /** Where `lateral` is heading (smoothed). */
  lateralTarget: number;
  /** Motorbikes: their usual place in the lane. */
  keepLeft?: number;
  /** Two-wheelers: own top speed (m/s) and lean angle (rad) for drawing. */
  vmax?: number;
  lean: number;
  /** Buses: the bus stop already served on this lane, and how long the doors have been open (s). */
  stopServed?: number;
  dwell?: number;
  /** Where a cyclist rides on straight road: in the lane, on the 路側帯 strip outside the edge line, or on the pavement. */
  ridesOn?: 'lane' | 'strip' | 'pavement';
  /** Height of the riding surface (pavement is at kerb height). */
  elev: number;
  /** Using a car park: turning in, parked, or reversing out and driving back to the road. */
  park?: ParkState;
  /** Lane on which this agent last decided whether to stop at a car park (decided once per lane). */
  parkChecked?: number;
  /** Broken down at the kerb: hazard lights on, never moves. */
  hazardLights?: boolean;
  /** Reversing (white reversing lamps). */
  reversing?: boolean;
}

interface ParkState {
  phase: 'in' | 'parked' | 'out';
  spot: number;
  path: Polyline | null;
  /** Distance travelled along `path`. */
  d: number;
  /** Length at the start of the path driven in reverse (backing out of the bay). */
  reverse: number;
  /** Time left parked (s). */
  wait: number;
}

/** A car-park bay linked to the lane that passes its entrance. */
interface ParkSpot {
  bay: ParkingBay;
  /** Lane that passes the gate on the lot side, and the gate's arc length on it. */
  el: number;
  sGate: number;
  taken: boolean;
}

type P2 = { x: number; z: number };
const bezier = (p0: P2, p1: P2, p2: P2, p3: P2, n = 10): P2[] => {
  const out: P2[] = [];
  for (let i = 1; i <= n; i++) {
    const t = i / n;
    const u = 1 - t;
    out.push({
      x: u * u * u * p0.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * p3.x,
      z: u * u * u * p0.z + 3 * u * u * t * p1.z + 3 * u * t * t * p2.z + t * t * t * p3.z,
    });
  }
  return out;
};
const along = (p: P2, d: P2, k: number): P2 => ({ x: p.x + d.x * k, z: p.z + d.z * k });
const fwdOf = (yaw: number): P2 => ({ x: Math.sin(yaw), z: Math.cos(yaw) });
const dedupe = (pts: P2[]): P2[] => pts.filter((p, i) => i === 0 || Math.hypot(p.x - pts[i - 1].x, p.z - pts[i - 1].z) > 0.05);

/** Information about the participant vehicle the traffic system needs. */
export interface PlayerInfo {
  pos: Vec2;
  yaw: number;
  speed: number;
  length: number;
  inIntersection: string | null;
  /** The participant rides a bicycle (cars may pass it when it keeps left). */
  bicycle?: boolean;
}

export interface TrafficContext {
  simTime: number;
  signals: Map<string, SignalController>;
  player: PlayerInfo;
  /** True if pedestrians occupy (or, for unsignalised crossings, wait at) the crosswalk. */
  crosswalkBusy: (id: string) => boolean;
  /** Points to stop for (e.g. a fallen pedestrian in the road). */
  hazards?: Vec2[];
  /** An ambulance on call: drivers near it pull over to the left and stop. */
  siren?: PathPose | null;
  /** Where pedestrians are (cyclists on the pavement give way to them). */
  walkers?: Vec2[];
}

// A mixed fleet: every body type, with kei cars and hatchbacks most common (as on Japanese streets).
const STYLES: CarStyle[] = ['hatch', 'hatch', 'kei', 'kei', 'kei', 'kei_van', 'sedan', 'sedan', 'taxi', 'liftback', 'minivan', 'minivan', 'suv', 'suv', 'wagon', 'kei_truck', 'sports'];
// Mostly distinct colours: one white and one silver among many, so no single colour dominates the road.
const BIKE_COLORS = ['#b4b9bf', '#efe6cf', '#7fb2d9', '#1d1e21', '#e7a4b4', '#9fd3c0', '#c8282d', '#eeeeea'];
const COLORS = [
  '#f2f2ef', '#17181b', '#a7adb3', '#5b6168', '#a3161c', '#c8282d', '#1f3463', '#2f6db5', '#7fb2d9', '#3d6b45',
  '#2a7a78', '#e7c13a', '#d9702a', '#e7a4b4', '#6b4a32', '#d6c9a8', '#5c1a2b', '#9fd3c0', '#4a3f6b', '#8a9a3a',
];
/** Bus skirts, minibus trims and truck cabs. */
const HEAVY_COLORS = ['#2f7d4f', '#1f5fa8', '#c8462d', '#e0a22e', '#3f6f8f'];
const TAXI_COLORS = ['#1b1c1f', '#e8c33a', '#2c5f3a'];
/** How long a bus waits at a stop (s). */
const BUS_DWELL_S = 9;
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
    this.fleetSchool = config.fleet === 'school';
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
      // Always a mix, whatever the participant rides. Bicycles and 原付 keep to the kerb lane.
      // Town: ~21 % bicycles, ~9 % scooters (kerb lane), ~8 % motorcycles. School course: mostly
      // training cars, plus motorcycle-course bikes (二輪教習), a few scooters and cyclists.
      const tw = this.rng.range(0, 1);
      const kerb = lane.lane === 1;
      const style: CarStyle = school
        ? tw < 0.1
          ? 'bicycle'
          : tw < 0.16
            ? 'scooter'
            : tw < 0.3
              ? this.rng.pick(['motorcycle', 'motorcycle', 'sport'] as const)
              : this.rng.pick(SCHOOL_STYLES)
        : kerb && tw < 0.21
          ? 'bicycle'
          : kerb && tw < 0.3
            ? 'scooter'
            : tw > 0.92
              ? this.rng.pick(['motorcycle', 'motorcycle', 'sport', 'cruiser'] as const)
              : this.heavyOr(this.rng.pick(STYLES), tw, config.heavyShare ?? 0.12);
      const twoWheel = isTwoWheel(style);
      const dims = CAR_STYLE_DIMS[style];
      const agent: TrafficAgent = {
        id: this.agents.length,
        style,
        color: school && !twoWheel ? this.rng.pick(SCHOOL_COLORS) : style === 'taxi' ? this.rng.pick(TAXI_COLORS) : isHeavy(style) ? HEAVY_COLORS[this.agents.length % HEAVY_COLORS.length] : this.rng.pick(COLORS),
        trainer: school && !twoWheel,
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
        lateral: 0,
        lateralTarget: 0,
        lean: 0,
        elev: 0,
      };
      if (style === 'bicycle') {
        // ママチャリ riders: on the pavement (allowed slowly, very common in Japan), on the 路側帯 strip
        // outside the white edge line, or in the lane near the kerb.
        const where = this.rng.next();
        agent.ridesOn = school ? 'lane' : where < 0.4 ? 'pavement' : where < 0.7 ? 'strip' : 'lane';
        agent.vmax = (agent.ridesOn === 'pavement' ? this.rng.range(7, 10.5) : this.rng.range(12, 20)) / 3.6;
        agent.lateral = agent.lateralTarget = this.bikeLateral(agent, lane);
        agent.color = this.rng.pick(BIKE_COLORS);
      } else if (style === 'scooter') {
        // 原付: legal maximum 30 km/h.
        agent.vmax = this.rng.range(27, 31) / 3.6;
        agent.lateral = agent.lateralTarget = 0.75;
        agent.color = this.rng.pick(BIKE_COLORS);
      } else if (style === 'motorcycle' || style === 'sport' || style === 'cruiser') {
        agent.lateral = agent.lateralTarget = 0.35;
      }
      agent.planned = this.chooseNext(lane, agent);
      this.agents.push(agent);
    }
    if (config.fleet !== 'school' && (config.heavyShare ?? 0.12) > 0) this.ensureHeavies(count);
  }

  private weatherIntensity = 0.5;
  setWeather(w: Weather, intensity = 0.5): void {
    this.weather = w;
    this.weatherIntensity = intensity;
  }

  /** Offset from the lane centre for a cyclist on this element (pavement, strip or lane). */
  private bikeLateral(a: TrafficAgent, el: PathElement): number {
    if (el.kind !== 'lane') return 1.0; // through junctions: near the edge of the carriageway
    // Come off the pavement in good time before turning left, or the path is wider than the turn.
    if (a.planned !== null && el.length - a.s < 16 && this.graph.el(a.planned).turn === 'left') return Math.min(1.0, (this.graph.network.road(el.roadId!).def.laneWidth) / 2 - 0.45);
    const road = this.graph.network.roads.find((r) => r.def.id === el.roadId);
    if (!road) return 1.0;
    const { laneWidth, shoulderWidth, sidewalkWidth } = road.def;
    if (a.ridesOn === 'pavement' && sidewalkWidth >= 2) return laneWidth / 2 + shoulderWidth + Math.min(1.0, sidewalkWidth / 3); // roadway side of the pavement
    if ((a.ridesOn === 'strip' || a.ridesOn === 'pavement') && shoulderWidth >= 0.6 && !this.obstruction(a, el)) return laneWidth / 2 + shoulderWidth / 2;
    const ob = this.obstruction(a, el);
    return ob ? ob.inner - 0.55 : Math.min(1.0, laneWidth / 2 - 0.45);
  }

  /** Small fleets can come out without a bus or truck by chance: turn a few cars with room around them into them. */
  private ensureHeavies(count: number): void {
    const want: HeavyStyle[] = count >= 16 ? ['bus', 'truck', 'minibus'] : count >= 6 ? ['bus', 'truck'] : [];
    for (const style of want) {
      if (this.agents.some((a) => a.style === style)) continue;
      const a = this.agents.find(
        (c) => !isTwoWheel(c.style) && !isHeavy(c.style) && this.graph.el(c.el).lane === 1 && !this.agents.some((o) => o !== c && o.el === c.el && Math.abs(o.s - c.s) < 20),
      );
      if (!a) return;
      a.style = style;
      a.length = CAR_STYLE_DIMS[style].length;
      a.width = CAR_STYLE_DIMS[style].width;
      a.color = HEAVY_COLORS[a.id % HEAVY_COLORS.length];
    }
  }

  /** Share of the car slots (tw 0.3–0.92) that become buses, minibuses and trucks. */
  private heavyOr(car: CarStyle, tw: number, share: number): CarStyle {
    const u = (tw - 0.3) / 0.62;
    if (u < 0 || u >= share) return car;
    const k = u / share;
    return k < 0.35 ? 'bus' : k < 0.55 ? 'minibus' : 'truck';
  }

  private busStops = new Map<number, number[]>();
  /** Bus stops (their sign posts): buses in the kerb lane pull in, open the doors and wait. */
  setBusStops(points: Vec2[]): void {
    this.busStops.clear();
    for (const p of points) {
      let best: { el: number; s: number; d: number } | null = null;
      for (const l of this.graph.lanes) {
        if (l.lane !== 1) continue;
        const pr = projectOnPolyline(l, p);
        if (pr.dist > 9 || pr.s < 15 || pr.s > l.length - 15) continue;
        const q = samplePolyline(l, pr.s);
        if ((p.x - q.x) * Math.cos(q.yaw) - (p.z - q.z) * Math.sin(q.yaw) <= 0) continue; // on the lane's left
        if (!best || pr.dist < best.d) best = { el: l.id, s: pr.s, d: pr.dist };
      }
      if (best) this.busStops.set(best.el, [...(this.busStops.get(best.el) ?? []), best.s]);
    }
  }

  /** The next stop a bus still has to serve on its lane (arc length), if any. */
  private nextBusStop(a: TrafficAgent, el: PathElement): number | null {
    if ((a.style !== 'bus' && a.style !== 'minibus') || el.kind !== 'lane') return null;
    for (const s of this.busStops.get(el.id) ?? []) if (a.s < s + 2 && a.stopServed !== s) return s;
    return null;
  }

  private chooseNext(lane: PathElement, a?: TrafficAgent): number {
    const opts = lane.next.map((id) => this.graph.el(id));
    // Bicycles and 原付 rarely turn right across traffic (they make a two-stage right turn, 二段階右折,
    // which is not simulated); they go straight or left instead when they can.
    const slow = a && (a.style === 'bicycle' || a.style === 'scooter');
    const w = opts.map((c) => (c.turn === 'straight' ? 0.5 : slow && c.turn === 'right' ? 0.03 : 0.25));
    // Buses keep to streets with bus stops where they can.
    if (a && (a.style === 'bus' || a.style === 'minibus')) opts.forEach((c, i) => (w[i] *= this.busStops.has(c.next[0]) ? 8 : 1));
    let r = this.rng.range(0, w.reduce((a, b) => a + b, 0));
    for (let i = 0; i < opts.length; i++) {
      r -= w[i];
      if (r <= 0) return opts[i].id;
    }
    return opts[opts.length - 1].id;
  }

  private obstructions = new Map<number, { s0: number; s1: number; inner: number }[]>();
  /** Things that close the kerb side of a lane from `s0` to `s1`; `inner` = their edge, sideways from the lane centre. */
  setObstructions(list: { el: number; s0: number; s1: number; inner: number }[]): void {
    this.obstructions.clear();
    for (const o of list) this.obstructions.set(o.el, [...(this.obstructions.get(o.el) ?? []), o]);
  }
  private obstruction(a: TrafficAgent, el: PathElement) {
    const half = a.length / 2;
    return this.obstructions.get(el.id)?.find((o) => a.s + half > o.s0 - 14 && a.s - half < o.s1 + 1);
  }

  /** A broken-down car standing at the kerb (故障車). */
  addBrokenDown(pose: PathPose): TrafficAgent {
    const style = this.rng.pick(['hatch', 'sedan', 'kei', 'wagon', 'minivan'] as CarStyle[]);
    const dims = CAR_STYLE_DIMS[style];
    const a: TrafficAgent = {
      id: this.agents.length, style, color: this.rng.pick(COLORS), length: dims.length, width: dims.width, profile: DRIVER_PROFILES.normal,
      el: 0, s: 0, v: 0, acc: 0, planned: null, pose: { ...pose }, prev: { ...pose }, braking: false, indicator: null, stunned: 0,
      stopTimer: 0, stopCleared: false, yellowDecision: null, railCleared: null, railTimer: 0, lateral: 0, lateralTarget: 0, lean: 0, elev: 0,
      hazardLights: true, park: { phase: 'parked', spot: -1, path: null, d: 0, reverse: 0, wait: Infinity },
    };
    this.agents.push(a);
    return a;
  }

  private fleetSchool = false;
  private spots: ParkSpot[] = [];
  private spotsOnEl = new Map<number, number[]>();

  /**
   * Car parks at public places (hospital, university, warehouse store…): some drivers turn in and
   * park; parked cars later reverse out and drive off. A share of the bays starts occupied.
   */
  /** Car-park bays nobody is parked in (index into the reserved-spot list). */
  freeParkingSpots(): { index: number; bay: ParkingBay }[] {
    return this.spots.flatMap((sp, index) => (sp.taken ? [] : [{ index, bay: sp.bay }]));
  }

  /** Keep a bay free for the participant (no AI car will park there). */
  reserveParkingSpot(index: number): void {
    const sp = this.spots[index];
    if (sp) sp.taken = true;
  }

  setParking(bays: ParkingBay[], maxParked = 18): void {
    this.spots = [];
    this.spotsOnEl.clear();
    for (const bay of bays) {
      let best: { el: number; s: number; d: number } | null = null;
      for (const l of this.graph.lanes) {
        const pr = projectOnPolyline(l, bay.gate);
        if (pr.dist > 7.5 || pr.s < 18 || pr.s > l.length - 12) continue;
        const p = samplePolyline(l, pr.s);
        // The lot must be on the lane's left (turn in left, Japan).
        if ((bay.gate.x - p.x) * Math.cos(p.yaw) - (bay.gate.z - p.z) * Math.sin(p.yaw) <= 0) continue;
        if (!best || pr.dist < best.d) best = { el: l.id, s: pr.s, d: pr.dist };
      }
      if (!best) continue;
      const idx = this.spots.length;
      this.spots.push({ bay, el: best.el, sGate: best.s, taken: false });
      let list = this.spotsOnEl.get(best.el);
      if (!list) this.spotsOnEl.set(best.el, (list = []));
      list.push(idx);
    }
    if (this.fleetSchool) return;
    const order = this.spots.map((_, i) => i).sort(() => this.rng.next() - 0.5);
    for (const i of order.slice(0, Math.min(maxParked, Math.round(this.spots.length * 0.4)))) {
      const sp = this.spots[i];
      const style = this.rng.pick(STYLES);
      const dims = CAR_STYLE_DIMS[style];
      const pose = { x: sp.bay.x, z: sp.bay.z, yaw: sp.bay.yaw };
      sp.taken = true;
      this.agents.push({
        id: this.agents.length,
        style,
        color: style === 'taxi' ? this.rng.pick(TAXI_COLORS) : this.rng.pick(COLORS),
        length: dims.length,
        width: dims.width,
        profile: DRIVER_PROFILES.normal,
        el: sp.el,
        s: sp.sGate,
        v: 0,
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
        lateral: 0,
        lateralTarget: 0,
        lean: 0,
        elev: CURB_HEIGHT + 0.004, // standing on the car-park surface
        park: { phase: 'parked', spot: i, path: null, d: 0, reverse: 0, wait: this.rng.range(8, 160) },
      });
    }
  }

  /** Path from the current pose on the lane, through the gate and along the aisle, nose-in to the bay. */
  private pathIn(from: PathPose, sp: ParkSpot): Polyline {
    const b = sp.bay;
    const dirIn = { x: 0, z: Math.sign(b.aisle - b.gate.z) };
    const f = fwdOf(b.yaw);
    const E = { x: from.x, z: from.z };
    const G = b.gate;
    const pts: P2[] = [E, ...bezier(E, along(E, fwdOf(from.yaw), 5), along(G, dirIn, -3.5), G, 12)];
    const bayP = { x: b.x, z: b.z };
    const dx = b.x - G.x;
    if (Math.abs(dx) < 6) {
      pts.push(...bezier(G, along(G, dirIn, 4), along(bayP, f, -4), bayP, 10));
    } else {
      const sgn = Math.sign(dx);
      const M = { x: G.x, z: b.aisle };
      pts.push(...bezier(G, along(G, dirIn, 2), { x: G.x + sgn * 1.5, z: b.aisle }, { x: G.x + sgn * 4, z: b.aisle }, 6));
      const A = { x: b.x - sgn * 4.5, z: b.aisle };
      if (Math.abs(A.x - M.x) > 4.5) pts.push(A);
      pts.push(...bezier(A, { x: A.x + sgn * 2.5, z: A.z }, along(bayP, f, -3), bayP, 10));
    }
    return makePolyline(dedupe(pts));
  }

  /** Reverse out of the bay into the aisle (turning to face the gate), drive to the gate and turn left onto the lane. */
  private pathOut(sp: ParkSpot): { path: Polyline; reverse: number; sJoin: number } {
    const b = sp.bay;
    const dirIn = { x: 0, z: Math.sign(b.aisle - b.gate.z) };
    const f = fwdOf(b.yaw);
    const G = b.gate;
    const bayP = { x: b.x, z: b.z };
    const toGate = { x: Math.sign(G.x - b.x) || 1, z: 0 };
    const R = { x: b.x - toGate.x * 3, z: b.aisle };
    const rev = [bayP, ...bezier(bayP, along(bayP, f, -2.5), along(R, toGate, 2.5), R, 10)];
    const reverse = makePolyline(dedupe(rev)).length;
    const fwd: P2[] = [];
    const N = { x: G.x - toGate.x * 4, z: b.aisle };
    if ((N.x - R.x) * toGate.x > 1) fwd.push(N);
    const from = fwd.length ? N : R;
    fwd.push(...bezier(from, along(from, toGate, 2.5), along(G, dirIn, 3), G, 8));
    const lane = this.graph.el(sp.el);
    const sJoin = Math.min(lane.length - 2, sp.sGate + 9);
    const J = samplePolyline(lane, sJoin);
    fwd.push(...bezier(G, along(G, dirIn, -3.5), along(J, fwdOf(J.yaw), -4.5), J, 12));
    return { path: makePolyline(dedupe([...rev, ...fwd])), reverse, sJoin };
  }

  /** Drive agents that are using a car park (kinematic, slow, giving way to anyone in front). */
  private updateParking(a: TrafficAgent, dt: number, ctx: TrafficContext): void {
    const pk = a.park!;
    if (a.hazardLights) return;
    const sp = this.spots[pk.spot];
    if (pk.phase === 'parked') {
      a.v = 0;
      a.braking = false;
      a.indicator = null;
      a.reversing = false;
      pk.wait -= dt;
      if (pk.wait > 0) return;
      // One car moving in a car park at a time (no aisle gridlock).
      if (this.siteBusy(sp.bay.site, a)) {
        pk.wait = 2 + this.rng.range(0, 3);
        return;
      }
      // Leave when nothing is coming along the lane near the entrance.
      const lane = this.graph.el(sp.el);
      const busy = (this.onEl.get(sp.el) ?? []).some((o) => o.s > sp.sGate - 30 && o.s < sp.sGate + 12);
      const pl = ctx.player.pos;
      const near = Math.hypot(pl.x - a.pose.x, pl.z - a.pose.z) < 9;
      if (busy || near || lane.length < 1) {
        pk.wait = 1.5;
        return;
      }
      const out = this.pathOut(sp);
      pk.phase = 'out';
      pk.path = out.path;
      pk.reverse = out.reverse;
      pk.d = 0;
      a.s = out.sJoin;
      sp.taken = false;
      return;
    }
    const path = pk.path!;
    const reversing = pk.phase === 'out' && pk.d < pk.reverse;
    const remaining = (reversing ? pk.reverse : path.length) - pk.d;
    let vt = reversing ? 1.3 : pk.phase === 'in' ? 3.2 : 3.6;
    if (pk.phase === 'in' || reversing) vt = Math.min(vt, Math.sqrt(2 * 1.2 * Math.max(0, remaining)) + 0.15);
    // Give way to the participant and to other cars just ahead of where this car is heading.
    const dir = fwdOf(a.pose.yaw + (reversing ? Math.PI : 0));
    const blocked = (x: number, z: number, r: number) => {
      const dx = x - a.pose.x;
      const dz = z - a.pose.z;
      const ahead = dx * dir.x + dz * dir.z;
      return ahead > 0 && ahead < r && Math.abs(dx * dir.z - dz * dir.x) < 2;
    };
    if (blocked(ctx.player.pos.x, ctx.player.pos.z, 6) || this.agents.some((o) => o !== a && o.park?.phase !== 'parked' && blocked(o.pose.x, o.pose.z, 5.5))) vt = 0;
    a.acc = vt > a.v ? 1.5 : -3;
    a.v = vt > a.v ? Math.min(vt, a.v + 1.5 * dt) : Math.max(vt, a.v - 3 * dt);
    a.braking = vt < a.v || a.v < 0.05;
    a.reversing = reversing;
    a.indicator = pk.phase === 'in' && pk.d < 14 ? 'left' : pk.phase === 'out' && pk.d > path.length - 14 ? 'left' : null;
    pk.d = Math.min(reversing ? pk.reverse : path.length, pk.d + a.v * dt);
    samplePolyline(path, pk.d, a.pose);
    if (reversing) a.pose.yaw += Math.PI;
    // Car parks sit at kerb height: ride up the entrance ramp (and back down) instead of sinking into the lot.
    const ground = this.graph.network.groundHeight(a.pose) > 0 ? CURB_HEIGHT + 0.004 : 0;
    a.elev += (ground - a.elev) * Math.min(1, dt * 5);
    if (pk.phase === 'in' && pk.d >= path.length - 0.05) {
      pk.phase = 'parked';
      pk.wait = this.rng.range(25, 150);
      a.pose.x = sp.bay.x;
      a.pose.z = sp.bay.z;
      a.pose.yaw = sp.bay.yaw;
      a.v = 0;
    } else if (pk.phase === 'out' && reversing && pk.d >= pk.reverse - 0.05) {
      // Stopped at the end of the reverse; pull away forward (the loop continues next step).
      pk.reverse = -1;
      a.v = 0;
    } else if (pk.phase === 'out' && pk.d >= path.length - 0.05) {
      // Back on the road: hand over to normal lane following.
      a.park = undefined;
      a.elev = 0;
      a.reversing = false;
      a.parkChecked = sp.el;
      a.el = sp.el;
      a.v = Math.max(a.v, 3.5);
      a.lateral = a.lateralTarget = 0;
      a.planned = this.chooseNext(this.graph.el(sp.el), a);
      a.stopCleared = false;
      a.stopTimer = 0;
      a.yellowDecision = null;
    }
  }

  private siteBusy(site: string, self: TrafficAgent): boolean {
    return this.agents.some((o) => o !== self && o.park && o.park.phase !== 'parked' && this.spots[o.park.spot].bay.site === site);
  }

  /** Whether a car on its lane turns into a car park here (decided once per lane). */
  private maybePark(a: TrafficAgent): void {
    const list = this.spotsOnEl.get(a.el);
    if (!list || a.parkChecked === a.el || isTwoWheel(a.style) || isHeavy(a.style) || a.trainer || a.v > 13) return;
    const sGate = this.spots[list[0]].sGate;
    if (a.s < sGate - 20 || a.s > sGate - 11) return;
    a.parkChecked = a.el;
    if (this.rng.next() > 0.22) return;
    // A free bay at the site whose entrance is just ahead.
    const free = list.filter((i) => !this.spots[i].taken && Math.abs(this.spots[i].sGate - a.s) < 22 && this.spots[i].sGate > a.s);
    if (!free.length) return;
    const i = this.rng.pick(free);
    const sp = this.spots[i];
    if (this.siteBusy(sp.bay.site, a)) return;
    // Nobody close behind (they would have to brake hard).
    if ((this.onEl.get(a.el) ?? []).some((o) => o !== a && o.s < a.s && a.s - o.s < 10)) return;
    sp.taken = true;
    a.park = { phase: 'in', spot: i, path: this.pathIn({ ...a.pose }, sp), d: 0, reverse: 0, wait: 0 };
    a.lateral = a.lateralTarget = 0;
  }

  update(dt: number, ctx: TrafficContext): void {
    this.onEl.clear();
    for (const a of this.agents) {
      // Cars in a car park are off the lane (except while just turning in, so followers still slow down).
      if (a.park && !(a.park.phase === 'in' && a.park.d < 9)) continue;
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
    for (const a of this.agents) if (!a.park) a.acc = this.decide(a, ctx);
    for (const a of this.agents) {
      if (a.panic) a.panic = Math.max(0, a.panic - dt);
      if (a.park) this.updateParking(a, dt, ctx);
      else {
        this.integrate(a, dt);
        if (this.spots.length && this.graph.el(a.el).kind === 'lane') this.maybePark(a);
      }
    }
  }

  /** Comfortable speed through a turn; a wide bend is taken faster than a junction. */
  private turnSpeed(a: TrafficAgent, c: PathElement): number {
    return c.bend ? Math.max(a.profile.turnSpeed, Math.sqrt(1.8 * c.bend)) : a.profile.turnSpeed;
  }

  private desiredSpeed(a: TrafficAgent, el: PathElement): number {
    const k = this.weatherIntensity;
    // AI drivers slow down in bad weather — more so in heavy rain, thick fog and snow.
    const wf = this.weather === 'rain' ? 0.95 - 0.1 * k : this.weather === 'fog' ? 0.92 - 0.14 * k : this.weather === 'snow' ? 0.8 - 0.2 * k : 1;
    let v0 = el.speedLimit * a.profile.speedFactor * wf;
    if (a.vmax) v0 = Math.min(v0, a.vmax * (wf < 1 ? 0.9 : 1));
    if (el.kind === 'connector' && el.turn !== 'straight') v0 = Math.min(v0, this.turnSpeed(a, el));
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

  /** The gap (m) this driver keeps to the vehicle ahead at its present speed: 車間距離, longer on wet or snowy roads. */
  private followGap(a: TrafficAgent): number {
    const p = a.profile;
    const wet = this.weather === 'clear' ? 1 : this.weather === 'snow' ? 2 : 1.4;
    // At least two seconds at any speed; from about 45 km/h the guideline asks for more.
    return Math.max(p.minGap + a.v * 2 * p.following, a.v > 5.5 ? guideGap(a.v * MS_TO_KMH) * p.following : 0) * wet;
  }

  /** IDM acceleration toward an obstacle at `gap` metres closing at `dv` m/s; `keep` = the gap wanted at steady speed. */
  private idm(a: TrafficAgent, v0: number, gap: number, dv: number, keep?: number): number {
    const p = a.profile;
    const T = p.headway * (this.weather === 'clear' ? 1 : this.weather === 'snow' ? 1.6 : 1.25);
    const sStar = p.minGap + Math.max(0, (keep !== undefined ? keep - p.minGap : a.v * T) + (a.v * dv) / (2 * Math.sqrt(p.accel * p.decel)));
    const g = Math.max(gap, 0.1);
    return p.accel * (1 - Math.pow(a.v / v0, 4) - (sStar / g) ** 2);
  }

  private decide(a: TrafficAgent, ctx: TrafficContext): number {
    if (a.stunned > 0) return -9;
    if (a.panic && a.panic > 0) return -7.5;
    const el = this.graph.el(a.el);
    const v0 = this.desiredSpeed(a, el);
    let acc = a.profile.accel * (1 - Math.pow(a.v / v0, 4));
    const half = a.length / 2;
    a.indicator = null;
    let passing = false;

    // Path ahead: current element, planned connector, the lane after it.
    const seq: { el: PathElement; off: number }[] = [{ el, off: -a.s }];
    if (el.kind === 'lane' && a.planned !== null) {
      const c = this.graph.el(a.planned);
      seq.push({ el: c, off: el.length - a.s });
      seq.push({ el: this.graph.el(c.next[0]), off: el.length - a.s + c.length });
      if (c.turn !== 'straight' && !c.bend && el.length - a.s < 35) a.indicator = c.turn as 'left' | 'right';
    } else if (el.kind === 'connector') {
      const next = this.graph.el(el.next[0]);
      seq.push({ el: next, off: el.length - a.s });
      if (el.turn !== 'straight' && !el.bend) a.indicator = el.turn as 'left' | 'right';
    }

    const consider = (gap: number, dv: number) => {
      acc = Math.min(acc, this.idm(a, v0, gap, dv));
    };
    /** A vehicle ahead: keep the full following distance. */
    const follow = (gap: number, dv: number) => {
      acc = Math.min(acc, this.idm(a, v0, gap, dv, this.followGap(a)));
    };
    /** Stationary virtual obstacle: stop with the front bumper ~0.5 m before `dist`. */
    const considerLine = (dist: number) => consider(dist + a.profile.minGap - 0.5, a.v);

    // Slow down ahead of a turn.
    if (el.kind === 'lane' && a.planned !== null) {
      const c = this.graph.el(a.planned);
      if (c.turn !== 'straight') {
        const d = el.length - a.s;
        const vAllow = Math.sqrt(this.turnSpeed(a, c) ** 2 + 2 * a.profile.decel * Math.max(0, d - 2));
        if (a.v > vAllow) acc = Math.min(acc, -a.profile.decel);
      }
    }

    // 0) Buses serve their stops: pull in with the front door at the sign, wait, indicate and leave.
    const stopAt = this.nextBusStop(a, el);
    if (stopAt !== null) {
      const d = stopAt - a.s - half;
      if (d > -2 && d < 60) {
        if (d < 30) a.indicator = 'left';
        considerLine(Math.max(0.1, d));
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
        // Cyclists off the lane (strip / pavement) and vehicles in the lane do not block each other;
        // cyclists on the same strip still follow one another.
        const offLane = (x: TrafficAgent) => x.style === 'bicycle' && x.lateral > 1.55;
        if (offLane(o) !== offLane(a) || (offLane(o) && Math.abs(o.lateral - a.lateral) > 0.8)) continue;
        // A car passes a bicycle in its lane: moves out and slows to a safe passing speed
        // (2026 rule: keep a safe gap or slow down when passing a cyclist). Only on lanes, not in junctions.
        if (o.style === 'bicycle' && !isTwoWheel(a.style) && e.kind === 'lane' && el.kind === 'lane' && along < 25 && el.length - a.s > 20) {
          passing = true;
          a.lateralTarget = -0.7;
          acc = Math.min(acc, this.idm(a, Math.min(v0, o.v + 20 / 3.6), 200, 0));
          continue;
        }
        follow(along - half - o.length / 2, a.v - o.v);
      }
    }

    // 2) The participant's car if it sits on our path.
    const pl = ctx.player;
    for (const { el: e, off } of seq) {
      const pr = projectOnPolyline(e, pl.pos);
      if (pr.dist > 1.9) continue;
      const along = off + pr.s;
      if (along <= -half || along > 80) continue;
      const lp = samplePolyline(e, pr.s);
      const head = Math.cos(pl.yaw - lp.yaw);
      // A player cyclist riding near the kerb is passed like an AI bicycle.
      const lat = (pl.pos.x - lp.x) * Math.cos(lp.yaw) - (pl.pos.z - lp.z) * Math.sin(lp.yaw);
      if (pl.bicycle && lat > 0.55 && !isTwoWheel(a.style) && e.kind === 'lane' && el.kind === 'lane' && along > 0 && along < 25 && el.length - a.s > 20) {
        passing = true;
        a.lateralTarget = -0.7;
        acc = Math.min(acc, this.idm(a, Math.min(v0, pl.speed + 20 / 3.6), 200, 0));
        break;
      }
      follow(along - half - pl.length / 2, a.v - pl.speed * head);
      break;
    }

    // 2a) A cyclist on the pavement gives way to pedestrians: slows to walking pace near them and
    // stops behind anyone right in front (歩行者優先).
    if (a.style === 'bicycle' && a.elev > 0 && ctx.walkers) {
      const fx = Math.sin(a.pose.yaw);
      const fz = Math.cos(a.pose.yaw);
      for (const w of ctx.walkers) {
        const dx = w.x - a.pose.x;
        const dz = w.z - a.pose.z;
        if (Math.abs(dx) > 12 || Math.abs(dz) > 12) continue;
        const ahead = dx * fx + dz * fz;
        const side = Math.abs(dx * fz - dz * fx);
        if (ahead < 0 || ahead > 10 || side > 1.6) continue;
        if (side < 0.8) consider(ahead - half - 0.6, a.v);
        else acc = Math.min(acc, this.idm(a, 1.4, 50, 0)); // pass slowly
      }
    }

    // 2a') Something closes the kerb side of the lane: slow down and pass it with room to spare.
    const ob = el.kind === 'lane' && !isTwoWheel(a.style) ? this.obstruction(a, el) : undefined;
    if (ob) {
      a.lateralTarget = Math.max(-1.45, Math.min(passing ? a.lateralTarget : 0, ob.inner - a.width / 2 - 0.25));
      passing = true;
      acc = Math.min(acc, this.idm(a, Math.min(v0, 30 / 3.6), 200, 0));
    }

    if (isTwoWheel(a.style) && a.style !== 'bicycle') {
      const o = el.kind === 'lane' ? this.obstruction(a, el) : undefined;
      a.keepLeft ??= a.lateral;
      a.lateralTarget = o ? Math.min(a.keepLeft, o.inner - a.width / 2 - 0.3) : a.keepLeft;
    }

    // 2a'') An ambulance is coming: pull over to the left and stop until it has gone by (not inside a junction).
    if (ctx.siren && el.kind === 'lane' && el.length - a.s - half > 5) {
      const q = ctx.siren;
      const dx = a.pose.x - q.x;
      const dz = a.pose.z - q.z;
      const ahead = dx * Math.sin(q.yaw) + dz * Math.cos(q.yaw);
      if (ahead > -6 && ahead < 75 && Math.abs(dx * Math.cos(q.yaw) - dz * Math.sin(q.yaw)) < 10 && Math.abs(Math.cos(a.pose.yaw - q.yaw)) > 0.8) {
        if (!ob && !isTwoWheel(a.style)) a.lateralTarget = 0.6;
        passing = true;
        acc = Math.min(acc, a.v > 2.5 ? -2 : a.lateral > 0.4 || isTwoWheel(a.style) || ob ? -3 : acc);
      }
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
            // Stop unless already committed on yellow (then clear the junction), or turning right
            // on the green right-turn arrow (右折矢印).
            const turn = a.planned !== null ? this.graph.el(a.planned).turn : undefined;
            const arrowGo = turn === 'right' && ctrl.rightArrow(ap.signalGroup, ctx.simTime);
            // Too close to stop when the arrow goes out: committed, like a driver caught by yellow.
            if (arrowGo && toLine > -0.5 && toLine < (a.v * a.v) / (2 * a.profile.yellowStopDecel) + 0.5) a.yellowDecision = 'go';
            mustStop = !arrowGo && a.yellowDecision !== 'go' && toLine > -0.5;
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

    if (!passing && !isTwoWheel(a.style)) a.lateralTarget = stopAt !== null && stopAt - a.s < 25 ? 0.55 : 0;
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
    const stopS = this.nextBusStop(a, el0);
    if (stopS !== null) {
      if (stopS - a.s - a.length / 2 < 2.5 && a.v < 0.3) a.dwell = (a.dwell ?? 0) + dt;
      if ((a.dwell ?? 0) > BUS_DWELL_S) {
        a.stopServed = stopS;
        a.dwell = 0;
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
        a.planned = this.chooseNext(lane, a);
        a.stopCleared = false;
        a.stopServed = undefined;
        a.stopTimer = 0;
        a.yellowDecision = null;
        a.railCleared = null;
        a.railTimer = 0;
      }
      el = this.graph.el(a.el);
    }
    samplePolyline(el, a.s, a.pose);
    if (a.style === 'bicycle') {
      a.lateralTarget = this.bikeLateral(a, el);
      const road = el.kind === 'lane' ? this.graph.network.roads.find((r) => r.def.id === el.roadId) : undefined;
      const kerb = road ? road.def.laneWidth / 2 + road.def.shoulderWidth : Infinity;
      a.elev = a.lateral > kerb + 0.2 ? CURB_HEIGHT : 0;
    }
    // Keep-left offset (bikes) or passing offset (cars), eased.
    a.lateral += (a.lateralTarget - a.lateral) * Math.min(1, dt * 1.5);
    if (a.lateral !== 0) {
      a.pose.x += Math.cos(a.pose.yaw) * a.lateral;
      a.pose.z -= Math.sin(a.pose.yaw) * a.lateral;
    }
    if (isTwoWheel(a.style) && dt > 0) {
      const yr = Math.atan2(Math.sin(a.pose.yaw - a.prev.yaw), Math.cos(a.pose.yaw - a.prev.yaw)) / dt;
      const target = Math.max(-0.5, Math.min(0.5, Math.atan((a.v * yr) / 9.81)));
      a.lean += (target - a.lean) * Math.min(1, dt * 6);
    }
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

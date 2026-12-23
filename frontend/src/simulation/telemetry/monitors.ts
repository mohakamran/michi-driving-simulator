import type { Approach, LocationInfo, RoadNetwork } from '../maps/RoadNetwork';
import { leftOf } from '../maps/RoadNetwork';
import type { SignalController } from '../traffic-lights/SignalController';
import type { BehaviourThresholds } from '../scenarios/types';
import type { BehaviourEventType, EventValue } from './types';
import { type Vec2, dot, forwardFromYaw, sub, MS_TO_KMH } from '../../utils/math';

/** Snapshot of the participant vehicle passed to monitors once per physics step. */
export interface MonitorFrame {
  simTime: number;
  dt: number;
  pos: Vec2;
  frontPoint: Vec2;
  yaw: number;
  speed: number; // m/s (absolute)
  vx: number; // signed longitudinal velocity
  axLong: number;
  location: LocationInfo;
  /** Active indicator and the last time each side was on (s). */
  indicator: 'left' | 'right' | null;
  indicatorLastOn: { left: number; right: number };
  lead: { gap: number; headway: number } | null;
}

export type Emit = (type: BehaviourEventType, data: Record<string, EventValue>) => void;

export interface Monitor {
  update(f: MonitorFrame, emit: Emit): void;
}

interface ApproachState {
  prevD: number | null;
  zoneMinSpeed: number;
  inZone: boolean;
  waitingSince: number | null;
  /** Crossed on red while the right-turn arrow was lit: legal only if the car then turns right. */
  arrowPending: { t: number; yaw: number; speed: number; ttg: number } | null;
}

/**
 * Detects stop-line crossings at controlled approaches and classifies them:
 * red-light violations, entering on yellow, stopping at red (with wait time),
 * and stop-sign compliance / violation (full stop within the stop zone).
 *
 * Crossing criterion: the vehicle's FRONT BUMPER point passes the stop-line
 * plane in the inbound direction, while laterally within the inbound lanes and
 * heading within 60° of the inbound direction.
 */
export class StopLineMonitor implements Monitor {
  private state = new Map<string, ApproachState>();

  constructor(
    private readonly approaches: Approach[],
    private readonly signals: Map<string, SignalController>,
    private readonly th: BehaviourThresholds,
  ) {
    for (const a of approaches) {
      this.state.set(a.id, { prevD: null, zoneMinSpeed: Infinity, inZone: false, waitingSince: null, arrowPending: null });
    }
  }

  update(f: MonitorFrame, emit: Emit): void {
    const fwd = forwardFromYaw(f.yaw);
    for (const a of this.approaches) {
      const st = this.state.get(a.id)!;
      const rel = sub(f.frontPoint, a.stopLineCenter);
      const d = dot(rel, a.inboundDir);
      const lat = dot(rel, leftOf(a.inboundDir));
      const aligned = dot(fwd, a.inboundDir) > 0.5;
      const laterallyIn = Math.abs(lat) <= a.stopLineHalfSpan + 0.75;
      const relevant = aligned && laterallyIn;
      const ctrl = a.signalGroup ? this.signals.get(a.intersectionId) : undefined;
      const aspect = ctrl && a.signalGroup ? ctrl.aspect(a.signalGroup, f.simTime) : null;

      // Right-turn arrow: judge the crossing once it is clear whether the car turned right
      // (heading swung to the right, i.e. yaw decreased) or went straight / left.
      if (st.arrowPending) {
        const p = st.arrowPending;
        const dy = Math.atan2(Math.sin(f.yaw - p.yaw), Math.cos(f.yaw - p.yaw));
        if (dy < -0.6) st.arrowPending = null;
        else if (f.simTime - p.t > 6 || dy > 0.6) {
          emit('red_light_violation', {
            approach_id: a.id,
            intersection_id: a.intersectionId,
            speed_kmh: round(p.speed * MS_TO_KMH, 2),
            time_to_green_s: round(p.ttg, 3),
          });
          st.arrowPending = null;
        }
      }

      // Stop-zone tracking.
      const inZone = relevant && d >= -this.th.stopZoneM && d <= 0.5;
      if (inZone) {
        st.zoneMinSpeed = Math.min(st.zoneMinSpeed, f.speed);
        if (aspect === 'red' && f.speed <= this.th.stopSpeedMps && st.waitingSince === null) {
          st.waitingSince = f.simTime;
          emit('stopped_at_red', {
            approach_id: a.id,
            intersection_id: a.intersectionId,
            stop_distance_m: round(-d, 3),
            stopped_past_line: d > 0,
          });
        }
      } else if (!relevant || d < -this.th.stopZoneM) {
        st.zoneMinSpeed = Infinity;
      }
      if (st.waitingSince !== null && (f.speed > 1.0 || !relevant)) {
        emit('red_wait_end', {
          approach_id: a.id,
          intersection_id: a.intersectionId,
          wait_time_s: round(f.simTime - st.waitingSince, 3),
          aspect_at_departure: aspect,
        });
        st.waitingSince = null;
      }

      // Crossing detection.
      if (relevant && st.prevD !== null && st.prevD < 0 && d >= 0 && f.vx > 0) {
        if (a.control === 'signal' && ctrl && a.signalGroup) {
          emit('stop_line_crossed', {
            approach_id: a.id,
            intersection_id: a.intersectionId,
            aspect,
            speed_kmh: round(f.speed * MS_TO_KMH, 2),
          });
          if (aspect === 'red' && ctrl.rightArrow(a.signalGroup, f.simTime)) {
            st.arrowPending = { t: f.simTime, yaw: f.yaw, speed: f.speed, ttg: ctrl.timeToChange(a.signalGroup, f.simTime) };
          } else if (aspect === 'red') {
            emit('red_light_violation', {
              approach_id: a.id,
              intersection_id: a.intersectionId,
              speed_kmh: round(f.speed * MS_TO_KMH, 2),
              time_to_green_s: round(ctrl.timeToChange(a.signalGroup, f.simTime), 3),
            });
          } else if (aspect === 'yellow') {
            emit('entered_on_yellow', {
              approach_id: a.id,
              intersection_id: a.intersectionId,
              speed_kmh: round(f.speed * MS_TO_KMH, 2),
              yellow_remaining_s: round(ctrl.timeToChange(a.signalGroup, f.simTime), 3),
            });
          }
        } else if (a.control === 'stop') {
          const min = Number.isFinite(st.zoneMinSpeed) ? st.zoneMinSpeed : f.speed;
          emit(min <= this.th.stopSpeedMps ? 'stop_sign_compliance' : 'stop_sign_violation', {
            approach_id: a.id,
            intersection_id: a.intersectionId,
            min_speed_in_zone_kmh: round(min * MS_TO_KMH, 2),
          });
        }
        st.zoneMinSpeed = Infinity;
      }
      st.prevD = relevant ? d : null;
    }
  }
}

/** Sustained-threshold detector for hard braking and sudden acceleration. */
export class AccelerationMonitor implements Monitor {
  private brakeT = 0;
  private brakeActive = false;
  private brakePeak = 0;
  private accelT = 0;
  private accelActive = false;

  constructor(private readonly th: BehaviourThresholds) {}

  update(f: MonitorFrame, emit: Emit): void {
    // Deceleration relative to direction of travel.
    const along = f.vx >= 0 ? f.axLong : -f.axLong;
    if (along <= -this.th.hardBrakingMps2 && f.speed > 1) {
      this.brakeT += f.dt;
      this.brakePeak = Math.min(this.brakePeak, along);
      if (!this.brakeActive && this.brakeT >= this.th.accelMinDurationS) {
        this.brakeActive = true;
        emit('hard_braking', {
          threshold_mps2: this.th.hardBrakingMps2,
          decel_mps2: round(-along, 3),
          speed_kmh: round(f.speed * MS_TO_KMH, 2),
        });
      }
    } else {
      this.brakeT = 0;
      this.brakeActive = false;
      this.brakePeak = 0;
    }
    if (along >= this.th.suddenAccelMps2) {
      this.accelT += f.dt;
      if (!this.accelActive && this.accelT >= this.th.accelMinDurationS) {
        this.accelActive = true;
        emit('sudden_acceleration', {
          threshold_mps2: this.th.suddenAccelMps2,
          accel_mps2: round(along, 3),
          speed_kmh: round(f.speed * MS_TO_KMH, 2),
        });
      }
    } else {
      this.accelT = 0;
      this.accelActive = false;
    }
  }
}

/** Speeding episodes relative to the posted limit of the current road. */
export class SpeedLimitMonitor implements Monitor {
  private over = 0;
  private under = 0;
  private active = false;
  private start = 0;
  private maxKmh = 0;
  private limitAtStart = 0;
  private zone: string | null = null;

  constructor(private readonly th: BehaviourThresholds) {}

  update(f: MonitorFrame, emit: Emit): void {
    const limit = f.location.speedLimitKmh;
    const kmh = f.speed * MS_TO_KMH;
    const isOver = limit !== null && kmh > limit + this.th.speedingToleranceKmh;
    if (isOver) {
      this.over += f.dt;
      this.under = 0;
      if (this.active) this.maxKmh = Math.max(this.maxKmh, kmh);
      if (!this.active && this.over >= this.th.speedingMinDurationS) {
        this.active = true;
        this.start = f.simTime;
        this.maxKmh = kmh;
        this.limitAtStart = limit!;
        this.zone = f.location.zone ?? null;
        emit('speeding_start', { speed_limit_kmh: limit, speed_kmh: round(kmh, 2), road_id: f.location.roadId, zone: this.zone });
      }
    } else {
      this.over = 0;
      if (this.active) {
        this.under += f.dt;
        if (this.under >= 1.0) {
          this.active = false;
          emit('speeding_end', {
            speed_limit_kmh: this.limitAtStart,
            duration_s: round(f.simTime - this.start, 3),
            max_speed_kmh: round(this.maxKmh, 2),
            zone: this.zone,
          });
        }
      }
    }
  }
}

/** Off-carriageway driving (sidewalk / unpaved) and wrong-side driving episodes; lane changes. */
export class LaneMonitor implements Monitor {
  private offRoad = false;
  private offStart = 0;
  private wrongSide = false;
  private wrongStart = 0;
  private wrongT = 0;
  private lastLane: { road: string; side: string; lane: number } | null = null;

  constructor(private readonly network: RoadNetwork) {}

  update(f: MonitorFrame, emit: Emit): void {
    const loc = f.location;
    const isOff = loc.kind === 'sidewalk' || loc.kind === 'offroad';
    if (isOff && !this.offRoad && f.speed > 0.5) {
      this.offRoad = true;
      this.offStart = f.simTime;
      emit('off_road_start', { location_kind: loc.kind, road_id: loc.roadId });
    } else if (!isOff && this.offRoad) {
      this.offRoad = false;
      emit('off_road_end', { duration_s: round(f.simTime - this.offStart, 3) });
    }

    // Wrong side: on a road, moving, but on the side opposite to the travel direction.
    let wrong = false;
    // Reversing is not wrong-side driving: only judge forward travel.
    if (loc.kind === 'road' && loc.roadId && loc.side && f.speed > 1.0 && f.vx > 0) {
      const road = this.network.road(loc.roadId);
      const fwd = forwardFromYaw(f.yaw);
      const travel = dot(fwd, road.dir) * Math.sign(f.vx || 1);
      if (Math.abs(travel) > 0.5) {
        const expected = travel > 0 ? 'with' : 'against';
        wrong = loc.side !== expected;
      }
    }
    if (wrong) {
      this.wrongT += f.dt;
      if (!this.wrongSide && this.wrongT >= 0.5) {
        this.wrongSide = true;
        this.wrongStart = f.simTime;
        emit('wrong_side_start', { road_id: loc.roadId });
      }
    } else {
      this.wrongT = 0;
      if (this.wrongSide) {
        this.wrongSide = false;
        emit('wrong_side_end', { duration_s: round(f.simTime - this.wrongStart, 3) });
      }
    }

    if (loc.kind === 'road' && loc.roadId && loc.side && loc.lane !== null) {
      const cur = { road: loc.roadId, side: loc.side, lane: loc.lane };
      if (
        this.lastLane &&
        this.lastLane.road === cur.road &&
        this.lastLane.side === cur.side &&
        this.lastLane.lane !== cur.lane
      ) {
        // Lanes are numbered from the kerb (left), so a higher number is a move to the right.
        const direction = cur.lane > this.lastLane.lane ? 'right' : 'left';
        const signalled = f.indicator === direction || f.simTime - f.indicatorLastOn[direction] <= 3;
        emit('lane_change', { road_id: cur.road, from_lane: this.lastLane.lane, to_lane: cur.lane, direction, signalled });
        if (!signalled) emit('lane_change_without_signal', { road_id: cur.road, direction });
      }
      this.lastLane = cur;
    } else if (loc.kind !== 'road') {
      this.lastLane = null;
    }
  }
}

/**
 * Turns at intersections: heading change between entering and leaving the
 * intersection box > 35° counts as a turn. A turn is "signalled" if the
 * matching indicator was on at box entry or within the 3 s before it.
 */
export class TurnMonitor implements Monitor {
  private entry: {
    yaw: number;
    ix: string;
    signal: 'left' | 'right' | null;
    time: number;
  } | null = null;
  private reminded = false;

  /** Recent headings, so a turn begun before the junction box is measured from the approach heading. */
  private yawHist: { t: number; yaw: number }[] = [];

  update(f: MonitorFrame, emit: Emit): void {
    const inIx = f.location.kind === 'intersection' && !f.location.bend ? f.location.intersectionId : null;
    this.yawHist.push({ t: f.simTime, yaw: f.yaw });
    while (this.yawHist.length > 1 && f.simTime - this.yawHist[0].t > 2.5) this.yawHist.shift();
    if (inIx && !this.entry) {
      const recent = (['left', 'right'] as const).find((d) => f.indicator === d || f.simTime - f.indicatorLastOn[d] <= 3) ?? null;
      this.entry = {
        yaw: this.yawHist[0].yaw,
        ix: inIx,
        signal: recent,
        time: f.simTime,
      };
    } else if (inIx && this.entry && !this.reminded) {
      // Real-time reminder as soon as the car is clearly turning without the matching indicator.
      const d = Math.atan2(Math.sin(f.yaw - this.entry.yaw), Math.cos(f.yaw - this.entry.yaw));
      const turn = d > 0 ? 'left' : 'right';
      if (Math.abs(d) > 0.25 && f.speed > 0.5 && this.entry.signal !== turn && f.indicator !== turn) {
        this.reminded = true;
        emit('signal_reminder', { intersection_id: this.entry.ix, turn });
      }
    } else if (!inIx && this.entry) {
      this.reminded = false;
      const d = Math.atan2(Math.sin(f.yaw - this.entry.yaw), Math.cos(f.yaw - this.entry.yaw));
      if (Math.abs(d) > 0.6 && f.speed > 0.5) {
        const turn = d > 0 ? 'left' : 'right';
        emit('turn', { intersection_id: this.entry.ix, turn, signalled: this.entry.signal === turn });
        if (this.entry.signal !== turn) emit('turn_without_signal', { intersection_id: this.entry.ix, turn });
      }
      this.entry = null;
    }
  }
}

/**
 * Japanese guideline following distance (車間距離の目安), metres: speed − 15 m up to 60 km/h,
 * the speed in metres above (60 km/h → 45 m, 80 km/h → 80 m); doubled on wet / snowy roads.
 * The law (道路交通法 第26条) sets no figure — enough to stop if the car ahead brakes suddenly.
 */
export function guideGap(kmh: number, wetFactor = 1): number {
  return Math.max(5, kmh <= 60 ? kmh - 15 : kmh) * wetFactor;
}

/**
 * Following too closely (車間距離不保持). A warning when the gap stays under the guideline,
 * the violation when it stays under half of it (and under 1.5 s) for a sustained period.
 */
export class FollowingMonitor implements Monitor {
  private t = 0;
  private warnT = 0;
  private warned = false;
  private lastWarn = -Infinity;
  private active = false;
  private start = 0;
  private minHeadway = Infinity;

  constructor(
    private readonly wetFactor: () => number = () => 1,
    private readonly minSpeed = 20 / 3.6,
    private readonly minDuration = 3,
  ) {}

  update(f: MonitorFrame, emit: Emit): void {
    const kmh = f.speed * MS_TO_KMH;
    const wet = this.wetFactor();
    const guide = guideGap(kmh, wet);
    const moving = f.lead !== null && f.speed >= this.minSpeed;
    // Warning: under the guideline for 1.5 s (at most every 20 s).
    if (moving && f.lead!.gap < guide) {
      this.warnT += f.dt;
      if (!this.warned && this.warnT >= 1.5 && f.simTime - this.lastWarn > 20) {
        this.warned = true;
        this.lastWarn = f.simTime;
        emit('following_close', { gap_m: round(f.lead!.gap, 1), guide_m: round(guide, 0), speed_kmh: round(kmh, 1) });
      }
    } else if (!moving || f.lead!.gap > guide * 1.1) {
      this.warnT = 0;
      this.warned = false;
    }
    const close = moving && f.lead!.gap < guide * 0.5 && f.lead!.headway < 1.5 * wet;
    if (close) {
      this.t += f.dt;
      this.minHeadway = Math.min(this.minHeadway, f.lead!.headway);
      if (!this.active && this.t >= this.minDuration) {
        this.active = true;
        this.start = f.simTime;
        emit('tailgating_start', {
          time_headway_s: round(f.lead!.headway, 2),
          gap_m: round(f.lead!.gap, 1),
          guide_m: round(guide, 0),
          speed_kmh: round(kmh, 1),
        });
      }
    } else {
      const released = !moving || f.lead!.gap > guide * 0.7 || f.speed < this.minSpeed * 0.7;
      if (released) {
        if (this.active) emit('tailgating_end', { duration_s: round(f.simTime - this.start, 3), min_headway_s: round(this.minHeadway, 3) });
        this.active = false;
        this.t = 0;
        this.minHeadway = Infinity;
      }
    }
  }
}

/**
 * Bicycle on the pavement (自転車の歩道通行). Allowed here, but only slowly (徐行, about walking
 * pace) on the roadway side, giving way to pedestrians. Riding faster than ~10 km/h for 3 s is the
 * blue-ticket offence 歩道徐行等義務違反.
 */
export class CycleSidewalkMonitor implements Monitor {
  private fastT = 0;
  private flagged = false;
  private onWalk = false;
  private lastInfo = -Infinity;

  update(f: MonitorFrame, emit: Emit): void {
    const kmh = f.speed * MS_TO_KMH;
    const on = f.location.kind === 'sidewalk' && f.speed > 0.5;
    if (on && !this.onWalk && f.simTime - this.lastInfo > 30) {
      this.lastInfo = f.simTime;
      emit('cycle_on_sidewalk', { speed_kmh: round(kmh, 1) });
    }
    this.onWalk = on;
    if (on && kmh > 10) {
      this.fastT += f.dt;
      if (!this.flagged && this.fastT >= 3) {
        this.flagged = true;
        emit('cycle_sidewalk_fast', { speed_kmh: round(kmh, 1) });
      }
    } else if (!on || kmh < 8) {
      this.fastT = 0;
      this.flagged = false;
    }
  }
}

function round(v: number, dp: number): number {
  const k = 10 ** dp;
  return Math.round(v * k) / k;
}

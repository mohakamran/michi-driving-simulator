import { RoadNetwork, type LocationInfo } from '../maps/RoadNetwork';
import { JAPANESE_URBAN_MAP } from '../maps/japaneseUrban';
import type { MapDef } from '../maps/types';
import { generateLayout, type WorldLayout } from '../world/layout';
import { COMPACT_RHD, type VehicleParams } from '../vehicles/params';
import {
  type DriverInput,
  type VehicleState,
  createVehicleState,
  resolveStaticContact,
  speedOf,
  stepVehicle,
} from '../physics/vehicleDynamics';
import { collide, type OBB } from '../physics/collision';
import { SignalController } from '../traffic-lights/SignalController';
import { InputShaper, NO_CONTROLS, type RawControls } from '../controls/InputShaper';
import { EventLog } from '../telemetry/EventLog';
import { TelemetryRecorder } from '../telemetry/TelemetryRecorder';
import {
  AccelerationMonitor,
  LaneMonitor,
  type Monitor,
  type MonitorFrame,
  SpeedLimitMonitor,
  StopLineMonitor,
} from '../telemetry/monitors';
import type { BehaviourEventType, EventValue } from '../telemetry/types';
import { FREE_DRIVE, type ScenarioConfig } from '../scenarios/types';
import { type Vec2, add, dot, forwardFromYaw, leftFromYaw, scale, sub, yawFromDir, MS_TO_KMH } from '../../utils/math';

export const PHYSICS_HZ = 120;
export const SIMULATION_VERSION = '0.1.0';
/** Never simulate more than this much time per rendered frame (prevents a spiral of death). */
const MAX_FRAME_TIME = 0.25;

const MAPS: Record<string, MapDef> = { [JAPANESE_URBAN_MAP.id]: JAPANESE_URBAN_MAP };
const VEHICLES: Record<string, VehicleParams> = { 'compact-rhd': COMPACT_RHD };

export interface Pose {
  x: number;
  z: number;
  yaw: number;
}

/**
 * The simulation core. Owns all simulation state and advances it with a fixed
 * time-step that is independent of the rendering frame rate. It has no
 * dependency on React, Three.js or the DOM, so it runs headless in tests.
 */
export class SimulationEngine {
  readonly dt = 1 / PHYSICS_HZ;
  readonly scenario: ScenarioConfig;
  readonly map: MapDef;
  readonly network: RoadNetwork;
  readonly layout: WorldLayout;
  readonly params: VehicleParams;
  readonly signals = new Map<string, SignalController>();
  readonly events = new EventLog();
  readonly telemetry: TelemetryRecorder;
  readonly vehicle: VehicleState;
  readonly shaper = new InputShaper();

  simTime = 0;
  step = 0;
  paused = false;
  damage = 0; // %, cosmetic damage indicator
  collisionCount = 0;
  lastCollisionTime = -Infinity;
  location: LocationInfo;
  /** Pose at the previous fixed step, for render interpolation. */
  readonly prevPose: Pose;

  private accumulator = 0;
  private raw: RawControls = { ...NO_CONTROLS };
  private monitors: Monitor[];
  private recentContacts = new Map<number, number>();

  constructor(scenario: ScenarioConfig = FREE_DRIVE) {
    this.scenario = scenario;
    const map = MAPS[scenario.mapId];
    if (!map) throw new Error(`Unknown map ${scenario.mapId}`);
    const params = VEHICLES[scenario.vehicleId];
    if (!params) throw new Error(`Unknown vehicle ${scenario.vehicleId}`);
    this.map = map;
    this.params = params;
    this.network = new RoadNetwork(map);
    this.layout = generateLayout(this.network, map.dressingSeed);

    for (const ix of map.intersections) {
      if (ix.control === 'signal' && ix.signalTiming) {
        const timing = { ...ix.signalTiming, ...(scenario.signalTimingOverrides?.[ix.id] ?? {}) };
        this.signals.set(ix.id, new SignalController(ix.id, timing));
      }
    }

    const spawn = scenario.spawn ?? map.spawn;
    this.vehicle = createVehicleState(spawn.position, spawn.yaw);
    this.prevPose = { x: spawn.position.x, z: spawn.position.z, yaw: spawn.yaw };
    this.location = this.locate(this.vehicle.pos);
    this.telemetry = new TelemetryRecorder(scenario.telemetryHz, PHYSICS_HZ);
    this.monitors = [
      new StopLineMonitor(this.network.approaches, this.signals, scenario.thresholds),
      new AccelerationMonitor(scenario.thresholds),
      new SpeedLimitMonitor(scenario.thresholds),
      new LaneMonitor(this.network),
    ];
    this.emit('session_start', {
      scenario_id: scenario.id,
      scenario_version: scenario.version,
      map_id: map.id,
      vehicle_id: scenario.vehicleId,
      seed: scenario.seed,
      physics_hz: PHYSICS_HZ,
      telemetry_hz: scenario.telemetryHz,
      simulation_version: SIMULATION_VERSION,
    });
    this.recordSample();
  }

  setControls(raw: RawControls): void {
    this.raw = raw;
  }

  setPaused(p: boolean): void {
    if (p === this.paused) return;
    this.paused = p;
    this.accumulator = 0;
    this.emit(p ? 'session_pause' : 'session_resume', {});
  }

  /**
   * Advance by a real elapsed time. Runs as many fixed steps as fit and returns
   * the interpolation factor (0..1) between the previous and current step.
   */
  advance(realDt: number): number {
    if (this.paused) return 1;
    this.accumulator += Math.min(Math.max(realDt, 0), MAX_FRAME_TIME);
    while (this.accumulator >= this.dt) {
      this.fixedStep();
      this.accumulator -= this.dt;
    }
    return this.accumulator / this.dt;
  }

  /** Run exactly one physics step with the current controls (used by tests and advance()). */
  fixedStep(): void {
    const v = this.vehicle;
    const p = this.params;
    const dt = this.dt;
    this.prevPose.x = v.pos.x;
    this.prevPose.z = v.pos.z;
    this.prevPose.yaw = v.yaw;

    const input = this.shaper.step(this.raw, dt);
    const ground = this.network.groundHeight(v.pos);
    stepVehicle(v, input, p, dt, ground);
    this.step += 1;
    this.simTime = this.step * dt;

    this.resolveCollisions();

    this.location = this.locate(v.pos);
    const frame: MonitorFrame = {
      simTime: this.simTime,
      dt,
      pos: v.pos,
      frontPoint: this.frontPoint(),
      yaw: v.yaw,
      speed: speedOf(v),
      vx: v.vx,
      axLong: v.axLong,
      location: this.location,
    };
    const emit = (type: BehaviourEventType, data: Record<string, EventValue>) => this.emit(type, data);
    for (const m of this.monitors) m.update(frame, emit);

    if (this.telemetry.shouldSample(this.step)) this.recordSample(input);
  }

  /** Road-network location, refined with map car parks (which are not carriageway). */
  locate(p: Vec2): LocationInfo {
    const loc = this.network.locate(p);
    if (loc.kind === 'offroad' || loc.kind === 'sidewalk') {
      for (const a of this.layout.groundAreas) {
        if (a.kind === 'asphalt_lot' && p.x >= a.minX && p.x <= a.maxX && p.z >= a.minZ && p.z <= a.maxZ) {
          return { ...loc, kind: 'parking_lot', speedLimitKmh: null };
        }
      }
    }
    return loc;
  }

  /** Collision box of the vehicle body at the current pose. */
  bodyBox(): OBB {
    const v = this.vehicle;
    const f = forwardFromYaw(v.yaw);
    return {
      kind: 'obb',
      center: add(v.pos, scale(f, this.params.bodyCentreOffset)),
      halfU: this.params.length / 2,
      halfV: this.params.width / 2,
      yaw: v.yaw,
    };
  }

  frontPoint(): Vec2 {
    const f = forwardFromYaw(this.vehicle.yaw);
    return add(this.vehicle.pos, scale(f, this.params.bodyCentreOffset + this.params.length / 2));
  }

  private resolveCollisions(): void {
    const v = this.vehicle;
    for (let iter = 0; iter < 3; iter++) {
      const box = this.bodyBox();
      const candidates = this.layout.obstacles.query(box.center, Math.hypot(box.halfU, box.halfV) + 0.5);
      let any = false;
      for (const ob of candidates) {
        const c = collide(this.bodyBox(), ob.shape);
        if (!c) continue;
        any = true;
        const speedBefore = speedOf(v);
        const { impactSpeed } = resolveStaticContact(v, c, this.params);
        const last = this.recentContacts.get(ob.id) ?? -Infinity;
        if (impactSpeed > 0.3 && this.simTime - last > 0.75) {
          // Cosmetic damage indicator only: 4 % per m/s of closing speed above 1 m/s.
          const dmg = Math.min(100 - this.damage, Math.max(0, impactSpeed - 1) * 4);
          this.damage += dmg;
          this.collisionCount += 1;
          this.lastCollisionTime = this.simTime;
          this.emit('collision', {
            obstacle_id: ob.id,
            obstacle_type: ob.tag,
            impact_speed_mps: round(impactSpeed, 3),
            speed_before_kmh: round(speedBefore * MS_TO_KMH, 2),
            contact_x_m: round(c.point.x, 3),
            contact_z_m: round(c.point.z, 3),
            damage_increment_pct: round(dmg, 2),
          });
        }
        if (impactSpeed > 0 || last > -Infinity) this.recentContacts.set(ob.id, this.simTime);
      }
      if (!any) break;
    }
  }

  /**
   * Place the vehicle at rest at the nearest lane centre, aligned with the
   * direction of travel for that side of the road (left-hand traffic).
   */
  resetVehicle(): void {
    const v = this.vehicle;
    let best: { pos: Vec2; yaw: number; d: number } | null = null;
    const heading = forwardFromYaw(v.yaw);
    for (const r of this.network.roads) {
      const rel = sub(v.pos, r.start);
      const s = Math.min(Math.max(dot(rel, r.dir), 6), r.length - 6);
      const side: 'with' | 'against' = dot(heading, r.dir) >= 0 ? 'with' : 'against';
      const pos = this.network.laneCentre(r.def.id, side, 1, s);
      const d = Math.hypot(pos.x - v.pos.x, pos.z - v.pos.z);
      if (!best || d < best.d) {
        best = { pos, yaw: yawFromDir(side === 'with' ? r.dir : scale(r.dir, -1)), d };
      }
    }
    if (!best) return;
    const from = { x: v.pos.x, z: v.pos.z };
    Object.assign(v, createVehicleState(best.pos, best.yaw), { odometer: v.odometer, height: v.height });
    this.prevPose.x = v.pos.x;
    this.prevPose.z = v.pos.z;
    this.prevPose.yaw = v.yaw;
    this.shaper.reset();
    this.emit('vehicle_reset', { from_x_m: round(from.x, 3), from_z_m: round(from.z, 3) });
  }

  private emit(type: BehaviourEventType, data: Record<string, EventValue>): void {
    this.events.emit(type, round(this.simTime, 6), this.step, this.vehicle.pos, speedOf(this.vehicle), data);
  }

  private recordSample(input: DriverInput = this.shaper.out): void {
    const v = this.vehicle;
    const loc = this.location;
    const f = forwardFromYaw(v.yaw);
    const heading = ((Math.atan2(f.x, -f.z) * 180) / Math.PI + 360) % 360;
    const speed = speedOf(v);
    this.telemetry.record((i) => ({
      sample_index: i,
      sim_time_s: round(this.simTime, 6),
      sim_step: this.step,
      pos_x_m: v.pos.x,
      pos_y_m: v.height,
      pos_z_m: v.pos.z,
      yaw_rad: v.yaw,
      heading_deg: heading,
      pitch_rad: v.pitch,
      roll_rad: v.roll,
      yaw_rate_radps: v.yawRate,
      speed_mps: speed,
      speed_kmh: speed * MS_TO_KMH,
      vel_long_mps: v.vx,
      vel_lat_mps: v.vy,
      accel_long_mps2: v.axLong,
      accel_lat_mps2: v.ayLat,
      steer_input: input.steer,
      steer_angle_rad: v.steerAngle,
      throttle_input: input.throttle,
      brake_input: input.brake,
      handbrake: input.handbrake ? 1 : 0,
      gear: v.gear,
      location_kind: loc.kind,
      road_id: loc.roadId ?? loc.intersectionId ?? '',
      lane: loc.lane,
      speed_limit_kmh: loc.speedLimitKmh,
      distance_m: v.odometer,
      damage_pct: this.damage,
    }));
  }

  /**
   * The nearest controlled stop line ahead of the vehicle within `range` metres
   * (same lane group, heading toward the intersection), for HUD display.
   */
  upcomingControl(range = 90): { approachId: string; control: 'signal' | 'stop'; aspect: string | null; distanceM: number; timeToChangeS: number | null } | null {
    const v = this.vehicle;
    const f = forwardFromYaw(v.yaw);
    const front = this.frontPoint();
    let best: ReturnType<SimulationEngine['upcomingControl']> = null;
    for (const a of this.network.approaches) {
      if (dot(f, a.inboundDir) < 0.7) continue;
      const rel = sub(front, a.stopLineCenter);
      const d = -dot(rel, a.inboundDir);
      const left = { x: a.inboundDir.z, z: -a.inboundDir.x };
      const lat = Math.abs(dot(rel, left));
      if (d < -2 || d > range || lat > a.stopLineHalfSpan + 1.5) continue;
      if (best && best.distanceM <= d) continue;
      const ctrl = a.signalGroup ? this.signals.get(a.intersectionId) : undefined;
      best = {
        approachId: a.id,
        control: a.control === 'signal' ? 'signal' : 'stop',
        aspect: ctrl && a.signalGroup ? ctrl.aspect(a.signalGroup, this.simTime) : null,
        distanceM: d,
        timeToChangeS: ctrl && a.signalGroup ? ctrl.timeToChange(a.signalGroup, this.simTime) : null,
      };
    }
    return best;
  }

  /** Vehicle left vector, exposed for camera rigs. */
  leftVector(): Vec2 {
    return leftFromYaw(this.vehicle.yaw);
  }
}

function round(v: number, dp: number): number {
  const k = 10 ** dp;
  return Math.round(v * k) / k;
}

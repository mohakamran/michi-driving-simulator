import { RoadNetwork, type LocationInfo } from '../maps/RoadNetwork';
import { JAPANESE_URBAN_MAP } from '../maps/japaneseUrban';
import type { MapDef, PlaceDef } from '../maps/types';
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
import { closestPointOnOBB, collide, type OBB } from '../physics/collision';
import { SignalController } from '../traffic-lights/SignalController';
import { InputShaper, NO_CONTROLS, type RawControls } from '../controls/InputShaper';
import { EventLog } from '../telemetry/EventLog';
import { TelemetryRecorder } from '../telemetry/TelemetryRecorder';
import {
  AccelerationMonitor,
  FollowingMonitor,
  LaneMonitor,
  type Monitor,
  type MonitorFrame,
  SpeedLimitMonitor,
  StopLineMonitor,
  TurnMonitor,
} from '../telemetry/monitors';
import { PedestrianMonitor } from '../telemetry/pedestrianMonitor';
import type { BehaviourEventType, EventValue } from '../telemetry/types';
import {
  FREE_DRIVE,
  PEDESTRIAN_COUNTS,
  TRAFFIC_COUNTS,
  type EnvironmentConfig,
  type ScenarioConfig,
} from '../scenarios/types';
import { LaneGraph } from '../traffic/LaneGraph';
import { TrafficSystem, type TrafficAgent } from '../traffic/TrafficSystem';
import { PedestrianSystem, type VehicleState2D } from '../pedestrians/PedestrianSystem';
import { PenaltySystem, type Penalty } from '../rules/PenaltySystem';
import { Navigator, type RoutePlan } from '../navigation/Navigator';
import { deriveSeed } from '../../utils/rng';
import {
  type Vec2,
  add,
  dot,
  forwardFromYaw,
  leftFromYaw,
  scale,
  sub,
  wrapAngle,
  yawFromDir,
  MS_TO_KMH,
} from '../../utils/math';

export const PHYSICS_HZ = 120;
export const SIMULATION_VERSION = '0.2.0';
/** Never simulate more than this much time per rendered frame (prevents a spiral of death). */
const MAX_FRAME_TIME = 0.25;
/** Tyre-friction multiplier on wet asphalt (engineering estimate). */
export const WET_FRICTION_SCALE = 0.72;

const MAPS: Record<string, MapDef> = { [JAPANESE_URBAN_MAP.id]: JAPANESE_URBAN_MAP };
const VEHICLES: Record<string, VehicleParams> = { 'compact-rhd': COMPACT_RHD };

export interface Pose {
  x: number;
  z: number;
  yaw: number;
}

export type Indicator = 'left' | 'right' | null;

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
  readonly laneGraph: LaneGraph;
  readonly traffic: TrafficSystem;
  readonly pedestrians: PedestrianSystem;
  readonly penalties: PenaltySystem;
  readonly navigator: Navigator;

  simTime = 0;
  step = 0;
  paused = false;
  damage = 0; // %, cosmetic damage indicator
  collisionCount = 0;
  lastCollisionTime = -Infinity;
  location: LocationInfo;
  environment: EnvironmentConfig;
  indicator: Indicator = null;
  indicatorLastOn = { left: -Infinity, right: -Infinity };
  destination: PlaceDef | null = null;
  route: RoutePlan | null = null;
  lead: { gap: number; headway: number; agent: TrafficAgent } | null = null;
  nearestPedestrian: number | null = null;
  /** Pose at the previous fixed step, for render interpolation. */
  readonly prevPose: Pose;

  private accumulator = 0;
  private raw: RawControls = { ...NO_CONTROLS };
  private monitors: Monitor[];
  private pedMonitor: PedestrianMonitor;
  private recentContacts = new Map<string, number>();
  private indicatorYaw = 0;
  private destinationSetAt = { time: 0, odometer: 0 };
  private vehicles2D: VehicleState2D[] = [];
  /** Posted limit of the last road driven on; it continues to apply through an intersection. */
  private lastRoadLimit: number | null = null;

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
    this.environment = { ...scenario.environment };

    for (const ix of map.intersections) {
      if (ix.control === 'signal' && ix.signalTiming) {
        const timing = { ...ix.signalTiming, ...(scenario.signalTimingOverrides?.[ix.id] ?? {}) };
        this.signals.set(ix.id, new SignalController(ix.id, timing));
      }
    }

    const spawn = scenario.spawn ?? map.spawn;
    this.vehicle = createVehicleState(spawn.position, spawn.yaw);
    this.prevPose = { x: spawn.position.x, z: spawn.position.z, yaw: spawn.yaw };

    this.laneGraph = new LaneGraph(this.network);
    this.traffic = new TrafficSystem(
      this.laneGraph,
      scenario.traffic,
      TRAFFIC_COUNTS[scenario.traffic.density],
      deriveSeed(scenario.seed, 'traffic'),
      [spawn.position],
    );
    this.traffic.setWeather(this.environment.weather);
    this.pedestrians = new PedestrianSystem(
      this.network,
      PEDESTRIAN_COUNTS[scenario.pedestrians.density],
      deriveSeed(scenario.seed, 'pedestrians'),
      scenario.pedestrians.crossingProbability,
    );
    this.penalties = new PenaltySystem(scenario.rules);
    this.navigator = new Navigator(this.network);

    this.location = this.locate(this.vehicle.pos);
    this.telemetry = new TelemetryRecorder(scenario.telemetryHz, PHYSICS_HZ);
    this.monitors = [
      new StopLineMonitor(this.network.approaches, this.signals, scenario.thresholds),
      new AccelerationMonitor(scenario.thresholds),
      new SpeedLimitMonitor(scenario.thresholds),
      new LaneMonitor(this.network),
      new TurnMonitor(),
      new FollowingMonitor(),
    ];
    this.pedMonitor = new PedestrianMonitor(this.pedestrians);
    this.emit('session_start', {
      scenario_id: scenario.id,
      scenario_version: scenario.version,
      map_id: map.id,
      vehicle_id: scenario.vehicleId,
      seed: scenario.seed,
      physics_hz: PHYSICS_HZ,
      telemetry_hz: scenario.telemetryHz,
      simulation_version: SIMULATION_VERSION,
      traffic_density: scenario.traffic.density,
      traffic_vehicles: this.traffic.agents.length,
      pedestrian_density: scenario.pedestrians.density,
      pedestrians: this.pedestrians.peds.length,
      time_of_day: this.environment.timeOfDay,
      weather: this.environment.weather,
      penalties_enabled: scenario.rules.penaltiesEnabled,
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

  /** Toggle an indicator (pressing the active side again cancels it). */
  toggleIndicator(side: 'left' | 'right'): void {
    this.setIndicator(this.indicator === side ? null : side);
  }

  setIndicator(side: Indicator): void {
    if (side === this.indicator) return;
    if (this.indicator) this.indicatorLastOn[this.indicator] = this.simTime;
    this.indicator = side;
    this.indicatorYaw = this.vehicle.yaw;
    this.emit(side ? 'indicator_on' : 'indicator_off', { side: side ?? 'none' });
  }

  setEnvironment(env: Partial<EnvironmentConfig>): void {
    const next = { ...this.environment, ...env };
    if (next.timeOfDay === this.environment.timeOfDay && next.weather === this.environment.weather) return;
    this.environment = next;
    this.traffic.setWeather(next.weather);
    this.emit('environment_change', { time_of_day: next.timeOfDay, weather: next.weather });
  }

  setDestination(id: string | null): void {
    const place = id ? this.map.places.find((p) => p.id === id) ?? null : null;
    this.destination = place;
    this.route = place ? this.navigator.plan(this.vehicle.pos, this.vehicle.yaw, place) : null;
    this.destinationSetAt = { time: this.simTime, odometer: this.vehicle.odometer };
    this.emit('destination_set', { destination_id: place?.id ?? 'none', route_length_m: this.route ? round(this.route.remainingM, 1) : null });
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
    const friction = this.environment.weather === 'rain' ? WET_FRICTION_SCALE : 1;
    stepVehicle(v, input, p, dt, ground, friction);
    this.step += 1;
    this.simTime = this.step * dt;

    // AI traffic and pedestrians see the participant's new pose.
    const playerSpeed = speedOf(v);
    const preLoc = this.network.locate(v.pos);
    this.traffic.update(dt, {
      simTime: this.simTime,
      signals: this.signals,
      player: {
        pos: v.pos,
        yaw: v.yaw,
        speed: v.vx,
        length: p.length,
        inIntersection: preLoc.kind === 'intersection' ? preLoc.intersectionId : null,
      },
      crosswalkBusy: (id) => this.pedestrians.crosswalkBusy(id),
    });
    this.pedestrians.update(dt, this.simTime, this.signals, this.vehicleStates());

    this.resolveCollisions();

    this.location = this.locate(v.pos);
    this.updateLead();
    this.updateIndicatorAutoCancel();
    const frame: MonitorFrame = {
      simTime: this.simTime,
      dt,
      pos: v.pos,
      frontPoint: this.frontPoint(),
      yaw: v.yaw,
      speed: playerSpeed,
      vx: v.vx,
      axLong: v.axLong,
      location: this.location,
      indicator: this.indicator,
      indicatorLastOn: this.indicatorLastOn,
      lead: this.lead,
    };
    const emit = (type: BehaviourEventType, data: Record<string, EventValue>) => this.emit(type, data);
    for (const m of this.monitors) m.update(frame, emit);
    this.pedMonitor.update(frame, this.bodyBox(), this.signals, emit);

    if (this.destination && this.step % 30 === 0) this.updateRoute();
    if (this.telemetry.shouldSample(this.step)) this.recordSample(input);
  }

  private vehicleStates(): VehicleState2D[] {
    const list = this.vehicles2D;
    const agents = this.traffic.agents;
    while (list.length < agents.length + 1) list.push({ pos: { x: 0, z: 0 }, vel: { x: 0, z: 0 } });
    list.length = agents.length + 1;
    for (let i = 0; i < agents.length; i++) {
      const a = agents[i];
      const f = forwardFromYaw(a.pose.yaw);
      list[i].pos.x = a.pose.x;
      list[i].pos.z = a.pose.z;
      list[i].vel.x = f.x * a.v;
      list[i].vel.z = f.z * a.v;
    }
    const v = this.vehicle;
    const f = forwardFromYaw(v.yaw);
    const l = leftFromYaw(v.yaw);
    const me = list[agents.length];
    me.pos.x = v.pos.x;
    me.pos.z = v.pos.z;
    me.vel.x = f.x * v.vx + l.x * v.vy;
    me.vel.z = f.z * v.vx + l.z * v.vy;
    return list;
  }

  private updateRoute(): void {
    const d = this.destination!;
    const v = this.vehicle;
    if (Math.hypot(d.position.x - v.pos.x, d.position.z - v.pos.z) < 12) {
      this.emit('destination_reached', {
        destination_id: d.id,
        travel_time_s: round(this.simTime - this.destinationSetAt.time, 3),
        distance_m: round(v.odometer - this.destinationSetAt.odometer, 2),
      });
      this.destination = null;
      this.route = null;
      return;
    }
    this.route = this.navigator.plan(v.pos, v.yaw, d) ?? this.route;
  }

  private updateLead(): void {
    const v = this.vehicle;
    const f = forwardFromYaw(v.yaw);
    const l = leftFromYaw(v.yaw);
    const frontOffset = this.params.bodyCentreOffset + this.params.length / 2;
    let best: SimulationEngine['lead'] = null;
    for (const a of this.traffic.agents) {
      const rel = { x: a.pose.x - v.pos.x, z: a.pose.z - v.pos.z };
      const along = dot(rel, f);
      if (along <= 0 || along > 80) continue;
      if (Math.abs(dot(rel, l)) > 1.6) continue;
      if (Math.cos(a.pose.yaw - v.yaw) < 0.7) continue;
      const gap = along - frontOffset - a.length / 2;
      if (!best || gap < best.gap) best = { gap, headway: gap / Math.max(v.vx, 0.1), agent: a };
    }
    this.lead = best;
    let nearest = Infinity;
    for (const ped of this.pedestrians.peds) {
      const d = Math.hypot(ped.pose.x - v.pos.x, ped.pose.z - v.pos.z);
      if (d < nearest) nearest = d;
    }
    this.nearestPedestrian = Number.isFinite(nearest) ? nearest : null;
  }

  private updateIndicatorAutoCancel(): void {
    if (!this.indicator) return;
    // Like a real self-cancelling stalk: cancel once a turn of > 60° is complete and the wheel returns.
    const turned = Math.abs(wrapAngle(this.vehicle.yaw - this.indicatorYaw));
    if (turned > 1.05 && Math.abs(this.vehicle.steerAngle) < 0.04) this.setIndicator(null);
  }

  /** Road-network location, refined with map car parks (which are not carriageway). */
  locate(p: Vec2): LocationInfo {
    const loc = this.network.locate(p);
    if (loc.kind === 'road') this.lastRoadLimit = loc.speedLimitKmh;
    else if (loc.kind === 'intersection' && this.lastRoadLimit !== null) return { ...loc, speedLimitKmh: this.lastRoadLimit };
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

  private registerImpact(key: string, impactSpeed: number, speedBefore: number, point: Vec2, data: Record<string, EventValue>): void {
    const last = this.recentContacts.get(key) ?? -Infinity;
    if (impactSpeed > 0.3 && this.simTime - last > 0.75) {
      // Cosmetic damage indicator only: 4 % per m/s of closing speed above 1 m/s.
      const dmg = Math.min(100 - this.damage, Math.max(0, impactSpeed - 1) * 4);
      this.damage += dmg;
      this.collisionCount += 1;
      this.lastCollisionTime = this.simTime;
      this.emit('collision', {
        ...data,
        impact_speed_mps: round(impactSpeed, 3),
        speed_before_kmh: round(speedBefore * MS_TO_KMH, 2),
        contact_x_m: round(point.x, 3),
        contact_z_m: round(point.z, 3),
        damage_increment_pct: round(dmg, 2),
      });
    }
    this.recentContacts.set(key, this.simTime);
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
        this.registerImpact(`o${ob.id}`, impactSpeed, speedBefore, c.point, { obstacle_id: ob.id, obstacle_type: ob.tag });
      }
      // AI vehicles (kinematic, treated as immovable for the impulse; they stop after a hit).
      for (const a of this.traffic.agents) {
        if (Math.abs(a.pose.x - box.center.x) > 7 || Math.abs(a.pose.z - box.center.z) > 7) continue;
        const shape: OBB = { kind: 'obb', center: { x: a.pose.x, z: a.pose.z }, halfU: a.length / 2, halfV: a.width / 2, yaw: a.pose.yaw };
        const c = collide(this.bodyBox(), shape);
        if (!c) continue;
        any = true;
        const speedBefore = speedOf(v);
        // Use the closing speed relative to the moving AI car.
        const af = forwardFromYaw(a.pose.yaw);
        const { impactSpeed } = resolveStaticContact(v, c, this.params);
        // c.normal points from the AI car toward ours: add the AI car's velocity toward us.
        const closing = Math.max(0, impactSpeed + dot({ x: af.x * a.v, z: af.z * a.v }, c.normal));
        a.stunned = 4;
        a.v = 0;
        this.registerImpact(`a${a.id}`, closing, speedBefore, c.point, {
          obstacle_id: `ai_${a.id}`,
          obstacle_type: 'vehicle',
          ai_profile: a.profile.name,
        });
      }
      if (!any) break;
    }
    // Pedestrians: detect contact (no rigid response; the vehicle is slowed).
    const box = this.bodyBox();
    for (const ped of this.pedestrians.peds) {
      if (ped.mode === 'stunned') continue;
      const q = { x: ped.pose.x, z: ped.pose.z };
      if (Math.abs(q.x - box.center.x) > 4 || Math.abs(q.z - box.center.z) > 4) continue;
      const cp = closestPointOnOBB(q, box);
      if (Math.hypot(cp.x - q.x, cp.z - q.z) > 0.3) continue;
      const speed = speedOf(v);
      if (speed < 0.3) continue;
      ped.mode = 'stunned';
      ped.stunned = 8;
      v.vx *= 0.7;
      this.registerImpact(`p${ped.id}`, Math.max(speed, 0.31), speed, q, { obstacle_id: `ped_${ped.id}`, obstacle_type: 'pedestrian' });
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

  /** Most recent penalty (for UI notices). */
  get lastPenalty(): Penalty | null {
    return this.penalties.penalties[this.penalties.penalties.length - 1] ?? null;
  }

  private emit(type: BehaviourEventType, data: Record<string, EventValue>): void {
    const e = this.events.emit(type, round(this.simTime, 6), this.step, this.vehicle.pos, speedOf(this.vehicle), data);
    if (type === 'penalty') return;
    const pen = this.penalties.assess(e);
    if (pen) {
      this.emit('penalty', {
        rule_code: pen.rule.code,
        rule_ja: pen.rule.nameJa,
        rule_en: pen.rule.nameEn,
        points: pen.rule.points,
        fine_jpy: pen.rule.fineJpy,
        source_event_seq: e.seq,
        source_event_type: e.type,
        total_points: this.penalties.points,
        detail: pen.detail,
      });
    }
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
      indicator: this.indicator ?? 'none',
      lead_gap_m: this.lead ? round(this.lead.gap, 3) : null,
      lead_time_headway_s: this.lead ? round(Math.min(this.lead.headway, 99), 3) : null,
      nearest_pedestrian_m: this.nearestPedestrian !== null ? round(this.nearestPedestrian, 3) : null,
      time_of_day: this.environment.timeOfDay,
      weather: this.environment.weather,
      destination_id: this.destination?.id ?? '',
      route_remaining_m: this.route ? round(this.route.remainingM, 1) : null,
      penalty_points: this.penalties.points,
    }));
  }

  /**
   * The nearest controlled stop line ahead of the vehicle within `range` metres
   * (same lane group, heading toward the intersection), for HUD display.
   */
  upcomingControl(range = 90): {
    approachId: string;
    control: 'signal' | 'stop';
    aspect: string | null;
    distanceM: number;
    timeToChangeS: number | null;
  } | null {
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
}

function round(v: number, dp: number): number {
  const k = 10 ** dp;
  return Math.round(v * k) / k;
}

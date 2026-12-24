import { SkillTest, scoreDrive, type GoalOutcome, type TestEndReason, type TestResult } from '../skilltest/skillTest';
import { SituationSystem } from '../situations/SituationSystem';
import { HazardTest } from '../skilltest/hazardTest';
import { ParkingJudge, pickTestGoal, type BayOption, type TestGoal } from '../skilltest/testGoal';
import { RoadNetwork, type LocationInfo } from '../maps/RoadNetwork';
import { MAPS } from '../maps/registry';
import type { MapDef, PlaceDef } from '../maps/types';
import { generateLayout, type WorldLayout } from '../world/layout';
import type { VehicleParams } from '../vehicles/params';
import { VEHICLES_BY_ID } from '../vehicles/catalog';
import {
  type DriverInput,
  type VehicleState,
  createVehicleState,
  resolveStaticContact,
  speedOf,
  stepVehicle,
} from '../physics/vehicleDynamics';
import { closestPointOnOBB, collide, type OBB, type Shape } from '../physics/collision';
import { SignalController } from '../traffic-lights/SignalController';
import { PushButtonSignal } from '../traffic-lights/PushButtonSignal';
import { MAX_SHIFT_RPM, autoGear, manualLabel, wheelRpm } from '../physics/transmission';
import { InputShaper, NO_CONTROLS, type RawControls } from '../controls/InputShaper';
import { EventLog } from '../telemetry/EventLog';
import { TelemetryRecorder } from '../telemetry/TelemetryRecorder';
import {
  AccelerationMonitor,
  FollowingMonitor,
  CycleSidewalkMonitor,
  LaneMonitor,
  type Monitor,
  type MonitorFrame,
  SpeedLimitMonitor,
  StopLineMonitor,
  TurnMonitor,
} from '../telemetry/monitors';
import { PedestrianMonitor } from '../telemetry/pedestrianMonitor';
import { CourseMonitor } from '../telemetry/courseMonitor';
import { CourseGeometry } from '../course/CourseGeometry';
import { CURB_HEIGHT } from '../maps/RoadNetwork';
import type { BehaviourEventType, EventValue } from '../telemetry/types';
import {
  FREE_DRIVE,
  PEDESTRIAN_COUNTS,
  TRAFFIC_COUNTS,
  type EnvironmentConfig,
  type ScenarioConfig,
  envDarkness,
  envIntensity,
  envStreetLights,
  isDaylight,
  weatherFriction,
} from '../scenarios/types';
import { luminairesFrom, roadIlluminance, type Luminaire } from '../environment/lighting';
import { LaneGraph } from '../traffic/LaneGraph';
import { TrafficSystem, type TrafficAgent } from '../traffic/TrafficSystem';
import { PED_MASS, PED_RADIUS, PedestrianSystem, aboveRoad, type VehicleState2D } from '../pedestrians/PedestrianSystem';
import { PenaltySystem, type Penalty } from '../rules/PenaltySystem';
import { severityOf } from '../rules/japaneseRules';
import { Navigator, type RoutePlan } from '../navigation/Navigator';
import { MissionTracker } from '../missions/missions';
import { OnFoot, pushOut, type FootAction } from '../player/OnFoot';
import { shopsOf, type Shop } from '../player/shops';
import { DEFAULT_POLICE, PoliceSystem } from '../police/PoliceSystem';
import { LessonSystem } from '../lessons/LessonSystem';
import { LESSONS_BY_ID } from '../lessons/lessons';
import { StartupRoutine, type StartupAction } from '../lessons/StartupRoutine';
import { headTarget } from '../controls/headLook';
import { TOUCH_STEER } from '../controls/touchInput';
import type { Say } from '../lessons/lessons';
import { SeededRandom, deriveSeed } from '../../utils/rng';
import {
  type Vec2,
  add,
  crossY,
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

export interface Pose {
  x: number;
  z: number;
  yaw: number;
}

export type Indicator = 'left' | 'right' | null;

/**
 * Standing still with the brakes on and nobody driving. The gear is named on purpose: from the keyboard a
 * brake held at a standstill means "reverse", and a car left like that would drive away backwards.
 */
const PARKED = { throttle: 0, brake: 1, steer: 0, handbrake: true, gearRequest: 'D' } as const;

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
  /** Street lamps and security lights, for the road-illuminance estimate. */
  readonly luminaires: Luminaire[];
  /** Skid / ABS state shown on the dashboard (null when the tyres grip). */
  slipState: 'skid' | 'abs' | 'wheelspin' | null = null;
  private skidTime = 0;
  private skidding = false;
  private lastAbs = -99;
  /** Headlight switch, operated by the driver (L on / off, K high beam). Starts off. */
  lights: 'off' | 'low' | 'high' = 'off';
  get headlightsOn(): boolean {
    return this.lights !== 'off';
  }
  /** Dark enough that the law requires headlights (night, late dusk, fog, heavy rain or snow). */
  get lightsRequired(): boolean {
    const env = this.environment;
    if (env.timeOfDay === 'night') return true;
    if (env.timeOfDay === 'dusk' && envDarkness(env) >= 0.4) return true;
    return env.weather === 'fog' || ((env.weather === 'rain' || env.weather === 'snow') && envIntensity(env) >= 0.6);
  }
  /** Last time the driver looked over each shoulder (s). */
  readonly lastLook = { left: -Infinity, right: -Infinity };
  private darkNoLights = 0;
  private darkWarned = false;
  private glareTime = 0;
  private lastGlare = -99;

  /** L: headlights on / off.  K: toggle high beam (turns the lights on if they were off). */
  setLights(next: 'off' | 'low' | 'high'): void {
    if (next === this.lights) return;
    this.lights = next;
    this.emit('headlights_change', { headlights: next });
  }
  toggleHeadlights(): void {
    this.setLights(this.lights === 'off' ? 'low' : 'off');
  }
  toggleHighBeam(): void {
    this.setLights(this.lights === 'high' ? 'low' : 'high');
  }

  /** 無灯火 and high-beam courtesy (減光) checks, once per physics step. */
  private updateLights(dt: number): void {
    const speed = speedOf(this.vehicle);
    if (this.lightsRequired && this.lights === 'off' && speed > 1.5) {
      this.darkNoLights += dt;
      if (this.darkNoLights > 4 && !this.darkWarned) {
        this.darkWarned = true;
        this.emit('headlights_off_in_dark', {
          time_of_day: this.environment.timeOfDay,
          weather: this.environment.weather,
        });
      }
    } else if (this.lights !== 'off' || !this.lightsRequired) {
      this.darkNoLights = 0;
      this.darkWarned = false;
    }
    // High beam with an oncoming car within 120 m ahead dazzles its driver: dip your lights (減光).
    if (this.lights === 'high') {
      const v = this.vehicle;
      const f = forwardFromYaw(v.yaw);
      let oncoming = false;
      for (const a of this.traffic.agents) {
        const dx = a.pose.x - v.pos.x;
        const dz = a.pose.z - v.pos.z;
        const ahead = dx * f.x + dz * f.z;
        if (ahead < 5 || ahead > 120 || Math.abs(dx * f.z - dz * f.x) > 12) continue;
        const af = forwardFromYaw(a.pose.yaw);
        if (af.x * f.x + af.z * f.z < -0.7) {
          oncoming = true;
          break;
        }
      }
      this.glareTime = oncoming ? this.glareTime + dt : 0;
      if (this.glareTime > 1.5 && this.simTime - this.lastGlare > 10) {
        this.lastGlare = this.simTime;
        this.emit('high_beam_glare', {});
      }
    } else this.glareTime = 0;
  }
  /** The road is slippery enough for a caution lamp (heavy rain, snow). */
  get slipperyRoad(): boolean {
    return weatherFriction(this.environment) < 0.7;
  }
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
  readonly mission: MissionTracker | null;
  readonly police: PoliceSystem;
  readonly course: CourseGeometry;
  readonly lesson: LessonSystem | null;
  /** "Test my driving" countdown (null in other modes). */
  readonly skillTest: SkillTest | null;
  /** Reaction test (sudden hazards), when the scenario asks for it. */
  readonly hazardTest: HazardTest | null;
  /** Roadworks, animals, ambulances… (null when the scenario has none). */
  readonly situations: SituationSystem | null;
  /** The test's random goal: a place to drive to, or a bay to park in. */
  testGoal: TestGoal | null = null;
  private parkJudge: ParkingJudge | null = null;
  private goalReachedAt: number | null = null;
  private goalRemainingM = 0;
  /** Index of the stop being driven to. */
  testLeg = 0;
  /** 乗車前の確認 / start-up routine (lessons that begin with the engine off). */
  startup: StartupRoutine | null;
  /** The player outside the vehicle (null = at the wheel). */
  walker: OnFoot | null = null;
  readonly shops: Shop[];
  private prevRawHandbrake = false;
  /** The driver's own brake pedal (before the start-up routine holds the car). */
  private driverBrake = 0;
  /** Instructor lines not yet consumed by the UI (speech / captions). */
  readonly instructorQueue: {
    say: Say;
    kind: 'instruction' | 'feedback' | 'warning' | 'result';
  }[] = [];
  private lessonStep = -1;
  private lessonStatus = 'active';
  private courseMonitor: CourseMonitor;
  /** Where this session started (random or fixed). */
  readonly spawn: { position: Vec2; yaw: number };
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
    const params = VEHICLES_BY_ID[scenario.vehicleId]?.params;
    if (!params) throw new Error(`Unknown vehicle ${scenario.vehicleId}`);
    this.map = map;
    this.params = params;
    if (params.batteryWh) this.battery = { wh: params.batteryWh, capWh: params.batteryWh, charging: 0 };
    this.network = new RoadNetwork(map);
    this.course = new CourseGeometry(map);
    this.layout = generateLayout(this.network, map.dressingSeed);
    this.luminaires = luminairesFrom(this.layout);
    this.environment = { ...scenario.environment };

    for (const ix of map.intersections) {
      if (ix.control === 'signal' && ix.signalTiming) {
        const timing = { ...ix.signalTiming, ...(scenario.signalTimingOverrides?.[ix.id] ?? {}) };
        this.signals.set(ix.id, new SignalController(ix.id, timing));
      }
    }
    // 押しボタン式信号 at mid-block crossings, keyed by crosswalk id.
    for (const c of this.network.crosswalks) if (c.pushButton) this.signals.set(c.id, new PushButtonSignal(c.id));

    this.laneGraph = new LaneGraph(this.network);
    this.navigator = new Navigator(this.network);
    this.shops = shopsOf(this.layout.buildings);
    const missionDest = scenario.mission ? map.places.find((p) => p.id === scenario.mission!.destinationId) : undefined;
    const lessonDef = scenario.lessonId ? LESSONS_BY_ID[scenario.lessonId] : undefined;
    const spawn = lessonDef
      ? lessonDef.start
      : scenario.spawnMode === 'random'
        ? this.pickRandomSpawn(scenario.spawnSeed ?? scenario.seed, missionDest?.position)
        : (scenario.spawn ?? map.spawn);
    this.spawn = spawn;
    this.vehicle = createVehicleState(spawn.position, spawn.yaw);
    // Bicycles and 原付 scooters have no gearbox to choose (pedals / CVT): always automatic.
    this.vehicle.transmission = params.kind === 'bicycle' || params.kind === 'scooter' ? 'AT' : (scenario.transmission ?? 'AT');
    // A manual starts in first gear, or in neutral when the start-up routine will put it in gear.
    this.vehicle.mtGear = lessonDef?.predrive ? 0 : 1;
    this.prevPose = { x: spawn.position.x, z: spawn.position.z, yaw: spawn.yaw };

    this.traffic = new TrafficSystem(
      this.laneGraph,
      { heavyShare: map.heavyShare, ...scenario.traffic, fleet: this.map.kind === 'school' ? 'school' : 'town' },
      Math.round(TRAFFIC_COUNTS[scenario.traffic.density] * (map.trafficScale ?? 1)),
      deriveSeed(scenario.seed, 'traffic'),
      [spawn.position],
    );
    if (TRAFFIC_COUNTS[scenario.traffic.density] > 0) this.traffic.setParking(this.layout.parkingBays);
    this.traffic.setBusStops(this.layout.props.filter((p) => p.kind === 'bus_stop').map((p) => p.pos));
    this.traffic.setWeather(this.environment.weather, envIntensity(this.environment));
    this.pedestrians = new PedestrianSystem(
      this.network,
      Math.round(PEDESTRIAN_COUNTS[scenario.pedestrians.density] * (map.pedestrianScale ?? 1)),
      deriveSeed(scenario.seed, 'pedestrians'),
      scenario.pedestrians.crossingProbability,
    );
    // Pedestrian signal poles are solid (they are placed from the crossings, after the layout).
    for (const link of this.pedestrians.links) {
      if (!link.signal) continue;
      for (let e = 0; e < 2; e++) this.layout.obstacles.insert('signal_pole', { kind: 'circle', center: PedestrianSystem.signalPolePos(link, e), radius: 0.12 });
    }
    this.pedestrians.setPoles(this.layout.obstacles);
    this.pedestrians.setFootbridges(this.layout.props.filter((p) => p.kind === 'footbridge'));
    this.penalties = new PenaltySystem(scenario.rules, params.kind ?? 'car');
    this.police = new PoliceSystem(scenario.police ?? DEFAULT_POLICE);

    this.location = this.locate(this.vehicle.pos);
    this.telemetry = new TelemetryRecorder(scenario.telemetryHz, PHYSICS_HZ);
    this.monitors = [
      new StopLineMonitor(this.network.controlApproaches, this.signals, scenario.thresholds),
      new AccelerationMonitor(scenario.thresholds),
      new SpeedLimitMonitor(scenario.thresholds),
      new LaneMonitor(this.network),
      new TurnMonitor(),
      new FollowingMonitor(() => (this.environment.weather === 'clear' ? 1 : 2)),
      ...(params.kind === 'bicycle' ? [new CycleSidewalkMonitor()] : []),
    ];
    this.pedMonitor = new PedestrianMonitor(this.pedestrians);
    this.courseMonitor = new CourseMonitor(this.course, this.network, params);
    let missionDef = scenario.mission;
    if (missionDef && scenario.spawnMode === 'random' && missionDest) {
      // Time limit scales with the route from the random start: ~6.5 m/s average in town (5 m/s on the
      // slower 30 km/h school course) plus 30 s, rounded to 10 s.
      const plan = this.navigator.plan(spawn.position, spawn.yaw, missionDest);
      const back = missionDef.errand && map.places.find((p) => p.id === missionDef!.errand!.returnTo);
      const route = (plan?.remainingM ?? 300) + (back ? (this.navigator.plan(missionDest.position, spawn.yaw, back)?.remainingM ?? 300) : 0);
      const avg = map.kind === 'school' ? 5 : 6.5;
      // Many road situations cost time too. An errand adds parking, shopping on foot and the start-up routine.
      const limit = Math.min(back ? 780 : 540, Math.max(90, Math.ceil((route / avg + 30 + (back ? 180 : 0) + (scenario.situations === 'many' ? route / 25 : 0)) / 10) * 10));
      missionDef = { ...missionDef, spawn, timeLimitS: limit };
    }
    this.mission = missionDef ? new MissionTracker(missionDef) : null;
    this.skillTest = scenario.skillTest ? new SkillTest(scenario.skillTest.durationS) : null;
    if (this.skillTest && scenario.skillTest?.goal !== false) this.setupTestGoal(scenario.spawnSeed ?? scenario.seed);
    this.hazardTest = scenario.hazardTest
      ? new HazardTest(scenario.spawnSeed ?? scenario.seed, this.network, this.pedestrians, (type, data) => this.emit(type, data))
      : null;
    this.situations =
      scenario.situations && scenario.situations !== 'none'
        ? new SituationSystem(scenario.situations, scenario.spawnSeed ?? scenario.seed, this.network, this.layout, this.laneGraph.lanes, this.pedestrians, this.traffic, spawn.position, this.environment.weather, (type, data) => this.emit(type, data))
        : null;
    this.lesson = lessonDef
      ? new LessonSystem(lessonDef, map, this.course, (say, kind) => this.instructorQueue.push({ say, kind }))
      : null;
    this.startup = lessonDef?.predrive && (params.kind ?? 'car') === 'car'
      ? new StartupRoutine(
          (say, kind) => this.instructorQueue.push({ say, kind }),
          (ja, en) => {
            const d = this.lesson?.penalise(this.simTime, 5, `手順不良（${ja}）`, `Routine out of order (${en})`);
            if (d) this.emit('lesson_deduction', { points: d.points, reason_ja: d.ja, reason_en: d.en, score: this.lesson!.score, source_event_type: 'predrive' });
          },
        )
      : null;
    this.emit('session_start', {
      scenario_id: scenario.id,
      scenario_version: scenario.version,
      map_id: map.id,
      vehicle_id: scenario.vehicleId,
      transmission: scenario.transmission ?? 'AT',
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
      darkness: envDarkness(this.environment),
      weather_intensity: envIntensity(this.environment),
      street_lights: envStreetLights(this.environment),
      road_friction: round(weatherFriction(this.environment), 3),
      penalties_enabled: scenario.rules.penaltiesEnabled,
      spawn_mode: scenario.spawnMode ?? 'fixed',
      spawn_seed: scenario.spawnMode === 'random' ? (scenario.spawnSeed ?? scenario.seed) : null,
      spawn_x_m: round(spawn.position.x, 3),
      spawn_z_m: round(spawn.position.z, 3),
      spawn_yaw_rad: round(spawn.yaw, 5),
    });
    if (this.lesson) {
      this.emit('lesson_start', { lesson_id: this.lesson.def.id, steps: this.lesson.def.steps.length, pass_score: this.lesson.def.passScore });
      if (this.startup) this.startup.start();
      else this.lesson.start();
      this.lessonStep = 0;
    }
    if (this.mission) {
      const m = this.mission.def;
      this.emit('mission_start', {
        mission_id: m.id,
        destination_id: m.destinationId,
        time_limit_s: m.timeLimitS,
        start_clock: m.startClock,
        deadline_clock: this.mission.deadlineClock,
      });
      this.setDestination(m.destinationId);
    }
    this.recordSample();
  }

  /**
   * A random kerb-lane start: any lane at least 50 m long, ≥ 15 m from
   * junctions, clear of crosswalks, and (for missions) ≥ 150 m from the goal.
   */
  private pickRandomSpawn(seed: number, avoid?: Vec2): { position: Vec2; yaw: number } {
    const rng = new SeededRandom(seed);
    const lanes = this.laneGraph.lanes.filter((l) => l.length > 50 && l.lane === 1);
    for (let attempt = 0; attempt < 200; attempt++) {
      const lane = rng.pick(lanes);
      const s = rng.range(15, lane.length - 25);
      if (lane.crosswalks.some((c) => s > c.s0 - 10 && s < c.s1 + 6)) continue;
      const a = lane.points[0];
      const b = lane.points[lane.points.length - 1];
      const len = Math.hypot(b.x - a.x, b.z - a.z);
      const dir = { x: (b.x - a.x) / len, z: (b.z - a.z) / len };
      const position = { x: a.x + dir.x * s, z: a.z + dir.z * s };
      if (avoid && Math.hypot(position.x - avoid.x, position.z - avoid.z) < 150) continue;
      return { position, yaw: yawFromDir(dir) };
    }
    return this.map.spawn;
  }

  setControls(raw: RawControls): void {
    this.raw = raw;
  }

  /** Analog wheel/pedal input (null = use the keyboard). */
  private analog: DriverInput | null = null;
  /** The driver command applied in the last step (for cockpit and telemetry). */
  lastInput: DriverInput = { throttle: 0, brake: 0, steer: 0, handbrake: false };
  setAnalog(a: DriverInput | null): void {
    this.analog = a;
  }

  setPaused(p: boolean): void {
    if (p === this.paused) return;
    this.paused = p;
    this.accumulator = 0;
    this.emit(p ? 'session_pause' : 'session_resume', {});
  }

  private hornSince: number | null = null;
  private hornSpeed = 0;
  /** Horn held or not (from the scene's input); each use is logged when it ends. */
  setHorn(on: boolean): void {
    if (on && this.hornSince === null) {
      this.hornSince = this.simTime;
      this.hornSpeed = Math.hypot(this.vehicle.vx, this.vehicle.vy) * 3.6;
    } else if (!on && this.hornSince !== null) {
      this.emit('horn', { duration_s: +(this.simTime - this.hornSince).toFixed(2), speed_kmh: +this.hornSpeed.toFixed(1) });
      this.hornSince = null;
    }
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

  /** A start-up routine control (seatbelt, ignition, shift, parking brake). */
  startupAction(a: StartupAction): void {
    const su = this.startup;
    if (!su || su.complete) return;
    const before = su.index;
    su.action(a, this.driverBrake);
    if (su.index !== before)
      this.emit('predrive_step', {
        step: su.index,
        item: su.items[before]?.id ?? '',
      });
  }

  /** Skid / ABS detection for the dashboard lamps and research events. */
  private updateSlip(dt: number): void {
    const v = this.vehicle;
    const speed = speedOf(v);
    const sliding = speed > 4 && (Math.abs(v.sideslip) > 0.1 || (v.gripUsed >= 0.98 && !v.absActive && Math.abs(v.yawRate) > 0.15));
    this.skidTime = sliding ? this.skidTime + dt : Math.max(0, this.skidTime - dt * 2);
    if (!this.skidding && this.skidTime > 0.25) {
      this.skidding = true;
      this.emit('skid_start', {
        sideslip_deg: round((v.sideslip * 180) / Math.PI, 1),
        road_friction: round(weatherFriction(this.environment), 3),
        weather: this.environment.weather,
      });
    } else if (this.skidding && this.skidTime === 0) {
      this.skidding = false;
      this.emit('skid_end', {});
    }
    if (v.absActive && this.simTime - this.lastAbs > 1.5) {
      this.emit('abs_activation', {
        road_friction: round(weatherFriction(this.environment), 3),
      });
    }
    if (v.absActive) this.lastAbs = this.simTime;
    this.slipState = this.skidding ? 'skid' : this.simTime - this.lastAbs < 0.4 ? 'abs' : v.wheelspin && speed < 8 ? 'wheelspin' : null;
  }

  /** Why the player may not get out here (null = allowed). In lessons, tests and exams one stays in the car. */
  stayReason(): { en: string; ja: string } | null {
    if (this.lesson) return { en: 'You are in a lesson: stay in the car with your instructor.', ja: '教習中は車から降りられません。教官と一緒に続けましょう。' };
    if (this.skillTest || this.hazardTest) return { en: 'You cannot leave the vehicle during a test.', ja: '試験中は車から降りられません。' };
    // Strict, for every vehicle: 0 km/h, and nothing driving it on. Rolling slowly is still moving.
    if (speedOf(this.vehicle) > 0.01 || this.vehicle.appliedDrive > 0.05)
      return (this.params.kind ?? 'car') === 'car'
        ? { en: 'The car is still moving. Stop completely (0 km/h), then press F to get out.', ja: 'まだ動いています。完全に停止（0 km/h）してから F で降りましょう。' }
        : { en: 'You are still moving. Stop completely (0 km/h), then press F to get off.', ja: 'まだ動いています。完全に停止（0 km/h）してから F で降りましょう。' };
    if (this.location.kind === 'intersection' || this.location.kind === 'course') return { en: 'Not here: park at the kerb or in a car park first.', ja: 'ここでは降りられません。路肩か駐車場に止めましょう。' };
    if (this.wrecked) return { en: 'The car is wrecked.', ja: '車が大破しています。' };
    return null;
  }

  /** The driver's door (right-hand drive), or beside a bike. */
  private carDoor(): Vec2 {
    const v = this.vehicle;
    const f = forwardFromYaw(v.yaw);
    const l = leftFromYaw(v.yaw);
    const side = this.params.width / 2 + 0.45;
    const ahead = this.params.kind === undefined || this.params.kind === 'car' ? this.params.bodyCentreOffset + 0.15 : 0;
    return { x: v.pos.x - l.x * side + f.x * ahead, z: v.pos.z - l.z * side + f.z * ahead };
  }

  /** What the action key does on foot, at this moment. */
  footAction(): FootAction | null {
    return this.walker?.action(this.carDoor()) ?? null;
  }

  /** Where the player on foot should go next in an errand: the shop's door, then the car. */
  footTarget(): Vec2 | null {
    const w = this.walker;
    if (!w || w.shop) return null;
    if (this.mission?.stage === 'shop') {
      const at = this.map.places.find((p) => p.id === this.mission!.def.destinationId)?.position ?? w.pos;
      const d = (s: Shop) => Math.hypot(s.door.x - at.x, s.door.z - at.z);
      const shop = [...this.shops].sort((a, b) => d(a) - d(b))[0];
      if (shop) return shop.door;
    }
    return this.carDoor();
  }

  private solidNear = (p: Vec2): Shape[] => {
    const out: Shape[] = this.layout.obstacles.query(p, 1).map((o) => o.shape);
    out.push(this.bodyBox());
    for (const a of this.traffic.agents)
      if (Math.abs(a.pose.x - p.x) < 8 && Math.abs(a.pose.z - p.z) < 8) out.push({ kind: 'obb', center: { x: a.pose.x, z: a.pose.z }, halfU: a.length / 2, halfV: a.width / 2, yaw: a.pose.yaw });
    return out;
  };

  /** The action key: get out, go in, take, pay, leave, get in again. Returns why not, if it cannot. */
  interact(): { en: string; ja: string } | null {
    const w = this.walker;
    if (!w) {
      const why = this.stayReason();
      if (why) return why;
      const door = this.carDoor();
      // No room at the door (a wall or a car right beside it): step out on the other side.
      let at = door;
      for (const s of this.solidNear(at)) at = pushOut(at, 0.28, s);
      const v = this.vehicle;
      if (Math.hypot(at.x - door.x, at.z - door.z) > 0.8) at = { x: 2 * v.pos.x - door.x, z: 2 * v.pos.z - door.z };
      this.setIndicator(null);
      this.setHorn(false);
      v.vx = v.vy = v.yawRate = 0;
      this.park();
      this.startup = null;
      this.walker = new OnFoot(at, v.yaw, this.shops);
      this.walker.bag = this.shopping;
      this.emit('vehicle_left', { location: this.location.kind });
      return null;
    }
    const a = this.footAction();
    if (!a) return null;
    switch (a.kind) {
      case 'enter_shop':
        w.enter(a.shop);
        this.emit('shop_entered', { shop: a.shop.name });
        break;
      case 'take':
        w.basket.push(a.product);
        this.emit('product_taken', { product: a.product.id, price_jpy: a.product.price });
        break;
      case 'pay': {
        const paid = w.pay();
        this.emit('purchase', { items: paid.map((x) => x.id).join(' '), total_jpy: a.total });
        const m = this.mission;
        if (m?.stage === 'return' && this.destination?.id !== m.def.errand!.returnTo) this.setDestination(m.def.errand!.returnTo);
        break;
      }
      case 'leave_shop':
        this.emit('shop_left', { shop: w.shop!.name, unpaid: w.basket.length });
        w.leave();
        break;
      case 'get_in':
        this.shopping = w.bag;
        this.walker = null;
        this.shaper.reset();
        this.park();
        this.heldOver = this.raw.up || this.raw.down;
        this.emit('vehicle_entered', { bought: this.shopping.length });
        // Back at the wheel: the same routine as on the first day, from looking round to pulling away.
        if ((this.params.kind ?? 'car') === 'car') {
          this.startup = new StartupRoutine((say, kind) => this.instructorQueue.push({ say, kind }));
          this.mtEngaged = false;
          if (this.vehicle.transmission === 'MT') this.vehicle.mtGear = 0;
          else this.vehicle.gear = 'D';
          this.startup.start();
        }
        break;
    }
    return null;
  }
  private shopping: OnFoot['bag'] = [];
  /** Just got in: a walking key may still be held down. */
  private heldOver = false;

  /** Out of reverse, for a car, a motorbike or a bicycle left standing (and when its rider comes back). */
  private park(): void {
    const v = this.vehicle;
    v.gear = 'D';
    v.mtGear = 1;
    v.reverseHold = 0;
  }

  /** Skip the start-up routine: the car is made ready to pull away. */
  autoStart(): void {
    const su = this.startup;
    if (!su || su.complete || !su.holdsCar) return;
    su.autoComplete();
    this.emit('predrive_skipped', {});
  }

  /** Engine running (false until the start-up routine's ignition step). */
  get engineOn(): boolean {
    return !this.walker && (!this.startup || this.startup.engineOn);
  }

  /** Selector position shown to the driver (P until the routine shifts to D). */
  get gearShown(): string {
    if (this.startup && this.startup.gear === 'P') return this.vehicle.transmission === 'MT' ? 'N' : 'P';
    return this.vehicle.transmission === 'MT' ? manualLabel(this.vehicle.mtGear) : this.vehicle.gear;
  }

  /** Gear engaged, for telemetry: R N 1–6 (manual) or P R N D1–D6 (automatic). */
  get gearSelected(): string {
    const v = this.vehicle;
    if (v.transmission === 'MT') return this.gearShown;
    const g = this.gearShown;
    return g === 'D' ? `D${autoGear(Math.abs(v.vx) * 3.6, v.appliedDrive)}` : g;
  }

  /**
   * Move the selector (automatic: P←R←N←D) or change gear (manual: R←N←1…6). +1 = up, −1 = down.
   * R needs the car (nearly) stopped; a manual downshift that would over-rev the engine is refused.
   */
  /** Backspace: straight into reverse when (nearly) stopped; pressed again, back to D / 1st. */
  toggleReverse(): void {
    const v = this.vehicle;
    if (this.startup && !this.startup.complete) return;
    const inR = v.transmission === 'MT' ? v.mtGear < 0 : v.gear === 'R';
    if (!inR && Math.abs(v.vx) >= 0.8) return void this.emit('gear_refused', { gear: 'R', reason: 'moving' });
    if (inR && v.vx < -0.5) return void this.emit('gear_refused', { gear: v.transmission === 'MT' ? '1' : 'D', reason: 'moving' });
    const from = this.gearShown;
    if (v.transmission === 'MT') {
      v.mtGear = inR ? 1 : -1;
      v.gear = inR ? 'D' : 'R';
    } else {
      v.gear = inR ? 'D' : 'R';
      v.reverseHold = 0;
    }
    this.emit('gear_change', { from, to: this.gearShown, transmission: v.transmission, speed_kmh: round(Math.abs(v.vx) * 3.6, 1) });
  }

  shift(dir: 1 | -1): void {
    const v = this.vehicle;
    if (this.startup && !this.startup.complete) return;
    const slow = Math.abs(v.vx) < 0.8;
    const kmh = Math.abs(v.vx) * 3.6;
    const from = this.gearShown;
    if (v.transmission === 'MT') {
      const to = Math.max(-1, Math.min(6, v.mtGear + dir));
      if (to === v.mtGear) return;
      if (to === -1 && !slow) return void this.emit('gear_refused', { gear: 'R', reason: 'moving' });
      if (to > 0 && v.vx < -0.5) return void this.emit('gear_refused', { gear: String(to), reason: 'moving' });
      if (to > 0 && wheelRpm(to, kmh) > MAX_SHIFT_RPM) return void this.emit('gear_refused', { gear: String(to), reason: 'over_rev' });
      v.mtGear = to;
      v.gear = to < 0 ? 'R' : to === 0 ? 'N' : 'D';
    } else {
      const order: ('R' | 'N' | 'D')[] = ['R', 'N', 'D'];
      const i = order.indexOf(v.gear);
      const to = order[Math.max(0, Math.min(2, i + dir))];
      if (to === v.gear) return;
      if (to === 'R' && !slow) return void this.emit('gear_refused', { gear: 'R', reason: 'moving' });
      if (to === 'D' && v.vx < -0.5) return void this.emit('gear_refused', { gear: 'D', reason: 'moving' });
      v.gear = to;
      v.reverseHold = 0;
    }
    this.emit('gear_change', { from, to: this.gearShown, transmission: v.transmission, speed_kmh: round(kmh, 1) });
  }

  setEnvironment(env: Partial<EnvironmentConfig>): void {
    const next = { ...this.environment, ...env };
    const same = (a: EnvironmentConfig, b: EnvironmentConfig) =>
      a.timeOfDay === b.timeOfDay &&
      a.weather === b.weather &&
      envDarkness(a) === envDarkness(b) &&
      envIntensity(a) === envIntensity(b) &&
      envStreetLights(a) === envStreetLights(b);
    if (same(next, this.environment)) return;
    this.environment = next;
    this.traffic.setWeather(next.weather, envIntensity(next));
    this.emit('environment_change', {
      time_of_day: next.timeOfDay,
      weather: next.weather,
      darkness: envDarkness(next),
      intensity: envIntensity(next),
      street_lights: envStreetLights(next),
    });
  }

  setDestination(id: string | null): void {
    const place = id ? (this.map.places.find((p) => p.id === id) ?? null) : null;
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

  /** Electric-assist bicycle battery (null for other vehicles). `charging` counts down while swapping. */
  battery: { wh: number; capWh: number; charging: number } | null = null;
  private assistP: VehicleParams | null = null;
  /** Assist ratio allowed in Japan at this speed: 2 up to 10 km/h, down to 0 at 24 km/h. */
  static assistRatio(kmh: number): number {
    return kmh < 10 ? 2 : kmh < 24 ? (2 * (24 - kmh)) / 14 : 0;
  }

  /** Swap in a charged battery: the rider must be stopped; takes 4 s. Returns false if moving or full. */
  rechargeBattery(): boolean {
    const b = this.battery;
    if (!b || b.charging > 0 || b.wh >= b.capWh - 0.01) return false;
    if (speedOf(this.vehicle) > 0.5) {
      this.emit('battery_charge_refused', { reason: 'moving' });
      return false;
    }
    b.charging = 4;
    this.emit('battery_charge_start', { battery_pct: Math.round((100 * b.wh) / b.capWh) });
    return true;
  }

  /** Refill at once (from the battery-empty dialog). */
  refillBattery(): void {
    const b = this.battery;
    if (!b) return;
    b.wh = b.capWh;
    b.charging = 0;
    this.emit('battery_recharged', { battery_pct: 100 });
  }

  /** Vehicle numbers for this step: the e-bike's pedal force plus the motor's assist (battery permitting). */
  private assisted(input: DriverInput, dt: number): VehicleParams {
    const b = this.battery!;
    const base = this.params;
    const p = (this.assistP ??= { ...base });
    const v = this.vehicle;
    if (b.charging > 0) {
      if (speedOf(v) > 0.5) {
        b.charging = 0;
        this.emit('battery_charge_refused', { reason: 'moved' });
      } else if ((b.charging -= dt) <= 0) {
        b.charging = 0;
        b.wh = b.capWh;
        this.emit('battery_recharged', { battery_pct: 100 });
      }
    }
    const r = b.wh > 0 ? SimulationEngine.assistRatio(Math.abs(v.vx) * MS_TO_KMH) : 0;
    p.maxDriveForce = base.maxDriveForce * (1 + r);
    p.maxPower = base.maxPower * (1 + r);
    if (r > 0 && input.throttle > 0.05 && v.gear !== 'R') {
      const riderW = Math.min(base.maxPower, base.maxDriveForce * Math.max(Math.abs(v.vx), 0.5));
      const before = b.wh;
      b.wh = Math.max(0, b.wh - (r * riderW * input.throttle * dt) / 3600);
      const pct = (x: number) => (100 * x) / b.capWh;
      if (pct(before) > 20 && pct(b.wh) <= 20) this.emit('battery_low', { battery_pct: 20 });
      if (before > 0 && b.wh <= 0) this.emit('battery_empty', { speed_kmh: round(speedOf(v) * MS_TO_KMH, 1) });
    }
    return p;
  }

  /** Crosswalks the participant is riding across now, and when each was last flagged. */
  private onCrosswalk = new Set<string>();
  private crosswalkFlagged = new Map<string, number>();
  /**
   * Riding (or driving) across a signalised zebra crossing while its pedestrian light shows red is
   * signal disregard (信号無視) — cyclists coming off the pavement often do it. Checked on entry.
   */
  private checkCrosswalkRide(): void {
    const v = this.vehicle;
    const speed = speedOf(v);
    const f = forwardFromYaw(v.yaw);
    for (const link of this.pedestrians.links) {
      const c = link.crosswalk;
      const rel = sub(v.pos, c.center);
      const along = Math.abs(dot(rel, c.roadDir));
      const across = Math.abs(rel.x * c.roadDir.z - rel.z * c.roadDir.x);
      const inside = along < c.width / 2 + 0.3 && across < c.halfSpan + 0.5;
      if (!inside) {
        this.onCrosswalk.delete(c.id);
        continue;
      }
      if (this.onCrosswalk.has(c.id)) continue;
      this.onCrosswalk.add(c.id);
      // Travelling across the road along the zebra (not along the road over it).
      if (!link.signal || speed < 1 || Math.abs(dot(f, c.roadDir)) > 0.6) continue;
      if (this.simTime - (this.crosswalkFlagged.get(c.id) ?? -Infinity) < 10) continue;
      if (this.pedestrians.signalFor(link, this.signals, this.simTime) !== 'dont_walk') continue;
      this.crosswalkFlagged.set(c.id, this.simTime);
      this.emit('red_light_violation', {
        speed_kmh: round(speed * MS_TO_KMH, 1),
        approach_id: `crosswalk:${c.id}`,
        intersection_id: link.signal.intersectionId,
        time_to_green_s: -1,
        on_crosswalk: true,
      });
    }
  }

  /** Run exactly one physics step with the current controls (used by tests and advance()). */
  /** Pick a random goal whose route fits the test length; parking goals for cars only. */
  private setupTestGoal(seed: number): void {
    const rng = new SeededRandom(deriveSeed(seed, 'test-goal'));
    const school = this.map.kind === 'school';
    let bays: BayOption[] = [];
    if (school) {
      bays = (this.map.parkingBays ?? []).map((bay) => ({
        bay,
        en: bay.kind === 'parallel' ? `Parallel parking bay (${bay.name.slice(-1)})` : `Reverse into garage ${bay.name.slice(-1)}`,
        ja: bay.nameJa,
      }));
    } else {
      const free = this.traffic.freeParkingSpots();
      const list = free.length ? free : this.layout.parkingBays.map((bay) => ({ index: -1, bay }));
      const SITE: Record<string, [string, string]> = {
        warehouse: ['KURA WAREHOUSE car park', '倉庫市場の駐車場'],
        university: ['University car park', '大学の駐車場'],
        hospital: ['Hospital car park', '病院の駐車場'],
        city_parking: ['Central car park', '中央駐車場'],
        michi_no_eki: ['Roadside station car park', '道の駅の駐車場'],
      };
      bays = list.map(({ index, bay }) => {
        const [en, ja] = SITE[bay.site] ?? ['Car park', '駐車場'];
        return { bay: { id: `lot-${index}`, kind: 'garage' as const, name: en, nameJa: ja, center: { x: bay.x, z: bay.z }, yaw: bay.yaw, length: 5, width: 2.6 }, en, ja, spot: index >= 0 ? index : undefined };
      });
    }
    const goal = pickTestGoal({
      net: this.network,
      navigator: this.navigator,
      start: this.spawn,
      durationS: this.skillTest!.durationS,
      mapKind: school ? 'school' : 'urban',
      rng,
      places: this.map.places,
      bays,
      allowPark: (this.params.kind ?? 'car') === 'car',
    });
    if (!goal) return;
    this.testGoal = goal;
    this.goalRemainingM = goal.routeM;
    if (goal.spot !== undefined) this.traffic.reserveParkingSpot(goal.spot);
    if (goal.bay) this.parkJudge = new ParkingJudge(goal.bay, school && goal.bay.kind === 'garage');
    this.destination = goal.legs[0].place;
    this.route = this.navigator.plan(this.vehicle.pos, this.vehicle.yaw, goal.legs[0].place);
    this.destinationSetAt = { time: this.simTime, odometer: this.vehicle.odometer };
    this.emit('test_goal_set', {
      kind: goal.kind,
      goal: goal.en,
      route_length_m: Math.round(goal.routeM),
      stops: goal.legs.length - 1,
      goal_x: round(goal.bay?.center.x ?? goal.legs[goal.legs.length - 1].place.position.x, 1),
      goal_z: round(goal.bay?.center.z ?? goal.legs[goal.legs.length - 1].place.position.z, 1),
    });
  }

  /** Where the 3D beacon stands for the test goal (the bay itself for parking goals). */
  testGoalBeacon(): { x: number; z: number } | null {
    const g = this.testGoal;
    if (!g || this.skillTest?.status !== 'active') return null;
    const final = this.testLeg === g.legs.length - 1;
    return final && g.bay ? g.bay.center : g.legs[this.testLeg].place.position;
  }

  /** The stop being driven to now. */
  testCurrentLeg(): { index: number; count: number; en: string; ja: string; parking: boolean } | null {
    const g = this.testGoal;
    if (!g) return null;
    const i = Math.min(this.testLeg, g.legs.length - 1);
    const leg = g.legs[i];
    return { index: i, count: g.legs.length, en: leg.en, ja: leg.ja, parking: i === g.legs.length - 1 && g.kind === 'park' };
  }

  /** Straight-line distance to the goal (m). */
  testGoalDistance(): number | null {
    const b = this.testGoalBeacon();
    return b ? Math.hypot(b.x - this.vehicle.pos.x, b.z - this.vehicle.pos.z) : null;
  }

  testGoalOutcome(): GoalOutcome | null {
    const g = this.testGoal;
    if (!g) return null;
    return {
      kind: g.kind,
      en: g.en,
      ja: g.ja,
      routeM: g.routeM,
      remainingM: this.goalReachedAt !== null ? 0 : this.goalRemainingM,
      reached: this.goalReachedAt !== null,
      reachedAtS: this.goalReachedAt,
      parking: this.parkJudge ? { ...this.parkJudge.stats } : undefined,
    };
  }

  private updateTestGoal(): void {
    const g = this.testGoal;
    const t = this.skillTest;
    if (!g || !t || t.status !== 'active') return;
    const v = this.vehicle;
    const leg = g.legs[this.testLeg];
    const final = this.testLeg === g.legs.length - 1;
    if (this.step % 30 === 0) {
      const target = final && g.bay ? g.bay.center : leg.place.position;
      const plan = this.navigator.plan(v.pos, v.yaw, leg.place);
      const straight = Math.hypot(target.x - v.pos.x, target.z - v.pos.z);
      const later = g.legs.slice(this.testLeg + 1).reduce((a, l) => a + l.routeM, 0);
      this.goalRemainingM = (final && g.bay && straight < 30 ? straight : Math.max(plan?.remainingM ?? straight, straight)) + later;
      // Keep guiding even after the kerb point by the car park was passed.
      const toKerb = Math.hypot(leg.place.position.x - v.pos.x, leg.place.position.z - v.pos.z);
      if (!this.destination && straight > 30 && toKerb > 40) {
        this.destination = leg.place;
        this.route = plan;
      }
    }
    if (!final) {
      if (Math.hypot(leg.place.position.x - v.pos.x, leg.place.position.z - v.pos.z) < 10) {
        this.emit('test_stop_reached', { stop: this.testLeg + 1, of: g.legs.length - 1, time_s: round(this.simTime - t.startTime, 1) });
        this.testLeg++;
        const next = g.legs[this.testLeg];
        this.destination = next.place;
        this.route = this.navigator.plan(v.pos, v.yaw, next.place);
      }
      return;
    }
    let done = false;
    if (this.parkJudge) {
      const corners = LessonSystem.corners(v.pos, v.yaw, this.params.length, this.params.width, this.params.bodyCentreOffset);
      done = this.parkJudge.update(this.simTime, this.dt, { pos: v.pos, yaw: v.yaw, speed: speedOf(v), reverse: v.gear === 'R', corners });
    } else {
      done = Math.hypot(leg.place.position.x - v.pos.x, leg.place.position.z - v.pos.z) < 10;
    }
    if (!done) return;
    this.goalReachedAt = this.simTime - t.startTime;
    this.destination = null;
    this.route = null;
    const p = this.parkJudge?.stats;
    this.emit('test_goal_reached', {
      kind: g.kind,
      time_s: round(this.goalReachedAt, 1),
      park_offset_m: p?.offsetM != null ? round(p.offsetM, 2) : null,
      park_angle_deg: p?.angleDeg != null ? round(p.angleDeg, 1) : null,
      park_shunts: p ? p.shunts : null,
      park_time_s: p?.timeS != null ? round(p.timeS, 1) : null,
    });
    t.end('goal', this.simTime);
    this.emitTestResult();
  }

  /** Score of the "Test my driving" run so far (or final once it has ended). */
  skillTestResult(): TestResult | null {
    const t = this.skillTest;
    if (!t) return null;
    return scoreDrive(this.events.events, {
      durationS: t.durationS,
      drivenS: t.drivenS(this.simTime),
      distanceM: this.vehicle.odometer,
      endReason: t.status === 'done' ? t.endReason : 'time',
      goal: this.testGoalOutcome(),
      live: t.status === 'active',
    });
  }

  /** End the test early (wrecked, arrested or the driver quit) and log the result. */
  endSkillTest(reason: TestEndReason): void {
    if (!this.skillTest || this.skillTest.status !== 'active') return;
    this.skillTest.end(reason, this.simTime);
    this.emitTestResult();
  }

  private emitTestResult(): void {
    const r = this.skillTestResult();
    if (!r) return;
    this.emit('skill_test_complete', {
      score: r.score,
      grade: r.grade,
      verdict: r.verdict,
      end_reason: r.endReason,
      duration_s: r.durationS,
      distance_m: Math.round(r.distanceM),
      violations: r.violations,
      collisions: r.collisions,
      mistakes: r.mistakes.map((m) => `${m.key}×${m.count}(-${m.lost})`).join(' '),
      goal_kind: r.goal?.kind ?? null,
      goal_reached: r.goal ? r.goal.reached : null,
    });
  }

  fixedStep(): void {
    const v = this.vehicle;
    const p = this.params;
    const dt = this.dt;
    // Manual: the routine's "shift to drive" step puts the car into first gear.
    if (v.transmission === 'MT' && this.startup?.gear === 'D' && !this.mtEngaged) {
      this.mtEngaged = true;
      if (v.mtGear === 0) v.mtGear = 1;
    }
    this.prevPose.x = v.pos.x;
    this.prevPose.z = v.pos.z;
    this.prevPose.yaw = v.yaw;

    // The keyboard always works too: while a driving key is held and the pedals of the wheel are at rest, it has the say.
    const { raw, analog } = this;
    const keys = raw.up || raw.down || raw.left || raw.right || raw.handbrake;
    let input = analog && !(keys && analog.throttle < 0.03 && analog.brake < 0.03) ? analog : this.shaper.step(raw, dt);
    // A wrecked car cannot be driven: it rolls to a stop.
    if (this.wrecked) input = { ...PARKED };
    // On-screen wheel (touch): analog steering, pedals stay on the shaped digital input.
    if (!this.analog && TOUCH_STEER.steer !== null) input = { ...input, steer: TOUCH_STEER.steer };
    const su = this.startup;
    if (su && !su.complete) {
      const hb = this.raw.handbrake || input.handbrake;
      if (hb && !this.prevRawHandbrake) su.action('release', input.brake);
      this.prevRawHandbrake = hb;
      su.update(dt, { brake: input.brake, speed: speedOf(v), indicator: this.indicator, headYaw: headTarget().yaw });
      // Parked, engine off or in P: the car cannot move until the routine says "pull away".
      this.driverBrake = input.brake;
      if (su.holdsCar && input.throttle > 0.3 && su.nudge(this.simTime)) this.emit('predrive_hint', { item: su.current?.id ?? '' });
      if (su.holdsCar)
        input = {
          throttle: 0,
          brake: 1,
          steer: input.steer,
          handbrake: su.parkingBrake,
          gearRequest: 'D',
        };
      if (su.complete) {
        this.emit('predrive_complete', { mistakes: su.mistakes });
        this.lesson?.start();
      }
    }
    if (this.walker) {
      const inp = input;
      const w = this.walker;
      const pedals = analog === inp;
      w.step(dt, pedals ? inp.throttle : raw.up ? 1 : raw.down ? -1 : 0, raw.left ? 1 : raw.right ? -1 : pedals || TOUCH_STEER.steer !== null ? inp.steer : 0, raw.handbrake, this.solidNear);
      input = { ...PARKED };
    } else if (this.heldOver) {
      // The key that walked the player to the vehicle must not drive it off: let go of it first.
      if (raw.up || raw.down) {
        if (!su?.holdsCar) input = { ...PARKED };
      } else this.heldOver = false;
    }
    this.lastInput = input;
    const ground = this.groundHeight(v.pos);
    const friction = weatherFriction(this.environment) * (this.situations?.grip(v.pos) ?? 1);
    const grade = this.course.gradeAt(v.pos, v.yaw);
    v.slope = grade;
    stepVehicle(v, input, this.battery ? this.assisted(input, dt) : p, dt, ground, friction, grade);
    this.updateSlip(dt);
    this.updateLights(dt);
    // Shoulder / mirror glances (目視): head turned ≥ ~35° to a side.
    const hy = headTarget().yaw;
    if (hy > 0.6) this.lastLook.left = this.simTime;
    if (hy < -0.6) this.lastLook.right = this.simTime;
    this.step += 1;
    this.simTime = this.step * dt;
    this.updateTestGoal();
    if (this.skillTest?.update(this.simTime)) this.emitTestResult();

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
        bicycle: this.params.kind === 'bicycle',
      },
      crosswalkBusy: (id) => this.pedestrians.crosswalkBusy(id),
      walkers: [...this.pedestrians.peds.filter((p) => !aboveRoad(p)).map((p) => p.pose), ...(this.walker && !this.walker.shop ? [{ ...this.walker.pos, yaw: this.walker.yaw }] : [])],
      hazards: [...this.pedestrianHazards(), ...(this.police.unit ? [{ x: this.police.unit.pose.x, z: this.police.unit.pose.z }] : []), ...(this.situations?.hazards() ?? [])],
      siren: this.situations?.ambulance?.pose ?? null,
    });
    this.police.recordTrail(v.pos);
    for (const pe of this.police.update(dt, { pos: v.pos, speed: playerSpeed }, (pose) => this.blockedAhead(pose))) this.emit(pe.type, pe.data);
    this.pedestrians.update(dt, this.simTime, this.signals, this.vehicleStates(), this.vehicleBoxes());
    // Pedestrian behaviours near the participant (for research on driver–pedestrian interaction).
    for (const b of this.pedestrians.behaviour) {
      const d = Math.hypot(b.x - this.vehicle.pos.x, b.z - this.vehicle.pos.z);
      if (d > 80) continue;
      const ped = this.pedestrians.peds[b.pedId];
      this.emit('pedestrian_behaviour', {
        behaviour: b.type.replace('ped_', ''),
        pedestrian_id: b.pedId,
        pedestrian_kind: b.kind,
        pedestrian_gender: b.gender,
        distracted: ped?.traits.distracted ?? false,
        distance_to_driver_m: round(d, 1),
        driver_speed_kmh: round(speedOf(this.vehicle) * MS_TO_KMH, 1),
      });
    }
    this.pedestrians.behaviour.length = 0;
    this.checkCrossingButtons();

    this.resolveCollisions();

    this.location = this.locate(v.pos);
    this.updateLead();
    this.updateIndicatorAutoCancel();
    this.hazardTest?.update({
      simTime: this.simTime, dt, pos: v.pos, yaw: v.yaw, vx: v.vx, front: this.frontPoint(),
      throttle: input.throttle, brake: input.brake, steer: input.steer, lead: this.lead,
    });
    this.situations?.update({
      simTime: this.simTime, dt, pos: v.pos, yaw: v.yaw, vx: v.vx, front: this.frontPoint(), brake: input.brake, steer: input.steer,
      halfWidth: p.width / 2, length: p.length, speedLimitKmh: this.location.speedLimitKmh, lead: this.lead,
    });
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
    this.courseMonitor.update(frame, emit);
    this.checkCrosswalkRide();

    if (this.destination && this.step % 30 === 0) this.updateRoute();
    if (this.mission) {
      const st = this.mission.step(dt, this.penalties.points);
      if (st) this.emitMissionEnd();
    }
    if (this.lesson && this.lesson.started) this.updateLesson(dt);
    if (this.telemetry.shouldSample(this.step)) this.recordSample(input);
  }

  /** Distance to the nearest AI car ahead of a pose (within a narrow cone), for the patrol car. */
  private blockedAhead(pose: { x: number; z: number; yaw: number }): number {
    const f = forwardFromYaw(pose.yaw);
    const l = leftFromYaw(pose.yaw);
    let best = Infinity;
    for (const a of this.traffic.agents) {
      const rel = { x: a.pose.x - pose.x, z: a.pose.z - pose.z };
      const along = dot(rel, f);
      if (along <= 0 || along > 30 || Math.abs(dot(rel, l)) > 1.8) continue;
      best = Math.min(best, along - a.length / 2);
    }
    return best;
  }

  /** Police events raised while emitting (flushed right after, to keep event order sane). */
  private deferred: {
    type: BehaviourEventType;
    data: Record<string, EventValue>;
  }[] = [];

  private boxesCache: {
    center: Vec2;
    halfU: number;
    halfV: number;
    yaw: number;
  }[] = [];
  private vehicleBoxes() {
    const out = this.boxesCache;
    out.length = 0;
    const b = this.bodyBox();
    out.push({ center: b.center, halfU: b.halfU, halfV: b.halfV, yaw: b.yaw });
    for (const a of this.traffic.agents) out.push({ center: { x: a.pose.x, z: a.pose.z }, halfU: a.length / 2, halfV: a.width / 2, yaw: a.pose.yaw });
    return out;
  }

  /** Pedestrians off their normal paths (fallen, staggering, returning) are hazards for AI traffic. */
  private pedestrianHazards(): Vec2[] {
    const out: Vec2[] = this.walker && !this.walker.shop && this.network.locate(this.walker.pos).kind !== 'sidewalk' ? [this.walker.pos] : [];
    for (const p of this.pedestrians.peds) {
      if (p.mode === 'down' || p.mode === 'rising' || p.mode === 'stagger' || p.mode === 'return' || (p.mode === 'dart' && p.dart?.go)) out.push({ x: p.pose.x, z: p.pose.z });
    }
    return out;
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
      if (aboveRoad(ped)) continue;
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
  /** Surface height: course elements (incl. hills) sit at kerb level plus their profile. */
  groundHeight(p: Vec2): number {
    const hit = this.course.locate(p);
    if (hit?.paved) return this.course.surface(hit, CURB_HEIGHT);
    return this.network.groundHeight(p);
  }

  locate(p: Vec2): LocationInfo {
    const loc = this.locateAny(p);
    // 原付 (50 cc): the legal maximum is 30 km/h on every road, whatever the signs say.
    if (this.params.kind === 'scooter' && (loc.kind === 'road' || loc.kind === 'intersection' || loc.kind === 'course')) {
      return { ...loc, speedLimitKmh: Math.min(loc.speedLimitKmh ?? 30, 30) };
    }
    return loc;
  }

  private locateAny(p: Vec2): LocationInfo {
    const ch = this.course.locate(p);
    if (ch?.paved) {
      return {
        kind: 'course',
        roadId: null,
        intersectionId: null,
        side: null,
        lane: null,
        speedLimitKmh: ch.piece.speedLimitKmh,
        lateral: 0,
        courseId: ch.piece.id,
      };
    }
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

  /** Damage reached 100 %: the drive is over. */
  wrecked = false;

  private registerImpact(key: string, impactSpeed: number, speedBefore: number, point: Vec2, data: Record<string, EventValue>): void {
    const last = this.recentContacts.get(key) ?? -Infinity;
    if (impactSpeed > 0.3 && this.simTime - last > 0.75) {
      // Damage: 4 % per m/s of closing speed above 1 m/s. At 100 % the car is out of action.
      const dmg = Math.min(100 - this.damage, Math.max(0, impactSpeed - 1) * 4);
      this.damage += dmg;
      if (this.damage >= 100 && !this.wrecked) {
        this.wrecked = true;
        this.emit('vehicle_wrecked', { collisions: this.collisionCount + 1, damage_pct: 100 });
      }
      this.collisionCount += 1;
      this.lastCollisionTime = this.simTime;
      this.hazardTest?.onCollision(String(data.obstacle_type));
      this.situations?.onCollision(String(data.obstacle_type), this.vehicle.pos);
      const pe = data.obstacle_type === 'police_vehicle' ? this.police.onContact() : this.police.onCollision(String(data.obstacle_type), impactSpeed * MS_TO_KMH);
      this.emit('collision', {
        ...data,
        impact_speed_mps: round(impactSpeed, 3),
        speed_before_kmh: round(speedBefore * MS_TO_KMH, 2),
        contact_x_m: round(point.x, 3),
        contact_z_m: round(point.z, 3),
        damage_increment_pct: round(dmg, 2),
      });
      if (pe) this.emit(pe.type, pe.data);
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
      const pu = this.police.unit;
      if (pu && Math.abs(pu.pose.x - box.center.x) < 7 && Math.abs(pu.pose.z - box.center.z) < 7) {
        const shape: OBB = { kind: 'obb', center: { x: pu.pose.x, z: pu.pose.z }, halfU: this.police.length / 2, halfV: this.police.width / 2, yaw: pu.pose.yaw };
        const c = collide(this.bodyBox(), shape);
        if (c) {
          any = true;
          const speedBefore = speedOf(v);
          const pf = forwardFromYaw(pu.pose.yaw);
          const { impactSpeed } = resolveStaticContact(v, c, this.params);
          const closing = Math.max(0, impactSpeed + dot({ x: pf.x * pu.v, z: pf.z * pu.v }, c.normal));
          pu.v = 0;
          this.registerImpact('police', closing, speedBefore, c.point, { obstacle_id: 'police', obstacle_type: 'police_vehicle' });
        }
      }
      const amb = this.situations?.ambulanceBox();
      if (amb && Math.abs(amb.center.x - box.center.x) < 7 && Math.abs(amb.center.z - box.center.z) < 7) {
        const c = collide(this.bodyBox(), amb);
        if (c) {
          any = true;
          const speedBefore = speedOf(v);
          const u = this.situations!.ambulance!;
          const af = forwardFromYaw(amb.yaw);
          const { impactSpeed } = resolveStaticContact(v, c, this.params);
          const closing = Math.max(0, impactSpeed + dot({ x: af.x * u.v, z: af.z * u.v }, c.normal));
          u.v = 0;
          this.registerImpact('ambulance', closing, speedBefore, c.point, { obstacle_id: 'ambulance', obstacle_type: 'ambulance' });
        }
      }
      if (!any) break;
    }
    // A small animal gets a fright and runs off; the car feels a light knock.
    const an = this.situations?.animal;
    if (an && !an.touched) {
      const b = this.bodyBox();
      const q = closestPointOnOBB(an.pos, b);
      if (Math.hypot(q.x - an.pos.x, q.z - an.pos.z) < 0.3 && speedOf(v) > 0.5) {
        an.touched = true;
        this.registerImpact('animal', Math.min(2, speedOf(v)), speedOf(v), an.pos, { obstacle_id: 'animal', obstacle_type: 'animal' });
      }
    }
    // Pedestrians: impulse exchange between the car (rigid body) and the pedestrian (point mass).
    const box = this.bodyBox();
    for (const ped of this.pedestrians.peds) {
      if (aboveRoad(ped)) continue; // up on a footbridge
      const q = { x: ped.pose.x, z: ped.pose.z };
      if (Math.abs(q.x - box.center.x) > 4 || Math.abs(q.z - box.center.z) > 4) continue;
      const cp = closestPointOnOBB(q, box);
      let n = { x: q.x - cp.x, z: q.z - cp.z };
      let dist = Math.hypot(n.x, n.z);
      if (dist > PED_RADIUS) continue;
      if (dist < 1e-6) {
        n = { x: q.x - box.center.x, z: q.z - box.center.z };
        dist = 0;
      }
      const nl = Math.hypot(n.x, n.z) || 1;
      n = { x: n.x / nl, z: n.z / nl }; // from car toward pedestrian
      // Separate: the pedestrian is displaced (much lighter than the car).
      const pen = PED_RADIUS - dist + 0.01;
      ped.pose.x += n.x * pen;
      ped.pose.z += n.z * pen;
      // Relative normal velocity at the contact point.
      const f = forwardFromYaw(v.yaw);
      const l = leftFromYaw(v.yaw);
      const r = { x: cp.x - v.pos.x, z: cp.z - v.pos.z };
      const vc = { x: f.x * v.vx + l.x * v.vy + v.yawRate * r.z, z: f.z * v.vx + l.z * v.vy - v.yawRate * r.x };
      const vn = dot({ x: vc.x - ped.vel.x, z: vc.z - ped.vel.z }, n);
      if (vn <= 0.05) continue;
      const mPed = PED_MASS[ped.kind];
      const rn = crossY(r, n);
      const j = (1.15 * vn) / (1 / this.params.mass + 1 / mPed + (rn * rn) / this.params.inertiaZ);
      // Car loses momentum, pedestrian gains it (thrown slightly upward/forward in reality).
      const wv = { x: f.x * v.vx + l.x * v.vy - (n.x * j) / this.params.mass, z: f.z * v.vx + l.z * v.vy - (n.z * j) / this.params.mass };
      v.vx = dot(wv, f);
      v.vy = dot(wv, l);
      v.yawRate -= (rn * j) / this.params.inertiaZ;
      const outcome = this.pedestrians.applyImpact(ped, { x: (n.x * j) / mPed, z: (n.z * j) / mPed });
      const impactSpeed = vn;
      if (impactSpeed > 0.4) {
        this.registerImpact(`p${ped.id}`, impactSpeed, speedOf(v), q, {
          obstacle_id: `ped_${ped.id}`,
          obstacle_type: 'pedestrian',
          pedestrian_kind: ped.kind,
          pedestrian_gender: ped.gender,
          outcome,
        });
        if (outcome === 'down' && this.simTime - (this.recentContacts.get(`pd${ped.id}`) ?? -Infinity) > 5) {
          this.recentContacts.set(`pd${ped.id}`, this.simTime);
          this.emit('pedestrian_knocked_down', {
            pedestrian_id: ped.id,
            pedestrian_kind: ped.kind,
            pedestrian_gender: ped.gender,
            impact_speed_kmh: round(impactSpeed * MS_TO_KMH, 2),
            throw_speed_mps: round(Math.hypot(ped.vel.x, ped.vel.z), 3),
          });
        }
      }
    }
  }

  /**
   * Place the vehicle at rest at the nearest lane centre, aligned with the
   * direction of travel for that side of the road (left-hand traffic).
   */
  resetVehicle(): void {
    if (this.walker) return;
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
    Object.assign(v, createVehicleState(best.pos, best.yaw), { odometer: v.odometer, height: v.height, transmission: v.transmission, mtGear: v.transmission === 'MT' ? 1 : v.mtGear });
    this.prevPose.x = v.pos.x;
    this.prevPose.z = v.pos.z;
    this.prevPose.yaw = v.yaw;
    this.shaper.reset();
    this.police.clearTrail(v.pos);
    this.emit('vehicle_reset', { from_x_m: round(from.x, 3), from_z_m: round(from.z, 3) });
  }

  /** Most recent penalty (for UI notices). */
  get lastPenalty(): Penalty | null {
    return this.penalties.penalties[this.penalties.penalties.length - 1] ?? null;
  }

  private updateLesson(dt: number): void {
    const L = this.lesson!;
    const v = this.vehicle;
    L.update(dt, this.simTime, {
      pos: v.pos,
      yaw: v.yaw,
      vx: v.vx,
      speed: speedOf(v),
      indicator: this.indicator,
      gear: v.gear,
      corners: LessonSystem.corners(v.pos, v.yaw, this.params.length, this.params.width, this.params.bodyCentreOffset),
    });
    if (L.stepIndex !== this.lessonStep) {
      this.lessonStep = L.stepIndex;
      this.emit('lesson_step', { lesson_id: L.def.id, step: L.stepIndex, score: L.score });
    }
    if (L.status !== this.lessonStatus) {
      this.lessonStatus = L.status;
      this.emit('lesson_complete', { lesson_id: L.def.id, status: L.status, score: L.score, deductions: L.deductions.length, reason: L.failReason });
    }
  }

  private emitMissionEnd(): void {
    const m = this.mission!;
    const r = m.result(this.penalties.points);
    this.emit(r.status === 'success' ? 'mission_complete' : 'mission_failed', {
      mission_id: m.def.id,
      reason: r.reason,
      elapsed_s: round(r.elapsedS, 3),
      time_left_s: round(r.timeLeftS, 3),
      stars: r.stars,
      reward_points: r.reward.total,
      violations: r.reward.violations,
      collisions: r.reward.collisions,
      penalty_points: this.penalties.points,
      fines_jpy: this.penalties.fines,
    });
  }

  private mtEngaged = false;
  private buttonRequestsSeen = new Map<string, number>();

  /** Tell the driver when a pedestrian presses the button of a push-button crossing ahead. */
  private checkCrossingButtons(): void {
    for (const [id, ctrl] of this.signals) {
      if (!(ctrl instanceof PushButtonSignal)) continue;
      if ((this.buttonRequestsSeen.get(id) ?? 0) === ctrl.requests) continue;
      this.buttonRequestsSeen.set(id, ctrl.requests);
      const f = forwardFromYaw(this.vehicle.yaw);
      const front = this.frontPoint();
      for (const a of this.network.crossingApproaches) {
        if (a.intersectionId !== id || dot(f, a.inboundDir) < 0.7) continue;
        const rel = sub(front, a.stopLineCenter);
        const d = -dot(rel, a.inboundDir);
        const lat = Math.abs(dot(rel, { x: a.inboundDir.z, z: -a.inboundDir.x }));
        if (d < 0 || d > 160 || lat > a.stopLineHalfSpan + 2) continue;
        this.emit('crossing_button_pressed', {
          crossing_id: id,
          distance_m: round(d, 1),
          time_to_red_s: round(ctrl.timeToChange('A', this.simTime) + 3, 1),
        });
      }
    }
  }

  private emit(type: BehaviourEventType, data: Record<string, EventValue>): void {
    // Going round roadworks or making way for an ambulance: crossing the centre line is allowed.
    if (type === 'wrong_side_start' && this.situations?.avoiding(this.vehicle.pos)) data = { ...data, avoiding: true };
    const e = this.events.emit(type, round(this.simTime, 6), this.step, this.vehicle.pos, speedOf(this.vehicle), data);
    if (this.mission && !type.startsWith('mission_') && this.mission.onEvent(type, data)) this.emitMissionEnd();
    if (this.lesson && !type.startsWith('lesson_')) {
      if (type === 'railroad_stop_compliance') this.lesson.onRail(true);
      const d = this.lesson.onEvent(e);
      if (d)
        this.emit('lesson_deduction', {
          points: d.points,
          reason_ja: d.ja,
          reason_en: d.en,
          score: this.lesson.score,
          source_event_type: type,
        });
    }
    // 巻き込み確認 / 進路変更の目視: Japanese schools require a look over the shoulder toward the side
    // you are turning left into or moving across, within the few seconds before the manoeuvre.
    if ((type === 'turn' && data.turn === 'left') || type === 'lane_change') {
      const side = type === 'turn' ? 'left' : (data.direction as 'left' | 'right');
      const lookWindowS = type === 'turn' ? 8 : 5;
      const ago = this.simTime - this.lastLook[side];
      this.emit('safety_check', {
        check: type === 'turn' ? 'left_turn_shoulder' : 'lane_change_shoulder',
        side,
        done: ago <= lookWindowS,
        seconds_before: Number.isFinite(ago) ? round(ago, 2) : null,
      });
    }
    if (type === 'penalty') return;
    const pen = this.penalties.assess(e);
    if (pen) {
      const pe = this.police.onPenalty(pen);
      if (pe) this.deferred.push(pe);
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
        severity: severityOf(pen.rule),
      });
      while (this.deferred.length) {
        const d = this.deferred.shift()!;
        this.emit(d.type, d.data);
      }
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
      gear_selected: this.gearSelected,
      engine_rpm: Math.round(v.rpm),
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
      darkness: envDarkness(this.environment),
      weather_intensity: this.environment.weather === 'clear' ? 0 : envIntensity(this.environment),
      street_lights: isDaylight(this.environment.timeOfDay) ? 0 : envStreetLights(this.environment),
      road_friction: round(weatherFriction(this.environment), 3),
      grip_used: round(v.gripUsed, 3),
      sideslip_deg: round((v.sideslip * 180) / Math.PI, 2),
      abs_active: v.absActive ? 1 : 0,
      head_yaw_deg: round((headTarget().yaw * 180) / Math.PI, 1),
      headlights_on: this.headlightsOn ? 1 : 0,
      headlights: this.lights,
      road_illuminance_lx: round(roadIlluminance(this.luminaires, v.pos, this.environment), 3),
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
    for (const a of this.network.controlApproaches) {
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

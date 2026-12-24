import type { Vec2 } from '../../utils/math';
import type { SignalTiming } from '../maps/types';
import type { MissionDef } from '../missions/missions';
import type { SituationLevel } from '../situations/SituationSystem';
import type { PoliceConfig } from '../police/PoliceSystem';

/**
 * Declarative scenario/experiment configuration. Phase 1 uses only a subset
 * (map, vehicle, seed, telemetry rate, thresholds, signal timing). The remaining
 * fields are defined now so later phases extend rather than reshape the schema.
 */
export interface BehaviourThresholds {
  /** Longitudinal deceleration magnitude counted as hard braking (m/s²). */
  hardBrakingMps2: number;
  /** Longitudinal acceleration counted as sudden acceleration (m/s²). */
  suddenAccelMps2: number;
  /** Minimum time above the threshold before an event is emitted (s). */
  accelMinDurationS: number;
  /** Speed above the posted limit tolerated before speeding is flagged (km/h). */
  speedingToleranceKmh: number;
  /** Time above (limit + tolerance) before `speeding_start` fires (s). */
  speedingMinDurationS: number;
  /** Speed at or below which the vehicle counts as stopped (m/s). */
  stopSpeedMps: number;
  /** Distance before a stop line within which a stop counts (m). */
  stopZoneM: number;
}

export interface ScenarioConfig {
  id: string;
  name: string;
  /** Semantic version of this configuration (bump on any change). */
  version: string;
  mapId: string;
  vehicleId: string;
  /** Gearbox: automatic (default) or manual. */
  transmission?: 'AT' | 'MT';
  /** Paint colour of the participant's car (cosmetic). */
  vehicleColor?: string;
  seed: number;
  /** Scenario duration in simulated seconds; null = unlimited (free drive). */
  durationS: number | null;
  telemetryHz: number;
  thresholds: BehaviourThresholds;
  signalTimingOverrides?: Record<string, Partial<SignalTiming>>;
  spawn?: { position: Vec2; yaw: number };
  /**
   * 'random' places the car at a random kerb-lane position on any road each
   * session (seeded by spawnSeed, which is logged); 'fixed' uses `spawn` or the map default.
   */
  spawnMode?: 'fixed' | 'random';
  spawnSeed?: number;
  environment: EnvironmentConfig;
  traffic: TrafficConfig;
  pedestrians: PedestrianConfig;
  rules: RulesConfig;
  /** Police response to violations (dispatch, pull-over, tickets, chases). */
  police?: PoliceConfig;
  /** Driving-school lesson with an instructor (school map). */
  lessonId?: string;
  /** Optional timed mission (destination + deadline + rules). */
  mission?: MissionDef;
  /** "Test my driving": a timed drive scored out of 100 (see skilltest/skillTest.ts). */
  /** Timed test. `goal: false` turns off the random destination / parking goal (unit tests). */
  skillTest?: { durationS: number; goal?: boolean };
  /** Reaction test: sudden hazards during an ordinary drive (see skilltest/hazardTest.ts). */
  hazardTest?: boolean;
  /** Roadworks, broken-down cars, animals, ambulances… different in every drive (see situations/). Default none. */
  situations?: SituationLevel;
  /** Whether the participant may change time of day / weather during the drive (practice only). */
  allowEnvironmentChange: boolean;
}

export type TimeOfDay = 'morning' | 'day' | 'afternoon' | 'dusk' | 'night';
/** Morning, midday and afternoon are daylight: street lamps off, headlights not required. */
export const isDaylight = (t: TimeOfDay): boolean => t === 'morning' || t === 'day' || t === 'afternoon';
export type Weather = 'clear' | 'rain' | 'fog' | 'snow';
export interface EnvironmentConfig {
  timeOfDay: TimeOfDay;
  weather: Weather;
  /** How dark dusk / night is, 0 (light, moonlit) .. 1 (pitch dark). Default 0.5. Ignored by day. */
  darkness?: number;
  /** Rain / snow / fog strength, 0 (light) .. 1 (heavy). Default 0.5. Ignored when clear. */
  intensity?: number;
  /** Street lighting level at dusk / night, 0 (switched off) .. 1 (bright arterial). Default 0.5 (standard). */
  streetLights?: number;
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
/** Darkness 0..1 (defaults to 0.5). */
export const envDarkness = (e: EnvironmentConfig): number => clamp01(e.darkness ?? 0.5);
/** Street-lighting level 0..1 (defaults to 0.5 = standard). */
export const envStreetLights = (e: EnvironmentConfig): number => clamp01(e.streetLights ?? 0.5);
/** Weather intensity 0..1 (defaults to 0.5). */
export const envIntensity = (e: EnvironmentConfig): number => clamp01(e.intensity ?? 0.5);

/**
 * Tyre–road friction scale for the weather. Wet asphalt keeps ~60–80 % of dry
 * grip; packed snow ~25–45 % (typical μ ranges: dry 0.8–0.9, wet 0.5–0.7,
 * snow 0.2–0.4). Heavier rain / snow means less grip.
 */
export function weatherFriction(e: EnvironmentConfig): number {
  const i = envIntensity(e);
  if (e.weather === 'rain') return 0.8 - 0.16 * i; // 0.80 light .. 0.64 heavy (0.72 at the default)
  if (e.weather === 'snow') return 0.48 - 0.2 * i; // 0.48 light .. 0.28 heavy
  return 1;
}

export type Density = 'none' | 'low' | 'medium' | 'high';
export type DriverProfileName = 'conservative' | 'normal' | 'aggressive';

export interface TrafficConfig {
  density: Density;
  /** Relative share of each AI driving profile (normalised internally). */
  profileMix: Record<DriverProfileName, number>;
  /** 'school' = white training cars (教習車) with roof signs; set by the engine from the map. */
  fleet?: 'town' | 'school';
  /** Share of the motor traffic that is buses, minibuses and trucks (0–1, default 0.12); set from the map. */
  heavyShare?: number;
}

export interface PedestrianConfig {
  density: Density;
  /** Probability that a pedestrian reaching a crossing decides to use it. */
  crossingProbability: number;
}

export interface RulesConfig {
  /** Assess Japanese traffic-rule penalties (points and fines) from behavioural events. */
  penaltiesEnabled: boolean;
  /** Show penalty notices to the participant. Researchers may disable feedback as a manipulation. */
  feedback: 'notice' | 'none';
  /** Excess over the limit tolerated before a speeding episode is penalised (km/h). */
  speedingPenaltyToleranceKmh: number;
}

export const TRAFFIC_COUNTS: Record<Density, number> = { none: 0, low: 8, medium: 16, high: 26 };
export const PEDESTRIAN_COUNTS: Record<Density, number> = { none: 0, low: 14, medium: 28, high: 48 };

export const DEFAULT_THRESHOLDS: BehaviourThresholds = {
  hardBrakingMps2: 4.0,
  suddenAccelMps2: 3.0,
  accelMinDurationS: 0.3,
  speedingToleranceKmh: 0,
  speedingMinDurationS: 1.0,
  stopSpeedMps: 0.5,
  stopZoneM: 10,
};

export const FREE_DRIVE: ScenarioConfig = {
  id: 'free-drive',
  name: 'Free drive (practice)',
  version: '0.2.0',
  mapId: 'jp-urban-01',
  vehicleId: 'compact-rhd',
  seed: 1,
  durationS: null,
  telemetryHz: 20,
  thresholds: DEFAULT_THRESHOLDS,
  environment: { timeOfDay: 'day', weather: 'clear' },
  traffic: { density: 'medium', profileMix: { conservative: 0.25, normal: 0.6, aggressive: 0.15 } },
  pedestrians: { density: 'medium', crossingProbability: 0.8 },
  rules: { penaltiesEnabled: true, feedback: 'notice', speedingPenaltyToleranceKmh: 5 },
  allowEnvironmentChange: true,
};

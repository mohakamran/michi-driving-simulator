import type { Vec2 } from '../../utils/math';
import type { SignalTiming } from '../maps/types';
import type { MissionDef } from '../missions/missions';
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
  /** Whether the participant may change time of day / weather during the drive (practice only). */
  allowEnvironmentChange: boolean;
}

export type TimeOfDay = 'day' | 'dusk' | 'night';
export type Weather = 'clear' | 'rain' | 'fog';
export interface EnvironmentConfig {
  timeOfDay: TimeOfDay;
  weather: Weather;
}

export type Density = 'none' | 'low' | 'medium' | 'high';
export type DriverProfileName = 'conservative' | 'normal' | 'aggressive';

export interface TrafficConfig {
  density: Density;
  /** Relative share of each AI driving profile (normalised internally). */
  profileMix: Record<DriverProfileName, number>;
  /** 'school' = white training cars (教習車) with roof signs; set by the engine from the map. */
  fleet?: 'town' | 'school';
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

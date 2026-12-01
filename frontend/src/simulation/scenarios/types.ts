import type { Vec2 } from '../../utils/math';
import type { SignalTiming } from '../maps/types';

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
  seed: number;
  /** Scenario duration in simulated seconds; null = unlimited (free drive). */
  durationS: number | null;
  telemetryHz: number;
  thresholds: BehaviourThresholds;
  signalTimingOverrides?: Record<string, Partial<SignalTiming>>;
  spawn?: { position: Vec2; yaw: number };
  environment: {
    timeOfDay: 'day';
    weather: 'clear';
  };
  /** Reserved for Phase 2+: traffic density, AI profiles, pedestrians, scripted events. */
  traffic?: { density: 'none' };
}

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
  version: '0.1.0',
  mapId: 'jp-urban-01',
  vehicleId: 'compact-rhd',
  seed: 1,
  durationS: null,
  telemetryHz: 20,
  thresholds: DEFAULT_THRESHOLDS,
  environment: { timeOfDay: 'day', weather: 'clear' },
  traffic: { density: 'none' },
};

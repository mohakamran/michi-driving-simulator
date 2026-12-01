import type { DriverProfileName } from '../scenarios/types';

/**
 * Explicit simulation parameters for AI driving styles. These are behavioural
 * model settings (Intelligent Driver Model + decision thresholds), NOT
 * psychological classifications of real drivers.
 */
export interface DriverProfile {
  name: DriverProfileName;
  /** Desired speed as a fraction of the posted limit. */
  speedFactor: number;
  /** Desired time headway (s). */
  headway: number;
  /** Maximum acceleration (m/s²). */
  accel: number;
  /** Comfortable deceleration (m/s²). */
  decel: number;
  /** Minimum standstill gap (m). */
  minGap: number;
  /** Deceleration the driver is willing to use to stop for a yellow (m/s²). */
  yellowStopDecel: number;
  /** Full-stop duration at a 止まれ line (s). */
  stopDuration: number;
  /** Accepted time gap when yielding (s). */
  gapAcceptance: number;
  /** Speed through turns (m/s). */
  turnSpeed: number;
}

export const DRIVER_PROFILES: Record<DriverProfileName, DriverProfile> = {
  conservative: {
    name: 'conservative',
    speedFactor: 0.88,
    headway: 1.9,
    accel: 1.3,
    decel: 2.0,
    minGap: 2.5,
    yellowStopDecel: 3.0,
    stopDuration: 1.5,
    gapAcceptance: 5.0,
    turnSpeed: 4.0,
  },
  normal: {
    name: 'normal',
    speedFactor: 0.98,
    headway: 1.4,
    accel: 1.7,
    decel: 2.4,
    minGap: 2.0,
    yellowStopDecel: 4.0,
    stopDuration: 0.8,
    gapAcceptance: 4.0,
    turnSpeed: 4.8,
  },
  aggressive: {
    name: 'aggressive',
    speedFactor: 1.12,
    headway: 0.9,
    accel: 2.5,
    decel: 3.2,
    minGap: 1.4,
    yellowStopDecel: 6.0,
    stopDuration: 0.3,
    gapAcceptance: 2.8,
    turnSpeed: 5.8,
  },
};

/**
 * Parameters of the player vehicle. Values approximate a generic Japanese
 * "5-number" compact hatchback (width ≤ 1.70 m) with front-wheel drive and a
 * right-hand-drive cabin. They are plausible engineering estimates, NOT
 * measured data for any real vehicle, and must be calibrated before research use.
 */
/** What the player rides: a car, or a two-wheeler (they follow different rules). */
export type VehicleKind = 'car' | 'bicycle' | 'scooter' | 'motorcycle';

export interface VehicleParams {
  name: string;
  /** Default 'car'. Two-wheelers use the same single-track dynamics with their own numbers. */
  kind?: VehicleKind;
  /** 3-D model of a two-wheeler when it differs from `kind` (e.g. an electric bicycle, a big sports bike). */
  bikeModel?: 'bicycle' | 'ebike' | 'scooter' | 'motorcycle' | 'sport' | 'cruiser';
  /**
   * Electric-assist bicycle (電動アシスト自転車): battery size in Wh as used in the game (scaled down
   * so a charge lasts a few minutes of riding). Assist follows the Japanese limit: up to 2× the
   * rider's effort below 10 km/h, fading to nothing at 24 km/h.
   */
  batteryWh?: number;
  // Body
  mass: number; // kg
  inertiaZ: number; // kg·m², yaw inertia
  length: number; // m
  width: number; // m
  height: number; // m
  cgToFront: number; // m, CG to front axle
  cgToRear: number; // m, CG to rear axle
  cgHeight: number; // m
  trackWidth: number; // m
  wheelRadius: number; // m
  /** Longitudinal offset of the body (collision box) centre from the CG, + = ahead (m). */
  bodyCentreOffset: number;
  // Steering
  maxSteerAngle: number; // rad at the road wheels
  steerRate: number; // rad/s, actuator rate limit
  /** Reference speed for speed-sensitive steering (m/s). */
  steerSpeedRef: number;
  // Tyres
  corneringStiffnessFront: number; // N/rad (axle)
  corneringStiffnessRear: number; // N/rad (axle)
  tyreFriction: number; // μ peak
  // Powertrain
  driveLayout: 'FWD' | 'RWD';
  maxDriveForce: number; // N at the wheels
  maxPower: number; // W
  maxReverseSpeed: number; // m/s
  engineBrakeForce: number; // N when coasting in gear
  // Brakes
  maxBrakeForce: number; // N total
  handbrakeForce: number; // N on rear axle
  // Resistance
  rollingResistanceCoeff: number;
  dragArea: number; // Cd·A, m²
  // Suspension (body motion relative to chassis)
  suspensionFrequency: number; // Hz
  suspensionDamping: number; // ratio
  pitchPerAccel: number; // rad per m/s²
  rollPerAccel: number; // rad per m/s²
  // Driver eye point relative to CG (x = right, y = up, z = forward), metres.
  driverEye: { right: number; up: number; forward: number };
}

export const COMPACT_RHD: VehicleParams = {
  name: 'Compact hatchback (RHD, FWD)',
  mass: 1150,
  inertiaZ: 1650,
  length: 3.99,
  width: 1.695,
  height: 1.52,
  cgToFront: 1.0,
  cgToRear: 1.47,
  cgHeight: 0.55,
  trackWidth: 1.47,
  wheelRadius: 0.3,
  bodyCentreOffset: -0.2,
  maxSteerAngle: 0.6,
  steerRate: 1.6,
  steerSpeedRef: 7,
  corneringStiffnessFront: 60000,
  corneringStiffnessRear: 66000,
  tyreFriction: 0.95,
  driveLayout: 'FWD',
  maxDriveForce: 4200,
  maxPower: 66000,
  maxReverseSpeed: 5.5,
  engineBrakeForce: 280,
  maxBrakeForce: 10500,
  handbrakeForce: 4500,
  rollingResistanceCoeff: 0.013,
  dragArea: 0.66,
  suspensionFrequency: 1.4,
  suspensionDamping: 0.55,
  pitchPerAccel: 0.0045,
  rollPerAccel: 0.006,
  driverEye: { right: 0.36, up: 0.7, forward: -0.42 },
};

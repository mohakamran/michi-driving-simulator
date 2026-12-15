import type { VehicleParams } from '../vehicles/params';
import { type Vec2, approach, clamp, crossY, dot, forwardFromYaw, leftFromYaw } from '../../utils/math';
import type { Contact } from './collision';
import { type Transmission, autoRpm, kmhPer1000, KMH_PER_1000, manualDriveFactor, manualRpm } from './transmission';

export const GRAVITY = 9.81;
const AIR_DENSITY = 1.225;
/** Below this speed the kinematic bicycle model dominates (avoids tyre-model singularity). */
const BLEND_LOW = 2.0;
const BLEND_HIGH = 5.0;
const STATIONARY_EPS = 0.05;

export type Gear = 'D' | 'R' | 'N';

/** Driver controls after input shaping. steer: +1 = full LEFT. */
export interface DriverInput {
  throttle: number; // 0..1
  brake: number; // 0..1
  steer: number; // −1..1
  handbrake: boolean;
  /**
   * Pedal/wheel mode: the gear is chosen explicitly (D / R buttons), the
   * accelerator always drives and the brake always brakes. When absent, the
   * keyboard convention applies (hold brake at a standstill to reverse).
   */
  gearRequest?: Gear;
}

export const NEUTRAL_INPUT: DriverInput = { throttle: 0, brake: 0, steer: 0, handbrake: false };

export interface VehicleState {
  /** CG position on the ground plane (m). */
  pos: Vec2;
  /** Height of the chassis reference above y = 0 (follows kerbs through the suspension). */
  height: number;
  heightVel: number;
  yaw: number; // rad
  /** Body-frame velocities: vx forward, vy left (m/s). */
  vx: number;
  vy: number;
  /** Yaw rate (rad/s), positive = turning left. */
  yawRate: number;
  /** Actual road-wheel steering angle (rad), positive = left. */
  steerAngle: number;
  gear: Gear;
  /** Automatic (selector P/R/N/D) or manual (R, N, 1–6). */
  transmission: Transmission;
  /** Manual gear: −1 = R, 0 = N, 1..6. Kept in step with `gear` (R / N / D). */
  mtGear: number;
  /** Engine speed (rpm) from the last step, for the tachometer and the sound. */
  rpm: number;
  /** Seconds the vehicle has been held stationary with the reverse request active. */
  reverseHold: number;
  /** Longitudinal / lateral acceleration in the body frame (m/s²), from the last step. */
  axLong: number;
  ayLat: number;
  /** Body pitch (+ nose up) and roll (+ right side down) in rad, with rates. */
  pitch: number;
  pitchVel: number;
  roll: number;
  rollVel: number;
  /** Accumulated wheel rotation (rad). */
  wheelSpinFront: number;
  wheelSpinRear: number;
  odometer: number; // m travelled (absolute)
  /** Road grade under the car (rad), for display pitch. */
  slope: number;
  /** Applied (post-gear) commands for telemetry. */
  appliedDrive: number;
  appliedBrake: number;
  /** Share of the available tyre grip in use, 0..1 (1 = at the limit: sliding / ABS / wheelspin). */
  gripUsed: number;
  /** Body sideslip angle β (rad): angle between heading and direction of travel. */
  sideslip: number;
  /** The brake request exceeds what the tyres can take (ABS would be working). */
  absActive: boolean;
  /** Driven wheels spinning (traction limit reached while accelerating). */
  wheelspin: boolean;
}

export function createVehicleState(pos: Vec2, yaw: number): VehicleState {
  return {
    pos: { ...pos },
    height: 0,
    heightVel: 0,
    yaw,
    vx: 0,
    vy: 0,
    yawRate: 0,
    steerAngle: 0,
    gear: 'D',
    transmission: 'AT',
    mtGear: 1,
    rpm: 800,
    reverseHold: 0,
    axLong: 0,
    ayLat: 0,
    pitch: 0,
    pitchVel: 0,
    roll: 0,
    rollVel: 0,
    wheelSpinFront: 0,
    wheelSpinRear: 0,
    odometer: 0,
    slope: 0,
    appliedDrive: 0,
    appliedBrake: 0,
    gripUsed: 0,
    sideslip: 0,
    absActive: false,
    wheelspin: false,
  };
}

export const speedOf = (s: VehicleState): number => Math.hypot(s.vx, s.vy);

/** Maximum road-wheel angle allowed at the current speed (speed-sensitive steering). */
export function steerLimit(p: VehicleParams, speed: number): number {
  const base = p.maxSteerAngle / (1 + Math.abs(speed) / p.steerSpeedRef);
  if (!p.kind || p.kind === 'car') return base;
  // Two-wheelers turn by leaning: the tightest turn at a speed is set by how far the rider can lean
  // (bicycle ~25°, motorbikes ~35°), well inside tyre grip, so a full steer input never slides the bike.
  const lean = p.kind === 'bicycle' ? 0.44 : 0.61;
  const aMax = Math.min(9.81 * Math.tan(lean), 0.75 * 9.81 * p.tyreFriction);
  const L = p.cgToFront + p.cgToRear;
  const v2 = Math.max(speed * speed, 1);
  return Math.min(base, Math.atan((L * aMax) / v2));
}

/**
 * Advance the vehicle one fixed time-step using a planar dynamic bicycle model
 * (linear tyres with friction-circle saturation and load transfer), blended
 * into a kinematic bicycle model at low speed.
 */
export function stepVehicle(
  s: VehicleState,
  input: DriverInput,
  p: VehicleParams,
  dt: number,
  groundHeight = 0,
  /** Multiplier on tyre friction (e.g. 0.72 on wet asphalt). */
  frictionScale = 1,
  /** Road grade along the heading (rad, + = uphill). Gravity acts along the slope. */
  grade = 0,
): void {
  const speed = speedOf(s);
  const L = p.cgToFront + p.cgToRear;

  // ── Gear selection ─────────────────────────────────────────────────────
  const stationary = Math.abs(s.vx) < 0.3;
  const manual = s.transmission === 'MT';
  const keyboard = !input.gearRequest;
  if (keyboard) {
    // Keyboard, every car (automatic and manual) — simple and the same everywhere:
    //   ↑ / W drives forward, ↓ / S brakes; keep holding ↓ / S once stopped → reverse.
    //   In reverse ↓ / S backs up and ↑ / W brakes; at a stop ↑ / W → forward again.
    const inR = manual ? s.mtGear < 0 : s.gear === 'R';
    const inN = manual ? s.mtGear === 0 : s.gear === 'N';
    if (!inR && !inN && stationary && input.brake > 0.1 && input.throttle < 0.05) {
      s.reverseHold += dt;
      if (s.reverseHold > 0.35) {
        if (manual) s.mtGear = -1;
        else s.gear = 'R';
        s.reverseHold = 0;
      }
    } else if (inR && stationary && input.throttle > 0.1 && input.brake < 0.05) {
      if (manual) s.mtGear = 1;
      else s.gear = 'D';
      s.reverseHold = 0;
    } else if (!(stationary && input.brake > 0.1)) s.reverseHold = 0;
    if (manual) s.gear = s.mtGear < 0 ? 'R' : s.mtGear === 0 ? 'N' : 'D';
  } else if (manual) {
    s.gear = s.mtGear < 0 ? 'R' : s.mtGear === 0 ? 'N' : 'D';
  } else if (s.gear !== 'N' && input.gearRequest !== s.gear && Math.abs(s.vx) < 0.6) {
    // Wheel/pedal mode: shift only when (nearly) stopped, like a real automatic.
    s.gear = input.gearRequest!;
  }
  // Wheel / pedals: the accelerator always drives and the brake always brakes.
  // Keyboard: in reverse the keys swap (↓ / S backs up, ↑ / W brakes).
  const pedalMode = !keyboard;
  const neutral = s.gear === 'N';
  const drive = neutral ? 0 : pedalMode || s.gear === 'D' ? input.throttle : input.brake;
  const brake = neutral ? input.brake : pedalMode || s.gear === 'D' ? input.brake : input.throttle;
  const kmh = Math.abs(s.vx) * 3.6;
  s.rpm = manual ? manualRpm(s.mtGear, kmh, input.throttle) : autoRpm(kmh, input.throttle, neutral);
  const dirSign = s.gear === 'D' ? 1 : -1;
  s.appliedDrive = drive;
  s.appliedBrake = brake;

  // ── Steering actuator ───────────────────────────────────────────────────
  const target = clamp(input.steer, -1, 1) * steerLimit(p, speed);
  s.steerAngle = approach(s.steerAngle, target, p.steerRate * dt);
  const delta = s.steerAngle;

  // ── Axle loads with longitudinal load transfer ──────────────────────────
  const W = p.mass * GRAVITY;
  const transfer = (p.mass * s.axLong * p.cgHeight) / L;
  const Fzf = Math.max(0.15 * W, (W * p.cgToRear) / L - transfer);
  const Fzr = Math.max(0.15 * W, (W * p.cgToFront) / L + transfer);
  const mu = p.tyreFriction * frictionScale;

  // ── Longitudinal forces ─────────────────────────────────────────────────
  const gearFactor = manual ? manualDriveFactor(s.mtGear, kmh, drive) : 1;
  let Fdrive = drive * Math.min(p.maxDriveForce * gearFactor, p.maxPower / Math.max(Math.abs(s.vx), 1));
  if (s.gear === 'R' && !manual) Fdrive *= clamp((p.maxReverseSpeed - Math.abs(s.vx)) / 1.0, 0, 1);
  const rwd = p.driveLayout === 'RWD';
  Fdrive = Math.min(Fdrive, mu * (rwd ? Fzr : Fzf)) * dirSign; // traction limit on the driven axle

  const brakeDemand = brake * p.maxBrakeForce;
  const brakeForce = Math.min(brakeDemand, mu * W);
  const driveDemand = drive * Math.min(p.maxDriveForce, p.maxPower / Math.max(Math.abs(s.vx), 1));
  const handbrakeForce = input.handbrake ? Math.min(p.handbrakeForce, mu * Fzr) : 0;
  const resist =
    brakeForce +
    handbrakeForce +
    p.rollingResistanceCoeff * W +
    0.5 * AIR_DENSITY * p.dragArea * s.vx * s.vx +
    (drive < 0.02 && !neutral ? p.engineBrakeForce * (manual && s.mtGear > 0 ? 0.6 + 1.4 * (KMH_PER_1000[0] / kmhPer1000(s.mtGear)) : 1) : 0);

  // ── Lateral tyre forces (dynamic model) ────────────────────────────────
  const cosD = Math.cos(delta);
  const sinD = Math.sin(delta);
  // Front wheel-frame velocities.
  const vyf = s.vy + p.cgToFront * s.yawRate;
  const vLongF = cosD * s.vx + sinD * vyf;
  const vLatF = -sinD * s.vx + cosD * vyf;
  const alphaF = Math.atan2(vLatF, Math.max(Math.abs(vLongF), 0.5));
  const FxFrontLong = rwd ? 0 : Fdrive; // FWD: drive acts along the steered front wheels
  const FxRear = rwd ? Fdrive : 0; // RWD: drive acts along the body axis at the rear
  const FyfMax = Math.sqrt(Math.max(0, (mu * Fzf) ** 2 - FxFrontLong ** 2));
  const Fyf = clamp(-p.corneringStiffnessFront * alphaF, -FyfMax, FyfMax);

  const vyr = s.vy - p.cgToRear * s.yawRate;
  const alphaR = Math.atan2(vyr, Math.max(Math.abs(s.vx), 0.5));
  let FyrMax = Math.sqrt(Math.max(0, (mu * Fzr) ** 2 - FxRear ** 2));
  if (input.handbrake && Math.abs(s.vx) > 1) FyrMax *= 0.3; // locked rear wheels lose lateral grip
  const Fyr = clamp(-p.corneringStiffnessRear * alphaR, -FyrMax, FyrMax);

  // Grip in use (friction-circle utilisation) and limit flags for warnings and telemetry.
  const moving = Math.abs(s.vx) > 1.5;
  const useF = FyfMax > 1 ? Math.abs(p.corneringStiffnessFront * alphaF) / FyfMax : 1;
  const useR = FyrMax > 1 ? Math.abs(p.corneringStiffnessRear * alphaR) / FyrMax : 1;
  s.absActive = moving && brakeDemand > mu * W * 1.02;
  s.wheelspin = Math.abs(driveDemand) > mu * (rwd ? Fzr : Fzf) * 1.02 && drive > 0.05;
  s.gripUsed = moving ? Math.min(1, Math.max(useF, useR, s.absActive ? 1 : brakeForce / (mu * W))) : s.wheelspin ? 1 : 0;
  s.sideslip = Math.abs(s.vx) > 2 ? Math.atan2(s.vy, Math.abs(s.vx)) : 0;

  // Body-frame resultant (front wheel forces rotated by δ).
  const FxTyres = FxFrontLong * cosD - Fyf * sinD + FxRear;
  const FyBody = FxFrontLong * sinD + Fyf * cosD + Fyr;
  const yawMoment = p.cgToFront * (FxFrontLong * sinD + Fyf * cosD) - p.cgToRear * Fyr;

  // ── Longitudinal integration with stiction handling ────────────────────
  const vxPrev = s.vx;
  let vxNew: number;
  // Gravity along the slope (rolls the car back on a hill unless held by brakes/throttle).
  const Fgrav = -p.mass * GRAVITY * Math.sin(grade);
  const Fext = FxTyres + Fgrav;
  if (Math.abs(vxPrev) < STATIONARY_EPS) {
    // Static friction: the car only moves if the net driving force beats the resistances.
    const net = Math.abs(Fext) - resist;
    vxNew = net > 0 ? vxPrev + (Math.sign(Fext) * net * dt) / p.mass : 0;
    if (net > 0 && vxPrev !== 0 && Math.sign(vxNew) !== Math.sign(vxPrev) && Math.sign(vxNew) !== Math.sign(Fext)) vxNew = 0;
  } else {
    const ax = (Fext - Math.sign(vxPrev) * resist) / p.mass + s.vy * s.yawRate;
    vxNew = vxPrev + ax * dt;
    // Resistive forces cannot reverse the direction of travel.
    if (Math.sign(vxNew) !== Math.sign(vxPrev) && Math.sign(Fext) !== Math.sign(vxNew)) vxNew = 0;
  }

  // ── Lateral / yaw integration (dynamic) ────────────────────────────────
  const vyDyn = s.vy + (FyBody / p.mass - vxPrev * s.yawRate) * dt;
  const rDyn = s.yawRate + (yawMoment / p.inertiaZ) * dt;

  // ── Kinematic model and blend at low speed ─────────────────────────────
  const rKin = (vxNew * Math.tan(delta)) / L;
  const vyKin = rKin * p.cgToRear;
  const w = clamp((Math.abs(vxNew) - BLEND_LOW) / (BLEND_HIGH - BLEND_LOW), 0, 1);
  const vyNew = w * vyDyn + (1 - w) * vyKin;
  const rNew = w * rDyn + (1 - w) * rKin;

  // Accelerations for telemetry & load transfer (body frame, includes rotation terms).
  s.axLong = (vxNew - vxPrev) / dt - s.vy * s.yawRate;
  s.ayLat = (vyNew - s.vy) / dt + vxPrev * s.yawRate;

  s.vx = vxNew;
  s.vy = vyNew;
  s.yawRate = rNew;

  // ── Pose integration (semi-implicit Euler) ─────────────────────────────
  s.yaw += s.yawRate * dt;
  const f = forwardFromYaw(s.yaw);
  const l = leftFromYaw(s.yaw);
  const dx = (f.x * s.vx + l.x * s.vy) * dt;
  const dz = (f.z * s.vx + l.z * s.vy) * dt;
  s.pos.x += dx;
  s.pos.z += dz;
  s.odometer += Math.hypot(dx, dz);

  // ── Wheels ──────────────────────────────────────────────────────────────
  s.wheelSpinFront += (vLongF / p.wheelRadius) * dt;
  if (!(input.handbrake && Math.abs(s.vx) > 0.2)) s.wheelSpinRear += (s.vx / p.wheelRadius) * dt;

  // ── Suspension (second-order body motion) ──────────────────────────────
  const wn = 2 * Math.PI * p.suspensionFrequency;
  const k = wn * wn;
  const c = 2 * p.suspensionDamping * wn;
  const pitchTarget = -s.axLong * p.pitchPerAccel;
  const rollTarget = s.ayLat * p.rollPerAccel;
  s.pitchVel += (k * (pitchTarget - s.pitch) - c * s.pitchVel) * dt;
  s.pitch += s.pitchVel * dt;
  s.rollVel += (k * (rollTarget - s.roll) - c * s.rollVel) * dt;
  s.roll += s.rollVel * dt;
  const wh = 2 * Math.PI * 2.2;
  s.heightVel += (wh * wh * (groundHeight - s.height) - 2 * 0.6 * wh * s.heightVel) * dt;
  s.height += s.heightVel * dt;
}

export interface ImpactResult {
  /** Closing speed along the contact normal before the impulse (m/s, ≥ 0). */
  impactSpeed: number;
}

/**
 * Resolve a contact between the vehicle and an immovable obstacle with an
 * impulse at the contact point (restitution + Coulomb friction) and push the
 * body out of penetration.
 */
export function resolveStaticContact(
  s: VehicleState,
  contact: Contact,
  p: VehicleParams,
  restitution = 0.15,
  friction = 0.4,
): ImpactResult {
  const n = contact.normal;
  // Positional correction.
  s.pos.x += n.x * (contact.depth + 0.001);
  s.pos.z += n.z * (contact.depth + 0.001);

  const f = forwardFromYaw(s.yaw);
  const l = leftFromYaw(s.yaw);
  let v: Vec2 = { x: f.x * s.vx + l.x * s.vy, z: f.z * s.vx + l.z * s.vy };
  let w = s.yawRate;
  const r: Vec2 = { x: contact.point.x - s.pos.x, z: contact.point.z - s.pos.z };
  const pointVel = (): Vec2 => ({ x: v.x + w * r.z, z: v.z - w * r.x });

  const vp = pointVel();
  const vn = dot(vp, n);
  if (vn >= 0) return { impactSpeed: 0 };

  const rn = crossY(r, n);
  const jn = (-(1 + restitution) * vn) / (1 / p.mass + (rn * rn) / p.inertiaZ);
  v = { x: v.x + (n.x * jn) / p.mass, z: v.z + (n.z * jn) / p.mass };
  w += (rn * jn) / p.inertiaZ;

  // Friction along the tangent.
  const t: Vec2 = { x: -n.z, z: n.x };
  const vt = dot(pointVel(), t);
  const rt = crossY(r, t);
  let jt = -vt / (1 / p.mass + (rt * rt) / p.inertiaZ);
  jt = clamp(jt, -friction * jn, friction * jn);
  v = { x: v.x + (t.x * jt) / p.mass, z: v.z + (t.z * jt) / p.mass };
  w += (rt * jt) / p.inertiaZ;

  s.vx = dot(v, f);
  s.vy = dot(v, l);
  s.yawRate = w;
  return { impactSpeed: -vn };
}

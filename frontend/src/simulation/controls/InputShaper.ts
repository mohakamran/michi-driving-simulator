import type { DriverInput } from '../physics/vehicleDynamics';
import { approach } from '../../utils/math';

/** Raw digital key state (true = held). */
export interface RawControls {
  up: boolean;
  down: boolean;
  left: boolean;
  right: boolean;
  handbrake: boolean;
}

export const NO_CONTROLS: RawControls = { up: false, down: false, left: false, right: false, handbrake: false };

/**
 * Converts digital keyboard state into continuous pedal / steering commands
 * using rate limits, so a key press produces a ramp rather than a step. Runs
 * at the fixed physics rate, so shaping is frame-rate independent.
 */
export class InputShaper {
  /** Pedal rise / fall rates (1/s). */
  throttleRise = 2.5;
  throttleFall = 5;
  brakeRise = 4;
  brakeFall = 6;
  /** Steering rise rate (1/s) and faster self-centring rate. */
  steerRise = 1.8;
  steerReturn = 3.2;

  readonly out: DriverInput = { throttle: 0, brake: 0, steer: 0, handbrake: false };

  step(raw: RawControls, dt: number): DriverInput {
    const o = this.out;
    o.throttle = approach(o.throttle, raw.up ? 1 : 0, (raw.up ? this.throttleRise : this.throttleFall) * dt);
    o.brake = approach(o.brake, raw.down ? 1 : 0, (raw.down ? this.brakeRise : this.brakeFall) * dt);
    const target = (raw.left ? 1 : 0) - (raw.right ? 1 : 0); // + = left
    const returning = target === 0 || Math.sign(target) !== Math.sign(o.steer);
    o.steer = approach(o.steer, target, (returning ? this.steerReturn : this.steerRise) * dt);
    o.handbrake = raw.handbrake;
    return o;
  }

  reset(): void {
    this.out.throttle = 0;
    this.out.brake = 0;
    this.out.steer = 0;
    this.out.handbrake = false;
  }
}

/**
 * Gearbox model shared by the physics, the dashboard tachometer and the engine sound.
 *
 *  - AT (automatic): selector P / R / N / D; a virtual 6-speed picks the gear by speed and throttle.
 *  - MT (manual): gears R, N, 1–6 chosen by the driver. The clutch is automatic (no pedal on a
 *    keyboard): it slips when pulling away, so the car cannot stall, but a high gear pulls weakly at
 *    low speed, the engine brakes harder in low gears and a rev limiter cuts in at the red line.
 */
export type Transmission = 'AT' | 'MT';

/** Road speed per 1000 rpm in each forward gear (km/h); a typical small 6-speed. */
export const KMH_PER_1000 = [7.5, 13, 19, 25, 31, 37];
export const REVERSE_KMH_PER_1000 = 7;
export const IDLE_RPM = 800;
export const REDLINE_RPM = 6500;
export const LIMITER_RPM = 6800;
/** Downshifts that would take the engine past this are refused (over-rev). */
export const MAX_SHIFT_RPM = 7000;

/** km/h per 1000 rpm for a manual gear (−1 = R, 1..6); 0 (neutral) has none. */
export function kmhPer1000(gear: number): number {
  return gear < 0 ? REVERSE_KMH_PER_1000 : KMH_PER_1000[Math.max(0, Math.min(5, gear - 1))];
}

/** Engine speed the wheels impose in a manual gear (rpm). */
export function wheelRpm(gear: number, speedKmh: number): number {
  if (gear === 0) return 0;
  return (Math.abs(speedKmh) / kmhPer1000(gear)) * 1000;
}

/** Normalised engine torque at an engine speed: soft below 1500, flat 3000–4500, falling to the red line. */
export function torqueFactor(rpm: number): number {
  if (rpm >= LIMITER_RPM) return 0;
  if (rpm < 1000) return 0.55;
  if (rpm < 3000) return 0.55 + ((rpm - 1000) / 2000) * 0.45;
  if (rpm < 4500) return 1;
  return 1 - ((rpm - 4500) / (LIMITER_RPM - 4500)) * 0.3;
}

/** Engine speed in a manual gear, with the automatic clutch slipping while pulling away. */
export function manualRpm(gear: number, speedKmh: number, throttle: number): number {
  if (gear === 0) return Math.min(LIMITER_RPM, IDLE_RPM + throttle * 5200);
  // The clutch slips until the wheels bring the engine above the launch speed.
  const launch = throttle > 0.05 ? IDLE_RPM + 300 + throttle * 1900 : IDLE_RPM;
  return Math.min(LIMITER_RPM + 100, Math.max(wheelRpm(gear, speedKmh), launch));
}

/** Drive-force multiplier for a manual gear relative to first gear (torque × ratio). */
export function manualDriveFactor(gear: number, speedKmh: number, throttle: number): number {
  if (gear === 0) return 0;
  if (wheelRpm(gear, speedKmh) >= LIMITER_RPM) return 0; // rev limiter
  return (KMH_PER_1000[0] / kmhPer1000(gear)) * torqueFactor(manualRpm(gear, speedKmh, throttle));
}

/** Gear the virtual automatic would be in (1..6). */
export function autoGear(speedKmh: number, throttle: number): number {
  const upshift = 2200 + throttle * 2800;
  let g = 0;
  while (g < KMH_PER_1000.length - 1 && (Math.abs(speedKmh) / KMH_PER_1000[g]) * 1000 > upshift) g++;
  return g + 1;
}

/** Tachometer reading for the automatic. */
export function autoRpm(speedKmh: number, throttle: number, neutral = false): number {
  if (neutral) return Math.min(LIMITER_RPM, IDLE_RPM + throttle * 5200);
  const g = autoGear(speedKmh, throttle);
  return Math.max(IDLE_RPM - 50 + throttle * 600, (Math.abs(speedKmh) / KMH_PER_1000[g - 1]) * 1000);
}

/** Label for a manual gear. */
export function manualLabel(gear: number): string {
  return gear < 0 ? 'R' : gear === 0 ? 'N' : String(gear);
}

import type { WorldLayout } from '../world/layout';
import { envDarkness, envIntensity, envStreetLights, isDaylight, type EnvironmentConfig } from '../scenarios/types';
import type { Vec2 } from '../../utils/math';

/**
 * Photometric model of the road lighting, for research telemetry.
 *
 * Every luminaire is a point source of luminous intensity I (cd) at mounting
 * height h. Horizontal illuminance on the road at horizontal distance r is
 *
 *     E = I · cos θ / d²  =  I · h / (r² + h²)^(3/2)        [lx]
 *
 * summed over all lamps within 45 m, plus the ambient (sky / moon) term.
 * Intensities are chosen so the standard setting gives levels typical of
 * Japanese guidance (JIS Z 9111 / JIS C 8131 style): road lamps on 8 m poles
 * ≈ 30 lx below the lamp and ~5–15 lx between lamps; LED security lights
 * (防犯灯) on utility poles ≈ 5–8 lx below. This is a simplified engineering
 * estimate, not a photometric measurement — no reflection, shadowing by
 * buildings, or the driver's own headlights.
 */
export interface Luminaire {
  x: number;
  z: number;
  /** Mounting height (m). */
  h: number;
  /** Luminous intensity toward the road at the standard setting (cd). */
  cd: number;
  kind: 'road_lamp' | 'security_light';
}

export function luminairesFrom(layout: WorldLayout): Luminaire[] {
  const out: Luminaire[] = [];
  for (const p of layout.props) {
    const f = { x: Math.sin(p.yaw), z: Math.cos(p.yaw) };
    if (p.kind === 'streetlight')
      out.push({
        x: p.pos.x + f.x * 1.85,
        z: p.pos.z + f.z * 1.85,
        h: 8.1,
        cd: 2000,
        kind: 'road_lamp',
      });
    if (p.kind === 'utility_pole')
      out.push({
        x: p.pos.x + f.x * 1.05,
        z: p.pos.z + f.z * 1.05,
        h: 6.2,
        cd: 280,
        kind: 'security_light',
      });
  }
  return out;
}

/** Sky / moon illuminance on the road (lx) for the time of day, darkness and weather. */
export function ambientIlluminance(env: EnvironmentConfig): number {
  const d = envDarkness(env);
  const cloud = env.weather === 'clear' ? 1 : env.weather === 'snow' ? 0.75 - 0.3 * envIntensity(env) : 0.55 - 0.35 * envIntensity(env);
  // Horizontal daylight on a clear day: low sun ~8–9 klx (morning / afternoon), midday ~12 klx (conservative sky model).
  if (env.timeOfDay === 'day') return 12000 * cloud;
  if (env.timeOfDay === 'morning') return 8000 * cloud;
  if (env.timeOfDay === 'afternoon') return 9000 * cloud;
  // Civil twilight spans roughly 400 lx down to ~3 lx; full-moon night ~0.25 lx, moonless ~0.002 lx.
  if (env.timeOfDay === 'dusk') return 400 * Math.pow(0.008, d) * cloud;
  return 0.25 * Math.pow(0.008, d) * cloud;
}

/** Street-lamp output factor: 0 (off) .. 2 (bright), 1 = standard. Zero by day (lamps off). */
export const lampFactor = (env: EnvironmentConfig): number => (isDaylight(env.timeOfDay) ? 0 : 2 * envStreetLights(env));

/** Estimated horizontal illuminance on the road surface at `p` (lx). */
export function roadIlluminance(lamps: Luminaire[], p: Vec2, env: EnvironmentConfig): number {
  let e = ambientIlluminance(env);
  const k = lampFactor(env);
  if (k <= 0) return e;
  for (const l of lamps) {
    const dx = l.x - p.x;
    const dz = l.z - p.z;
    if (Math.abs(dx) > 45 || Math.abs(dz) > 45) continue;
    const d2 = dx * dx + dz * dz + l.h * l.h;
    e += (k * l.cd * l.h) / (d2 * Math.sqrt(d2));
  }
  return e;
}

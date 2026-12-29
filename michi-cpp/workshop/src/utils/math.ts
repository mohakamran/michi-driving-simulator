/**
 * Small 2-D math helpers for the ground plane.
 *
 * Coordinate convention (see docs/ARCHITECTURE.md):
 *   - World is Three.js right-handed, +Y up, 1 unit = 1 metre.
 *   - The ground plane is X/Z. "Vec2" values are (x, z).
 *   - Yaw ψ is a rotation about +Y. Forward vector = (sin ψ, cos ψ).
 *     ψ = 0 faces +Z (south on the map), ψ = π/2 faces +X (east).
 *   - Positive yaw rate turns the vehicle LEFT (counter-clockwise seen from above).
 *   - Left vector = (cos ψ, −sin ψ).
 */
export interface Vec2 {
  x: number;
  z: number;
}

export const v2 = (x: number, z: number): Vec2 => ({ x, z });
export const add = (a: Vec2, b: Vec2): Vec2 => ({ x: a.x + b.x, z: a.z + b.z });
export const sub = (a: Vec2, b: Vec2): Vec2 => ({ x: a.x - b.x, z: a.z - b.z });
export const scale = (a: Vec2, s: number): Vec2 => ({ x: a.x * s, z: a.z * s });
export const dot = (a: Vec2, b: Vec2): number => a.x * b.x + a.z * b.z;
/** Scalar Y component of the 3-D cross product a × b for vectors in the X/Z plane. */
export const crossY = (a: Vec2, b: Vec2): number => a.z * b.x - a.x * b.z;
export const length = (a: Vec2): number => Math.hypot(a.x, a.z);
export const normalize = (a: Vec2): Vec2 => {
  const l = Math.hypot(a.x, a.z);
  return l > 1e-12 ? { x: a.x / l, z: a.z / l } : { x: 0, z: 0 };
};

export const forwardFromYaw = (yaw: number): Vec2 => ({ x: Math.sin(yaw), z: Math.cos(yaw) });
export const leftFromYaw = (yaw: number): Vec2 => ({ x: Math.cos(yaw), z: -Math.sin(yaw) });
/** Yaw that faces along direction d. */
export const yawFromDir = (d: Vec2): number => Math.atan2(d.x, d.z);

export const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

/** Wrap an angle to (−π, π]. */
export const wrapAngle = (a: number): number => {
  let r = a % (2 * Math.PI);
  if (r > Math.PI) r -= 2 * Math.PI;
  if (r <= -Math.PI) r += 2 * Math.PI;
  return r;
};

/** Move `current` toward `target` by at most `maxDelta`. */
export const approach = (current: number, target: number, maxDelta: number): number => {
  if (current < target) return Math.min(current + maxDelta, target);
  return Math.max(current - maxDelta, target);
};

export const MS_TO_KMH = 3.6;
export const KMH_TO_MS = 1 / 3.6;

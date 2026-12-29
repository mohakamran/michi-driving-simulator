import type { HillDef, MapDef, OverDef } from './types';

/** Smooth ramp from 0 to 1: an even slope in the middle half, rounded at the foot and the top (steepest part: 1.33 × the average). */
export function ramp(t: number): number {
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  const k = 0.25;
  const g = 1 / (1 - k);
  if (t < k) return (g * t * t) / (2 * k);
  if (t > 1 - k) return 1 - (g * (1 - t) * (1 - t)) / (2 * k);
  return g * (t - k / 2);
}
/** Rises from a to b, stays, falls from c to d. */
const bump = (v: number, [a, b, c, d]: [number, number, number, number]) => ramp((v - a) / (b - a)) * (1 - ramp((v - c) / (d - c)));
const one = (h: HillDef, x: number, z: number) => h.h * (h.x ? bump(x, h.x) : 1) * (h.z ? bump(z, h.z) : 1);

/** Height of the land (m) above the flat part of the map. */
export const landHeight = (map: MapDef, x: number, z: number): number => (map.hills ?? []).reduce((a, h) => a + one(h, x, z), 0);

/** Height of a flyover's surface at s metres after the road's `from` junction. */
export const overHeight = (o: OverDef, s: number): number => o.h * bump(s, [o.up0, o.up1, o.down0, o.down1]);

/** Under the deck there is room from this surface height on; below it the ramp is solid. */
export const OVER_OPEN = 4.2;
/** Thickness of the deck. */
export const OVER_DECK = 0.9;

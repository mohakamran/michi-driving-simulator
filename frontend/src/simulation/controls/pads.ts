import { parseIds } from './wheelProfiles';

/** The part of a Gamepad that MICHI reads. */
export type Pad = Pick<Gamepad, 'id' | 'axes'> & { buttons: readonly { pressed: boolean; value: number }[] };

/**
 * Every controller that can be read now. The Mac app reads racing wheels from USB itself (Safari's engine
 * leaves most of them out) and puts them in `__michiPads`, axes numbered as in Chrome.
 */
export function connectedPads(): Pad[] {
  const direct = (typeof window !== 'undefined' && (window as unknown as { __michiPads?: Pad[] }).__michiPads) || [];
  const web = typeof navigator !== 'undefined' && navigator.getGamepads ? navigator.getGamepads().filter((p): p is Gamepad => !!p) : [];
  const same = (a: string, b: string) => parseIds(a).vendor === parseIds(b).vendor && parseIds(a).product === parseIds(b).product;
  return [...direct, ...web.filter((p) => !direct.some((d) => same(d.id, p.id)))];
}

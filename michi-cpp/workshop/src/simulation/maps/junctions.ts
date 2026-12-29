import type { IntersectionDef, SignalTiming } from './types';

/** Shorthand for the junctions of a map: every one of them has traffic lights of some kind. */

/** 信号交差点: `major` roads share one green, all other arms the other. */
export const signal = (id: string, x: number, z: number, major: string[], greenA = 20, greenB = 14, offset = 0, rightArrow?: number, more: Partial<SignalTiming> = {}): IntersectionDef => ({
  id, position: { x, z }, control: 'signal', signalGroupA: major, crosswalks: true,
  signalTiming: { greenA, greenB, yellow: 3, allRed: 2, offset, ...(rightArrow ? { rightArrow } : {}), ...more },
});

/** A corner where the road only turns: a pedestrian crossing (歩行者用信号) stops both arms together, long green for traffic. */
export const corner = (id: string, x: number, z: number, roads: [string, string], offset = 0): IntersectionDef => signal(id, x, z, roads, 34, 12, offset);

/** 点滅信号: flashing red with 止まれ for `stopRoads`, flashing yellow for the others. */
export const flashing = (id: string, x: number, z: number, stopRoads: string[] = []): IntersectionDef => ({
  id, position: { x, z }, control: stopRoads.length ? 'stop' : 'none', stopRoads, flashing: true,
});

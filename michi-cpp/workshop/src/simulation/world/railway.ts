import type { MapDef } from '../maps/types';

type Road = { fullStart: { x: number; z: number }; dir: { x: number; z: number }; halfWidth: number; def: { sidewalkWidth: number } };

/** The fence stands this far from the middle of the track. */
export const RAIL_FENCE = 3.2;

/** Is the crossing at `s` of this road on the real railway (and not the practice one of the course)? */
export const onRailway = (map: MapDef, r: Pick<Road, 'fullStart' | 'dir'>, s: number): boolean => map.railZ !== undefined && Math.abs(r.fullStart.z + r.dir.z * s - map.railZ) < 1;

/** Stretches of open track, from x to x: everything between the roads and their pavements. */
export function railSpans(map: MapDef, net: { road(id: string): Road }): [number, number][] {
  const gaps = (map.railCrossings ?? [])
    .filter((rc) => onRailway(map, net.road(rc.roadId), rc.s))
    .map((rc) => net.road(rc.roadId))
    .map((r): [number, number] => {
      const w = r.halfWidth + r.def.sidewalkWidth + 0.2;
      return [r.fullStart.x - w, r.fullStart.x + w];
    })
    .sort((a, b) => a[0] - b[0]);
  const spans: [number, number][] = [];
  let x0 = map.bounds.min.x - 200;
  for (const [a, b] of [...gaps, [map.bounds.max.x + 200, 0] as [number, number]]) {
    spans.push([x0, a]);
    x0 = b;
  }
  return spans;
}

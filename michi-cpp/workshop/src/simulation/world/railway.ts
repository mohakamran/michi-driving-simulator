import type { MapDef, RailwayDef } from '../maps/types';

type Road = { fullStart: { x: number; z: number }; dir: { x: number; z: number }; halfWidth: number; def: { sidewalkWidth: number } };
type P = { x: number; z: number };

/** Metres between the middles of the two tracks of a double line. */
export const TRACK_GAP = 4;
/** Half the distance between the outer tracks. */
export const railHalf = (r: RailwayDef): number => (r.double ? TRACK_GAP / 2 : 0);
/** The fence stands this far from the middle of the line. */
export const railFence = (r: RailwayDef): number => 3.2 + railHalf(r);

/** Is the crossing at `s` of this road on the real railway (and not the practice one of the course)? */
export const onRailway = (map: MapDef, r: Pick<Road, 'fullStart' | 'dir'>, s: number): boolean =>
  !!map.railway && map.railway.lines.some((z) => Math.abs(r.fullStart.z + r.dir.z * s - z) < 1);

/** The strips across the map that the railway keeps clear, `margin` metres from the outer tracks. */
export const railBands = (map: MapDef, margin: number): { minZ: number; maxZ: number }[] =>
  (map.railway?.lines ?? []).map((z) => ({ minZ: z - railHalf(map.railway!) - margin, maxZ: z + railHalf(map.railway!) + margin }));

/** Stretches of open track along one line inside the map, from x to x: everything between the roads and their pavements. */
export function railSpans(map: MapDef, net: { road(id: string): Road }, z: number): [number, number][] {
  const gaps = (map.railCrossings ?? [])
    .map((rc) => ({ r: net.road(rc.roadId), s: rc.s }))
    .filter(({ r, s }) => Math.abs(r.fullStart.z + r.dir.z * s - z) < 1)
    .map(({ r }): [number, number] => {
      const w = r.halfWidth + r.def.sidewalkWidth + 0.2;
      return [r.fullStart.x - w, r.fullStart.x + w];
    })
    .sort((a, b) => a[0] - b[0]);
  const spans: [number, number][] = [];
  let x0 = map.bounds.min.x;
  for (const [a, b] of [...gaps, [map.bounds.max.x, 0] as [number, number]]) {
    spans.push([x0, a]);
    x0 = b;
  }
  return spans;
}

/**
 * The ends of the loop: outside the map the line turns round, from its northern to its southern stretch, so that it never
 * ends. A path of points `o` metres outside the middle of the line, on the west (−1) or the east (1) side.
 * Railway::init in src/sim/train.cpp lays the same loop for the trains: change both together.
 */
export function railEnd(map: MapDef, side: 1 | -1, o = 0): P[] {
  const { lines, out, radius } = map.railway!;
  const edge = side > 0 ? map.bounds.max.x : map.bounds.min.x;
  const R = radius + o;
  const cx = edge + side * (out - radius);
  const [n, s] = [lines[0] + radius, lines[1] - radius];
  const pts: P[] = [{ x: edge, z: lines[0] - o }];
  const N = 30;
  for (let i = 0; i <= N; i++) {
    const a = (i / N) * (Math.PI / 2);
    pts.push({ x: cx + side * Math.sin(a) * R, z: n - Math.cos(a) * R });
  }
  for (let i = 0; i <= N; i++) {
    const a = (i / N) * (Math.PI / 2);
    pts.push({ x: cx + side * Math.cos(a) * R, z: s + Math.sin(a) * R });
  }
  pts.push({ x: edge, z: lines[1] + o });
  return pts.filter((p, i) => !i || Math.hypot(p.x - pts[i - 1].x, p.z - pts[i - 1].z) > 0.05);
}

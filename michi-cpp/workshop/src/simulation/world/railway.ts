import type { MapDef, RailwayDef } from '../maps/types';

type P = { x: number; z: number };
type Rect = { minX: number; maxX: number; minZ: number; maxZ: number };
type Road = { fullStart: P; dir: P; left: P; halfWidth: number; def: { sidewalkWidth: number } };
type Net = { road(id: string): Road; rivers: Rect[]; locate(p: P): { kind: string } };

/** Metres between the middles of the two tracks of a double line. */
export const TRACK_GAP = 4;
/** Half the distance between the outer tracks. */
export const railHalf = (r: RailwayDef): number => (r.double ? TRACK_GAP / 2 : 0);
/** The fence stands this far from the middle of the line. */
export const railFence = (r: RailwayDef): number => 3.2 + railHalf(r);

/** The lines on the ground: they have level crossings and fences. The others run on viaducts (高架) above everything. */
export const groundRailways = (map: MapDef): RailwayDef[] => allRails(map).filter((r) => !r.deck);
export const viaducts = (map: MapDef): RailwayDef[] => allRails(map).filter((r) => r.deck);
const whole = new WeakMap<MapDef, RailwayDef[]>();
/** The loops and the tracks that join them. */
export function allRails(map: MapDef): RailwayDef[] {
  let all = whole.get(map);
  if (!all) whole.set(map, (all = [...(map.railways ?? []), ...(map.railLinks ?? []).map((l) => ({ ...l, link: true, kmh: 0, trains: 0 }))]));
  return all;
}
/** How far the railways reach beyond the west and the east edge of the map. */
export const railOut = (map: MapDef): number => Math.max(0, ...(map.railways ?? []).flatMap((r) => r.path.map(([x]) => Math.max(map.bounds.min.x - x, x - map.bounds.max.x))));

/** The railway that crosses this road at `s`: none for the practice crossing of the course. */
export const railwayAt = (map: MapDef, r: Pick<Road, 'fullStart' | 'dir'>, s: number): RailwayDef | undefined =>
  groundRailways(map).find((w) => toRail([w], { x: r.fullStart.x + r.dir.x * s, z: r.fullStart.z + r.dir.z * s }) < 1);

/**
 * The whole loop, `o` metres outside its middle: the last point is the first one again.
 * Track::loop in src/sim/train.cpp lays the same loop for the trains: change both together.
 */
export function railPath(def: RailwayDef, o = 0): P[] {
  const c = def.path.map(([x, z]) => ({ x, z }));
  const n = c.length;
  const pts: P[] = [];
  /** The end of a link, `o` metres to its left. */
  const end = (p: P, a: P, b: P) => {
    const L = Math.hypot(b.x - a.x, b.z - a.z);
    pts.push({ x: p.x + ((b.z - a.z) / L) * o, z: p.z - ((b.x - a.x) / L) * o });
  };
  if (def.link) end(c[0], c[0], c[1]);
  for (let i = def.link ? 1 : 0; i < (def.link ? n - 1 : n); i++) {
    const [a, p, b] = [c[(i + n - 1) % n], c[i], c[(i + 1) % n]];
    const [l0, l1] = [Math.hypot(p.x - a.x, p.z - a.z), Math.hypot(b.x - p.x, b.z - p.z)];
    const [d0, d1] = [{ x: (p.x - a.x) / l0, z: (p.z - a.z) / l0 }, { x: (b.x - p.x) / l1, z: (b.z - p.z) / l1 }];
    const turn = Math.atan2(d0.x * d1.z - d0.z * d1.x, d0.x * d1.x + d0.z * d1.z); // > 0: to the right
    const k = Math.tan(Math.abs(turn) / 2);
    const [u0, u1] = def.link ? [i === 1 ? l0 : l0 / 2, i === n - 2 ? l1 : l1 / 2] : [l0 / 2, l1 / 2]; // a link may bend right from its end
    const r = Math.min(def.radius, Math.min(u0, u1) / k);
    const right = Math.sign(turn);
    const centre = { x: p.x - d0.x * r * k - d0.z * r * right, z: p.z - d0.z * r * k + d0.x * r * right };
    const N = Math.max(2, Math.ceil(Math.abs(turn) / 0.05));
    for (let j = 0; j <= N; j++) {
      const h = (turn * j) / N;
      const d = { x: d0.x * Math.cos(h) - d0.z * Math.sin(h), z: d0.x * Math.sin(h) + d0.z * Math.cos(h) };
      const q = r * right + o; // left of the way is outside
      pts.push({ x: centre.x + d.z * q, z: centre.z - d.x * q });
    }
  }
  if (def.link) end(c[n - 1], c[n - 2], c[n - 1]);
  else pts.push(pts[0]);
  return pts.filter((p, i) => !i || Math.hypot(p.x - pts[i - 1].x, p.z - pts[i - 1].z) > 0.05);
}

/** The height of the rails at p: a link can come down to the ground on its way. */
export function railHeight(def: RailwayDef, p: P): number {
  if (!def.ramp) return def.deck ?? 0;
  const m = railPath(def);
  let [best, at, s] = [Infinity, 0, 0];
  for (let i = 1; i < m.length; i++) {
    const [a, b] = [m[i - 1], m[i]];
    const [dx, dz] = [b.x - a.x, b.z - a.z];
    const L = Math.hypot(dx, dz);
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (L * L)));
    const d = Math.hypot(a.x + dx * t - p.x, a.z + dz * t - p.z);
    if (d < best) [best, at] = [d, s + L * t];
    s += L;
  }
  const t = Math.max(0, Math.min(1, (at - def.ramp.after) / (s - def.ramp.after - def.ramp.before)));
  return def.deck! * (1 - t * t * (3 - 2 * t) * 0.5 - t * 0.5); // gently in and out
}

/** What is left of a fence or a wall where other tracks run through it: open within `m` metres of their outer rails. */
export function openFor(map: MapDef, def: RailwayDef, path: P[], m: number): P[][] {
  const others = allRails(map).filter((r) => r !== def && (r.link || def.link));
  if (!others.length || path.length < 2) return [path];
  const out: P[][] = [];
  let run: P[] = [];
  const stop = () => { if (run.length > 1) out.push(run); run = []; };
  for (let i = 1; i < path.length; i++) {
    const [a, b] = [path[i - 1], path[i]];
    const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z)));
    let straight = false; // the last point only goes on in the same direction
    for (let k = 0; k <= n; k++) {
      const p = { x: a.x + ((b.x - a.x) * k) / n, z: a.z + ((b.z - a.z) * k) / n };
      if (others.some((r) => toRail([r], p) < railHalf(r) + m)) { stop(); straight = false; continue; }
      if (k === 0 && run.length) continue;
      if (straight && run.length > 1) run[run.length - 1] = p;
      else run.push(p);
      if (run.length > 1) straight = true;
    }
  }
  stop();
  return out;
}

/** The stretches of a line on the ground between the roads and their pavements, `o` metres outside its middle. */
export function railPieces(map: MapDef, net: Net, def: RailwayDef, o = 0): P[][] {
  const crossings = (map.railCrossings ?? []).map((rc) => {
    const r = net.road(rc.roadId);
    return { c: { x: r.fullStart.x + r.dir.x * rc.s, z: r.fullStart.z + r.dir.z * rc.s }, r, w: r.halfWidth + r.def.sidewalkWidth + 0.2 };
  }).filter(({ c }) => toRail([def], c) < 1);
  const path = railPath(def, o);
  const pieces: P[][] = [];
  let piece: P[] = [path[0]];
  for (let i = 1; i < path.length; i++) {
    const [a, b] = [path[i - 1], path[i]];
    const L = Math.hypot(b.x - a.x, b.z - a.z);
    const d = { x: (b.x - a.x) / L, z: (b.z - a.z) / L };
    const at = (t: number) => ({ x: a.x + d.x * t, z: a.z + d.z * t });
    const gaps = crossings
      .filter(({ c, r }) => Math.abs(d.x * r.left.x + d.z * r.left.z) > 0.99 && Math.abs((a.x - c.x) * r.dir.x + (a.z - c.z) * r.dir.z) < 8)
      .map(({ c, w }) => ({ t: (c.x - a.x) * d.x + (c.z - a.z) * d.z, w }))
      .filter(({ t, w }) => t > -w && t < L + w)
      .sort((p, q) => p.t - q.t);
    for (const { t, w } of gaps) {
      piece.push(at(t - w));
      pieces.push(piece);
      piece = [at(t + w)];
    }
    piece.push(b);
  }
  pieces.push(piece);
  return pieces;
}

/** Where these lines cross x = `at` (axis z) or z = `at` (axis x): the other coordinate of the middle of each. */
export function railCuts(rails: RailwayDef[], axis: 'x' | 'z', at: number): { q: number; def: RailwayDef }[] {
  const out: { q: number; def: RailwayDef }[] = [];
  for (const def of rails) {
    const p = railPath(def);
    for (let i = 1; i < p.length; i++) {
      const [a, b] = [p[i - 1], p[i]];
      const [u0, u1, v0, v1] = axis === 'z' ? [a.x, b.x, a.z, b.z] : [a.z, b.z, a.x, b.x];
      if ((u0 - at) * (u1 - at) < 0) out.push({ q: v0 + ((v1 - v0) * (at - u0)) / (u1 - u0), def });
    }
  }
  return out;
}

/** The ground these lines keep clear, `margin` metres from the outer tracks: a long strip for each straight, squares for the bends. */
export function railRects(rails: RailwayDef[], margin: number): Rect[] {
  const long: Rect[] = [];
  const bends: Rect[] = [];
  for (const def of rails) {
    const m = railHalf(def) + margin;
    const p = railPath(def);
    for (let i = 1; i < p.length; i++) {
      const [a, b] = [p[i - 1], p[i]];
      const straight = Math.abs(a.x - b.x) < 0.01 || Math.abs(a.z - b.z) < 0.01;
      const n = straight ? 1 : Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 5);
      for (let k = 0; k < n; k++) {
        const [s, e] = [k / n, (k + 1) / n].map((t) => ({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t }));
        (straight ? long : bends).push({ minX: Math.min(s.x, e.x) - m, maxX: Math.max(s.x, e.x) + m, minZ: Math.min(s.z, e.z) - m, maxZ: Math.max(s.z, e.z) + m });
      }
    }
  }
  return [...long, ...bends];
}

/** Points every `step` metres along a path, with its direction. */
export function along(p: P[], step: number, from: number, put: (q: P, yaw: number) => void): void {
  let next = from;
  let s = 0;
  for (let i = 1; i < p.length; i++) {
    const L = Math.hypot(p[i].x - p[i - 1].x, p[i].z - p[i - 1].z);
    for (; next < s + L; next += step) {
      const t = (next - s) / L;
      put({ x: p[i - 1].x + (p[i].x - p[i - 1].x) * t, z: p[i - 1].z + (p[i].z - p[i - 1].z) * t }, Math.atan2(p[i].x - p[i - 1].x, p[i].z - p[i - 1].z));
    }
    s += L;
  }
}

const middles = new WeakMap<RailwayDef, P[]>();
/** Metres from p to the middle of the nearest of these lines. */
export function toRail(rails: RailwayDef[], p: P): number {
  let best = Infinity;
  for (const r of rails) {
    let e = middles.get(r);
    if (!e) middles.set(r, (e = railPath(r)));
    for (let i = 1; i < e.length; i++) {
      const [a, b] = [e[i - 1], e[i]];
      const [dx, dz] = [b.x - a.x, b.z - a.z];
      const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz)));
      best = Math.min(best, Math.hypot(a.x + dx * t - p.x, a.z + dz * t - p.z));
    }
  }
  return best;
}

/** 橋脚: where the pillars of a viaduct stand: about every 24 m, but never on a road or in a river. */
export function railPiers(net: Net, def: RailwayDef): { pos: P; yaw: number }[] {
  const piers: { pos: P; yaw: number }[] = [];
  const spots: { pos: P; yaw: number }[] = [];
  along(railPath(def), 1, 0, (pos, yaw) => spots.push({ pos, yaw }));
  const free = spots.map(({ pos }) =>
    !net.rivers.some((v) => pos.x > v.minX - 1.5 && pos.x < v.maxX + 1.5 && pos.z > v.minZ - 1.5 && pos.z < v.maxZ + 1.5) &&
    [[0, 0], [1.9, 0], [-1.9, 0], [0, 1.9], [0, -1.9]].every(([x, z]) => !['road', 'intersection', 'sidewalk'].includes(net.locate({ x: pos.x + x, z: pos.z + z }).kind)));
  for (let s = 0, last = -99; s < spots.length - 8; s++) {
    // Time for the next one, or the last place before something that must stay free.
    if (railHeight(def, spots[s].pos) < 3) continue; // a ramp near the ground stands on earth
    const gap = free[s] && free.slice(s + 1, s + 8).every((f) => !f);
    if (free[s] && (s - last >= 24 || (gap && s - last > 6))) piers.push(spots[s]), (last = s);
  }
  return piers;
}

/** The map with a level crossing (踏切) wherever a road meets a line on the ground. */
export function withCrossings(map: MapDef): MapDef {
  const at = (id: string) => map.intersections.find((i) => i.id === id)!.position;
  const crossings = [...(map.railCrossings ?? [])];
  groundRailways(map).forEach((def, k) => {
    for (const r of map.roads) {
      const [a, b] = [at(r.from), at(r.to)];
      const ns = Math.abs(a.x - b.x) < Math.abs(a.z - b.z);
      const [from, to] = ns ? [a.z, b.z] : [a.x, b.x];
      for (const { q } of railCuts([def], ns ? 'z' : 'x', ns ? a.x : a.z))
        if ((q - from) * (q - to) < 0) crossings.push({ id: `line${k}_${r.id}_${crossings.length}`, roadId: r.id, s: Math.abs(q - from), width: def.double ? 10 : 6 });
    }
  });
  const links = map.railLinks?.map((l) => ({ ...l, line: railPath({ ...l, link: true, kmh: 0, trains: 0 }).map((p) => ({ x: Math.round(p.x * 10) / 10, z: Math.round(p.z * 10) / 10 })) }));
  return { ...map, railCrossings: crossings, ...(links && { railLinks: links }) };
}

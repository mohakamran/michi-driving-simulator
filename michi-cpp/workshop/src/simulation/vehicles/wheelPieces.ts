/**
 * Which triangles of a car model belong to its wheels. The model is taken apart into connected pieces;
 * the big round ones standing on the ground are the tyres, and they give each wheel's true centre. Rims,
 * discs, caps and nuts that sit round that centre go with it. Wheel arches, brakes and axles stay on the body.
 */
export interface FoundWheel {
  hub: [number, number, number];
  radius: number;
  /** The tyre from side to side. */
  x0: number;
  x1: number;
}
/** Triangle soup: 9 numbers for each triangle. `group`: pieces of different materials are never joined. */
export interface Soup {
  positions: ArrayLike<number>;
  group: string;
}
interface Piece {
  group: string;
  tris: [number, number][]; // soup, triangle
  min: [number, number, number];
  max: [number, number, number];
}

/** Order of the wheels: FL, FR, RL, RR (L = +X). `unit`: model units in a metre. null = four tyres were not found. */
export function findWheels(soups: Soup[], frame: { xc: number; y0: number; zFront: number; zRear: number; unit: number }): { wheels: FoundWheel[]; owner: Int8Array[] } | null {
  const { xc, y0, zFront, zRear, unit: u } = frame;
  // Only what lies wholly in the space round a wheel can be a wheel; pieces that reach out of it are body.
  const space = (x: number, y: number, z: number) => Math.abs(x - xc) > 0.2 * u && y < y0 + 1.05 * u && Math.min(Math.abs(z - zFront), Math.abs(z - zRear)) < 0.75 * u;
  const pieces: Piece[] = [];
  const groups = new Map<string, number[]>();
  soups.forEach((s, i) => (groups.get(s.group) ?? groups.set(s.group, []).get(s.group)!).push(i));
  for (const [group, list] of groups) {
    const ids = new Map<number, number>();
    const up: number[] = [];
    const out: boolean[] = [];
    const find = (a: number) => {
      while (up[a] !== a) a = up[a] = up[up[a]];
      return a;
    };
    const Q = 5000 / u; // corners closer than 0.2 mm are the same
    const id = (x: number, y: number, z: number) => {
      const k = ((Math.round((x - xc) * Q) + 65536) * 131072 + (Math.round((y - y0) * Q) + 65536)) * 131072 + (Math.round((z - zRear) * Q) + 65536);
      let i = ids.get(k);
      if (i === undefined) (ids.set(k, (i = up.length)), up.push(i), out.push(false));
      return i;
    };
    const inside: [number, number, number][] = [];
    for (const si of list) {
      const p = soups[si].positions;
      for (let t = 0; t < p.length / 9; t++) {
        const o = t * 9;
        const is = [0, 3, 6].map((k) => space(p[o + k], p[o + k + 1], p[o + k + 2]));
        if (!is[0] && !is[1] && !is[2]) continue;
        const v = [0, 3, 6].filter((_, k) => is[k]).map((k) => id(p[o + k], p[o + k + 1], p[o + k + 2]));
        if (v.length < 3) for (const i of v) out[i] = true;
        else {
          up[find(v[1])] = find(v[0]);
          up[find(v[2])] = find(v[0]);
          inside.push([si, t, v[0]]);
        }
      }
    }
    const reaches = new Set<number>();
    out.forEach((o, i) => o && reaches.add(find(i)));
    const by = new Map<number, Piece>();
    for (const [si, t, i] of inside) {
      const r = find(i);
      if (reaches.has(r)) continue;
      let q = by.get(r);
      if (!q) (by.set(r, (q = { group, tris: [], min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] })), pieces.push(q));
      q.tris.push([si, t]);
      const p = soups[si].positions;
      for (let k = 0; k < 9; k++) {
        const c = p[t * 9 + k];
        if (c < q.min[k % 3]) q.min[k % 3] = c;
        if (c > q.max[k % 3]) q.max[k % 3] = c;
      }
    }
  }
  const wheels: (FoundWheel | undefined)[] = [undefined, undefined, undefined, undefined];
  for (const q of pieces) {
    const [w, h, l] = [0, 1, 2].map((k) => (q.max[k] - q.min[k]) / u);
    const x = (q.min[0] + q.max[0]) / 2;
    if (h < 0.4 || h > 1 || Math.abs(h - l) > 0.07 * h || w > 0.4 || q.min[1] - y0 > 0.06 * u || Math.abs(x - xc) < 0.3 * u) continue;
    const z = (q.min[2] + q.max[2]) / 2;
    const i = (z > (zFront + zRear) / 2 ? 0 : 2) + (x > xc ? 0 : 1);
    const o = wheels[i];
    const r = (h * u) / 2;
    const big = !o || r >= o.radius;
    wheels[i] = { hub: big ? [x, (q.min[1] + q.max[1]) / 2, z] : o.hub, radius: big ? r : o.radius, x0: Math.min(q.min[0], o?.x0 ?? Infinity), x1: Math.max(q.max[0], o?.x1 ?? -Infinity) };
  }
  if (wheels.some((w) => !w)) return null;
  const found = wheels as FoundWheel[];
  const owner = soups.map((s) => new Int8Array(s.positions.length / 9).fill(-1));
  const take = (q: Piece, w: number) => q.tris.forEach(([si, t]) => (owner[si][t] = w));
  const loose = new Map<string, Piece[]>();
  for (const q of pieces) {
    const w = found.findIndex(({ hub, radius: r, x0, x1 }) => {
      if (q.min[0] < x0 - 0.05 * u || q.max[0] > x1 + 0.05 * u) return false;
      return q.tris.every(([si, t]) => {
        const p = soups[si].positions;
        return [1, 4, 7].every((k) => Math.hypot(p[t * 9 + k] - hub[1], p[t * 9 + k + 1] - hub[2]) <= r * 1.02);
      });
    });
    if (w < 0) continue;
    const { hub } = found[w];
    const off = Math.hypot((q.min[1] + q.max[1]) / 2 - hub[1], (q.min[2] + q.max[2]) / 2 - hub[2]);
    if (off < 0.012 * u + 0.03 * Math.max(q.max[1] - q.min[1], q.max[2] - q.min[2])) take(q, w);
    else (loose.get(`${w}|${q.group}`) ?? loose.set(`${w}|${q.group}`, []).get(`${w}|${q.group}`)!).push(q);
  }
  // Nuts, separate spokes and marks: together they lie evenly round the hub.
  for (const [k, l] of loose) {
    const w = Number(k.split('|')[0]);
    const mid = (a: 1 | 2) => (Math.min(...l.map((q) => q.min[a])) + Math.max(...l.map((q) => q.max[a]))) / 2 - found[w].hub[a];
    if (l.length > 2 && Math.hypot(mid(1), mid(2)) < 0.03 * u) for (const q of l) take(q, w);
  }
  return { wheels: found, owner };
}

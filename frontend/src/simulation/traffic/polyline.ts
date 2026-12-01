import type { Vec2 } from '../../utils/math';

export interface Polyline {
  points: Vec2[];
  /** Cumulative length at each point. */
  cum: number[];
  length: number;
}

export function makePolyline(points: Vec2[]): Polyline {
  const cum = [0];
  for (let i = 1; i < points.length; i++) {
    cum.push(cum[i - 1] + Math.hypot(points[i].x - points[i - 1].x, points[i].z - points[i - 1].z));
  }
  return { points, cum, length: cum[cum.length - 1] };
}

export interface PathPose {
  x: number;
  z: number;
  yaw: number;
}

/** Position and heading at arc length s (clamped). */
export function samplePolyline(p: Polyline, s: number, out: PathPose = { x: 0, z: 0, yaw: 0 }): PathPose {
  const pts = p.points;
  if (s <= 0) return seg(pts[0], pts[1], 0, out);
  if (s >= p.length) return seg(pts[pts.length - 2], pts[pts.length - 1], 1, out);
  // Binary search for the segment.
  let lo = 0;
  let hi = p.cum.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (p.cum[mid] <= s) lo = mid;
    else hi = mid;
  }
  const t = (s - p.cum[lo]) / (p.cum[hi] - p.cum[lo] || 1);
  return seg(pts[lo], pts[hi], t, out);
}

function seg(a: Vec2, b: Vec2, t: number, out: PathPose): PathPose {
  out.x = a.x + (b.x - a.x) * t;
  out.z = a.z + (b.z - a.z) * t;
  out.yaw = Math.atan2(b.x - a.x, b.z - a.z);
  return out;
}

/** Closest point on the polyline to q: arc length and unsigned lateral distance. */
export function projectOnPolyline(p: Polyline, q: Vec2): { s: number; dist: number } {
  let bestS = 0;
  let bestD = Infinity;
  const pts = p.points;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const L2 = dx * dx + dz * dz || 1e-9;
    let t = ((q.x - a.x) * dx + (q.z - a.z) * dz) / L2;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const px = a.x + dx * t;
    const pz = a.z + dz * t;
    const d = Math.hypot(q.x - px, q.z - pz);
    if (d < bestD) {
      bestD = d;
      bestS = p.cum[i] + t * Math.sqrt(L2);
    }
  }
  return { s: bestS, dist: bestD };
}

/** True if the open segments ab and cd properly intersect. */
export function segmentsIntersect(a: Vec2, b: Vec2, c: Vec2, d: Vec2): boolean {
  const o = (p: Vec2, q: Vec2, r: Vec2) => (q.x - p.x) * (r.z - p.z) - (q.z - p.z) * (r.x - p.x);
  const d1 = o(c, d, a);
  const d2 = o(c, d, b);
  const d3 = o(a, b, c);
  const d4 = o(a, b, d);
  return d1 * d2 < -1e-9 && d3 * d4 < -1e-9;
}

export function polylinesIntersect(p: Polyline, q: Polyline): boolean {
  for (let i = 0; i < p.points.length - 1; i++) {
    for (let j = 0; j < q.points.length - 1; j++) {
      if (segmentsIntersect(p.points[i], p.points[i + 1], q.points[j], q.points[j + 1])) return true;
    }
  }
  return false;
}

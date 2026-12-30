import { type Vec2, dot, sub } from '../../utils/math';

/**
 * 2-D collision primitives on the ground plane (X/Z). Phase 1 world geometry
 * is flat, so vehicle-vs-world contact is resolved in 2-D; vertical motion is
 * handled separately by the suspension model.
 */
export type ObstacleTag =
  | 'building'
  | 'pole'
  | 'vending_machine'
  | 'guardrail'
  | 'signal_pole'
  | 'sign'
  | 'parked_vehicle'
  | 'tree'
  | 'wall'
  | 'street_furniture'
  | 'footbridge'
  | 'roadworks'
  | 'cargo';

export interface OBB {
  kind: 'obb';
  center: Vec2;
  /** Half extents along the local axes. */
  halfU: number;
  halfV: number;
  /** Rotation about +Y. Local U axis = forward(yaw), V axis = left(yaw). */
  yaw: number;
}

export interface Circle {
  kind: 'circle';
  center: Vec2;
  radius: number;
}

export type Shape = OBB | Circle;

export interface Obstacle {
  id: number;
  tag: ObstacleTag;
  shape: Shape;
}

export interface Contact {
  /** Unit normal pointing from the obstacle toward the dynamic body. */
  normal: Vec2;
  depth: number;
  /** World-space contact point. */
  point: Vec2;
}

export function obbAxes(o: OBB): [Vec2, Vec2] {
  const s = Math.sin(o.yaw);
  const c = Math.cos(o.yaw);
  return [
    { x: s, z: c }, // U = forward
    { x: c, z: -s }, // V = left
  ];
}

export function obbCorners(o: OBB): Vec2[] {
  const [u, v] = obbAxes(o);
  const out: Vec2[] = [];
  for (const [su, sv] of [
    [1, 1],
    [1, -1],
    [-1, -1],
    [-1, 1],
  ]) {
    out.push({
      x: o.center.x + u.x * o.halfU * su + v.x * o.halfV * sv,
      z: o.center.z + u.z * o.halfU * su + v.z * o.halfV * sv,
    });
  }
  return out;
}

function projectOBB(o: OBB, axis: Vec2): [number, number] {
  const [u, v] = obbAxes(o);
  const c = dot(o.center, axis);
  const r = Math.abs(dot(u, axis)) * o.halfU + Math.abs(dot(v, axis)) * o.halfV;
  return [c - r, c + r];
}

/** Bounding radius of a shape (for the broad phase). */
export function boundingRadius(s: Shape): number {
  return s.kind === 'circle' ? s.radius : Math.hypot(s.halfU, s.halfV);
}

/** SAT test between dynamic OBB `a` and obstacle OBB `b`. */
export function obbVsObb(a: OBB, b: OBB): Contact | null {
  const axes = [...obbAxes(a), ...obbAxes(b)];
  let minDepth = Infinity;
  let bestAxis: Vec2 | null = null;
  for (const axis of axes) {
    const [a0, a1] = projectOBB(a, axis);
    const [b0, b1] = projectOBB(b, axis);
    const overlap = Math.min(a1, b1) - Math.max(a0, b0);
    if (overlap <= 0) return null;
    if (overlap < minDepth) {
      minDepth = overlap;
      bestAxis = axis;
    }
  }
  let n = bestAxis!;
  if (dot(sub(a.center, b.center), n) < 0) n = { x: -n.x, z: -n.z };
  // Contact point: the corner of A deepest into B (most negative along n);
  // if B's corner is deeper into A, use that instead.
  const cornersA = obbCorners(a);
  let point = cornersA[0];
  let best = Infinity;
  for (const c of cornersA) {
    const d = dot(c, n);
    if (d < best) {
      best = d;
      point = c;
    }
  }
  if (!pointInOBB(point, b)) {
    let bestB = -Infinity;
    for (const c of obbCorners(b)) {
      const d = dot(c, n);
      if (d > bestB && pointInOBB(c, a)) {
        bestB = d;
        point = c;
      }
    }
  }
  return { normal: n, depth: minDepth, point };
}

export function pointInOBB(p: Vec2, o: OBB, eps = 1e-6): boolean {
  const [u, v] = obbAxes(o);
  const r = sub(p, o.center);
  return Math.abs(dot(r, u)) <= o.halfU + eps && Math.abs(dot(r, v)) <= o.halfV + eps;
}

/** Closest point on OBB to p. */
export function closestPointOnOBB(p: Vec2, o: OBB): Vec2 {
  const [u, v] = obbAxes(o);
  const r = sub(p, o.center);
  const cu = Math.max(-o.halfU, Math.min(o.halfU, dot(r, u)));
  const cv = Math.max(-o.halfV, Math.min(o.halfV, dot(r, v)));
  return { x: o.center.x + u.x * cu + v.x * cv, z: o.center.z + u.z * cu + v.z * cv };
}

/** Dynamic OBB `a` against obstacle circle `c`. */
export function obbVsCircle(a: OBB, c: Circle): Contact | null {
  const q = closestPointOnOBB(c.center, a);
  const d = sub(q, c.center);
  const dist = Math.hypot(d.x, d.z);
  if (dist >= c.radius) return null;
  if (dist > 1e-9) {
    const n = { x: d.x / dist, z: d.z / dist };
    return { normal: n, depth: c.radius - dist, point: q };
  }
  // Circle centre inside the box: push along the shallowest box axis.
  const [u, v] = obbAxes(a);
  const r = sub(c.center, a.center);
  const pu = dot(r, u);
  const pv = dot(r, v);
  const du = a.halfU - Math.abs(pu);
  const dv = a.halfV - Math.abs(pv);
  if (du < dv) {
    const s = pu > 0 ? -1 : 1;
    return { normal: { x: u.x * s, z: u.z * s }, depth: du + c.radius, point: c.center };
  }
  const s = pv > 0 ? -1 : 1;
  return { normal: { x: v.x * s, z: v.z * s }, depth: dv + c.radius, point: c.center };
}

export function collide(a: OBB, s: Shape): Contact | null {
  return s.kind === 'obb' ? obbVsObb(a, s) : obbVsCircle(a, s);
}

/** Uniform-grid spatial hash for static obstacles (broad phase). */
export class SpatialHash {
  private cells = new Map<string, Obstacle[]>();
  private nextId = 1;
  readonly all: Obstacle[] = [];

  constructor(private readonly cellSize = 16) {}

  private key(ix: number, iz: number): string {
    return `${ix},${iz}`;
  }

  insert(tag: ObstacleTag, shape: Shape): Obstacle {
    const ob: Obstacle = { id: this.nextId++, tag, shape };
    this.all.push(ob);
    const r = boundingRadius(shape);
    const cs = this.cellSize;
    const x0 = Math.floor((shape.center.x - r) / cs);
    const x1 = Math.floor((shape.center.x + r) / cs);
    const z0 = Math.floor((shape.center.z - r) / cs);
    const z1 = Math.floor((shape.center.z + r) / cs);
    for (let i = x0; i <= x1; i++) {
      for (let j = z0; j <= z1; j++) {
        const k = this.key(i, j);
        let list = this.cells.get(k);
        if (!list) this.cells.set(k, (list = []));
        list.push(ob);
      }
    }
    return ob;
  }

  query(center: Vec2, radius: number): Obstacle[] {
    const cs = this.cellSize;
    const seen = new Set<number>();
    const out: Obstacle[] = [];
    for (let i = Math.floor((center.x - radius) / cs); i <= Math.floor((center.x + radius) / cs); i++) {
      for (let j = Math.floor((center.z - radius) / cs); j <= Math.floor((center.z + radius) / cs); j++) {
        const list = this.cells.get(this.key(i, j));
        if (!list) continue;
        for (const ob of list) {
          if (!seen.has(ob.id)) {
            seen.add(ob.id);
            out.push(ob);
          }
        }
      }
    }
    return out;
  }
}

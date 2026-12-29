import type { CoursePieceDef, MapDef } from '../maps/types';
import { makePolyline, projectOnPolyline, samplePolyline, type Polyline } from '../traffic/polyline';
import type { Vec2 } from '../../utils/math';

export interface CourseHit {
  piece: CoursePieceDef;
  /** Arc length along the centreline. */
  s: number;
  /** Distance from the centreline (corner-aware for cranks). */
  dist: number;
  /** Inside the paved width. */
  paved: boolean;
  /** How far past the paved edge (m), 0 when paved. */
  overEdge: number;
}

const EDGE_BAND = 1.6;
/** The ends of a course element open out onto the road with kerbs of this radius (m)… */
export const MOUTH_R = 3.5;
/** …and climb from the road to kerb height over this length (m), the width of the pavement. */
export const RAMP = 3;

/** Half the paved width at arc length s of a line `length` long: wider at both mouths. */
export function halfWidthAt(def: CoursePieceDef, length: number, s: number): number {
  const d = Math.max(0, Math.min(s, length - s));
  return def.width / 2 + (d < MOUTH_R ? MOUTH_R - Math.sqrt(MOUTH_R ** 2 - (MOUTH_R - d) ** 2) : 0);
}

/** The openings a course element makes in the pavements at its two ends (elements run north–south). */
export function mouthGaps(def: CoursePieceDef): { minX: number; maxX: number; minZ: number; maxZ: number }[] {
  const w = def.width / 2 + MOUTH_R;
  const [a, b] = [def.points[0], def.points[def.points.length - 1]];
  return [[a, b], [b, a]].map(([p, q]) => {
    const inner = p.z + Math.sign(q.z - p.z) * RAMP;
    return { minX: p.x - w, maxX: p.x + w, minZ: Math.min(p.z, inner), maxZ: Math.max(p.z, inner) };
  });
}

/** Height of the paved surface above the road at the mouths (0) and beyond the ramp (the kerb height). */
export const rampHeight = (length: number, s: number, kerb: number) => kerb * Math.min(1, Math.max(0, Math.min(s, length - s)) / RAMP);

/**
 * Geometry queries for driving-school course elements (S字, クランク, 坂道):
 * whether a point is on the paved course, how far over the edge it is (for
 * 脱輪 detection), and the hill height / grade along the course.
 */
export class CourseGeometry {
  readonly pieces: { def: CoursePieceDef; line: Polyline }[];

  /** Surface height above the road at arc length s, ramps included. */
  surface(hit: CourseHit, kerb: number): number {
    const line = this.pieces.find((x) => x.def === hit.piece)!.line;
    return rampHeight(line.length, hit.s, kerb) + CourseGeometry.hillHeight(hit.piece, hit.s);
  }

  constructor(map: MapDef) {
    this.pieces = (map.coursePieces ?? []).map((def) => ({ def, line: makePolyline(def.points) }));
  }

  locate(p: Vec2): CourseHit | null {
    let best: CourseHit | null = null;
    for (const { def, line } of this.pieces) {
      const pr = projectOnPolyline(line, p);
      let dist = pr.dist;
      if (def.kind === 'crank') {
        // Square outer corners: use the Chebyshev distance to interior vertices.
        for (let i = 1; i < def.points.length - 1; i++) {
          const v = def.points[i];
          dist = Math.min(dist, Math.max(Math.abs(p.x - v.x), Math.abs(p.z - v.z)));
        }
      }
      const half = halfWidthAt(def, line.length, pr.s);
      if (dist > half + EDGE_BAND) continue;
      // Ends of the piece open onto the road: not "edge" beyond the endpoints.
      if (pr.s <= 0.01 || pr.s >= line.length - 0.01) {
        if (dist > half) continue;
      }
      const hit: CourseHit = { piece: def, s: pr.s, dist, paved: dist <= half, overEdge: Math.max(0, dist - half) };
      if (!best || hit.dist - hit.piece.width / 2 < best.dist - best.piece.width / 2) best = hit;
    }
    return best;
  }

  /** Height of the course surface above the kerb level at arc length s. */
  static hillHeight(def: CoursePieceDef, s: number): number {
    const h = def.hill;
    if (!h) return 0;
    const ease = (t: number) => 0.5 - 0.5 * Math.cos(Math.PI * Math.min(1, Math.max(0, t)));
    if (s < h.up0) return 0;
    if (s < h.up1) return h.rise * ease((s - h.up0) / (h.up1 - h.up0));
    if (s < h.down0) return h.rise;
    if (s < h.down1) return h.rise * (1 - ease((s - h.down0) / (h.down1 - h.down0)));
    return 0;
  }

  heightAt(p: Vec2): number {
    const hit = this.locate(p);
    if (!hit || !hit.piece.hill) return 0;
    return CourseGeometry.hillHeight(hit.piece, hit.s);
  }

  /** Road grade (rad) along a heading: positive = uphill in the direction of travel. */
  gradeAt(p: Vec2, yaw: number): number {
    const hit = this.locate(p);
    if (!hit || !hit.piece.hill) return 0;
    const line = this.pieces.find((x) => x.def === hit.piece)!.line;
    const ds = 0.5;
    const dh = CourseGeometry.hillHeight(hit.piece, hit.s + ds) - CourseGeometry.hillHeight(hit.piece, hit.s - ds);
    const pose = samplePolyline(line, hit.s);
    const along = Math.cos(yaw - pose.yaw);
    return Math.atan2(dh, 2 * ds) * along;
  }
}

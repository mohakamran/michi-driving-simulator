import type { Approach, RoadNetwork } from '../maps/RoadNetwork';
import { cornerArc, leftOf } from '../maps/RoadNetwork';
import { type Vec2, add, dot, scale, sub, KMH_TO_MS } from '../../utils/math';
import { makePolyline, polylinesIntersect, type Polyline } from './polyline';

export type TurnType = 'left' | 'right' | 'straight';

/**
 * A drivable path element: either a lane on a road link (from one
 * intersection box edge to the next) or a connector through an intersection.
 * Lanes chain to connectors and connectors to lanes, forming a closed graph
 * that AI vehicles follow. Left-hand traffic is built in.
 */
export interface PathElement extends Polyline {
  id: number;
  kind: 'lane' | 'connector';
  speedLimit: number; // m/s
  next: number[];
  // Lanes
  roadId?: string;
  side?: 'with' | 'against';
  lane?: number;
  lanes?: number;
  /** Intersection reached at the end of this lane. */
  toIx?: string;
  approach?: Approach;
  /** Arc length of the stop line on this lane. */
  stopS?: number;
  crosswalks: { id: string; s0: number; s1: number }[];
  // Connectors
  turn?: TurnType;
  /** A bend of the road rather than a junction: its radius (m). */
  bend?: number;
  intersectionId?: string;
  fromLane?: number;
  toLane?: number;
  /** Connectors whose paths cross or merge with this one. */
  conflicts: number[];
  /** Subset of conflicts this connector must yield to (gap acceptance). */
  yieldsTo: number[];
}

export class LaneGraph {
  readonly elements: PathElement[] = [];
  readonly lanes: PathElement[] = [];

  constructor(readonly network: RoadNetwork) {
    const laneBy = new Map<string, PathElement>();
    for (const r of network.roads) {
      const n = r.def.lanesPerDirection;
      for (const side of ['with', 'against'] as const) {
        for (let k = 1; k <= n; k++) {
          const t = (n - k + 0.5) * r.def.laneWidth * (side === 'with' ? 1 : -1);
          const a = add(side === 'with' ? r.start : r.end, scale(r.left, t));
          const b = add(side === 'with' ? r.end : r.start, scale(r.left, t));
          const toIx = side === 'with' ? r.def.to : r.def.from;
          const dir = side === 'with' ? r.dir : scale(r.dir, -1);
          const el: PathElement = {
            ...makePolyline([a, b]),
            id: this.elements.length,
            kind: 'lane',
            speedLimit: r.def.speedLimitKmh * KMH_TO_MS,
            next: [],
            roadId: r.def.id,
            side,
            lane: k,
            lanes: n,
            toIx,
            crosswalks: [],
            conflicts: [],
            yieldsTo: [],
          };
          const approach = network.approaches.find((ap) => ap.intersectionId === toIx && ap.roadId === r.def.id);
          if (approach) {
            el.approach = approach;
            el.stopS = dot(sub(approach.stopLineCenter, a), dir);
          }
          for (const c of network.crosswalks.filter((x) => x.roadId === r.def.id)) {
            const s = dot(sub(c.center, a), dir);
            if (s > -c.width && s < el.length + c.width) {
              el.crosswalks.push({ id: c.id, s0: s - c.width / 2, s1: s + c.width / 2 });
            }
          }
          this.elements.push(el);
          this.lanes.push(el);
          laneBy.set(`${r.def.id}:${side}:${k}`, el);
        }
      }
    }

    // Connectors through intersections.
    for (const ix of network.intersections) {
      const incoming = this.lanes.filter((l) => l.toIx === ix.def.id);
      const outgoing = this.lanes.filter((l) => {
        const r = network.road(l.roadId!);
        return (l.side === 'with' ? r.def.from : r.def.to) === ix.def.id;
      });
      const created: PathElement[] = [];
      for (const inc of incoming) {
        const inDir = dirOf(inc);
        // Usual rule: turn left from the kerb lane, right from the inner lane. A lane that this leaves
        // without an exit (a corner, or the middle lane at a T-junction) turns alongside its neighbour.
        for (const strict of [true, false]) {
        if (!strict && inc.next.length) break;
        for (const out of outgoing) {
          if (out.roadId === inc.roadId) continue; // no U-turns
          const outDir = dirOf(out);
          const lateral = dot(outDir, leftOf(inDir));
          const turn: TurnType = lateral > 0.5 ? 'left' : lateral < -0.5 ? 'right' : 'straight';
          const nIn = inc.lanes!;
          const nOut = out.lanes!;
          let ok = false;
          if (!strict) ok = out.lane === Math.min(inc.lane!, nOut);
          else if (turn === 'left') ok = inc.lane === 1 && out.lane === 1;
          else if (turn === 'right') ok = inc.lane === nIn && out.lane === nOut;
          else ok = out.lane === Math.min(inc.lane!, nOut);
          if (!ok) continue;
          const p0 = inc.points[inc.points.length - 1];
          const p1 = out.points[0];
          let pts: Vec2[];
          let bend: number | undefined;
          const curve = network.corners.find((c) => c.ix === ix && c.outer);
          if (turn === 'straight') pts = [p0, p1];
          else if (curve) {
            // Round the bend at an even distance from the kerb.
            const alongX = Math.abs(inDir.x) > 0.5;
            const [px, pz] = alongX ? [p1, p0] : [p0, p1];
            const rx = Math.abs(curve.centre.x - px.x);
            const rz = Math.abs(curve.centre.z - pz.z);
            bend = Math.min(rx, rz);
            pts = cornerArc(curve, rx, rz, 24);
            if (!alongX) pts.reverse();
            pts[0] = p0;
            pts[pts.length - 1] = p1;
          } else {
            const ctrl = lineIntersection(p0, inDir, p1, outDir) ?? scale(add(p0, p1), 0.5);
            pts = [];
            // Turning right, drivers pass well inside the centre, so that two who face each other can turn at the same time.
            const h = turn === 'right' ? 0.5 : 2 / 3;
            const [c0, c1] = [p0, p1].map((p) => add(p, scale({ x: ctrl.x - p.x, z: ctrl.z - p.z }, h)));
            for (let i = 0; i <= 12; i++) {
              const t = i / 12;
              const u = 1 - t;
              const [a, b, c, d] = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
              pts.push({ x: a * p0.x + b * c0.x + c * c1.x + d * p1.x, z: a * p0.z + b * c0.z + c * c1.z + d * p1.z });
            }
          }
          const c: PathElement = {
            ...makePolyline(pts),
            id: this.elements.length,
            kind: 'connector',
            speedLimit: Math.min(inc.speedLimit, out.speedLimit),
            next: [out.id],
            turn,
            bend,
            intersectionId: ix.def.id,
            fromLane: inc.id,
            toLane: out.id,
            crosswalks: [],
            conflicts: [],
            yieldsTo: [],
          };
          this.elements.push(c);
          inc.next.push(c.id);
          created.push(c);
        }
        }
      }
      // Conflicts: geometric crossings or merges into the same exit lane.
      for (const a of created) {
        for (const b of created) {
          if (a === b || a.fromLane === b.fromLane) continue;
          if (a.toLane === b.toLane || polylinesIntersect(a, b) || (a.turn === 'right' && b.turn === 'right' && gap(a, b) < 3.4)) a.conflicts.push(b.id);
        }
      }
      // Priority: stop-controlled arms yield to everyone; right turns yield to
      // conflicting straight/left movements (left-hand traffic).
      for (const a of created) {
        const fromLane = this.elements[a.fromLane!];
        const stopArm = fromLane.approach?.control === 'stop';
        for (const bid of a.conflicts) {
          const b = this.elements[bid];
          const bFrom = this.elements[b.fromLane!];
          const bStop = bFrom.approach?.control === 'stop';
          if (stopArm && !bStop) a.yieldsTo.push(bid);
          else if (!stopArm && !bStop && a.turn === 'right' && b.turn !== 'right') a.yieldsTo.push(bid);
          else if (!stopArm && !bStop && a.toLane === b.toLane && a.turn !== 'straight' && b.turn === 'straight') a.yieldsTo.push(bid);
        }
      }
    }

    for (const l of this.lanes) {
      if (l.next.length === 0) throw new Error(`Lane ${l.roadId}:${l.side}:${l.lane} has no exit`);
    }
  }

  el(id: number): PathElement {
    return this.elements[id];
  }
}

/** The least distance between two paths. */
const gap = (a: PathElement, b: PathElement): number => Math.min(...a.points.flatMap((p) => b.points.map((q) => Math.hypot(p.x - q.x, p.z - q.z))));

function dirOf(l: PathElement): Vec2 {
  const a = l.points[0];
  const b = l.points[l.points.length - 1];
  const L = Math.hypot(b.x - a.x, b.z - a.z);
  return { x: (b.x - a.x) / L, z: (b.z - a.z) / L };
}

function lineIntersection(p: Vec2, d: Vec2, q: Vec2, e: Vec2): Vec2 | null {
  const den = d.x * e.z - d.z * e.x;
  if (Math.abs(den) < 1e-9) return null;
  const t = ((q.x - p.x) * e.z - (q.z - p.z) * e.x) / den;
  return { x: p.x + d.x * t, z: p.z + d.z * t };
}

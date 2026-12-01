import type { RoadNetwork } from '../maps/RoadNetwork';
import type { PlaceDef } from '../maps/types';
import { type Vec2, dot, forwardFromYaw, sub } from '../../utils/math';
import { leftOf } from '../maps/RoadNetwork';

export type Manoeuvre = 'left' | 'right' | 'straight' | 'arrive' | 'u_turn';

export interface RoutePlan {
  destination: PlaceDef;
  /** Polyline from the vehicle to the destination (kerb-lane offset). */
  points: Vec2[];
  remainingM: number;
  next: { manoeuvre: Manoeuvre; distanceM: number; roadName: string };
}

/**
 * Shortest-path routing on the intersection graph (Dijkstra; edge = road
 * length). The vehicle's next node is the end of its current road in its
 * direction of travel, so a route never asks for an illegal mid-block U-turn
 * unless the destination lies behind on the same road.
 */
export class Navigator {
  private adj = new Map<string, { to: string; road: string; len: number }[]>();

  constructor(private readonly net: RoadNetwork) {
    for (const r of net.roads) {
      const add = (a: string, b: string) => {
        if (!this.adj.has(a)) this.adj.set(a, []);
        this.adj.get(a)!.push({ to: b, road: r.def.id, len: r.fullLength });
      };
      add(r.def.from, r.def.to);
      add(r.def.to, r.def.from);
    }
  }

  private shortest(from: string): { dist: Map<string, number>; prev: Map<string, { node: string; road: string }> } {
    const dist = new Map<string, number>([[from, 0]]);
    const prev = new Map<string, { node: string; road: string }>();
    const open = new Set<string>([from]);
    while (open.size) {
      let u = '';
      let best = Infinity;
      for (const n of open) {
        const d = dist.get(n)!;
        if (d < best) {
          best = d;
          u = n;
        }
      }
      open.delete(u);
      for (const e of this.adj.get(u) ?? []) {
        const nd = best + e.len;
        if (nd < (dist.get(e.to) ?? Infinity)) {
          dist.set(e.to, nd);
          prev.set(e.to, { node: u, road: e.road });
          open.add(e.to);
        }
      }
    }
    return { dist, prev };
  }

  /** Plan from a vehicle pose to a place. Returns null if the vehicle is far from any road. */
  plan(pos: Vec2, yaw: number, dest: PlaceDef): RoutePlan | null {
    const fwd = forwardFromYaw(yaw);
    // Current road: nearest road centreline segment.
    let cur: { roadId: string; s: number; d: number; towardTo: boolean } | null = null;
    for (const r of this.net.roads) {
      const s = Math.max(0, Math.min(r.fullLength, dot(sub(pos, r.fullStart), r.dir)));
      const p = { x: r.fullStart.x + r.dir.x * s, z: r.fullStart.z + r.dir.z * s };
      const d = Math.hypot(p.x - pos.x, p.z - pos.z);
      if (!cur || d < cur.d) cur = { roadId: r.def.id, s, d, towardTo: dot(fwd, r.dir) >= 0 };
    }
    if (!cur || cur.d > 40) return null;
    const road = this.net.road(cur.roadId);
    const destRoad = this.net.road(dest.roadId);
    const destS = dot(sub(dest.position, destRoad.fullStart), destRoad.dir);

    const lanePt = (roadId: string, s: number, towardTo: boolean): Vec2 => {
      const r = this.net.road(roadId);
      const t = (r.def.lanesPerDirection - 0.5) * r.def.laneWidth * (towardTo ? 1 : -1);
      const l = leftOf(r.dir);
      return { x: r.fullStart.x + r.dir.x * s + l.x * t, z: r.fullStart.z + r.dir.z * s + l.z * t };
    };

    // Destination ahead on the current road in the travel direction.
    if (cur.roadId === dest.roadId) {
      const ahead = cur.towardTo ? destS - cur.s : cur.s - destS;
      if (ahead > 0) {
        const pts = [pos, lanePt(dest.roadId, destS, cur.towardTo)];
        return { destination: dest, points: pts, remainingM: ahead, next: { manoeuvre: 'arrive', distanceM: ahead, roadName: road.def.name } };
      }
    }

    const nextNode = cur.towardTo ? road.def.to : road.def.from;
    const toNode = cur.towardTo ? road.fullLength - cur.s : cur.s;
    const { dist, prev } = this.shortest(nextNode);
    // Destination can be reached from either end of its road.
    const viaFrom = (dist.get(destRoad.def.from) ?? Infinity) + destS;
    const viaTo = (dist.get(destRoad.def.to) ?? Infinity) + (destRoad.fullLength - destS);
    const endNode = viaFrom <= viaTo ? destRoad.def.from : destRoad.def.to;
    const lastLeg = Math.min(viaFrom, viaTo);
    if (!Number.isFinite(lastLeg)) return null;

    // Node sequence nextNode → … → endNode.
    const nodes: string[] = [endNode];
    const roads: string[] = [];
    let n = endNode;
    while (n !== nextNode) {
      const p = prev.get(n)!;
      roads.unshift(p.road);
      nodes.unshift(p.node);
      n = p.node;
    }
    roads.push(dest.roadId);

    // Polyline through intersection centres, offset to the kerb lane on each road.
    const points: Vec2[] = [pos];
    let prevRoad = cur.roadId;
    let prevToward = cur.towardTo;
    for (let i = 0; i < nodes.length; i++) {
      const node = this.net.intersection(nodes[i]);
      points.push(lanePt(prevRoad, prevToward ? this.net.road(prevRoad).fullLength : 0, prevToward));
      const nr = this.net.road(roads[i]);
      prevRoad = nr.def.id;
      prevToward = nr.def.from === node.def.id;
      points.push(lanePt(prevRoad, prevToward ? 0 : nr.fullLength, prevToward));
    }
    points.push(lanePt(dest.roadId, destS, prevToward));

    // First manoeuvre at nextNode.
    const inDir = cur.towardTo ? road.dir : { x: -road.dir.x, z: -road.dir.z };
    const firstRoad = this.net.road(roads[0]);
    const outDir = firstRoad.def.from === nextNode ? firstRoad.dir : { x: -firstRoad.dir.x, z: -firstRoad.dir.z };
    const lat = dot(outDir, leftOf(inDir));
    const manoeuvre: Manoeuvre = roads[0] === cur.roadId ? 'u_turn' : lat > 0.5 ? 'left' : lat < -0.5 ? 'right' : 'straight';
    const nix = this.net.intersection(nextNode);
    const distToNode = Math.max(0, toNode - (Math.abs(road.dir.x) > 0.5 ? nix.halfX : nix.halfZ));
    return {
      destination: dest,
      points,
      remainingM: toNode + lastLeg,
      next: { manoeuvre, distanceM: distToNode, roadName: firstRoad.def.name },
    };
  }
}

import type { CrosswalkGeometry, RoadNetwork } from '../maps/RoadNetwork';
import { cornerArc, leftOf } from '../maps/RoadNetwork';
import type { SignalController, SignalGroup } from '../traffic-lights/SignalController';
import { makePolyline, projectOnPolyline, type Polyline } from '../traffic/polyline';
import { type Vec2, add, scale } from '../../utils/math';

export type PedSignal = 'walk' | 'flash' | 'dont_walk';

interface SidewalkPath extends Polyline {
  id: number;
  closed: boolean;
}

/** A pedestrian crossing as seen by pedestrians: two kerb ends joined to sidewalk paths. */
export interface CrossingLink {
  crosswalk: CrosswalkGeometry;
  ends: { kerb: Vec2; path: number; s: number }[];
  /** Signalised crossings: controller and the group whose green lets pedestrians walk. */
  signal: { intersectionId: string; group: SignalGroup } | null;
}

/** Where people walk: the pavements round every block and the crossings that join them. */
export class Walkways {
  readonly paths: SidewalkPath[] = [];
  readonly links: CrossingLink[] = [];

  constructor(readonly network: RoadNetwork) {
    this.buildPaths();
    this.buildLinks();
  }

  private buildPaths(): void {
    for (const b of this.network.blocks) {
      const sw = b.sidewalk;
      const x0 = b.min.x + sw.minX / 2;
      const x1 = b.max.x - sw.maxX / 2;
      const z0 = b.min.z + sw.minZ / 2;
      const z1 = b.max.z - sw.maxZ / 2;
      if (sw.minX && sw.maxX && sw.minZ && sw.maxZ) {
        // Round each corner the kerb is rounded at, staying in the middle of the pavement.
        const round = (x: number, z: number, xFirst: boolean): Vec2[] => {
          const c = this.network.corners.find((k) => Math.hypot(k.centre.x - x, k.centre.z - z) < k.r * 1.5 && k.sx * (k.centre.x - x) > 0 && k.sz * (k.centre.z - z) > 0);
          if (!c) return [{ x, z }];
          const arc = cornerArc(c, Math.abs(c.centre.x - x), Math.abs(c.centre.z - z), 5);
          return xFirst ? arc : arc.reverse();
        };
        const pts = [...round(x0, z0, false), ...round(x1, z0, true), ...round(x1, z1, false), ...round(x0, z1, true)];
        this.addPath([...pts, pts[0]], true);
        continue;
      }
      const ax0 = b.min.x + 1;
      const ax1 = b.max.x - 1;
      const az0 = b.min.z + 1;
      const az1 = b.max.z - 1;
      if (sw.minZ) this.addPath([{ x: ax0, z: z0 }, { x: ax1, z: z0 }], false);
      if (sw.maxZ) this.addPath([{ x: ax0, z: z1 }, { x: ax1, z: z1 }], false);
      if (sw.minX) this.addPath([{ x: x0, z: az0 }, { x: x0, z: az1 }], false);
      if (sw.maxX) this.addPath([{ x: x1, z: az0 }, { x: x1, z: az1 }], false);
    }
  }

  private addPath(points: Vec2[], closed: boolean): void {
    const p = makePolyline(points);
    if (p.length < 5) return;
    this.paths.push({ ...p, id: this.paths.length, closed });
  }

  private buildLinks(): void {
    for (const c of this.network.crosswalks) {
      const road = this.network.road(c.roadId);
      const l = leftOf(c.roadDir);
      const ends: CrossingLink['ends'] = [];
      for (const side of [1, -1]) {
        const onWalk = add(c.center, scale(l, side * (c.halfSpan + road.def.sidewalkWidth / 2)));
        let best: { path: number; s: number; d: number } | null = null;
        for (const p of this.paths) {
          const pr = projectOnPolyline(p, onWalk);
          if (pr.dist < 1.2 && (!best || pr.dist < best.d)) best = { path: p.id, s: pr.s, d: pr.dist };
        }
        if (!best) break;
        ends.push({ kerb: add(c.center, scale(l, side * (c.halfSpan + 0.35))), path: best.path, s: best.s });
      }
      if (ends.length !== 2) continue;
      let signal: CrossingLink['signal'] = null;
      if (!c.midblock) {
        const ap = this.network.approaches.find((a) => a.roadId === c.roadId && a.intersectionId === c.intersectionId && a.control === 'signal');
        if (ap?.signalGroup) signal = { intersectionId: ap.intersectionId, group: ap.signalGroup === 'A' ? 'B' : 'A' };
      } else if (c.pushButton) {
        // 押しボタン式信号: the pedestrian phase is group B of the crossing's own controller.
        signal = { intersectionId: c.id, group: 'B' };
      }
      this.links.push({ crosswalk: c, ends, signal });
    }
  }

  /**
   * Where the pedestrian signal pole for end `e` of a signalised crossing stands: just behind the far
   * kerb, beside the crosswalk. Shared by the renderer and the collision world so the pole is solid.
   */
  static signalPolePos(link: CrossingLink, e: number): Vec2 {
    const here = link.ends[e].kerb;
    const there = link.ends[1 - e].kerb;
    const len = Math.hypot(there.x - here.x, there.z - here.z);
    const k = 0.6 / len;
    const w = link.crosswalk.width / 2 + 0.5;
    return { x: there.x + (there.x - here.x) * k + link.crosswalk.roadDir.x * w, z: there.z + (there.z - here.z) * k + link.crosswalk.roadDir.z * w };
  }

  /** Pedestrian signal aspect for a link at simulation time t. */
  signalFor(link: CrossingLink, signals: Map<string, SignalController>, t: number): PedSignal | null {
    if (!link.signal) return null;
    const ctrl = signals.get(link.signal.intersectionId);
    if (!ctrl) return null;
    return ctrl.walk(link.signal.group, t);
  }
}

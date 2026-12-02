import type { CourseGeometry } from '../course/CourseGeometry';
import type { RoadNetwork } from '../maps/RoadNetwork';
import { leftOf } from '../maps/RoadNetwork';
import type { VehicleParams } from '../vehicles/params';
import type { Emit, MonitorFrame } from './monitors';
import { type Vec2, add, dot, forwardFromYaw, leftFromYaw, scale, sub, MS_TO_KMH } from '../../utils/math';

/**
 * Driving-school skill checks:
 *  - 脱輪 / 接輪: a wheel leaves the paved course element (S字, クランク, 坂道).
 *    Over the edge by > 0.25 m → 'wheel_off_course' (脱輪); touching (≤ 0.25 m) → 'wheel_touch_edge' (接輪).
 *  - 踏切: the car must come to a full stop within 10 m before the crossing's stop line.
 */
export class CourseMonitor {
  private lastWheel = new Map<string, number>();
  private rail: { id: string; line: Vec2; dir: Vec2; halfSpan: number; prevD: number | null; minSpeed: number }[] = [];

  constructor(
    private readonly course: CourseGeometry,
    network: RoadNetwork,
    private readonly params: VehicleParams,
  ) {
    for (const rc of network.map.railCrossings ?? []) {
      const r = network.road(rc.roadId);
      const centre = add(r.fullStart, scale(r.dir, rc.s));
      for (const dir of [r.dir, scale(r.dir, -1)]) {
        // Stop line 3 m before the near rail band, across the lane on the left of travel.
        const lineC = add(sub(centre, scale(dir, rc.width / 2 + 3)), scale(leftOf(dir), (r.def.lanesPerDirection * r.def.laneWidth) / 2));
        this.rail.push({ id: rc.id, line: lineC, dir, halfSpan: (r.def.lanesPerDirection * r.def.laneWidth) / 2 + 0.5, prevD: null, minSpeed: Infinity });
      }
    }
  }

  wheels(pos: Vec2, yaw: number): Vec2[] {
    const f = forwardFromYaw(yaw);
    const l = leftFromYaw(yaw);
    const p = this.params;
    const out: Vec2[] = [];
    for (const ax of [p.cgToFront, -p.cgToRear]) {
      for (const side of [1, -1]) {
        out.push({ x: pos.x + f.x * ax + l.x * side * (p.trackWidth / 2 + 0.1), z: pos.z + f.z * ax + l.z * side * (p.trackWidth / 2 + 0.1) });
      }
    }
    return out;
  }

  update(f: MonitorFrame, emit: Emit): void {
    // Wheels vs course edges (only while the car itself is on/at a course element).
    const centre = this.course.locate(f.pos);
    if (centre) {
      const names = ['front-left', 'front-right', 'rear-left', 'rear-right'];
      this.wheels(f.pos, f.yaw).forEach((w, i) => {
        const hit = this.course.locate(w);
        if (!hit || hit.paved || hit.piece.id !== centre.piece.id || f.speed < 0.2) return;
        const key = `${hit.piece.id}:${i}`;
        if (f.simTime - (this.lastWheel.get(key) ?? -Infinity) < 2.5) return;
        this.lastWheel.set(key, f.simTime);
        const off = hit.overEdge > 0.25;
        emit(off ? 'wheel_off_course' : 'wheel_touch_edge', {
          course_id: hit.piece.id,
          course_ja: hit.piece.nameJa,
          wheel: names[i],
          over_edge_m: Math.round(hit.overEdge * 100) / 100,
        });
      });
    }

    // Level crossings.
    const fwd = forwardFromYaw(f.yaw);
    for (const r of this.rail) {
      const rel = sub(f.frontPoint, r.line);
      const d = dot(rel, r.dir);
      const lat = Math.abs(dot(rel, leftOf(r.dir)));
      const relevant = dot(fwd, r.dir) > 0.5 && lat <= r.halfSpan + 0.5;
      if (relevant && d >= -10 && d <= 0.5) r.minSpeed = Math.min(r.minSpeed, f.speed);
      if (relevant && r.prevD !== null && r.prevD < 0 && d >= 0 && f.vx > 0) {
        const min = Number.isFinite(r.minSpeed) ? r.minSpeed : f.speed;
        emit(min <= 0.5 ? 'railroad_stop_compliance' : 'railroad_stop_violation', {
          crossing_id: r.id,
          min_speed_in_zone_kmh: Math.round(min * MS_TO_KMH * 100) / 100,
        });
        r.minSpeed = Infinity;
      }
      if (!relevant || d < -10) r.minSpeed = Infinity;
      r.prevD = relevant ? d : null;
    }
  }
}

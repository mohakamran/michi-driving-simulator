import { aboveRoad, type PedestrianSystem } from '../pedestrians/PedestrianSystem';
import type { SignalController } from '../traffic-lights/SignalController';
import { closestPointOnOBB, type OBB } from '../physics/collision';
import type { Emit, MonitorFrame } from './monitors';
import { type Vec2, dot, forwardFromYaw, sub, MS_TO_KMH } from '../../utils/math';
import { leftOf } from '../maps/RoadNetwork';

interface CrossState {
  inBand: boolean;
  encounter: { start: number; minSpeed: number; onsetSpeed: number } | null;
}

/**
 * Participant ↔ pedestrian interactions:
 *  - pedestrian_encounter / _end: approaching (≤ 30 m) a crossing that has
 *    pedestrians crossing or waiting; records onset speed and minimum speed.
 *  - pedestrian_yield_violation: front bumper enters the crosswalk band at
 *    > 1 m/s while pedestrians are on it (or waiting at an unsignalised one).
 *  - pedestrian_near_miss: car body passes within 1.0 m of a pedestrian at > 2 m/s.
 */
export class PedestrianMonitor {
  private state = new Map<string, CrossState>();
  private nearMissAt = new Map<number, number>();

  constructor(private readonly peds: PedestrianSystem) {
    for (const l of peds.links) this.state.set(l.crosswalk.id, { inBand: false, encounter: null });
  }

  update(f: MonitorFrame, body: OBB, signals: Map<string, SignalController>, emit: Emit): void {
    const fwd = forwardFromYaw(f.yaw);
    for (const link of this.peds.links) {
      const c = link.crosswalk;
      const st = this.state.get(c.id)!;
      const rel = sub(f.frontPoint, c.center);
      const along = dot(rel, c.roadDir);
      const lat = Math.abs(dot(rel, leftOf(c.roadDir)));
      const onRoad = lat <= c.halfSpan + 0.5;
      const inBand = onRoad && Math.abs(along) <= c.width / 2;
      const atCrossing = this.peds.pedsAt(c.id).filter(
        (p) => p.mode === 'cross' || p.mode === 'down' || p.mode === 'stagger' || p.mode === 'rising' || (p.mode === 'wait' && (!link.signal || this.peds.signalFor(link, signals, f.simTime) === 'walk')),
      );

      // Encounter tracking.
      const approaching = onRoad && Math.abs(dot(fwd, c.roadDir)) > 0.6 && Math.sign(-along) === Math.sign(dot(fwd, c.roadDir));
      const dist = Math.abs(along) - c.width / 2;
      if (!st.encounter && atCrossing.length > 0 && approaching && dist <= 30 && dist > 0) {
        st.encounter = { start: f.simTime, minSpeed: f.speed, onsetSpeed: f.speed };
        emit('pedestrian_encounter', {
          crosswalk_id: c.id,
          distance_m: round(dist, 2),
          speed_kmh: round(f.speed * MS_TO_KMH, 2),
          pedestrians: atCrossing.length,
          signalised: !!link.signal,
        });
      }
      if (st.encounter) {
        st.encounter.minSpeed = Math.min(st.encounter.minSpeed, f.speed);
        const passed = !onRoad || (!approaching && !inBand) || dist > 45;
        if (passed) {
          emit('pedestrian_encounter_end', {
            crosswalk_id: c.id,
            duration_s: round(f.simTime - st.encounter.start, 3),
            onset_speed_kmh: round(st.encounter.onsetSpeed * MS_TO_KMH, 2),
            min_speed_kmh: round(st.encounter.minSpeed * MS_TO_KMH, 2),
            stopped: st.encounter.minSpeed < 0.5,
          });
          st.encounter = null;
        }
      }

      if (inBand && !st.inBand && f.speed > 1.0 && atCrossing.length > 0) {
        emit('pedestrian_yield_violation', {
          crosswalk_id: c.id,
          pedestrians: atCrossing.length,
          speed_kmh: round(f.speed * MS_TO_KMH, 2),
          signalised: !!link.signal,
        });
      }
      st.inBand = inBand;
    }

    if (f.speed > 2) {
      for (const p of this.peds.peds) {
        if (aboveRoad(p)) continue; // on a footbridge, not near the car
        const q: Vec2 = { x: p.pose.x, z: p.pose.z };
        if (Math.abs(q.x - body.center.x) > 6 || Math.abs(q.z - body.center.z) > 6) continue;
        const cp = closestPointOnOBB(q, body);
        const d = Math.hypot(cp.x - q.x, cp.z - q.z) - 0.3;
        if (d < 1.0 && d > 0.02 && f.simTime - (this.nearMissAt.get(p.id) ?? -Infinity) > 5) {
          this.nearMissAt.set(p.id, f.simTime);
          emit('pedestrian_near_miss', { pedestrian_id: p.id, clearance_m: round(Math.max(d, 0), 3), speed_kmh: round(f.speed * MS_TO_KMH, 2) });
        }
      }
    }
  }
}

function round(v: number, dp: number): number {
  const k = 10 ** dp;
  return Math.round(v * k) / k;
}

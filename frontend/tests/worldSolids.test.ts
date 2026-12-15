import { describe, expect, it } from 'vitest';
import { SimulationEngine, PHYSICS_HZ } from '../src/simulation/engine/SimulationEngine';
import { FREE_DRIVE } from '../src/simulation/scenarios/types';
import { NO_POLICE } from '../src/simulation/police/PoliceSystem';
import { PED_RADIUS } from '../src/simulation/pedestrians/PedestrianSystem';

describe('Solid street furniture', () => {
  it('pedestrians walk round signal poles, street lights and trees instead of through them', () => {
    const e = new SimulationEngine({ ...FREE_DRIVE, police: NO_POLICE, traffic: { ...FREE_DRIVE.traffic, density: 'none' }, pedestrians: { ...FREE_DRIVE.pedestrians, density: 'high' } });
    const poles = e.layout.obstacles.all.filter((o) => o.shape.kind === 'circle' && ['pole', 'signal_pole', 'sign', 'tree'].includes(o.tag));
    expect(poles.length).toBeGreaterThan(50);
    let checks = 0;
    let inside = 0;
    for (let i = 0; i < 60 * PHYSICS_HZ; i++) {
      e.fixedStep();
      if (i % 30) continue;
      for (const p of e.pedestrians.peds) {
        if (p.mode !== 'walk' && p.mode !== 'wait') continue;
        for (const o of e.layout.obstacles.query({ x: p.pose.x, z: p.pose.z }, 1)) {
          if (o.shape.kind !== 'circle' || !['pole', 'signal_pole', 'sign', 'tree'].includes(o.tag)) continue;
          checks++;
          if (Math.hypot(p.pose.x - o.shape.center.x, p.pose.z - o.shape.center.z) < o.shape.radius + PED_RADIUS - 0.01) inside++;
        }
      }
    }
    expect(checks).toBeGreaterThan(20);
    expect(inside).toBe(0);
  });

  it('nothing stands on the driving-school course except its entry cones', () => {
    const e = new SimulationEngine({ ...FREE_DRIVE, mapId: 'jp-school-01', police: NO_POLICE });
    const pieces = e.map.coursePieces ?? [];
    const onPiece = (q: { x: number; z: number }) =>
      pieces.some((c) =>
        c.points.some((a, i) => {
          const b = c.points[i + 1];
          if (!b) return false;
          const dx = b.x - a.x;
          const dz = b.z - a.z;
          const t = Math.max(0, Math.min(1, ((q.x - a.x) * dx + (q.z - a.z) * dz) / (dx * dx + dz * dz)));
          return Math.hypot(a.x + dx * t - q.x, a.z + dz * t - q.z) < c.width / 2 + 0.5;
        }),
      );
    const bad = e.layout.props.filter((p) => p.kind !== 'traffic_cone' && onPiece(p.pos)).map((p) => `${p.kind}@${p.pos.x},${p.pos.z}`);
    expect(bad).toEqual([]);
  });
});

import { describe, expect, it } from 'vitest';
import { SimulationEngine, PHYSICS_HZ } from '../src/simulation/engine/SimulationEngine';
import { FREE_DRIVE } from '../src/simulation/scenarios/types';
import { NO_CONTROLS } from '../src/simulation/controls/InputShaper';
import { closestPointOnOBB } from '../src/simulation/physics/collision';

/** Put one pedestrian standing in the eastbound kerb lane ahead of the car. */
function setup(distance: number, speed: number) {
  const e = new SimulationEngine({
    ...FREE_DRIVE,
    traffic: { ...FREE_DRIVE.traffic, density: 'none' },
    pedestrians: { density: 'low', crossingProbability: 0 },
    spawn: { position: { x: -110, z: -4.875 }, yaw: Math.PI / 2 },
  });
  const ped = e.pedestrians.peds[0];
  // Freeze everyone else far away; place ped 0 in the lane.
  ped.mode = 'wait';
  ped.crossing = { link: 0, from: 0, t: 0 };
  ped.pose.x = -110 + distance;
  ped.pose.z = -4.875;
  ped.prev = { ...ped.pose };
  // A signalised link never lets this "waiting" pedestrian move on its own during the test.
  const signalised = e.pedestrians.links.findIndex((l) => l.signal);
  ped.crossing.link = signalised;
  e.vehicle.vx = speed;
  return { e, ped };
}

describe('car–pedestrian contact', () => {
  it('a moving car never passes through a pedestrian; a hard hit knocks them down', () => {
    const { e, ped } = setup(12, 30 / 3.6);
    e.setControls(NO_CONTROLS);
    let minClearance = Infinity;
    let knocked = false;
    for (let i = 0; i < 3 * PHYSICS_HZ; i++) {
      e.fixedStep();
      const cp = closestPointOnOBB({ x: ped.pose.x, z: ped.pose.z }, e.bodyBox());
      const d = Math.hypot(cp.x - ped.pose.x, cp.z - ped.pose.z);
      minClearance = Math.min(minClearance, d);
      if (ped.mode === 'down') knocked = true;
    }
    expect(knocked).toBe(true);
    // Never deeper than a few centimetres inside the car body.
    expect(minClearance).toBeGreaterThan(0.2);
    // The pedestrian was thrown forward (ahead of the car), not left behind it.
    expect(ped.pose.x).toBeGreaterThan(e.frontPoint().x - 0.5);
    expect(e.events.count('pedestrian_knocked_down')).toBe(1);
    expect(e.events.events.some((x) => x.type === 'collision' && x.data.obstacle_type === 'pedestrian')).toBe(true);
    // The car lost speed in the impact.
    expect(e.vehicle.vx).toBeLessThan(30 / 3.6);
  });

  it('a slow push only makes the pedestrian stagger', () => {
    const { e, ped } = setup(2.6, 1.5);
    e.setControls(NO_CONTROLS);
    let staggered = false;
    for (let i = 0; i < 2 * PHYSICS_HZ; i++) {
      e.fixedStep();
      if (ped.mode === 'stagger') staggered = true;
    }
    expect(staggered).toBe(true);
    expect(e.events.count('pedestrian_knocked_down')).toBe(0);
  });

  it('pedestrians wait instead of walking into a car', () => {
    const e = new SimulationEngine({
      ...FREE_DRIVE,
      traffic: { ...FREE_DRIVE.traffic, density: 'none' },
      pedestrians: { density: 'high', crossingProbability: 0.9 },
      spawn: { position: { x: -50, z: 25 }, yaw: 0 },
    });
    let overlaps = 0;
    for (let i = 0; i < 60 * PHYSICS_HZ; i++) {
      e.fixedStep();
      if (i % 12) continue;
      const box = e.bodyBox();
      for (const p of e.pedestrians.peds) {
        const cp = closestPointOnOBB({ x: p.pose.x, z: p.pose.z }, box);
        if (Math.hypot(cp.x - p.pose.x, cp.z - p.pose.z) < 0.15) overlaps++;
      }
    }
    expect(overlaps).toBe(0);
  });
});

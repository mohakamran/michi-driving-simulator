import { describe, expect, it } from 'vitest';
import { SimulationEngine, PHYSICS_HZ } from '../src/simulation/engine/SimulationEngine';
import { FREE_DRIVE, type ScenarioConfig } from '../src/simulation/scenarios/types';
import { closestPointOnOBB } from '../src/simulation/physics/collision';

const scenario: ScenarioConfig = {
  ...FREE_DRIVE,
  traffic: { ...FREE_DRIVE.traffic, density: 'high' },
  pedestrians: { density: 'high', crossingProbability: 0.9 },
  spawn: { position: { x: -50, z: 25 }, yaw: 0 },
};

describe('pedestrians', () => {
  it('links every crosswalk to sidewalk paths on both sides', () => {
    const e = new SimulationEngine(scenario);
    expect(e.pedestrians.links.length).toBe(e.network.crosswalks.length);
    expect(e.pedestrians.peds.length).toBe(67); // 48 × the map's pedestrianScale
  });

  it('starts crossing signalised crosswalks only on a walk signal (except deliberate risk-takers), and crossings happen', () => {
    const e = new SimulationEngine(scenario);
    const ps = e.pedestrians;
    let started = 0;
    let illegal = 0;
    const prevMode = new Map<number, string>();
    for (let i = 0; i < 240 * PHYSICS_HZ; i++) {
      e.fixedStep();
      if (i % 4) continue;
      for (const p of ps.peds) {
        const was = prevMode.get(p.id);
        if (was === 'wait' && p.mode === 'cross') {
          started++;
          const link = ps.links[p.crossing!.link];
          // Risk-takers cross on red on purpose (logged as ped_red_light_cross, rushing); nobody else may.
          if (link.signal && !p.rushing && ps.signalFor(link, e.signals, e.simTime) === 'dont_walk') illegal++;
        }
        prevMode.set(p.id, p.mode);
      }
    }
    expect(started).toBeGreaterThan(5);
    expect(illegal).toBe(0);
  }, 90_000); // ~10 s alone; extra room for a busy machine running the whole suite in parallel

  it('AI vehicles do not hit pedestrians on crosswalks', () => {
    const e = new SimulationEngine(scenario);
    let hits = 0;
    for (let i = 0; i < 180 * PHYSICS_HZ; i++) {
      e.fixedStep();
      if (i % 6) continue;
      for (const p of e.pedestrians.peds) {
        if (p.mode !== 'cross') continue;
        for (const a of e.traffic.agents) {
          if (Math.abs(a.pose.x - p.pose.x) > 4 || Math.abs(a.pose.z - p.pose.z) > 4) continue;
          const cp = closestPointOnOBB({ x: p.pose.x, z: p.pose.z }, {
            kind: 'obb',
            center: { x: a.pose.x, z: a.pose.z },
            halfU: a.length / 2,
            halfV: a.width / 2,
            yaw: a.pose.yaw,
          });
          if (Math.hypot(cp.x - p.pose.x, cp.z - p.pose.z) < 0.25 && a.v > 1) hits++;
        }
      }
    }
    expect(hits).toBe(0);
  });
});

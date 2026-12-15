import { describe, expect, it } from 'vitest';
import { SimulationEngine, PHYSICS_HZ } from '../src/simulation/engine/SimulationEngine';
import { FREE_DRIVE, type ScenarioConfig } from '../src/simulation/scenarios/types';
import { NO_CONTROLS, type RawControls } from '../src/simulation/controls/InputShaper';
import { RoadNetwork } from '../src/simulation/maps/RoadNetwork';
import { JAPANESE_URBAN_MAP } from '../src/simulation/maps/japaneseUrban';
import { PenaltySystem } from '../src/simulation/rules/PenaltySystem';
import { DEFAULT_POLICE, NO_POLICE } from '../src/simulation/police/PoliceSystem';

const QUIET: ScenarioConfig = {
  ...FREE_DRIVE,
  traffic: { ...FREE_DRIVE.traffic, density: 'none' },
  pedestrians: { ...FREE_DRIVE.pedestrians, density: 'none' },
};
const run = (e: SimulationEngine, s: number, c: RawControls) => {
  e.setControls(c);
  for (let i = 0; i < s * PHYSICS_HZ; i++) e.fixedStep();
};
const W = { ...NO_CONTROLS, up: true };
const S = { ...NO_CONTROLS, down: true };
// Raise a behavioural event as if a monitor had detected it.
const raise = (e: SimulationEngine, type: string, data: Record<string, unknown>) =>
  (e as unknown as { emit: (t: string, d: Record<string, unknown>) => void }).emit(type, data);

describe('school zone', () => {
  it('lowers the limit to 20 km/h on roads inside the zone, not on Main Road', () => {
    const net = new RoadNetwork(JAPANESE_URBAN_MAP);
    expect(net.locate({ x: 1.375, z: -60 }).speedLimitKmh).toBe(20);
    expect(net.locate({ x: 1.375, z: -60 }).zone).toBe('school');
    expect(net.locate({ x: 30, z: -4.875 }).speedLimitKmh).toBe(50);
  });

  it('penalises any excess in a school zone (no tolerance)', () => {
    const ps = new PenaltySystem(FREE_DRIVE.rules);
    const ev = (zone: string | null, max: number) => ({
      seq: 1, sim_time_s: 1, sim_step: 1, type: 'speeding_end' as const, pos_x_m: 0, pos_z_m: 0, speed_mps: 0,
      data: { max_speed_kmh: max, speed_limit_kmh: zone ? 20 : 50, zone },
    });
    expect(ps.assess(ev('school', 23))?.rule.code).toBe('speeding_lt15');
    expect(ps.assess(ev(null, 53))).toBeNull();
  });

  it('AI traffic slows to the school-zone limit', () => {
    const e = new SimulationEngine({ ...FREE_DRIVE, traffic: { ...FREE_DRIVE.traffic, density: 'high' }, pedestrians: { ...FREE_DRIVE.pedestrians, density: 'none' }, spawn: { position: { x: -50, z: 25 }, yaw: 0 } });
    let maxInZone = 0;
    for (let i = 0; i < 90 * PHYSICS_HZ; i++) {
      e.fixedStep();
      if (i % 30) continue;
      for (const a of e.traffic.agents) {
        if (e.network.locate(a.pose).zone === 'school' && e.network.locate(a.pose).kind === 'road') maxInZone = Math.max(maxInZone, a.v * 3.6);
      }
    }
    expect(maxInZone).toBeLessThanOrEqual(20.5);
  });
});

describe('police', () => {
  const spawn = { spawn: { position: { x: -140, z: -4.875 }, yaw: Math.PI / 2 } };
  const minor = (e: SimulationEngine, n: number) => {
    for (let i = 0; i < n; i++) raise(e, 'turn_without_signal', { turn: 'left', intersection_id: 'C' });
  };

  // Most chase tests use an incident limit of 10 so that a chase is easy to start; the default has none.
  const CHASE10 = { police: { ...DEFAULT_POLICE, incidentThreshold: 10 } };

  it('by default, many violations only bring fines, not a chase', () => {
    const e = new SimulationEngine({ ...QUIET, ...spawn });
    run(e, 5, W);
    minor(e, 15);
    expect(e.events.count('police_dispatched')).toBe(0);
  });

  it('does not come for minor violations — they are only fined', () => {
    const e = new SimulationEngine({ ...QUIET, ...spawn, ...CHASE10 });
    run(e, 5, W);
    raise(e, 'red_light_violation', { speed_kmh: 40, approach_id: 'test', intersection_id: 'C', time_to_green_s: 5 });
    minor(e, 3);
    expect(e.penalties.penalties.length).toBeGreaterThanOrEqual(4);
    expect(e.events.count('police_dispatched')).toBe(0);
    expect(e.police.unit).toBeNull();
  });

  it('chases after 10 incidents', () => {
    const e = new SimulationEngine({ ...QUIET, ...spawn, ...CHASE10 });
    run(e, 5, W);
    minor(e, 9);
    expect(e.events.count('police_dispatched')).toBe(0);
    minor(e, 1);
    expect(e.events.count('police_dispatched')).toBe(1);
    expect(e.police.state).toBe('chase');
    expect(e.police.unit).not.toBeNull();
  });

  it('chases once total fines reach ¥300,000, not before', () => {
    const e = new SimulationEngine({ ...QUIET, ...spawn });
    run(e, 5, W);
    let n = 0;
    while (e.penalties.fines < 300_000 && n++ < 60) {
      expect(e.events.count('police_dispatched')).toBe(0);
      raise(e, 'red_light_violation', { speed_kmh: 40, approach_id: 't', intersection_id: 'C', time_to_green_s: 5 });
    }
    expect(e.penalties.fines).toBeGreaterThanOrEqual(300_000);
    expect(e.events.count('police_dispatched')).toBe(1);
    expect(e.events.events.find((x) => x.type === 'police_dispatched')!.data.reason).toMatch(/300,000/);
  });

  it('chases at once after striking a pedestrian at 40 km/h or more (likely fatal), not after a light contact', () => {
    const e = new SimulationEngine({ ...QUIET, ...spawn });
    run(e, 5, W);
    // The engine routes real collisions through registerImpact; emulate it here.
    e.police.onCollision('pedestrian', 15);
    expect(e.police.state).toBe('idle');
    e.police.onCollision('pedestrian', 45);
    expect(e.police.state).toBe('chase');
  });

  it('arrests you when you stop with the patrol car behind (game over)', () => {
    const e = new SimulationEngine({ ...QUIET, ...spawn, ...CHASE10 });
    run(e, 6, W);
    minor(e, 10);
    run(e, 2, S);
    run(e, 30, NO_CONTROLS);
    expect(e.events.count('police_arrest')).toBe(1);
    expect(e.police.state).toBe('arrested');
    expect(e.police.arrest!.incidents).toBeGreaterThanOrEqual(10);
    expect(e.events.events.filter((x) => x.type === 'collision' && x.data.obstacle_type === 'police_vehicle')).toHaveLength(0);
  });

  it('catches up with a car that keeps driving', () => {
    const e = new SimulationEngine({ ...QUIET, ...spawn, ...CHASE10 });
    run(e, 4, W);
    minor(e, 10);
    for (let t = 0; t < 60 && e.police.state === 'chase'; t += 0.5) {
      run(e, 0.5, e.vehicle.vx < 14 ? W : NO_CONTROLS);
      if (e.vehicle.pos.x > 120) run(e, 0.5, S);
    }
    expect(e.police.state).toBe('arrested');
  });

  it('never comes when disabled (driving school)', () => {
    const e = new SimulationEngine({ ...QUIET, ...spawn, police: NO_POLICE });
    run(e, 5, W);
    minor(e, 15);
    e.police.onCollision('pedestrian');
    expect(e.police.state).toBe('idle');
  });
});

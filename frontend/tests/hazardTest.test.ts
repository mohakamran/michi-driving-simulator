import { describe, expect, it } from 'vitest';
import { PHYSICS_HZ, SimulationEngine } from '../src/simulation/engine/SimulationEngine';
import { FREE_DRIVE } from '../src/simulation/scenarios/types';
import { samplePolyline } from '../src/simulation/traffic/polyline';
import type { HazardKind } from '../src/simulation/skilltest/hazardTest';

/**
 * One hazard on a long straight country road. The driver holds the lane at `kmh`, and `reaction`
 * seconds after the hazard begins brakes fully to a stop (Infinity: never reacts).
 */
function meet(kind: HazardKind, reaction: number, kmh = 40) {
  const e = new SimulationEngine({
    ...FREE_DRIVE, mapId: 'jp-country-01', hazardTest: true, spawnSeed: 3,
    traffic: { ...FREE_DRIVE.traffic, density: kind === 'lead' ? 'low' : 'none' },
    pedestrians: { ...FREE_DRIVE.pedestrians, density: 'medium' },
    police: { ...FREE_DRIVE.police!, enabled: false },
  });
  const h = e.hazardTest as unknown as { order: HazardKind[]; nextAt: number };
  h.order.fill(kind);
  h.nextAt = 1;
  const lane = e.traffic.graph.lanes.find((l) => l.roadId === 'r_n3' && l.side === 'with')!;
  const p = samplePolyline(lane, 12);
  Object.assign(e.vehicle.pos, { x: p.x, z: p.z });
  Object.assign(e.vehicle, { yaw: p.yaw, vx: kmh / 3.6 });
  e.traffic.agents.forEach((a, i) => {
    if (i === 0) Object.assign(a, { el: lane.id, s: 36, v: kmh / 3.6, vmax: kmh / 3.6, style: 'sedan', length: 4.5, planned: lane.next[0], park: undefined });
    else a.stunned = 1e6; // out of the experiment
  });
  let onset = -1;
  let braked = false;
  for (let i = 0; i < 25 * PHYSICS_HZ && !e.hazardTest!.records.length; i++) {
    const on = e.events.events.find((x) => x.type === 'hazard_onset');
    if (on) onset = on.sim_time_s;
    if (onset >= 0 && e.simTime - onset >= reaction) braked = true;
    const v = e.vehicle.vx;
    // Steady lane keeping toward the centre of the lane (the road runs straight east).
    const err = e.vehicle.pos.z - p.z;
    const head = e.vehicle.yaw - p.yaw;
    e.setAnalog({
      throttle: braked ? 0 : v < kmh / 3.6 ? 0.5 : 0.1,
      brake: braked && v > 0.2 ? 1 : 0,
      steer: Math.max(-0.2, Math.min(0.2, 0.05 * err - 0.8 * head)),
      handbrake: braked && v <= 0.2,
    });
    e.fixedStep();
  }
  return { rec: e.hazardTest!.records[0], e };
}

describe('reaction test (危険反応テスト)', () => {
  it.each([0.6, 0.9, 1.2])('measures a %s s reaction to a child running out', (t) => {
    const { rec, e } = meet('child', t);
    expect(rec.kind).toBe('child');
    expect(rec.response).toBe('brake');
    expect(Math.abs(rec.reactionS! - t)).toBeLessThan(0.05);
    expect(rec.outcome).toBe('stopped');
    const logged = e.events.events.find((x) => x.type === 'hazard_response')!;
    expect(logged.data.reaction_s).toBeCloseTo(rec.reactionS!, 2);
  });

  it('hits the child without any reaction, or when far too late', () => {
    const { rec } = meet('child', Infinity);
    expect(rec.response).toBe('none');
    expect(rec.reactionS).toBeNull();
    expect(rec.outcome).toBe('collision');
    expect(meet('child', 2.2).rec.outcome).toBe('collision');
  });

  it('the vehicle ahead brakes hard: an alert driver stops, a sleeping one hits it', () => {
    const quick = meet('lead', 0.8).rec;
    expect(quick.kind).toBe('lead');
    expect(Math.abs(quick.reactionS! - 0.8)).toBeLessThan(0.05);
    expect(quick.outcome).toBe('stopped');
    expect(meet('lead', Infinity).rec.outcome).toBe('collision');
  });

  it('ends with a summary event', () => {
    const { e } = meet('child', 0.8);
    e.hazardTest!.end();
    const ev = e.events.events.find((x) => x.type === 'hazard_test_complete')!;
    expect(ev.data.hazards).toBe(1);
    expect(ev.data.median_reaction_s).toBeCloseTo(0.8, 1);
  });
});

import { describe, expect, it } from 'vitest';
import { SimulationEngine, PHYSICS_HZ } from '../src/simulation/engine/SimulationEngine';
import { FREE_DRIVE, type ScenarioConfig } from '../src/simulation/scenarios/types';
import type { LiveKind, SituationSystem } from '../src/simulation/situations/SituationSystem';
import { NO_POLICE } from '../src/simulation/police/PoliceSystem';
import { obbVsObb } from '../src/simulation/physics/collision';
import { samplePolyline } from '../src/simulation/traffic/polyline';

const MAPS = ['jp-school-01', 'jp-urban-01', 'jp-country-01', 'jp-city-01'];
const make = (over: Partial<ScenarioConfig> = {}): SimulationEngine =>
  new SimulationEngine({
    ...FREE_DRIVE, police: NO_POLICE, situations: 'many',
    traffic: { ...FREE_DRIVE.traffic, density: 'none' }, pedestrians: { ...FREE_DRIVE.pedestrians, density: 'low' }, ...over,
  });
/** Drive straight on along a lane at a steady speed, `lat` metres towards the kerb. */
const hold = (e: SimulationEngine, lane: number, s: number, v: number, lat: (s: number) => number) => {
  const p = samplePolyline(e.laneGraph.el(lane), s);
  const l = lat(s);
  Object.assign(e.vehicle.pos, { x: p.x + Math.cos(p.yaw) * l, z: p.z - Math.sin(p.yaw) * l });
  Object.assign(e.vehicle, { yaw: p.yaw, vx: v, vy: 0, yawRate: 0 });
};
/** Start this kind next, at once. */
const force = (sys: SituationSystem, kind: LiveKind) => Object.assign(sys, { bag: [kind, kind], nextAt: 0 });
const longLane = (e: SimulationEngine) =>
  e.laneGraph.lanes.filter((l) => l.lane === 1 && !e.situations!.sites.some((s) => s.lane.roadId === l.roadId)).sort((a, b) => b.length - a.length)[0];

describe('road situations', () => {
  it.each(MAPS)('%s: different in every drive, the same again for the same seed', (mapId) => {
    const key = (seed: number) => make({ mapId, spawnSeed: seed }).situations!.sites.map((s) => `${s.kind}@${s.lane.id}:${s.s0.toFixed(1)}`).join();
    expect(key(1)).toBe(key(1));
    expect(new Set([1, 2, 3, 4, 5, 6].map(key)).size).toBe(6);
    const e = make({ mapId, spawnSeed: 9 });
    expect(new Set(e.situations!.sites.map((s) => s.kind)).size).toBeGreaterThanOrEqual(3);
    for (const s of e.situations!.sites) {
      expect(e.network.locate(samplePolyline(s.lane, s.s0)).kind).toBe('road');
      // A car always fits past it without leaving its own side by more than half its width.
      expect(s.inner).toBeGreaterThan(-0.1);
      expect(e.map.places.every((p) => Math.hypot(p.position.x - s.pos.x, p.position.z - s.pos.z) > 10)).toBe(true);
    }
    expect(make({ mapId, situations: 'some' }).situations!.sites.length).toBeLessThan(e.situations!.sites.length);
    expect(make({ mapId, situations: 'none' }).situations).toBeNull();
  });

  it('judges how the driver passes roadworks: slowly and clear, too fast, or into it', () => {
    const run = (v: number, clear: boolean) => {
      const e = make({ mapId: 'jp-urban-01', spawnSeed: 4 });
      const site = e.situations!.sites.find((s) => s.kind === 'roadworks')!;
      e.situations!.sites.splice(0, Infinity, site);
      Object.assign(e.situations!, { nextAt: Infinity });
      for (let s = site.s0 - 60; s < site.s1 + 15; s += v / PHYSICS_HZ) {
        hold(e, site.lane.id, s, v, () => (clear ? site.inner - 1.3 : 0.8));
        e.fixedStep();
        if (e.situations!.records.length) break;
      }
      return e;
    };
    const ok = run(8, true);
    expect(ok.situations!.records.map((r) => [r.kind, r.outcome])).toEqual([['roadworks', 'good']]);
    expect(ok.collisionCount).toBe(0);
    expect(ok.events.events.filter((x) => x.type === 'situation_start')).toHaveLength(1);
    expect(ok.penalties.penalties.some((p) => p.rule.code === 'lane_division')).toBe(false);
    expect(run(15, true).situations!.records[0].outcome).toBe('fast');
    expect(run(8, false).situations!.records[0].outcome).toBe('hit');
  });

  it('a slippery patch has less grip than the road around it', () => {
    const e = make({ mapId: 'jp-urban-01', environment: { timeOfDay: 'day', weather: 'snow' } });
    const site = e.situations!.sites.find((s) => s.kind === 'slippery')!;
    expect(site.variant).toBe('ice');
    expect(e.situations!.grip(samplePolyline(site.lane, (site.s0 + site.s1) / 2))).toBeLessThan(0.5);
    expect(e.situations!.grip(samplePolyline(site.lane, site.s0 - 5))).toBe(1);
  });

  it.each(['child', 'animal'] as const)('%s: stopping in time is handled well, driving on is not', (kind) => {
    const run = (brakes: boolean) => {
      const e = make({ mapId: 'jp-urban-01', spawnSeed: 3 });
      const lane = longLane(e);
      e.situations!.sites.length = 0;
      force(e.situations!, kind);
      let s = 12;
      let v = 10;
      for (let i = 0; i < 25 * PHYSICS_HZ && !e.situations!.records.length; i++) {
        const started = e.events.events.find((x) => x.type === 'situation_start');
        if (brakes && started && e.simTime - started.sim_time_s > 0.8) v = Math.max(0, v - 6 / PHYSICS_HZ);
        s += v / PHYSICS_HZ;
        if (s > lane.length - 6) break;
        hold(e, lane.id, s, v, () => 0);
        e.fixedStep();
      }
      return e.situations!.records[0];
    };
    expect(run(true)).toMatchObject({ kind, outcome: 'good' });
    expect(run(false)).toMatchObject({ kind, outcome: 'hit' });
  });

  it('an ambulance passes a driver who pulls over; blocking it is an offence', () => {
    const run = (lat: number, v1: number) => {
      const e = make({ mapId: 'jp-urban-01', spawnSeed: 3 });
      const lane = e.laneGraph.lanes.find((l) => l.roadId === 'main_e' && l.lane === 1) ?? longLane(e);
      e.situations!.sites.length = 0;
      force(e.situations!, 'ambulance');
      let s = 14;
      let v = 8;
      for (let i = 0; i < 60 * PHYSICS_HZ && !e.situations!.records.length; i++) {
        const on = !!e.situations!.ambulance;
        if (on) v += Math.max(-3 / PHYSICS_HZ, Math.min(3 / PHYSICS_HZ, v1 - v));
        s = Math.min(lane.length - 4, s + v / PHYSICS_HZ);
        hold(e, lane.id, s, v, () => (on ? lat : 0));
        e.fixedStep();
      }
      return e;
    };
    const good = run(0.5, 0);
    expect(good.situations!.records[0]).toMatchObject({ kind: 'ambulance', outcome: 'good' });
    expect(good.penalties.penalties).toHaveLength(0);
    expect(good.collisionCount).toBe(0);
    const bad = run(-3.6, 1.5);
    expect(bad.situations!.records[0]).toMatchObject({ kind: 'ambulance', outcome: 'blocked' });
    expect(bad.penalties.penalties.map((p) => p.rule.code)).toContain('emergency_obstruction');
  });

  it.each(MAPS)('%s: other traffic goes round everything and keeps moving', (mapId) => {
    const e = make({ mapId, spawnSeed: 11, traffic: { ...FREE_DRIVE.traffic, density: 'high' }, pedestrians: { ...FREE_DRIVE.pedestrians, density: 'none' } });
    const solid = e.situations!.sites.filter((s) => s.kind !== 'slippery');
    Object.assign(e.situations!, { nextAt: Infinity });
    const own = new Set(solid.map((s) => s.agent));
    let touches = 0;
    let passed = 0;
    let moving = 0;
    let n = 0;
    for (let i = 0; i < 100 * PHYSICS_HZ; i++) {
      e.fixedStep();
      if (i % 12) continue;
      for (const a of e.traffic.agents) {
        if (own.has(a) || a.park) continue;
        n++;
        if (a.v > 0.5) moving++;
        for (const s of solid) {
          if (Math.hypot(s.pos.x - a.pose.x, s.pos.z - a.pose.z) > 14) continue;
          if (a.el === s.lane.id && a.s > s.s0 && a.s < s.s1) passed++;
          const at = e.situations!.at(s.lane, (s.s0 + s.s1) / 2, (s.kerb + s.inner) / 2 + 0.05);
          if (a.elev === 0 && obbVsObb({ kind: 'obb', center: { x: a.pose.x, z: a.pose.z }, halfU: a.length / 2, halfV: a.width / 2, yaw: a.pose.yaw }, { kind: 'obb', center: at, halfU: (s.s1 - s.s0) / 2, halfV: (s.kerb - s.inner) / 2 - 0.1, yaw: s.yaw })) touches++;
        }
      }
    }
    expect(passed).toBeGreaterThan(0);
    expect(touches).toBeLessThanOrEqual(passed * 0.02);
    expect(moving / n).toBeGreaterThan(0.35);
  });
});

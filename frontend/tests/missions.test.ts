import { describe, expect, it } from 'vitest';
import { SimulationEngine, PHYSICS_HZ } from '../src/simulation/engine/SimulationEngine';
import { FREE_DRIVE, type ScenarioConfig } from '../src/simulation/scenarios/types';
import { MISSIONS, MissionTracker, REWARD, computeReward, formatClock, missionsForMap, parseClock } from '../src/simulation/missions/missions';
import { DRIVING_SCHOOL_MAP } from '../src/simulation/maps/drivingSchool';
import { NO_CONTROLS } from '../src/simulation/controls/InputShaper';
import { JAPANESE_URBAN_MAP } from '../src/simulation/maps/japaneseUrban';
import { RoadNetwork } from '../src/simulation/maps/RoadNetwork';

const MAPS_BY_ID = { [JAPANESE_URBAN_MAP.id]: JAPANESE_URBAN_MAP, [DRIVING_SCHOOL_MAP.id]: DRIVING_SCHOOL_MAP };

const missionScenario = (id: string, over: Partial<ScenarioConfig> = {}): ScenarioConfig => {
  const m = MISSIONS.find((x) => x.id === id)!;
  return {
    ...FREE_DRIVE,
    mapId: m.mapId,
    spawn: m.spawn,
    environment: m.environment,
    traffic: { ...FREE_DRIVE.traffic, density: 'none' },
    pedestrians: { ...FREE_DRIVE.pedestrians, density: 'none' },
    mission: m,
    ...over,
  };
};

describe('missions', () => {
  it('parses and formats clocks', () => {
    expect(parseClock('08:41:00')).toBe(8 * 3600 + 41 * 60);
    expect(formatClock(parseClock('23:59:30') + 45, true)).toBe('00:00:15');
  });

  it('every mission spawns on a road lane heading the right way and has a reachable, timed route', () => {
    for (const m of MISSIONS) {
      const net = new RoadNetwork(MAPS_BY_ID[m.mapId]);
      const loc = net.locate(m.spawn.position);
      expect(loc.kind, m.id).toBe('road');
      const e = new SimulationEngine(missionScenario(m.id));
      expect(e.destination?.id).toBe(m.destinationId);
      expect(e.route, m.id).toBeTruthy();
      // Allow ~ 6 m/s average (incl. signals) — the limit must be achievable legally.
      expect(m.timeLimitS, m.id).toBeGreaterThan(e.route!.remainingM / 6);
      expect(e.events.events.some((x) => x.type === 'mission_start')).toBe(true);
    }
  });

  it('fails when the deadline passes', () => {
    const e = new SimulationEngine(missionScenario('first-day'));
    for (let i = 0; i < (e.mission!.def.timeLimitS + 1) * PHYSICS_HZ; i++) e.fixedStep();
    expect(e.mission!.status).toBe('failed');
    expect(e.events.count('mission_failed')).toBe(1);
  });

  it('succeeds when the destination is reached in time', () => {
    const t = new MissionTracker(MISSIONS[0]);
    t.step(10, 0);
    expect(t.onEvent('destination_reached', { destination_id: MISSIONS[0].destinationId })).toBe('success');
    expect(t.result(0).stars).toBe(3);
  });

  it('fails on a red light when the mission forbids it', () => {
    const t = new MissionTracker(MISSIONS.find((m) => m.id === 'rush-hour')!);
    expect(t.onEvent('red_light_violation', {})).toBe('failed');
    expect(t.reason).toMatch(/red light/i);
  });

  it('fails when penalty points exceed the mission maximum', () => {
    const t = new MissionTracker(MISSIONS[0]);
    expect(t.step(1, 4)).toBe('failed');
  });

  it('arrives at the destination by driving there (coin parking, straight ahead)', () => {
    const e = new SimulationEngine({
      ...FREE_DRIVE,
      traffic: { ...FREE_DRIVE.traffic, density: 'none' },
      pedestrians: { ...FREE_DRIVE.pedestrians, density: 'none' },
      mission: { ...MISSIONS.find((m) => m.id === 'night-delivery')!, spawn: { position: { x: -10, z: 4.875 }, yaw: -Math.PI / 2 } },
      spawn: { position: { x: -10, z: 4.875 }, yaw: -Math.PI / 2 },
    });
    e.setControls({ ...NO_CONTROLS, up: true });
    for (let i = 0; i < 8 * PHYSICS_HZ && e.mission!.status === 'active'; i++) e.fixedStep();
    expect(e.mission!.status).toBe('success');
    expect(e.events.count('mission_complete')).toBe(1);
  });
});

describe('random start', () => {
  const random = (seed: number, mission?: (typeof MISSIONS)[number]): ScenarioConfig => ({
    ...FREE_DRIVE,
    mapId: mission?.mapId ?? FREE_DRIVE.mapId,
    traffic: { ...FREE_DRIVE.traffic, density: 'none' },
    pedestrians: { ...FREE_DRIVE.pedestrians, density: 'none' },
    spawnMode: 'random',
    spawnSeed: seed,
    mission,
  });

  it('starts on a road lane, differently per seed, reproducibly per seed', () => {
    const net = new RoadNetwork(JAPANESE_URBAN_MAP);
    const starts = new Set<string>();
    for (let seed = 1; seed <= 12; seed++) {
      const e = new SimulationEngine(random(seed));
      const loc = net.locate(e.spawn.position);
      expect(loc.kind, `seed ${seed}`).toBe('road');
      expect(loc.lane).toBe(1);
      starts.add(`${e.spawn.position.x.toFixed(1)},${e.spawn.position.z.toFixed(1)}`);
      // Heading matches the lane's direction (driving on the left, not the wrong side).
      e.setControls({ ...NO_CONTROLS, up: true });
      for (let i = 0; i < 2 * PHYSICS_HZ; i++) e.fixedStep();
      expect(e.events.count('wrong_side_start')).toBe(0);
      const again = new SimulationEngine(random(seed));
      expect(again.spawn).toEqual(new SimulationEngine(random(seed)).spawn);
    }
    expect(starts.size).toBeGreaterThan(8);
  });

  it('gives missions a deadline that fits the route from the random start', () => {
    for (const m of MISSIONS) {
      const e = new SimulationEngine(random(7, m));
      expect(e.route).toBeTruthy();
      const limit = e.mission!.def.timeLimitS;
      expect(limit).toBeGreaterThan(e.route!.remainingM / 6.5);
      expect(Math.hypot(e.spawn.position.x - e.destination!.position.x, e.spawn.position.z - e.destination!.position.z)).toBeGreaterThan(150);
    }
  });
});

describe('mission rewards', () => {
  const m = MISSIONS[0];
  it('both maps have timed missions', () => {
    expect(missionsForMap(JAPANESE_URBAN_MAP.id).length).toBeGreaterThanOrEqual(5);
    expect(missionsForMap(DRIVING_SCHOOL_MAP.id).length).toBeGreaterThanOrEqual(3);
    for (const x of MISSIONS) expect(MAPS_BY_ID[x.mapId], x.id).toBeTruthy();
    for (const x of MISSIONS) expect(MAPS_BY_ID[x.mapId].places.some((p) => p.id === x.destinationId), x.id).toBe(true);
  });

  it('a clean, quick run earns the most; each violation and collision costs points; failure earns nothing', () => {
    const clean = computeReward(m, true, m.timeLimitS / 2, 0, 0);
    expect(clean.cleanBonus).toBe(REWARD.cleanBonus);
    expect(clean.total).toBe(100 + 50 + REWARD.cleanBonus);
    const one = computeReward(m, true, m.timeLimitS / 2, 1, 0);
    expect(one.cleanBonus).toBe(0);
    expect(one.total).toBe(100 + 50 - REWARD.perViolation);
    const two = computeReward(m, true, m.timeLimitS / 2, 2, 1);
    expect(two.total).toBeLessThan(one.total);
    expect(computeReward(m, true, m.timeLimitS / 4, 0, 0).total).toBeLessThan(clean.total);
    expect(computeReward(m, true, 0, 20, 5).total).toBe(0);
    expect(computeReward(m, false, m.timeLimitS, 0, 0).total).toBe(0);
  });

  it('the tracker counts violations and collisions (one per crash) during the mission', () => {
    const t = new MissionTracker(m);
    t.step(1, 0);
    t.onEvent('penalty', {});
    t.onEvent('collision', { obstacle_type: 'static', impact_speed_mps: 3 });
    t.onEvent('collision', { obstacle_type: 'static', impact_speed_mps: 2 });
    t.onEvent('collision', { obstacle_type: 'static', impact_speed_mps: 0.3 });
    expect(t.violations).toBe(1);
    expect(t.collisions).toBe(1);
    t.step(2, 1);
    t.onEvent('destination_reached', { destination_id: m.destinationId });
    const r = t.result(1);
    expect(r.status).toBe('success');
    expect(r.reward.violations).toBe(1);
    expect(r.reward.collisions).toBe(1);
    expect(r.reward.cleanBonus).toBe(0);
    expect(r.stars).toBeLessThan(3);
  });
});

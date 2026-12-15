import { describe, expect, it } from 'vitest';
import { SimulationEngine } from '../src/simulation/engine/SimulationEngine';
import { FREE_DRIVE, type ScenarioConfig } from '../src/simulation/scenarios/types';
import { NO_POLICE } from '../src/simulation/police/PoliceSystem';
import { ParkingJudge } from '../src/simulation/skilltest/testGoal';
import { scoreDrive } from '../src/simulation/skilltest/skillTest';
import { analyseTest, areaOf } from '../src/simulation/skilltest/testAnalysis';
import { LessonSystem } from '../src/simulation/lessons/LessonSystem';

const make = (mapId: string, minutes: number, seed: number, vehicleId = 'compact-rhd'): SimulationEngine =>
  new SimulationEngine({
    ...FREE_DRIVE,
    mapId,
    vehicleId,
    police: NO_POLICE,
    spawnMode: 'random',
    spawnSeed: seed,
    skillTest: { durationS: minutes * 60 },
  } as ScenarioConfig);

describe('Test my driving: random goals', () => {
  for (const mapId of ['jp-school-01', 'jp-urban-01']) {
    it(`${mapId}: a different goal each time, longer for 5 minutes, sometimes parking`, () => {
      const goals: string[] = [];
      const len = { 2: [] as number[], 5: [] as number[] };
      let parks = 0;
      for (const min of [2, 5] as const)
        for (let s = 1; s <= 12; s++) {
          const e = make(mapId, min, s * 7919);
          const g = e.testGoal!;
          expect(g).toBeTruthy();
          expect(g.legs.length).toBeGreaterThan(0);
          goals.push(`${g.en}@${Math.round(g.routeM)}`);
          len[min].push(g.routeM);
          if (g.kind === 'park') {
            parks++;
            expect(g.bay).toBeTruthy();
          }
          // The route is fully drivable within the time at a modest pace.
          expect(g.routeM / 4).toBeLessThan(min * 60);
          expect(e.events.events.some((x) => x.type === 'test_goal_set')).toBe(true);
        }
      expect(new Set(goals).size).toBeGreaterThan(15);
      const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
      expect(avg(len[5])).toBeGreaterThan(avg(len[2]) * 1.6);
      expect(parks).toBeGreaterThan(2);
      expect(parks).toBeLessThan(20);
    });
  }

  it('only cars get parking goals', () => {
    for (let s = 1; s <= 20; s++) expect(make('jp-urban-01', 2, s * 31, 'bicycle').testGoal?.kind ?? 'point').toBe('point');
  });

  it('reaching the place ends the test with the goal reached', () => {
    let e: SimulationEngine | null = null;
    for (let s = 1; s < 60 && !e; s++) {
      const c = make('jp-urban-01', 2, s);
      if (c.testGoal?.kind === 'point' && c.testGoal.legs.length === 1) e = c;
    }
    const goal = e!.testGoal!.legs[0].place.position;
    e!.vehicle.pos.x = goal.x;
    e!.vehicle.pos.z = goal.z;
    e!.fixedStep();
    expect(e!.skillTest!.status).toBe('done');
    const r = e!.skillTestResult()!;
    expect(r.endReason).toBe('goal');
    expect(r.goal!.reached).toBe(true);
    expect(r.mistakes.find((m) => m.key === 'goal_missed')).toBeUndefined();
  });
});

describe('Parking judge', () => {
  const bay = { id: 'b', kind: 'garage' as const, name: 'b', nameJa: 'b', center: { x: 0, z: 0 }, yaw: 0, length: 5.8, width: 3 };
  const corners = (x: number, z: number, yaw: number) => LessonSystem.corners({ x, z }, yaw, 4, 1.7, 0);

  it('needs the car still, inside the lines and straight', () => {
    const j = new ParkingJudge(bay, true);
    let t = 0;
    const step = (x: number, yaw: number, speed: number, reverse: boolean) => j.update((t += 0.1), 0.1, { pos: { x, z: 0 }, yaw, speed, reverse, corners: corners(x, 0, yaw) });
    step(8, 0, 2, false); // drive past, forwards
    step(4, 0, 1, true); // reverse
    step(1, 0, 1, false); // shunt forwards
    step(0.2, Math.PI, 1, true); // and back again
    for (let i = 0; i < 10; i++) expect(step(0.2, Math.PI + 0.02, 0, true)).toBe(false);
    let done = false;
    for (let i = 0; i < 10 && !done; i++) done = step(0.2, Math.PI + 0.02, 0, true);
    expect(done).toBe(true);
    expect(j.stats.parked).toBe(true);
    expect(j.stats.shunts).toBe(3);
    expect(j.stats.reversedIn).toBe(true);
    expect(j.stats.offsetM!).toBeCloseTo(0.2, 1);
  });

  it('does not count a car across the lines', () => {
    const j = new ParkingJudge(bay);
    for (let i = 0; i < 40; i++) j.update(i * 0.1, 0.1, { pos: { x: 1.2, z: 0 }, yaw: 0, speed: 0, reverse: false, corners: corners(1.2, 0, 0) });
    expect(j.stats.parked).toBe(false);
  });
});

describe('Goal scoring and analysis', () => {
  const base = { durationS: 120, drivenS: 120, distanceM: 300, endReason: 'time' as const };
  it('missing the goal costs points by the share of route left', () => {
    const far = scoreDrive([], { ...base, goal: { kind: 'point', en: 'x', ja: 'x', routeM: 400, remainingM: 400, reached: false, reachedAtS: null } });
    const near = scoreDrive([], { ...base, goal: { kind: 'point', en: 'x', ja: 'x', routeM: 400, remainingM: 40, reached: false, reachedAtS: null } });
    expect(far.score).toBe(70);
    expect(near.score).toBe(92);
  });

  it('parking quality costs points and gives parking tips', () => {
    const r = scoreDrive([], {
      ...base,
      endReason: 'goal',
      goal: {
        kind: 'park', en: 'x', ja: 'x', routeM: 300, remainingM: 0, reached: true, reachedAtS: 100,
        parking: { reachedBay: true, parked: true, timeS: 120, offsetM: 0.6, angleDeg: 8, shunts: 5, reversedIn: false, requireReverse: true },
      },
    });
    expect(r.mistakes.map((m) => m.key).sort()).toEqual(['park_angle', 'park_direction', 'park_offset', 'park_shunts', 'park_slow']);
    expect(r.score).toBe(100 - 9 - 4 - 3 - 4 - 3);
    const a = analyseTest(r, [], 'car');
    expect(a.areas.find((x) => x.id === 'parking')!.score).toBeLessThan(60);
    expect(a.tips.length).toBe(5);
    expect(areaOf('p:speeding_15_19')).toBe('speed');
  });

  it('a clean drive lists strengths and a next challenge', () => {
    const r = scoreDrive([], { ...base, endReason: 'goal', goal: { kind: 'point', en: 'x', ja: 'x', routeM: 300, remainingM: 0, reached: true, reachedAtS: 80 } });
    const a = analyseTest(r, [], 'car');
    expect(r.score).toBe(100);
    expect(a.strengths.length).toBeGreaterThan(2);
    expect(a.tips[0].en).toMatch(/clean drive/);
    expect(a.areas.every((x) => x.score === 100)).toBe(true);
  });
});

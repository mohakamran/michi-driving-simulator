import { describe, expect, it } from 'vitest';
import { SimulationEngine } from '../src/simulation/engine/SimulationEngine';
import { MAPS } from '../src/simulation/maps/registry';
import { randomMission } from '../src/simulation/missions/randomMission';
import { FREE_DRIVE } from '../src/simulation/scenarios/types';
import { SITUATION_TEXT, outcomeText } from '../src/simulation/situations/texts';
import { promptForEvent } from '../src/features/simulation/drivePrompts';
import type { SituationKind } from '../src/simulation/situations/SituationSystem';

describe('surprise mission', () => {
  it('is new for every seed and the same again for the same seed', () => {
    for (const id of Object.keys(MAPS)) {
      const seen = new Set<string>();
      for (let s = 1; s <= 40; s++) {
        const { spawn: _, ...m } = randomMission(id, s);
        expect(randomMission(id, s)).toMatchObject(m);
        seen.add(JSON.stringify(m));
      }
      expect(seen.size, id).toBe(40);
    }
  });

  it('can always be reached before a deadline that fits the route', () => {
    for (const id of Object.keys(MAPS))
      for (const seed of [3, 77, 1234]) {
        const mission = randomMission(id, seed);
        const e = new SimulationEngine({
          ...FREE_DRIVE, mapId: id, seed, mission, spawnMode: 'random', spawnSeed: seed, situations: mission.situations, environment: mission.environment,
          traffic: { ...FREE_DRIVE.traffic, density: 'none' }, pedestrians: { ...FREE_DRIVE.pedestrians, density: 'none' },
        });
        expect(e.destination?.id).toBe(mission.destinationId);
        expect(e.route, `${id} ${seed}`).toBeTruthy();
        expect(e.mission!.def.timeLimitS, `${id} ${seed}`).toBeGreaterThan(e.route!.remainingM / 6.5);
      }
  });
});

describe('situation texts', () => {
  it('every situation says what to do and how it went, in both languages', () => {
    for (const k of Object.keys(SITUATION_TEXT) as SituationKind[]) {
      for (const [type, data] of [['situation_start', {}], ['situation_result', { outcome: 'good' }], ['situation_result', { outcome: 'hit' }]] as const) {
        const p = promptForEvent({ type, data: { situation: k, ...data } } as never)!;
        expect(p.en.length, k).toBeGreaterThan(8);
        expect(p.ja.length, k).toBeGreaterThan(4);
      }
      expect(outcomeText(k, 'good')).not.toEqual(outcomeText(k, 'fast'));
    }
  });
});

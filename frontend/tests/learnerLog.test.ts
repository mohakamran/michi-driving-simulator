import { beforeEach, describe, expect, it } from 'vitest';
import { faultRates, lessonRows, loadAttempts, logDrive, recurringFaults, type Attempt } from '../src/features/results/learnerLog';
import { SimulationEngine } from '../src/simulation/engine/SimulationEngine';
import { FREE_DRIVE } from '../src/simulation/scenarios/types';

const store = new Map<string, string>();
beforeEach(() => {
  store.clear();
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) } });
});
const attempt = (x: Partial<Attempt>): Attempt => ({ at: '2026-12-01T00:00:00Z', kind: 'lesson', id: 'a', en: 'A', ja: 'あ', ok: true, score: 90, minutes: 10, km: 1, vehicle: 'x', faults: [], ...x });
const stop = (n: number) => ({ key: 'stop_sign_violation', en: 'Stop', ja: '止', n });

describe('learner record', () => {
  it('records a drive once, and not one given up straight away', () => {
    const e = new SimulationEngine(FREE_DRIVE);
    logDrive(e, 'car');
    expect(loadAttempts()).toEqual([]);
    e.simTime = 60;
    logDrive(e, 'car');
    logDrive(e, 'car');
    expect(loadAttempts()).toHaveLength(1);
    expect(loadAttempts()[0]).toMatchObject({ kind: 'drive', ok: null, minutes: 1 });
  });
  it('finds habits and whether they are fading', () => {
    const list = [attempt({ faults: [stop(3)] }), attempt({ faults: [stop(2)] }), attempt({}), attempt({ faults: [stop(1)] })];
    expect(recurringFaults(list)[0]).toMatchObject({ n: 6, early: 5, late: 1, trend: 'better' });
    expect(faultRates(list).rules).toBeCloseTo(1.5);
  });
  it('counts tries until a lesson was passed', () => {
    const rows = lessonRows([attempt({ ok: false, score: 40 }), attempt({ ok: null, score: null }), attempt({ score: 85 }), attempt({ score: 95 })], ['a', 'b']);
    expect(rows[0]).toMatchObject({ tries: 3, passedOnTry: 2, best: 95 });
    expect(rows[1]).toMatchObject({ tries: 0, passedOnTry: null, best: null });
  });
});

import { describe, expect, it } from 'vitest';
import { PenaltySystem } from '../src/simulation/rules/PenaltySystem';
import { CycleSidewalkMonitor, type MonitorFrame } from '../src/simulation/telemetry/monitors';

const cfg = { penaltiesEnabled: true, feedback: 'notice', speedingPenaltyToleranceKmh: 5 } as const;
const ev = (type: string, data: Record<string, unknown> = {}) => ({ seq: 1, sim_time_s: 1, type, data }) as never;

describe('rules by vehicle type', () => {
  it('a car on the pavement is a violation; a bicycle is not', () => {
    const e = ev('off_road_start', { location_kind: 'sidewalk' });
    expect(new PenaltySystem(cfg, 'car').assess(e)?.rule.code).toBe('sidewalk_driving');
    expect(new PenaltySystem(cfg, 'bicycle').assess(e)).toBeNull();
  });

  it('bicycle blue ticket: fines but no points; red light ¥6,000', () => {
    const p = new PenaltySystem(cfg, 'bicycle').assess(ev('red_light_violation', {}));
    expect(p?.rule.fineJpy).toBe(6000);
    expect(p?.rule.points).toBe(0);
  });

  it('bicycles get no indicator or following-distance penalties', () => {
    const ps = new PenaltySystem(cfg, 'bicycle');
    expect(ps.assess(ev('turn_without_signal', { turn: 'left' }))).toBeNull();
    expect(ps.assess(ev('tailgating_start', { gap_m: 3, speed_kmh: 20 }))).toBeNull();
  });

  it('motorcycle and 原付 pay their own (lower) fines with the same points', () => {
    const car = new PenaltySystem(cfg, 'car').assess(ev('red_light_violation', {}))!;
    const moto = new PenaltySystem(cfg, 'motorcycle').assess(ev('red_light_violation', {}))!;
    const moped = new PenaltySystem(cfg, 'scooter').assess(ev('red_light_violation', {}))!;
    expect([car.rule.fineJpy, moto.rule.fineJpy, moped.rule.fineJpy]).toEqual([9000, 7000, 6000]);
    expect(moto.rule.points).toBe(car.rule.points);
  });

  it('riding fast on the pavement for 3 s is 歩道徐行等義務違反 (¥3,000)', () => {
    const m = new CycleSidewalkMonitor();
    const out: { type: string; data: Record<string, unknown> }[] = [];
    for (let t = 0; t < 4; t += 0.05) {
      m.update({ dt: 0.05, simTime: t, speed: 18 / 3.6, location: { kind: 'sidewalk' } } as unknown as MonitorFrame, (type, data) => out.push({ type, data }));
    }
    const fast = out.find((e) => e.type === 'cycle_sidewalk_fast')!;
    expect(fast).toBeTruthy();
    const p = new PenaltySystem(cfg, 'bicycle').assess({ seq: 2, sim_time_s: 4, type: 'cycle_sidewalk_fast', data: fast.data } as never);
    expect(p?.rule.fineJpy).toBe(3000);
    expect(p?.rule.points).toBe(0);
    expect(new PenaltySystem(cfg, 'car').assess({ seq: 2, sim_time_s: 4, type: 'cycle_sidewalk_fast', data: fast.data } as never)).toBeNull();
  });
});

describe('electric-assist bicycle', () => {
  it('assists up to 2× below 10 km/h and not at all from 24 km/h (Japanese limit)', async () => {
    const { SimulationEngine } = await import('../src/simulation/engine/SimulationEngine');
    expect(SimulationEngine.assistRatio(5)).toBe(2);
    expect(SimulationEngine.assistRatio(17)).toBeCloseTo(1, 5);
    expect(SimulationEngine.assistRatio(24)).toBe(0);
    expect(SimulationEngine.assistRatio(30)).toBe(0);
  });
});

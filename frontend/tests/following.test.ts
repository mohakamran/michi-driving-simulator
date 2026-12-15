import { describe, expect, it } from 'vitest';
import { FollowingMonitor, guideGap, type MonitorFrame } from '../src/simulation/telemetry/monitors';
import { PenaltySystem } from '../src/simulation/rules/PenaltySystem';

/** Drive a monitor for `secs` at a steady speed and gap; returns the events it emitted. */
function run(m: FollowingMonitor, kmh: number, gap: number, secs: number, t0 = 0) {
  const out: { type: string; data: Record<string, unknown> }[] = [];
  const v = kmh / 3.6;
  for (let t = 0; t < secs; t += 0.05) {
    const f = { dt: 0.05, simTime: t0 + t, speed: v, vx: v, lead: { gap, headway: gap / v } } as unknown as MonitorFrame;
    m.update(f, (type, data) => out.push({ type, data }));
  }
  return out;
}

describe('following distance (車間距離)', () => {
  it('uses the Japanese guideline: speed − 15 m up to 60 km/h, speed in m above, doubled when wet', () => {
    expect(guideGap(40)).toBe(25);
    expect(guideGap(60)).toBe(45);
    expect(guideGap(80)).toBe(80);
    expect(guideGap(40, 2)).toBe(50);
  });

  it('a safe gap triggers nothing', () => {
    expect(run(new FollowingMonitor(), 40, 30, 10)).toEqual([]);
  });

  it('a gap under the guideline warns, but is not yet a violation', () => {
    const ev = run(new FollowingMonitor(), 40, 18, 10).map((e) => e.type);
    expect(ev).toEqual(['following_close']);
  });

  it('tailgating (under half the guideline for 3 s) is the violation: 1 point, ¥6,000', () => {
    const ev = run(new FollowingMonitor(), 40, 9, 5);
    const tg = ev.find((e) => e.type === 'tailgating_start');
    expect(tg).toBeTruthy();
    const ps = new PenaltySystem({ penaltiesEnabled: true, feedback: 'notice', speedingPenaltyToleranceKmh: 5 });
    const p = ps.assess({ seq: 1, sim_time_s: 4, type: 'tailgating_start', data: tg!.data } as never);
    expect(p?.rule.code).toBe('following_distance');
    expect(p?.rule.points).toBe(1);
    expect(p?.rule.fineJpy).toBe(6000);
  });

  it('the same gap in the rain is already too close', () => {
    const ev = run(new FollowingMonitor(() => 2), 40, 20, 5).map((e) => e.type);
    expect(ev).toContain('tailgating_start');
  });
});

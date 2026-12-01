import { describe, expect, it } from 'vitest';
import { SignalController } from '../src/simulation/traffic-lights/SignalController';

const timing = { greenA: 24, greenB: 16, yellow: 3, allRed: 2, offset: 0 };

describe('SignalController', () => {
  const c = new SignalController('C', timing);

  it('has the expected cycle length', () => {
    expect(c.cycleLength).toBe(24 + 3 + 2 + 16 + 3 + 2);
  });

  it('follows green → yellow → all-red → other green', () => {
    expect(c.aspect('A', 0)).toBe('green');
    expect(c.aspect('B', 0)).toBe('red');
    expect(c.aspect('A', 24.01)).toBe('yellow');
    expect(c.aspect('A', 27.5)).toBe('red');
    expect(c.aspect('B', 27.5)).toBe('red'); // all-red clearance
    expect(c.aspect('B', 29.5)).toBe('green');
    expect(c.aspect('B', 45.5)).toBe('yellow');
    expect(c.aspect('A', 50)).toBe('green'); // wrapped into next cycle
  });

  it('never shows green to both groups at once', () => {
    for (let t = 0; t < 200; t += 0.05) {
      const a = c.aspect('A', t);
      const b = c.aspect('B', t);
      expect(a !== 'red' && b !== 'red').toBe(false);
    }
  });

  it('reports time to change', () => {
    expect(c.timeToChange('A', 0)).toBeCloseTo(24);
    expect(c.timeToChange('A', 25)).toBeCloseTo(2);
    // Group B is red from 0 until B_green at 29 s.
    expect(c.timeToChange('B', 10)).toBeCloseTo(19);
  });

  it('applies an offset', () => {
    const o = new SignalController('X', { ...timing, offset: 24.5 });
    expect(o.aspect('A', 0)).toBe('yellow');
  });

  it('rejects invalid timing', () => {
    expect(() => new SignalController('bad', { ...timing, greenA: 0 })).toThrow();
  });
});

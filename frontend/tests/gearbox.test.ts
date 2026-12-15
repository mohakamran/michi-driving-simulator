import { describe, expect, it } from 'vitest';
import { SimulationEngine, PHYSICS_HZ } from '../src/simulation/engine/SimulationEngine';
import { FREE_DRIVE, type ScenarioConfig } from '../src/simulation/scenarios/types';
import { manualDriveFactor, torqueFactor, wheelRpm } from '../src/simulation/physics/transmission';

const IDLE = { up: false, down: false, left: false, right: false, handbrake: false };
const cfg = (transmission: 'AT' | 'MT'): ScenarioConfig => ({
  ...FREE_DRIVE,
  transmission,
  traffic: { ...FREE_DRIVE.traffic, density: 'none' },
  pedestrians: { ...FREE_DRIVE.pedestrians, density: 'none' },
  spawn: { position: { x: -140, z: -4.875 }, yaw: Math.PI / 2 },
});
const run = (e: SimulationEngine, s: number, c = IDLE) => {
  e.setControls(c);
  for (let i = 0; i < s * PHYSICS_HZ; i++) e.fixedStep();
};
const kmh = (e: SimulationEngine) => e.vehicle.vx * 3.6;

describe('transmission model', () => {
  it('lower gears pull harder; the limiter cuts drive at the red line', () => {
    expect(manualDriveFactor(1, 20, 1)).toBeGreaterThan(manualDriveFactor(3, 20, 1));
    expect(manualDriveFactor(0, 20, 1)).toBe(0);
    expect(wheelRpm(1, 60)).toBeGreaterThan(6800);
    expect(manualDriveFactor(1, 60, 1)).toBe(0);
    expect(torqueFactor(4000)).toBe(1);
  });
});

describe('manual gearbox (MT)', () => {
  it('starts in 1st, pulls away, and shifts up through the gears', () => {
    const e = new SimulationEngine(cfg('MT'));
    expect(e.gearShown).toBe('1');
    run(e, 4, { ...IDLE, up: true });
    const in1st = kmh(e);
    expect(in1st).toBeGreaterThan(20);
    expect(in1st).toBeLessThan(55); // limited by the rev limiter in 1st
    e.shift(1);
    expect(e.gearShown).toBe('2');
    run(e, 4, { ...IDLE, up: true });
    expect(kmh(e)).toBeGreaterThan(in1st + 5);
    expect(e.events.count('gear_change')).toBe(1);
    expect(e.telemetry.samples.at(-1)!.gear_selected).toBe('2');
    expect(e.telemetry.samples.at(-1)!.engine_rpm).toBeGreaterThan(2000);
  });

  it('refuses a downshift that would over-rev, and reverse while moving', () => {
    const e = new SimulationEngine(cfg('MT'));
    run(e, 3, { ...IDLE, up: true });
    e.shift(1);
    e.shift(1);
    run(e, 4, { ...IDLE, up: true }); // in 3rd, fast
    e.shift(-1);
    e.shift(-1);
    expect(e.gearShown).toBe('2');
    expect(e.events.count('gear_refused')).toBe(1);
    expect(e.events.events.find((x) => x.type === 'gear_refused')!.data.reason).toBe('over_rev');
  });

  it('neutral does not drive; reverse goes backwards', () => {
    const e = new SimulationEngine(cfg('MT'));
    e.shift(-1);
    expect(e.gearShown).toBe('N');
    run(e, 3, { ...IDLE, up: true });
    expect(Math.abs(kmh(e))).toBeLessThan(0.5);
    e.shift(-1);
    expect(e.gearShown).toBe('R');
    // Keyboard: in reverse, ↓ / S backs up.
    run(e, 1.5, { ...IDLE, down: true });
    expect(kmh(e)).toBeLessThan(-3);
  });
});

describe('reverse with the arrow keys / WASD, every car', () => {
  for (const tr of ['AT', 'MT'] as const) {
    it(`${tr}: hold ↓ at a stop to reverse, ↑ to drive forward again`, () => {
      const e = new SimulationEngine(cfg(tr));
      run(e, 2.5, { ...IDLE, down: true });
      expect(e.gearShown).toBe('R');
      expect(kmh(e)).toBeLessThan(-3);
      run(e, 3, { ...IDLE, up: true }); // brakes the reverse, then engages forward
      expect(e.gearShown).toBe(tr === 'MT' ? '1' : 'D');
      expect(kmh(e)).toBeGreaterThan(3);
    });
  }
});

describe('automatic selector (AT)', () => {
  it('moves D → N → R and back', () => {
    const e = new SimulationEngine(cfg('AT'));
    expect(e.gearShown).toBe('D');
    e.shift(-1);
    expect(e.gearShown).toBe('N');
    run(e, 2, { ...IDLE, up: true });
    expect(Math.abs(kmh(e))).toBeLessThan(0.5);
    e.shift(-1);
    expect(e.gearShown).toBe('R');
    e.shift(1);
    e.shift(1);
    expect(e.gearShown).toBe('D');
    run(e, 3, { ...IDLE, up: true });
    expect(kmh(e)).toBeGreaterThan(15);
    expect(e.gearSelected).toMatch(/^D[1-6]$/);
  });
});

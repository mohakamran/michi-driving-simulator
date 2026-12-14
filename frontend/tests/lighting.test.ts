import { describe, expect, it } from 'vitest';
import { ambientIlluminance, roadIlluminance, type Luminaire } from '../src/simulation/environment/lighting';
import { SimulationEngine } from '../src/simulation/engine/SimulationEngine';
import { FREE_DRIVE } from '../src/simulation/scenarios/types';

const lamp: Luminaire = { x: 0, z: 0, h: 8.1, cd: 2000, kind: 'road_lamp' };
const night = { timeOfDay: 'night' as const, weather: 'clear' as const };

describe('road illuminance model', () => {
  it('follows the inverse-square cosine law under a road lamp', () => {
    const under = roadIlluminance([lamp], { x: 0, z: 0 }, night) - ambientIlluminance(night);
    expect(under).toBeCloseTo(2000 / 8.1 ** 2, 3); // ≈ 30 lx directly below
    const at15 = roadIlluminance([lamp], { x: 15, z: 0 }, night) - ambientIlluminance(night);
    expect(at15).toBeCloseTo((2000 * 8.1) / (15 ** 2 + 8.1 ** 2) ** 1.5, 3);
    expect(at15).toBeLessThan(under / 5);
  });

  it('scales with the street-lighting level and is off by day', () => {
    const p = { x: 0, z: 0 };
    expect(roadIlluminance([lamp], p, { ...night, streetLights: 0 })).toBeCloseTo(ambientIlluminance(night));
    const bright = roadIlluminance([lamp], p, { ...night, streetLights: 1 }) - ambientIlluminance(night);
    expect(bright).toBeCloseTo(2 * (2000 / 8.1 ** 2), 3);
    expect(roadIlluminance([lamp], p, { timeOfDay: 'day', weather: 'clear' })).toBeGreaterThan(5000);
  });

  it('darker nights have less moonlight', () => {
    expect(ambientIlluminance({ ...night, darkness: 1 })).toBeLessThan(ambientIlluminance({ ...night, darkness: 0 }) / 50);
  });

  it('town night drive logs a plausible road illuminance', () => {
    const e = new SimulationEngine({
      ...FREE_DRIVE,
      environment: night,
      spawnMode: 'random',
      spawnSeed: 3,
    });
    expect(e.luminaires.length).toBeGreaterThan(20);
    e.fixedStep();
    const lx = e.telemetry.samples.at(-1)!.road_illuminance_lx;
    expect(lx).toBeGreaterThan(0);
    expect(lx).toBeLessThan(120);
  });
});

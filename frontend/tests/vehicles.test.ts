import { describe, expect, it } from 'vitest';
import { VEHICLE_MODELS } from '../src/simulation/vehicles/catalog';
import { createVehicleState, speedOf, stepVehicle, type DriverInput } from '../src/simulation/physics/vehicleDynamics';

const DT = 1 / 120;
const full: DriverInput = { throttle: 1, brake: 0, steer: 0, handbrake: false };
const brake: DriverInput = { throttle: 0, brake: 1, steer: 0, handbrake: false };

describe.each(VEHICLE_MODELS.map((m) => [m.name, m] as const))('%s', (_name, model) => {
  const p = model.params;

  it.skipIf(p.kind && p.kind !== 'car' && p.kind !== 'motorcycle')('reaches 50 km/h in a plausible time and drives straight', () => {
    const s = createVehicleState({ x: 0, z: 0 }, 0);
    let t = 0;
    while (speedOf(s) < 50 / 3.6 && t < 20) {
      stepVehicle(s, full, p, DT);
      t += DT;
    }
    expect(t).toBeGreaterThan(p.kind === 'motorcycle' ? 1.8 : 2.5);
    expect(t).toBeLessThan(p.kind === 'motorcycle' ? 5 : 12);
    expect(Math.abs(s.pos.x)).toBeLessThan(1e-6);
    expect(Math.abs(s.yaw)).toBeLessThan(1e-9);
  });

  it('stops from 50 km/h within a plausible distance', () => {
    const s = createVehicleState({ x: 0, z: 0 }, 0);
    s.vx = 50 / 3.6;
    let steps = 0;
    while (s.vx > 0 && steps++ < 3000) stepVehicle(s, brake, p, DT);
    expect(s.pos.z).toBeGreaterThan(8);
    expect(s.pos.z).toBeLessThan(18);
  });

  it('turns left with left steering and stays stable', () => {
    const s = createVehicleState({ x: 0, z: 0 }, 0);
    s.vx = 12;
    for (let i = 0; i < 240; i++) stepVehicle(s, { throttle: 0.4, brake: 0, steer: 1, handbrake: false }, p, DT);
    expect(s.yaw).toBeGreaterThan(0.4);
    expect(Math.abs(s.vy)).toBeLessThan(4);
  });
});

describe('two-wheelers', () => {
  const top = (id: string, secs: number) => {
    const p = VEHICLE_MODELS.find((m) => m.id === id)!.params;
    const s = createVehicleState({ x: 0, z: 0 }, 0);
    for (let t = 0; t < secs; t += DT) stepVehicle(s, full, p, DT);
    return speedOf(s) * 3.6;
  };
  it('a city bicycle cruises at a cycling pace', () => {
    const v = top('bicycle', 40);
    expect(v).toBeGreaterThan(18);
    expect(v).toBeLessThan(32);
  });
  it('a 50 cc scooter tops out around 50–60 km/h (its legal limit is 30)', () => {
    const v = top('scooter', 40);
    expect(v).toBeGreaterThan(40);
    expect(v).toBeLessThan(70);
  });
});

import { describe, expect, it } from 'vitest';
import { COMPACT_RHD } from '../src/simulation/vehicles/params';
import {
  createVehicleState,
  resolveStaticContact,
  speedOf,
  stepVehicle,
  type DriverInput,
} from '../src/simulation/physics/vehicleDynamics';

const DT = 1 / 120;
const p = COMPACT_RHD;
const run = (s: ReturnType<typeof createVehicleState>, input: DriverInput, seconds: number) => {
  for (let i = 0; i < Math.round(seconds / DT); i++) stepVehicle(s, input, p, DT);
};
const full: DriverInput = { throttle: 1, brake: 0, steer: 0, handbrake: false };
const coast: DriverInput = { throttle: 0, brake: 0, steer: 0, handbrake: false };
const brake: DriverInput = { throttle: 0, brake: 1, steer: 0, handbrake: false };

describe('vehicle dynamics', () => {
  it('stays at rest with no input', () => {
    const s = createVehicleState({ x: 0, z: 0 }, 0);
    run(s, coast, 5);
    expect(speedOf(s)).toBe(0);
    expect(s.pos.x).toBe(0);
    expect(s.pos.z).toBe(0);
  });

  it('accelerates forward along its heading with plausible performance', () => {
    const s = createVehicleState({ x: 0, z: 0 }, Math.PI / 2); // facing +X
    run(s, full, 10);
    const kmh = speedOf(s) * 3.6;
    // A small 1.2–1.5 L car reaches roughly 80–110 km/h in 10 s.
    expect(kmh).toBeGreaterThan(70);
    expect(kmh).toBeLessThan(125);
    expect(s.pos.x).toBeGreaterThan(50);
    expect(Math.abs(s.pos.z)).toBeLessThan(1e-6);
    expect(s.gear).toBe('D');
  });

  it('brakes from 50 km/h to a stop in a plausible distance and does not reverse', () => {
    const s = createVehicleState({ x: 0, z: 0 }, 0);
    s.vx = 50 / 3.6;
    const z0 = s.pos.z;
    let steps = 0;
    while (s.vx > 0 && steps < 2000) {
      stepVehicle(s, brake, p, DT);
      steps++;
    }
    const dist = s.pos.z - z0;
    // μ≈0.9 → ideal ~11 m; allow for brake force limit.
    expect(dist).toBeGreaterThan(9);
    expect(dist).toBeLessThan(16);
    expect(s.vx).toBe(0);
    // Holding brake while stopped briefly must not move the car backwards immediately.
    stepVehicle(s, brake, p, DT);
    expect(s.vx).toBeGreaterThanOrEqual(0);
  });

  it('coasts down due to rolling resistance, drag and engine braking', () => {
    const s = createVehicleState({ x: 0, z: 0 }, 0);
    s.vx = 15;
    run(s, coast, 5);
    expect(s.vx).toBeLessThan(15);
    expect(s.vx).toBeGreaterThan(10);
  });

  it('engages reverse after holding brake at standstill and caps reverse speed', () => {
    const s = createVehicleState({ x: 0, z: 0 }, 0);
    run(s, brake, 6);
    expect(s.gear).toBe('R');
    expect(s.vx).toBeLessThan(0);
    expect(Math.abs(s.vx)).toBeLessThanOrEqual(p.maxReverseSpeed + 0.1);
    expect(s.pos.z).toBeLessThan(0);
    // Throttle in reverse brakes, then selects drive once stopped.
    run(s, full, 3);
    expect(s.gear).toBe('D');
  });

  it('steers left for positive steer input (yaw increases)', () => {
    const s = createVehicleState({ x: 0, z: 0 }, 0);
    s.vx = 10;
    run(s, { throttle: 0.3, brake: 0, steer: 1, handbrake: false }, 1.5);
    expect(s.yaw).toBeGreaterThan(0.3);
    // Facing +Z and turning left moves the car toward +X.
    expect(s.pos.x).toBeGreaterThan(0.5);
  });

  it('reduces steering authority at speed (speed-sensitive steering)', () => {
    const slow = createVehicleState({ x: 0, z: 0 }, 0);
    slow.vx = 3;
    const fast = createVehicleState({ x: 0, z: 0 }, 0);
    fast.vx = 25;
    const steer: DriverInput = { throttle: 0, brake: 0, steer: 1, handbrake: false };
    run(slow, steer, 1);
    run(fast, steer, 1);
    expect(Math.abs(fast.steerAngle)).toBeLessThan(Math.abs(slow.steerAngle));
  });

  it('keeps lateral acceleration within tyre friction in a sustained turn', () => {
    const s = createVehicleState({ x: 0, z: 0 }, 0);
    s.vx = 20;
    let maxAy = 0;
    for (let i = 0; i < 360; i++) {
      stepVehicle(s, { throttle: 0.5, brake: 0, steer: 1, handbrake: false }, p, DT);
      maxAy = Math.max(maxAy, Math.abs(s.ayLat));
    }
    expect(maxAy).toBeLessThan(p.tyreFriction * 9.81 * 1.15);
    expect(Number.isFinite(s.pos.x)).toBe(true);
  });

  it('spins the wheels in proportion to distance', () => {
    const s = createVehicleState({ x: 0, z: 0 }, 0);
    run(s, full, 3);
    const expected = s.odometer / p.wheelRadius;
    expect(s.wheelSpinRear).toBeCloseTo(expected, 0);
  });

  it('is deterministic for identical inputs', () => {
    const a = createVehicleState({ x: 1, z: 2 }, 0.3);
    const b = createVehicleState({ x: 1, z: 2 }, 0.3);
    const seq: DriverInput[] = [full, { ...full, steer: 0.7 }, brake, { ...coast, steer: -1 }];
    for (let i = 0; i < 1200; i++) {
      const inp = seq[Math.floor(i / 300)];
      stepVehicle(a, inp, p, DT);
      stepVehicle(b, inp, p, DT);
    }
    expect(a).toEqual(b);
  });
});

describe('static contact response', () => {
  it('removes the approaching normal velocity and pushes the car out', () => {
    const s = createVehicleState({ x: 0, z: 0 }, 0);
    s.vx = 10; // moving +Z into a wall whose normal points −Z
    const res = resolveStaticContact(s, { normal: { x: 0, z: -1 }, depth: 0.2, point: { x: 0, z: 2 } }, p, 0.1);
    expect(res.impactSpeed).toBeCloseTo(10, 5);
    expect(s.vx).toBeLessThanOrEqual(0);
    expect(s.vx).toBeGreaterThan(-1.5);
    expect(s.pos.z).toBeLessThan(0);
  });

  it('ignores separating contacts', () => {
    const s = createVehicleState({ x: 0, z: 0 }, 0);
    s.vx = -3;
    const res = resolveStaticContact(s, { normal: { x: 0, z: -1 }, depth: 0.05, point: { x: 0, z: 2 } }, p);
    expect(res.impactSpeed).toBe(0);
    expect(s.vx).toBe(-3);
  });

  it('induces yaw for an off-centre impact', () => {
    const s = createVehicleState({ x: 0, z: 0 }, 0);
    s.vx = 8;
    resolveStaticContact(s, { normal: { x: 0, z: -1 }, depth: 0.05, point: { x: 0.8, z: 2 } }, p);
    expect(Math.abs(s.yawRate)).toBeGreaterThan(0.1);
  });
});

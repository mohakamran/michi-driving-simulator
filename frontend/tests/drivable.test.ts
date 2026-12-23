import { describe, expect, it } from 'vitest';
import { LESSONS } from '../src/simulation/lessons/lessons';
import { MISSIONS } from '../src/simulation/missions/missions';
import { DRIVING_SCHOOL_MAP } from '../src/simulation/maps/drivingSchool';
import { SimulationEngine, PHYSICS_HZ } from '../src/simulation/engine/SimulationEngine';
import { FREE_DRIVE, weatherFriction, type EnvironmentConfig } from '../src/simulation/scenarios/types';
import { HEAD_LOOK } from '../src/simulation/controls/headLook';

const IDLE = {
  up: false,
  down: false,
  left: false,
  right: false,
  handbrake: false,
};
const run = (e: SimulationEngine, s: number) => {
  for (let i = 0; i < s * PHYSICS_HZ; i++) e.fixedStep();
};
const speed = (e: SimulationEngine) => Math.hypot(e.vehicle.vx, e.vehicle.vy);

/** Do the 乗車前の確認 routine the way a student would, with the keys. */
function startUp(e: SimulationEngine) {
  for (const k of ['left', 'right', 'back'] as const) {
    HEAD_LOOK[k] = true;
    run(e, 0.3);
    HEAD_LOOK[k] = false;
  }
  e.startupAction('seatbelt');
  e.setControls({ ...IDLE, down: true });
  run(e, 0.8);
  e.startupAction('ignition');
  e.startupAction('shift');
  e.setControls({ ...IDLE, down: true, handbrake: true });
  run(e, 0.1);
  e.setControls({ ...IDLE, down: true });
  run(e, 0.1);
  e.setIndicator('right');
  HEAD_LOOK.right = true;
  run(e, 0.3);
  HEAD_LOOK.right = false;
}

describe('every lesson and mission can be driven', () => {
  for (const l of LESSONS) {
    it(`lesson ${l.id}`, () => {
      const e = new SimulationEngine({
        ...FREE_DRIVE,
        mapId: l.mapId ?? DRIVING_SCHOOL_MAP.id,
        lessonId: l.id,
        environment: l.environment ?? FREE_DRIVE.environment,
        traffic: { ...FREE_DRIVE.traffic, density: 'none' },
        pedestrians: { ...FREE_DRIVE.pedestrians, density: 'none' },
      });
      if (e.startup) {
        e.setControls({ ...IDLE, up: true });
        run(e, 1);
        expect(speed(e), 'held before the routine').toBeLessThan(0.1);
        startUp(e);
        expect(e.startup.holdsCar, `${l.id} routine finished`).toBe(false);
      }
      e.setControls({ ...IDLE, up: true });
      run(e, 3);
      expect(speed(e), `${l.id} moves`).toBeGreaterThan(2);
      expect(e.lesson!.status).toBe('active');
    });
  }
  for (const m of MISSIONS) {
    it(`mission ${m.id}`, () => {
      const e = new SimulationEngine({
        ...FREE_DRIVE,
        mapId: m.mapId,
        mission: m,
        spawnMode: 'random',
        spawnSeed: 7,
        environment: m.environment,
        traffic: { ...FREE_DRIVE.traffic, density: 'none' },
        pedestrians: { ...FREE_DRIVE.pedestrians, density: 'none' },
      });
      e.setControls({ ...IDLE, up: true });
      run(e, 3);
      expect(speed(e), `${m.id} moves`).toBeGreaterThan(2);
      expect(e.mission!.status).toBe('active');
    });
  }
});

describe('weather and road grip', () => {
  /** Accelerate to ~50 km/h on the school's straight, then brake hard; return the stopping distance. */
  const stopping = (env: EnvironmentConfig) => {
    const e = new SimulationEngine({
      ...FREE_DRIVE,
      mapId: DRIVING_SCHOOL_MAP.id,
      environment: env,
      traffic: { ...FREE_DRIVE.traffic, density: 'none' },
      pedestrians: { ...FREE_DRIVE.pedestrians, density: 'none' },
    });
    e.setControls({ ...IDLE, up: true });
    for (let i = 0; i < 30 * PHYSICS_HZ && speed(e) < 13.9; i++) e.fixedStep();
    const start = e.vehicle.odometer;
    e.setControls({ ...IDLE, down: true });
    for (let i = 0; i < 15 * PHYSICS_HZ && speed(e) > 0.2; i++) e.fixedStep();
    return e.vehicle.odometer - start;
  };

  it('heavier rain and snow mean less grip', () => {
    expect(weatherFriction({ timeOfDay: 'day', weather: 'clear' })).toBe(1);
    const light = weatherFriction({
      timeOfDay: 'day',
      weather: 'rain',
      intensity: 0,
    });
    const heavy = weatherFriction({
      timeOfDay: 'day',
      weather: 'rain',
      intensity: 1,
    });
    const snow = weatherFriction({
      timeOfDay: 'day',
      weather: 'snow',
      intensity: 0,
    });
    expect(heavy).toBeLessThan(light);
    expect(snow).toBeLessThan(heavy);
    // The default rain grip matches the old fixed wet value.
    expect(weatherFriction({ timeOfDay: 'day', weather: 'rain' })).toBeCloseTo(0.72, 5);
  });

  it('stopping distance grows from dry to rain to snow', () => {
    const dry = stopping({ timeOfDay: 'day', weather: 'clear' });
    const wet = stopping({ timeOfDay: 'day', weather: 'rain', intensity: 1 });
    const snow = stopping({ timeOfDay: 'day', weather: 'snow', intensity: 1 });
    expect(wet).toBeGreaterThan(dry);
    expect(snow).toBeGreaterThan(wet * 1.3);
  });
});

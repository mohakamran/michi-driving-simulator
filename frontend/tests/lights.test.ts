import { describe, expect, it } from 'vitest';
import { SimulationEngine, PHYSICS_HZ } from '../src/simulation/engine/SimulationEngine';
import { FREE_DRIVE, type ScenarioConfig } from '../src/simulation/scenarios/types';
import { HEAD_LOOK } from '../src/simulation/controls/headLook';

const IDLE = {
  up: false,
  down: false,
  left: false,
  right: false,
  handbrake: false,
};
const QUIET: ScenarioConfig = {
  ...FREE_DRIVE,
  traffic: { ...FREE_DRIVE.traffic, density: 'none' },
  pedestrians: { ...FREE_DRIVE.pedestrians, density: 'none' },
  spawn: { position: { x: -140, z: -4.875 }, yaw: Math.PI / 2 },
};
const run = (e: SimulationEngine, s: number, c = IDLE) => {
  e.setControls(c);
  for (let i = 0; i < s * PHYSICS_HZ; i++) e.fixedStep();
};

describe('headlights', () => {
  it('start off; L / K switch low and high beam', () => {
    const e = new SimulationEngine({
      ...QUIET,
      environment: { timeOfDay: 'night', weather: 'clear' },
    });
    expect(e.lights).toBe('off');
    e.toggleHeadlights();
    expect(e.lights).toBe('low');
    e.toggleHighBeam();
    expect(e.lights).toBe('high');
    e.toggleHighBeam();
    expect(e.lights).toBe('low');
    e.toggleHeadlights();
    expect(e.lights).toBe('off');
    expect(e.events.count('headlights_change')).toBe(4);
  });

  it('driving at night without lights is 無灯火 (1 point, ¥6,000)', () => {
    const e = new SimulationEngine({
      ...QUIET,
      environment: { timeOfDay: 'night', weather: 'clear' },
    });
    run(e, 7, { ...IDLE, up: true });
    expect(e.events.count('headlights_off_in_dark')).toBe(1);
    expect(e.penalties.points).toBeGreaterThanOrEqual(1);
    expect(e.telemetry.samples.at(-1)!.headlights).toBe('off');
  });

  it('no warning with lights on, or by day', () => {
    const night = new SimulationEngine({
      ...QUIET,
      environment: { timeOfDay: 'night', weather: 'clear' },
    });
    night.toggleHeadlights();
    run(night, 7, { ...IDLE, up: true });
    expect(night.events.count('headlights_off_in_dark')).toBe(0);
    const day = new SimulationEngine({
      ...QUIET,
      environment: { timeOfDay: 'day', weather: 'clear' },
    });
    run(day, 7, { ...IDLE, up: true });
    expect(day.events.count('headlights_off_in_dark')).toBe(0);
  });
});

describe('indicator reminder', () => {
  it('prompts while turning at a junction without signalling', () => {
    // Eastbound on Main Road into C at ~20 km/h, then a left turn without an indicator.
    const e = new SimulationEngine({
      ...QUIET,
      spawn: { position: { x: -30, z: -4.875 }, yaw: Math.PI / 2 },
    });
    for (let i = 0; i < 12 * PHYSICS_HZ && e.events.count('signal_reminder') === 0; i++) {
      const speed = Math.hypot(e.vehicle.vx, e.vehicle.vy);
      const inBox = e.location.kind === 'intersection';
      e.setControls({
        ...IDLE,
        up: speed < 5.5,
        down: speed > 6.5,
        left: inBox || e.vehicle.pos.x > -9,
      });
      e.fixedStep();
    }
    expect(e.events.count('signal_reminder')).toBe(1);
  });

  it('no reminder when the indicator is on', () => {
    const e = new SimulationEngine({
      ...QUIET,
      spawn: { position: { x: -30, z: -4.875 }, yaw: Math.PI / 2 },
    });
    e.setIndicator('left');
    for (let i = 0; i < 8 * PHYSICS_HZ; i++) {
      const speed = Math.hypot(e.vehicle.vx, e.vehicle.vy);
      e.setControls({
        ...IDLE,
        up: speed < 5.5,
        down: speed > 6.5,
        left: e.location.kind === 'intersection' || e.vehicle.pos.x > -9,
      });
      e.fixedStep();
    }
    expect(e.events.count('signal_reminder')).toBe(0);
  });
});

describe('safety check (巻き込み確認)', () => {
  const leftTurn = (look: boolean) => {
    const e = new SimulationEngine({
      ...QUIET,
      spawn: { position: { x: -30, z: -4.875 }, yaw: Math.PI / 2 },
    });
    e.setIndicator('left');
    for (let i = 0; i < 9 * PHYSICS_HZ; i++) {
      const speed = Math.hypot(e.vehicle.vx, e.vehicle.vy);
      HEAD_LOOK.left = look && e.vehicle.pos.x > -16 && e.vehicle.pos.x < -12;
      e.setControls({
        ...IDLE,
        up: speed < 5.5,
        down: speed > 6.5,
        left: e.location.kind === 'intersection' || e.vehicle.pos.x > -9,
      });
      e.fixedStep();
    }
    HEAD_LOOK.left = false;
    return e.events.events.filter((x) => x.type === 'safety_check');
  };
  it('records a done check when the driver looked left before the left turn', () => {
    const c = leftTurn(true);
    expect(c).toHaveLength(1);
    expect(c[0].data.done).toBe(true);
  });
  it('records a missed check otherwise', () => {
    const c = leftTurn(false);
    expect(c).toHaveLength(1);
    expect(c[0].data.done).toBe(false);
  });
});

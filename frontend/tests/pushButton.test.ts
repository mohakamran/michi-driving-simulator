import { describe, expect, it } from 'vitest';
import { SimulationEngine, PHYSICS_HZ } from '../src/simulation/engine/SimulationEngine';
import { FREE_DRIVE, type ScenarioConfig } from '../src/simulation/scenarios/types';
import { PushButtonSignal } from '../src/simulation/traffic-lights/PushButtonSignal';
import { RoadNetwork } from '../src/simulation/maps/RoadNetwork';
import { JAPANESE_URBAN_MAP } from '../src/simulation/maps/japaneseUrban';

const IDLE = { up: false, down: false, left: false, right: false, handbrake: false };
const run = (e: SimulationEngine, s: number, c = IDLE) => {
  e.setControls(c);
  for (let i = 0; i < s * PHYSICS_HZ; i++) e.fixedStep();
};

describe('押しボタン式信号 controller', () => {
  it('rests on car green, then yellow → red → walk after a press', () => {
    const s = new PushButtonSignal('x');
    expect(s.aspect('A', 5)).toBe('green');
    expect(s.timeToChange('A', 5)).toBe(Infinity);
    expect(s.request(10)).toBe(true);
    expect(s.request(11)).toBe(false); // already pending
    expect(s.aspect('A', 12)).toBe('green');
    expect(s.timeToChange('A', 12)).toBeCloseTo(1);
    expect(s.aspect('A', 14)).toBe('yellow');
    expect(s.aspect('A', 17)).toBe('red');
    expect(s.aspect('B', 17)).toBe('red');
    expect(s.aspect('B', 20)).toBe('green');
    expect(s.aspect('A', 20)).toBe('red');
    expect(s.aspect('A', 35)).toBe('green');
    expect(s.timeToChange('A', 35)).toBe(Infinity);
    // Cars keep a minimum green before the next pedestrian phase.
    expect(s.request(36)).toBe(true);
    expect(s.aspect('A', 50)).toBe('green');
    expect(s.aspect('A', 60)).toBe('yellow');
  });
});

describe('push-button crossings in town', () => {
  const net = new RoadNetwork(JAPANESE_URBAN_MAP);
  const ap = net.crossingApproaches.find((a) => a.id === 'xw_main_w:fwd')!;

  it('the town has push-button crossings with stop lines in both directions', () => {
    expect(net.crossingApproaches.length).toBe(4);
    expect(ap).toBeDefined();
  });

  const spawnBefore = (m: number): ScenarioConfig => ({
    ...FREE_DRIVE,
    traffic: { ...FREE_DRIVE.traffic, density: 'none' },
    pedestrians: { ...FREE_DRIVE.pedestrians, density: 'none' },
    spawn: {
      position: { x: ap.stopLineCenter.x - ap.inboundDir.x * m, z: ap.stopLineCenter.z - ap.inboundDir.z * m },
      yaw: Math.atan2(ap.inboundDir.x, ap.inboundDir.z),
    },
  });

  it('tells the driver when the button is pressed, and running the red is 信号無視', () => {
    const e = new SimulationEngine(spawnBefore(30));
    const ctrl = e.signals.get('xw_main_w') as PushButtonSignal;
    ctrl.request(e.simTime);
    run(e, 0.2);
    expect(e.events.count('crossing_button_pressed')).toBe(1);
    run(e, 7, { ...IDLE, handbrake: true }); // wait for red
    expect(ctrl.aspect('A', e.simTime)).toBe('red');
    expect(e.upcomingControl()?.aspect).toBe('red');
    run(e, 5, { ...IDLE, up: true });
    expect(e.events.count('red_light_violation')).toBe(1);
  });

  it('waiting at the line on red is recorded, no violation', () => {
    const e = new SimulationEngine(spawnBefore(4));
    const ctrl = e.signals.get('xw_main_w') as PushButtonSignal;
    ctrl.request(e.simTime);
    run(e, 9, { ...IDLE, handbrake: true });
    expect(e.events.count('stopped_at_red')).toBe(1);
    expect(e.events.count('red_light_violation')).toBe(0);
  });

  it('pedestrians press the button and AI cars stop on red', () => {
    const e = new SimulationEngine({
      ...FREE_DRIVE,
      traffic: { ...FREE_DRIVE.traffic, density: 'high' },
      pedestrians: { ...FREE_DRIVE.pedestrians, density: 'high' },
    });
    const ctrls = [...e.signals.values()].filter((s): s is PushButtonSignal => s instanceof PushButtonSignal);
    expect(ctrls.length).toBe(2);
    let redCrossings = 0;
    for (let i = 0; i < 240 * PHYSICS_HZ; i++) {
      e.fixedStep();
      if (i % 12) continue;
      for (const c of ctrls) {
        if (c.aspect('A', e.simTime) !== 'red') continue;
        const cw = e.network.crosswalks.find((x) => x.id === c.id)!;
        for (const v of e.traffic.agents) {
          const dx = v.pose.x - cw.center.x;
          const dz = v.pose.z - cw.center.z;
          const along = Math.abs(dx * cw.roadDir.x + dz * cw.roadDir.z);
          const lat = Math.abs(dx * cw.roadDir.z - dz * cw.roadDir.x);
          if (along < cw.width / 2 && lat < cw.halfSpan && v.v > 3) redCrossings++;
        }
      }
    }
    expect(ctrls.reduce((n, c) => n + c.requests, 0)).toBeGreaterThan(0);
    expect(redCrossings).toBe(0);
  }, 30_000);
});

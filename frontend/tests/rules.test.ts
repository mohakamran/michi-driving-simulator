import { describe, expect, it } from 'vitest';
import { SimulationEngine, PHYSICS_HZ } from '../src/simulation/engine/SimulationEngine';
import { FREE_DRIVE, type ScenarioConfig } from '../src/simulation/scenarios/types';
import { PenaltySystem } from '../src/simulation/rules/PenaltySystem';
import { RULES, speedingRule } from '../src/simulation/rules/japaneseRules';
import { TurnMonitor, type MonitorFrame } from '../src/simulation/telemetry/monitors';
import { NO_CONTROLS } from '../src/simulation/controls/InputShaper';
import type { BehaviourEvent } from '../src/simulation/telemetry/types';
import { Navigator } from '../src/simulation/navigation/Navigator';
import { RoadNetwork } from '../src/simulation/maps/RoadNetwork';
import { JAPANESE_URBAN_MAP } from '../src/simulation/maps/japaneseUrban';

const QUIET: ScenarioConfig = {
  ...FREE_DRIVE,
  traffic: { ...FREE_DRIVE.traffic, density: 'none' },
  pedestrians: { ...FREE_DRIVE.pedestrians, density: 'none' },
};

const ev = (type: BehaviourEvent['type'], data: BehaviourEvent['data']): BehaviourEvent => ({
  seq: 1,
  sim_time_s: 10,
  sim_step: 1200,
  type,
  pos_x_m: 0,
  pos_z_m: 0,
  speed_mps: 10,
  data,
});

describe('Japanese rule table', () => {
  it('maps speeding excess to the correct tier', () => {
    expect(speedingRule(5)).toBe('speeding_lt15');
    expect(speedingRule(15)).toBe('speeding_15_19');
    expect(speedingRule(24.9)).toBe('speeding_20_24');
    expect(speedingRule(27)).toBe('speeding_25_29');
    expect(speedingRule(30)).toBe('speeding_30_plus');
    expect(RULES.speeding_30_plus.fineJpy).toBeNull();
  });

  it('assesses penalties from events', () => {
    const ps = new PenaltySystem(QUIET.rules);
    expect(ps.assess(ev('red_light_violation', { speed_kmh: 40 }))?.rule.code).toBe('signal_disregard');
    expect(ps.assess(ev('stop_sign_violation', { min_speed_in_zone_kmh: 12 }))?.rule.code).toBe('stop_sign');
    expect(ps.assess(ev('pedestrian_yield_violation', { pedestrians: 1 }))?.rule.code).toBe('pedestrian_obstruction');
    expect(ps.assess(ev('speeding_end', { max_speed_kmh: 72, speed_limit_kmh: 50 }))?.rule.code).toBe('speeding_20_24');
    // Within the configured tolerance (5 km/h): no penalty.
    expect(ps.assess(ev('speeding_end', { max_speed_kmh: 54, speed_limit_kmh: 50 }))).toBeNull();
    expect(ps.assess(ev('collision', { impact_speed_mps: 0.5, obstacle_type: 'pole' }))).toBeNull();
    expect(ps.assess(ev('lane_change', {}))).toBeNull();
    expect(ps.points).toBe(2 + 2 + 2 + 2);
    expect(ps.fines).toBe(9000 + 7000 + 9000 + 15000);
  });

  it('assesses nothing when penalties are disabled', () => {
    const ps = new PenaltySystem({ ...QUIET.rules, penaltiesEnabled: false });
    expect(ps.assess(ev('red_light_violation', {}))).toBeNull();
  });

  it('records a penalty event linked to the source event in the engine', () => {
    const e = new SimulationEngine({
      ...QUIET,
      spawn: { position: { x: -60, z: -4.875 }, yaw: Math.PI / 2 },
      signalTimingOverrides: { C: { offset: 45 } }, // group-B green: main road red
    });
    e.setControls({ ...NO_CONTROLS, up: true });
    for (let i = 0; i < 9 * PHYSICS_HZ; i++) e.fixedStep();
    const pen = e.events.events.find((x) => x.type === 'penalty' && x.data.rule_code === 'signal_disregard');
    expect(pen).toBeTruthy();
    const src = e.events.events[Number(pen!.data.source_event_seq)];
    expect(src.type).toBe('red_light_violation');
    expect(e.penalties.points).toBeGreaterThanOrEqual(2);
  });
});

describe('turn signals', () => {
  const frame = (over: Partial<MonitorFrame>): MonitorFrame => ({
    simTime: 0,
    dt: 1 / 120,
    pos: { x: 0, z: 0 },
    frontPoint: { x: 0, z: 0 },
    yaw: Math.PI / 2,
    speed: 5,
    vx: 5,
    axLong: 0,
    location: { kind: 'road', roadId: 'main_w', intersectionId: null, side: 'with', lane: 1, speedLimitKmh: 50, lateral: 0 },
    indicator: null,
    indicatorLastOn: { left: -Infinity, right: -Infinity },
    lead: null,
    ...over,
  });
  const ix = { kind: 'intersection' as const, roadId: null, intersectionId: 'C', side: null, lane: null, speedLimitKmh: 30, lateral: 0 };

  it('flags an unsignalled left turn and accepts a signalled one', () => {
    const run = (indicator: 'left' | null) => {
      const m = new TurnMonitor();
      const out: string[] = [];
      const emit = (t: string) => out.push(t);
      m.update(frame({ simTime: 1 }), emit);
      m.update(frame({ simTime: 2, location: ix, indicator }), emit);
      // Heading east (π/2) → north (π): a left turn (yaw increases).
      m.update(frame({ simTime: 5, yaw: Math.PI, indicator }), emit);
      return out;
    };
    expect(run(null)).toEqual(['turn', 'turn_without_signal']);
    expect(run('left')).toEqual(['turn']);
  });
});

describe('navigation', () => {
  const net = new RoadNetwork(JAPANESE_URBAN_MAP);
  const nav = new Navigator(net);

  it('routes to the shrine via Momiji Street (shortest path through the new junction)', () => {
    const shrine = JAPANESE_URBAN_MAP.places.find((p) => p.id === 'shrine')!;
    const plan = nav.plan({ x: -60, z: -4.875 }, Math.PI / 2, shrine)!;
    expect(plan).toBeTruthy();
    // Eastbound on Main Road: straight over C, then left at EM onto Momiji Street (north).
    expect(plan.next.manoeuvre).toBe('straight');
    expect(plan.points.length).toBeGreaterThan(4);
    expect(plan.remainingM).toBeGreaterThan(200);
    expect(plan.remainingM).toBeLessThan(400);
  });

  it('gives an arrive instruction when the destination is ahead on the same road', () => {
    const coin = JAPANESE_URBAN_MAP.places.find((p) => p.id === 'coin_parking')!;
    const plan = nav.plan({ x: -20, z: 4.875 }, -Math.PI / 2, coin)!; // westbound
    expect(plan.next.manoeuvre).toBe('arrive');
    expect(plan.remainingM).toBeCloseTo(26, 0);
  });

  it('emits destination_reached when the car arrives', () => {
    const e = new SimulationEngine({ ...QUIET, spawn: { position: { x: -10, z: 4.875 }, yaw: -Math.PI / 2 } });
    e.setDestination('coin_parking');
    e.setControls({ ...NO_CONTROLS, up: true });
    for (let i = 0; i < 6 * PHYSICS_HZ && e.destination; i++) e.fixedStep();
    expect(e.events.count('destination_reached')).toBe(1);
  });
});

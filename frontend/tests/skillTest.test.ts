import { describe, expect, it } from 'vitest';
import { gradeOf, scoreDrive, SkillTest, verdictOf } from '../src/simulation/skilltest/skillTest';
import type { BehaviourEvent } from '../src/simulation/telemetry/types';
import { SimulationEngine, PHYSICS_HZ } from '../src/simulation/engine/SimulationEngine';
import { FREE_DRIVE, type ScenarioConfig } from '../src/simulation/scenarios/types';
import { NO_POLICE } from '../src/simulation/police/PoliceSystem';
import { NO_CONTROLS } from '../src/simulation/controls/InputShaper';

let seq = 0;
const ev = (type: string, data: BehaviourEvent['data'] = {}): BehaviourEvent => ({
  seq: seq++,
  sim_time_s: seq,
  sim_step: seq,
  type: type as BehaviourEvent['type'],
  pos_x_m: 0,
  pos_z_m: 0,
  speed_mps: 5,
  data,
});
const full = { durationS: 120, drivenS: 120, distanceM: 900, endReason: 'time' as const };

describe('Test my driving: scoring', () => {
  it('gives 100 / A+ / ready for a clean drive', () => {
    const r = scoreDrive([ev('session_start'), ev('turn', { signalled: true })], full);
    expect(r.score).toBe(100);
    expect(r.grade).toBe('A+');
    expect(r.verdict).toBe('ready');
    expect(r.mistakes).toHaveLength(0);
  });

  it('counts a violation once, by the severity of its penalty', () => {
    const red = ev('red_light_violation');
    const pen = ev('penalty', { rule_code: 'signal_disregard', rule_en: 'Disregarding a signal', rule_ja: '信号無視', severity: 'standard', source_event_seq: red.seq });
    const r = scoreDrive([red, pen], full);
    expect(r.score).toBe(90);
    expect(r.violations).toBe(1);
    expect(r.mistakes.map((m) => m.key)).toEqual(['p:signal_disregard']);
  });

  it('charges non-penalty mistakes and caps habits', () => {
    const many = Array.from({ length: 20 }, () => ev('following_close'));
    const r = scoreDrive([...many, ev('collision', { obstacle_type: 'pedestrian', impact_speed_mps: 4 })], full);
    const close = r.mistakes.find((m) => m.key === 'following_close')!;
    expect(close.count).toBe(20);
    expect(close.lost).toBe(10); // capped
    expect(r.mistakes[0].key).toBe('hit_pedestrian'); // worst first
    expect(r.score).toBe(100 - 10 - 35);
    expect(r.collisions).toBe(1);
  });

  it('does not reward standing still', () => {
    const r = scoreDrive([], { ...full, distanceM: 0 });
    expect(r.score).toBe(70);
    expect(r.mistakes[0].key).toBe('too_little');
  });

  it('caps the score when the vehicle is wrecked or the police step in', () => {
    expect(scoreDrive([], { ...full, endReason: 'wrecked' }).score).toBe(25);
    expect(scoreDrive([], { ...full, endReason: 'arrested' }).score).toBe(15);
  });

  it('grades and judges like the result screen says', () => {
    expect([95, 90, 80, 70, 60, 40, 30].map(gradeOf)).toEqual(['A+', 'A', 'B', 'C', 'D', 'E', 'F']);
    expect([verdictOf(80), verdictOf(79), verdictOf(59)]).toEqual(['ready', 'almost', 'not_ready']);
  });

  it('counts down and ends once', () => {
    const t = new SkillTest(120);
    expect(t.update(60)).toBe(false);
    expect(t.timeLeft(60)).toBe(60);
    expect(t.update(120)).toBe(true);
    expect(t.update(121)).toBe(false);
    expect(t.status).toBe('done');
    expect(t.timeLeft(500)).toBe(0);
  });
});

describe('Test my driving: in the engine', () => {
  const scenario: ScenarioConfig = {
    ...FREE_DRIVE,
    traffic: { ...FREE_DRIVE.traffic, density: 'none' },
    pedestrians: { ...FREE_DRIVE.pedestrians, density: 'none' },
    police: NO_POLICE,
    skillTest: { durationS: 3, goal: false },
  };

  it('ends after the set time and logs the score', () => {
    const e = new SimulationEngine(scenario);
    e.setControls({ ...NO_CONTROLS, up: true });
    for (let i = 0; i < 4 * PHYSICS_HZ; i++) e.fixedStep();
    expect(e.skillTest!.status).toBe('done');
    const done = e.events.events.filter((x) => x.type === 'skill_test_complete');
    expect(done).toHaveLength(1);
    expect(done[0].data.score).toBe(e.skillTestResult()!.score);
    expect(e.skillTestResult()!.durationS).toBe(3);
  });

  it('can be ended early (quit) only once', () => {
    const e = new SimulationEngine(scenario);
    for (let i = 0; i < PHYSICS_HZ; i++) e.fixedStep();
    e.endSkillTest('quit');
    e.endSkillTest('wrecked');
    expect(e.skillTestResult()!.endReason).toBe('quit');
    expect(e.events.events.filter((x) => x.type === 'skill_test_complete')).toHaveLength(1);
  });

  it('is absent in other modes', () => {
    expect(new SimulationEngine({ ...scenario, skillTest: undefined }).skillTestResult()).toBeNull();
  });
});

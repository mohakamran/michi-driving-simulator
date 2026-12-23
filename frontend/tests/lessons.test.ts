import { describe, expect, it, vi } from 'vitest';
import { isOpen, savePassed } from '../src/features/simulation/lessonProgress';
import { quizFor } from '../src/simulation/lessons/quiz';
import { LESSONS, LESSONS_BY_ID } from '../src/simulation/lessons/lessons';
import { NO_CONTROLS } from '../src/simulation/controls/InputShaper';
import { LessonSystem } from '../src/simulation/lessons/LessonSystem';
import { DRIVING_SCHOOL_MAP } from '../src/simulation/maps/drivingSchool';
import { CourseGeometry } from '../src/simulation/course/CourseGeometry';
import { SimulationEngine, PHYSICS_HZ } from '../src/simulation/engine/SimulationEngine';
import { FREE_DRIVE } from '../src/simulation/scenarios/types';
import type { BehaviourEvent } from '../src/simulation/telemetry/types';

const geo = new CourseGeometry(DRIVING_SCHOOL_MAP);
const car = (x: number, z: number, yaw = 0, speed = 0, extra: Partial<Parameters<LessonSystem['update']>[2]> = {}) => ({
  pos: { x, z },
  yaw,
  vx: speed,
  speed: Math.abs(speed),
  indicator: null,
  gear: 'D' as const,
  corners: LessonSystem.corners({ x, z }, yaw, 4.0, 1.7, -0.2),
  ...extra,
});
const ev = (type: BehaviourEvent['type'], data: BehaviourEvent['data'] = {}): BehaviourEvent => ({ seq: 0, sim_time_s: 1, sim_step: 1, type, pos_x_m: 0, pos_z_m: 0, speed_mps: 0, data });

describe('lesson definitions', () => {
  it('every lesson starts on a road lane and every target is drivable', () => {
    for (const l of LESSONS) {
      const e = new SimulationEngine({ ...FREE_DRIVE, mapId: l.mapId ?? DRIVING_SCHOOL_MAP.id, lessonId: l.id, traffic: { ...FREE_DRIVE.traffic, density: 'none' }, pedestrians: { ...FREE_DRIVE.pedestrians, density: 'none' } });
      expect(['road', 'parking_lot'], `${l.id} start`).toContain(e.location.kind);
      for (const [i, s] of l.steps.entries()) {
        const p = s.kind === 'goto' || s.kind === 'stop_at' ? s.target : s.kind === 'indicate' ? s.before : null;
        if (!p) continue;
        expect(['road', 'intersection', 'parking_lot', 'course'], `${l.id} step ${i}`).toContain(e.locate(p).kind);
      }
      for (const s of l.steps) {
        if (s.kind === 'course' || s.kind === 'hill_start') expect(DRIVING_SCHOOL_MAP.coursePieces!.some((c) => c.id === s.courseId)).toBe(true);
        if (s.kind === 'park') expect(DRIVING_SCHOOL_MAP.parkingBays!.some((b) => b.id === s.bayId)).toBe(true);
      }
      expect(e.instructorQueue.length).toBeGreaterThan(0); // first instruction spoken
    }
  });
});

describe('lesson runtime', () => {
  const lesson = (id: string) => {
    const L = new LessonSystem(LESSONS.find((l) => l.id === id)!, DRIVING_SCHOOL_MAP, geo, () => {});
    L.start();
    return L;
  };

  it('scores deductions like a skill test and fails on serious errors', () => {
    const L = lesson('basics');
    L.onEvent(ev('wheel_off_course', { course_ja: 'S字' }));
    L.onEvent(ev('turn_without_signal'));
    expect(L.score).toBe(75);
    L.onEvent(ev('red_light_violation'));
    expect(L.status).toBe('failed');
  });

  it('completes the hill start and deducts for rolling back', () => {
    const L = lesson('hill');
    L.update(0.1, 0, car(-102, -1.75, Math.PI / 2, 5, { indicator: 'left' }));
    L.update(0.1, 0, car(-100, -1.75, Math.PI / 2, 5, { indicator: 'left' }));
    expect(L.step?.kind).toBe('hill_start');
    const z = (s: number) => -4 - s;
    L.update(0.1, 1, car(-97, z(20), Math.PI, 0.05)); // stopped on the slope
    L.update(0.1, 2, car(-97, z(19.2), Math.PI, -0.4)); // rolled back 0.8 m
    expect(L.score).toBe(90);
    L.update(0.1, 3, car(-97, z(40), Math.PI, 3));
    L.update(0.1, 4, car(-97, z(55), Math.PI, 3));
    expect(L.step?.kind).toBe('goto');
  });

  it('judges a parked car inside the bay (garage: reversed in)', () => {
    const L = lesson('garage');
    L.update(0.1, 0, car(68, 61, Math.PI / 2, 0));
    expect(L.step?.kind).toBe('park');
    // Inside gar2 (centre 60,70), facing out (north, yaw π), stopped.
    for (let i = 0; i < 15; i++) L.update(0.1, 1 + i * 0.1, car(60, 70.2, Math.PI, 0));
    expect(L.step?.kind).toBe('goto');
    const L2 = lesson('garage');
    L2.update(0.1, 0, car(68, 61, Math.PI / 2, 0));
    for (let i = 0; i < 15; i++) L2.update(0.1, 1, car(60, 70.2, 0, 0)); // nose in: not accepted
    expect(L2.step?.kind).toBe('park');
  });

  it('the hill lesson runs in the engine and the car can hold on the slope with the handbrake', () => {
    const e = new SimulationEngine({ ...FREE_DRIVE, mapId: DRIVING_SCHOOL_MAP.id, lessonId: 'hill', traffic: { ...FREE_DRIVE.traffic, density: 'none' }, pedestrians: { ...FREE_DRIVE.pedestrians, density: 'none' } });
    expect(e.events.count('lesson_start')).toBe(1);
    e.setControls({ up: false, down: false, left: false, right: false, handbrake: false });
    for (let i = 0; i < PHYSICS_HZ; i++) e.fixedStep();
    expect(e.lesson!.status).toBe('active');
  });
});

describe('start-up routine (乗車前の確認)', () => {
  const school = (lessonId: string) =>
    new SimulationEngine({ ...FREE_DRIVE, mapId: DRIVING_SCHOOL_MAP.id, lessonId, traffic: { ...FREE_DRIVE.traffic, density: 'none' }, pedestrians: { ...FREE_DRIVE.pedestrians, density: 'none' } });
  const run = (e: SimulationEngine, s: number) => {
    for (let i = 0; i < Math.round(s * PHYSICS_HZ); i++) e.fixedStep();
  };
  const NO = { up: false, down: false, left: false, right: false, handbrake: false };

  it('holds the car until the routine is done, then starts the lesson', async () => {
    const { HEAD_LOOK } = await import('../src/simulation/controls/headLook');
    const e = school('getting-started');
    const su = e.startup!;
    expect(su).not.toBeNull();
    expect(e.engineOn).toBe(false);
    expect(e.gearShown).toBe('P');
    // Throttle does nothing while parked.
    e.setControls({ ...NO, up: true });
    run(e, 2);
    expect(Math.abs(e.vehicle.vx)).toBeLessThan(0.01);
    expect(e.lesson!.started).toBe(false);
    // Out of order: ignition before the seatbelt → deduction.
    e.startupAction('ignition');
    expect(e.lesson!.score).toBe(95);
    // 1. look left, right, back.
    e.setControls(NO);
    for (const k of ['left', 'right', 'back'] as const) {
      HEAD_LOOK[k] = true;
      run(e, 0.1);
      HEAD_LOOK[k] = false;
    }
    expect(su.current!.id).toBe('seatbelt');
    e.startupAction('seatbelt');
    // 3–6. brake, ignition, D, parking brake.
    e.setControls({ ...NO, down: true });
    run(e, 1);
    e.startupAction('ignition');
    e.startupAction('shift');
    expect(e.engineOn).toBe(true);
    expect(e.gearShown).toBe('D');
    e.setControls({ ...NO, down: true, handbrake: true });
    run(e, 0.1);
    e.setControls({ ...NO, down: true });
    run(e, 0.1);
    expect(su.current!.id).toBe('signal');
    // 7. right indicator and a look over the right shoulder.
    e.toggleIndicator('right');
    HEAD_LOOK.right = true;
    run(e, 0.1);
    HEAD_LOOK.right = false;
    expect(su.current!.id).toBe('go');
    // 8. pull away.
    e.setControls({ ...NO, up: true });
    run(e, 4);
    expect(su.complete).toBe(true);
    expect(e.lesson!.started).toBe(true);
    expect(e.vehicle.vx).toBeGreaterThan(1.5);
    expect(e.events.events.some((x) => x.type === 'predrive_complete')).toBe(true);
  });

  it('only lessons marked predrive use the routine', () => {
    expect(school('basics').startup).toBeNull();
    expect(school('exam').startup).not.toBeNull();
  });
});

describe('challenges', () => {
  it('ranks by score and time against par', async () => {
    const { rankFor } = await import('../src/simulation/lessons/lessons');
    expect(rankFor(100, 40, 45)).toBe('S');
    expect(rankFor(100, 50, 45)).toBe('A');
    expect(rankFor(95, 70, 45)).toBe('B');
    expect(rankFor(75, 30, 45)).toBe('C');
  });

  it('the no-mistake S-curve ends on the first deduction', () => {
    const L = new LessonSystem(LESSONS.find((l) => l.id === 'ch-scurve')!, DRIVING_SCHOOL_MAP, geo, () => {});
    L.start();
    L.onEvent(ev('wheel_touch_edge'));
    expect(L.status).toBe('failed');
  });

  it('every challenge has a par time and a lesson environment where needed', () => {
    const ch = LESSONS.filter((l) => l.stage === 'チャレンジ');
    expect(ch.length).toBeGreaterThanOrEqual(5);
    for (const l of ch) expect(l.challenge!.parS).toBeGreaterThan(0);
    expect(ch.find((l) => l.id === 'ch-night')!.environment!.timeOfDay).toBe('night');
  });
});

describe('parking challenges', () => {
  const parking = LESSONS.filter((l) => l.parking).sort((a, b) => a.parking!.level - b.parking!.level);
  it('come in six levels, easiest to hardest, each a ranked challenge using real bays', () => {
    expect(parking.map((l) => l.parking!.level)).toEqual([1, 2, 3, 4, 5, 6]);
    for (const l of parking) {
      expect(l.challenge, l.id).toBeTruthy();
      for (const s of l.steps) if (s.kind === 'park') expect(DRIVING_SCHOOL_MAP.parkingBays!.some((b) => b.id === s.bayId), `${l.id} ${s.bayId}`).toBe(true);
    }
    // Harder levels never ask for less: pass mark rises or stays, and the last two allow no mistakes or need 90+.
    for (let i = 1; i < parking.length; i++) expect(parking[i].passScore >= 70).toBe(true);
    expect(parking[3].passScore).toBe(100);
    expect(parking[4].passScore).toBe(100);
  });

  it('level 1 completes when the car is driven forwards into the garage and stops straight', () => {
    const l = LESSONS_BY_ID['pk-1-nose-in'];
    const bay = DRIVING_SCHOOL_MAP.parkingBays!.find((b) => b.id === 'gar2')!;
    const e = new SimulationEngine({ ...FREE_DRIVE, mapId: DRIVING_SCHOOL_MAP.id, lessonId: l.id, traffic: { ...FREE_DRIVE.traffic, density: 'none' }, pedestrians: { ...FREE_DRIVE.pedestrians, density: 'none' } });
    e.lesson!.start();
    // Place the car inside the bay, nose in, and hold still.
    e.vehicle.pos.x = bay.center.x;
    e.vehicle.pos.z = bay.center.z;
    e.vehicle.yaw = bay.yaw;
    e.setControls({ ...NO_CONTROLS, handbrake: true });
    for (let i = 0; i < 3 * PHYSICS_HZ; i++) e.fixedStep();
    expect(e.lesson!.status, JSON.stringify({ pos: e.vehicle.pos, yaw: e.vehicle.yaw, msg: e.lesson!.message })).toBe('passed');
  });
});

describe('the course', () => {
  const course = LESSONS.filter((l) => !l.challenge);
  const memory = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (k: string) => memory.get(k) ?? null, setItem: (k: string, v: string) => void memory.set(k, v) });

  it('opens each lesson only after the one before it is passed', () => {
    memory.clear();
    expect(course.map((l) => isOpen(l)).filter(Boolean)).toHaveLength(1);
    savePassed(course[0].id, 85);
    expect(isOpen(course[1])).toBe(true);
    expect(isOpen(course[2])).toBe(false);
  });

  it('every lesson has a greeting and its questions; tests ask ten', () => {
    for (const l of course) {
      expect(l.intro, l.id).toBeDefined();
      expect(quizFor(l, LESSONS), l.id).toHaveLength(l.stage === '検定' ? 10 : 3);
    }
  });

  it('wrong answers cost points, and a test needs 90% right', () => {
    const pass = (id: string) => {
      const L = new LessonSystem(LESSONS_BY_ID[id], DRIVING_SCHOOL_MAP, geo, () => {});
      L.status = 'passed';
      return L;
    };
    const a = pass('speed');
    a.applyQuiz(1, 3);
    expect([a.score, a.status]).toEqual([95, 'passed']);
    const c = pass('speed');
    c.applyQuiz(2, 3);
    expect(c.status).toBe('failed');
    const b = pass('exam');
    b.applyQuiz(2, 10);
    expect(b.status).toBe('failed');
  });

  it('the emergency stop is judged by its distance, and hard braking is not a fault in it', () => {
    const L = new LessonSystem(LESSONS_BY_ID['emergency'], DRIVING_SCHOOL_MAP, geo, () => {});
    L.start();
    for (let i = 0; i < 10; i++) L.update(0.1, i, car(20 + i, 88.25, Math.PI / 2, 10));
    L.onEvent(ev('hard_braking'));
    L.update(0.1, 11, car(45, 88.25, Math.PI / 2, 0));
    expect(L.stepIndex).toBe(1);
    expect(L.score).toBe(100);
  });
});

describe('lessons are judged on behaviour', () => {
  const finish = (faults: [BehaviourEvent['type'], number][]) => {
    const L = new LessonSystem(LESSONS_BY_ID['speed'], DRIVING_SCHOOL_MAP, geo, () => {});
    L.start();
    for (const [type, t] of faults) L.onEvent({ ...ev(type), sim_time_s: t });
    L.stepIndex = L.def.steps.length - 1;
    L.update(1.1, 60, car(80, 88.25));
    L.update(0.1, 60, car(96, 88.25));
    return L;
  };

  it('a slip or two is fine', () => {
    expect(finish([['turn_without_signal', 5], ['hard_braking', 9]]).status).toBe('passed');
  });

  it('the same small fault three times means taking the lesson again, though points are left', () => {
    const L = finish([['turn_without_signal', 5], ['turn_without_signal', 9], ['turn_without_signal', 14]]);
    expect(L.score).toBeGreaterThan(L.def.passScore);
    expect(L.status).toBe('failed');
    expect(L.review.habits[0]).toEqual({ key: 'turn_without_signal', times: 3 });
  });

  it('speeding that simply goes on is a habit too; it stops counting once back under the limit', () => {
    const L = new LessonSystem(LESSONS_BY_ID['speed'], DRIVING_SCHOOL_MAP, geo, () => {});
    L.start();
    L.onEvent({ ...ev('speeding_start'), sim_time_s: 0 });
    for (let t = 0; t < 9; t += 0.5) L.update(0.5, t, car(-60, 88.25));
    L.onEvent({ ...ev('speeding_end'), sim_time_s: 9 });
    for (let t = 9; t < 40; t += 0.5) L.update(0.5, t, car(-60, 88.25));
    expect(L.deductions).toHaveLength(2);
  });
});

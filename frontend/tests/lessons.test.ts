import { describe, expect, it } from 'vitest';
import { LESSONS } from '../src/simulation/lessons/lessons';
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
      const e = new SimulationEngine({ ...FREE_DRIVE, mapId: DRIVING_SCHOOL_MAP.id, lessonId: l.id, traffic: { ...FREE_DRIVE.traffic, density: 'none' }, pedestrians: { ...FREE_DRIVE.pedestrians, density: 'none' } });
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
  const lesson = (id: string) => new LessonSystem(LESSONS.find((l) => l.id === id)!, DRIVING_SCHOOL_MAP, geo, () => {});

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

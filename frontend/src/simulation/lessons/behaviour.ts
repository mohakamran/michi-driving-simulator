import { areaOf } from '../skilltest/testAnalysis';
import type { Deduction } from './LessonSystem';

/**
 * The instructor's judgement of HOW somebody drove, which decides whether a lesson is passed. Points only
 * describe the run; a driver who keeps breaking the same rule repeats the lesson however many points are left.
 */
export type BehaviourArea = 'rules' | 'speed' | 'distance' | 'observation' | 'control';
export type Rating = 'excellent' | 'good' | 'practise' | 'repeat';
export interface BehaviourReview {
  areas: { id: BehaviourArea; rating: Rating; faults: number }[];
  /** Faults made more than once, worst first. */
  habits: { key: string; times: number }[];
  /** True when the lesson has to be taken again. */
  retake: boolean;
}

/** The same fault this many times is a habit, not a slip. */
export const HABIT_AT = 3;
export const AREAS: BehaviourArea[] = ['rules', 'speed', 'distance', 'observation', 'control'];

export function behaviourArea(key: string): BehaviourArea {
  if (key === 'speeding_start') return 'speed';
  const a = areaOf(key);
  if (a === 'hazards') return 'distance';
  return a === 'observation' || a === 'control' ? a : a === 'parking' ? 'control' : 'rules';
}

export function reviewBehaviour(deductions: Deduction[]): BehaviourReview {
  const times = new Map<string, number>();
  for (const d of deductions) if (d.key) times.set(d.key, (times.get(d.key) ?? 0) + 1);
  const areas = AREAS.map((id) => {
    const mine = deductions.filter((d) => d.key && behaviourArea(d.key) === id);
    const lost = mine.reduce((s, d) => s + d.points, 0);
    const habit = mine.some((d) => times.get(d.key!)! >= HABIT_AT);
    const rating: Rating = !mine.length ? 'excellent' : habit || lost >= 30 ? 'repeat' : lost <= 5 ? 'good' : 'practise';
    return { id, rating, faults: mine.length };
  });
  return {
    areas,
    habits: [...times].filter(([, n]) => n > 1).map(([key, n]) => ({ key, times: n })).sort((a, b) => b.times - a.times),
    retake: areas.some((a) => a.rating === 'repeat') || areas.filter((a) => a.rating === 'practise').length >= 3,
  };
}

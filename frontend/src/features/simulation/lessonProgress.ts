import { LESSONS, type LessonDef } from '../../simulation/lessons/lessons';

/** The taught course, in order (challenges and parking games are outside it and always open). */
export const COURSE = LESSONS.filter((l) => !l.challenge);
const KEY = 'michi.course.passed';

/** Best passing score per lesson, kept in this browser only. */
export function loadPassed(): Record<string, number> {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '{}') as Record<string, number>;
  } catch {
    return {};
  }
}
export function savePassed(id: string, score: number): void {
  const all = loadPassed();
  all[id] = Math.max(score, all[id] ?? 0);
  try {
    localStorage.setItem(KEY, JSON.stringify(all));
  } catch {
    /* storage full or blocked: keep playing */
  }
}
/** A lesson opens when it, or the lesson before it, has been passed. */
export function isOpen(l: LessonDef, passed: Record<string, number> = loadPassed()): boolean {
  const i = COURSE.indexOf(l);
  return i <= 0 || passed[l.id] !== undefined || passed[COURSE[i - 1].id] !== undefined;
}
/** The first lesson not passed yet (the last one once everything is). */
export function currentLesson(passed: Record<string, number> = loadPassed()): LessonDef {
  return COURSE.find((l) => passed[l.id] === undefined) ?? COURSE[COURSE.length - 1];
}

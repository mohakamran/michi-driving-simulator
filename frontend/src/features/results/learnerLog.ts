import type { SimulationEngine } from '../../simulation/engine/SimulationEngine';
import { AREAS, behaviourArea, type BehaviourArea } from '../../simulation/lessons/behaviour';
import { summarise } from '../../simulation/telemetry/summary';

/**
 * The learner's record: one short entry per lesson, test, mission or free drive, kept in this browser
 * only. The progress report for a driving school (learnerPdf.ts) is written from it.
 */
export interface Fault {
  key: string;
  en: string;
  ja: string;
  n: number;
}
export interface Attempt {
  /** When it ended (ISO, UTC). */
  at: string;
  kind: 'lesson' | 'test' | 'mission' | 'drive';
  id: string;
  en: string;
  ja: string;
  /** Passed / completed; null for a free drive. */
  ok: boolean | null;
  score: number | null;
  minutes: number;
  km: number;
  vehicle: string;
  faults: Fault[];
}

const KEY = 'michi.learner.log';
const NAME_KEY = 'michi.learner.name';
const KEEP = 500;

export function loadAttempts(): Attempt[] {
  try {
    const a = JSON.parse(localStorage.getItem(KEY) ?? '[]') as Attempt[];
    return Array.isArray(a) ? a : [];
  } catch {
    return [];
  }
}
function put(key: string, value: string | null): void {
  try {
    if (value) localStorage.setItem(key, value);
    else localStorage.removeItem(key);
  } catch {
    /* storage full or blocked: keep playing */
  }
}
export const saveAttempt = (a: Attempt) => put(KEY, JSON.stringify([...loadAttempts(), a].slice(-KEEP)));
export const clearAttempts = () => put(KEY, null);
export const saveLearnerName = (name: string) => put(NAME_KEY, name.trim());
export function learnerName(): string {
  try {
    return localStorage.getItem(NAME_KEY) ?? '';
  } catch {
    return '';
  }
}

/** Details such as "(keep at least 12 m)" differ each time: they are left out of the record. */
const plain = (s: string) => s.replace(/\s*[（(].*$/, '').replace(/[\d.]+\s?m\b.*$/, '').trim();

export function faultsOf(engine: SimulationEngine): Fault[] {
  const by = new Map<string, Fault>();
  const add = (key: string, en: string, ja: string, n = 1) => {
    const f = by.get(key);
    if (f) f.n += n;
    else by.set(key, { key, en: plain(en) || en, ja: plain(ja) || ja, n });
  };
  const test = engine.skillTestResult();
  if (engine.lesson) for (const d of engine.lesson.deductions) add(d.key ?? d.en, d.en, d.ja);
  else if (test) for (const m of test.mistakes) add(m.key, m.en, m.ja, m.count);
  else for (const p of engine.penalties.penalties) add(`p:${p.rule.code}`, p.rule.nameEn, p.rule.nameJa);
  return [...by.values()].sort((a, b) => b.n - a.n);
}

const logged = new WeakSet<SimulationEngine>();
/** Add a finished drive to the record, once. A drive of under half a minute that was given up is left out. */
export function logDrive(engine: SimulationEngine, vehicle: string): void {
  if (logged.has(engine)) return;
  const L = engine.lesson;
  const test = engine.skillTestResult();
  const m = engine.mission;
  // Given up half-way: neither passed nor failed.
  const stopped = L ? L.status === 'active' : m ? m.status === 'active' : false;
  if (engine.simTime < 30 && (stopped || !(L || m))) return;
  logged.add(engine);
  const sum = summarise(engine.telemetry.samples, engine.events.events);
  const town = engine.map.kind === 'school' ? ['Driving school', '教習所'] : ['Town', '街'];
  const what: Pick<Attempt, 'kind' | 'id' | 'en' | 'ja' | 'ok' | 'score'> = L
    ? { kind: 'lesson', id: L.def.id, en: L.def.title, ja: L.def.titleJa, ok: stopped ? null : L.status === 'passed', score: stopped ? null : L.score }
    : test
      ? { kind: 'test', id: 'test', en: 'Driving test', ja: '運転技能チェック', ok: test.verdict === 'ready', score: test.score }
      : m
        ? { kind: 'mission', id: m.def.id, en: m.def.title, ja: m.def.titleJa, ok: stopped ? null : m.status === 'success', score: null }
        : { kind: 'drive', id: engine.map.id, en: `Free drive · ${town[0]}`, ja: `自由走行 · ${town[1]}`, ok: null, score: null };
  saveAttempt({
    ...what,
    at: new Date().toISOString(),
    minutes: Math.round(engine.simTime / 6) / 10,
    km: Math.round(sum.distance_m / 10) / 100,
    vehicle,
    faults: faultsOf(engine),
  });
}

/** Faults in each area per ten minutes of driving. */
export function faultRates(list: readonly Attempt[]): Record<BehaviourArea, number> {
  const min = Math.max(1, list.reduce((s, a) => s + a.minutes, 0));
  const out = Object.fromEntries(AREAS.map((a) => [a, 0])) as Record<BehaviourArea, number>;
  for (const a of list) for (const f of a.faults) out[behaviourArea(f.key)] += (f.n * 10) / min;
  return out;
}

export interface FaultTrend extends Fault {
  /** Times in the first and in the second half of the drives. */
  early: number;
  late: number;
  trend: 'better' | 'same' | 'worse';
}
/** The faults that keep coming back over the whole record, worst first, and whether they are going away. */
export function recurringFaults(list: readonly Attempt[]): FaultTrend[] {
  const half = Math.floor(list.length / 2);
  const by = new Map<string, FaultTrend>();
  list.forEach((a, i) => {
    for (const f of a.faults) {
      const t = by.get(f.key) ?? { ...f, n: 0, early: 0, late: 0, trend: 'same' as const };
      t.n += f.n;
      if (i < half) t.early += f.n;
      else t.late += f.n;
      by.set(f.key, t);
    }
  });
  return [...by.values()]
    .map((t): FaultTrend => ({ ...t, trend: t.late < t.early ? 'better' : t.late > t.early ? 'worse' : 'same' }))
    .sort((a, b) => b.n - a.n);
}

export interface LessonRow {
  id: string;
  tries: number;
  passedOnTry: number | null;
  best: number | null;
  minutes: number;
}
export function lessonRows(list: readonly Attempt[], ids: readonly string[]): LessonRow[] {
  return ids.map((id) => {
    const mine = list.filter((a) => a.kind === 'lesson' && a.id === id && a.ok !== null);
    const first = mine.findIndex((a) => a.ok);
    const scores = mine.filter((a) => a.ok).map((a) => a.score ?? 0);
    return { id, tries: mine.length, passedOnTry: first < 0 ? null : first + 1, best: scores.length ? Math.max(...scores) : null, minutes: mine.reduce((s, a) => s + a.minutes, 0) };
  });
}

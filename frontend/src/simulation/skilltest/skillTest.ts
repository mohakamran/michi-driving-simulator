/**
 * "Test my driving" (運転技能チェック): a timed drive (2 or 5 minutes) on the driving-school course or
 * in the town, in any vehicle. Every mistake the simulator already detects (violations, collisions,
 * near misses, unsafe habits) costs points from 100; the result is a score, a grade and a verdict on
 * whether the driver could handle that vehicle in Japanese traffic.
 *
 * Scoring is a pure function of the event log, so it can be recomputed at any time (live HUD score,
 * result screen, research export) and unit-tested without the engine.
 */
import type { BehaviourEvent } from '../telemetry/types';
import type { ParkingStats, TestGoalKind } from './testGoal';

export const TEST_DURATIONS = [2, 5] as const;
export type TestMinutes = (typeof TEST_DURATIONS)[number];

export type TestEndReason = 'goal' | 'time' | 'wrecked' | 'arrested' | 'quit';
export type TestVerdict = 'ready' | 'almost' | 'not_ready';

export interface TestMistake {
  key: string;
  en: string;
  ja: string;
  count: number;
  /** Points lost for this kind of mistake (after its cap). */
  lost: number;
  /** When it happened (s from the start; empty for whole-drive marks like "goal missed"). */
  times: number[];
}

export interface TestResult {
  score: number;
  grade: string;
  verdict: TestVerdict;
  endReason: TestEndReason;
  durationS: number;
  drivenS: number;
  distanceM: number;
  mistakes: TestMistake[];
  violations: number;
  collisions: number;
  goal: GoalOutcome | null;
}

/** How the driver did on the test's goal (drive to a place, or drive there and park). */
export interface GoalOutcome {
  kind: TestGoalKind;
  en: string;
  ja: string;
  /** Route length from the start (m). */
  routeM: number;
  /** Route still left when the test ended (m); 0 once reached. */
  remainingM: number;
  reached: boolean;
  /** Seconds from the start to reaching the goal (or parking). */
  reachedAtS: number | null;
  parking?: ParkingStats;
}

/** Points lost per official violation (反則), by severity of the Japanese rule. */
const PENALTY_COST: Record<string, number> = { minor: 5, standard: 10, serious: 20 };

interface Cost {
  en: string;
  ja: string;
  pts: number;
  /** Most points this kind of mistake can cost in one test (habits are capped). */
  cap?: number;
}

/** Mistakes that are not (or not always) official violations. Skipped when the same event already brought a penalty. */
const EVENT_COSTS: Partial<Record<string, Cost>> = {
  red_light_violation: { en: 'Ran a red light', ja: '信号無視', pts: 15 },
  stop_sign_violation: { en: 'Did not stop at 止まれ', ja: '一時不停止', pts: 10 },
  railroad_stop_violation: { en: 'Did not stop before the level crossing', ja: '踏切不停止', pts: 15 },
  pedestrian_yield_violation: { en: 'Did not give way to a pedestrian', ja: '歩行者妨害', pts: 12 },
  pedestrian_near_miss: { en: 'Passed a pedestrian too close or too fast', ja: '歩行者への接近・高速通過', pts: 6 },
  turn_without_signal: { en: 'Turned without signalling', ja: '合図不履行（右左折）', pts: 4 },
  lane_change_without_signal: { en: 'Changed lane without signalling', ja: '合図不履行（進路変更）', pts: 4 },
  wrong_side_start: { en: 'Drove on the wrong (right-hand) side', ja: '右側通行', pts: 10 },
  off_road_start: { en: 'Left the road', ja: '車道からはみ出し', pts: 6 },
  tailgating_start: { en: 'Followed too closely', ja: '車間距離不保持', pts: 5 },
  cycle_sidewalk_fast: { en: 'Too fast on the pavement', ja: '歩道での徐行義務違反', pts: 5 },
  headlights_off_in_dark: { en: 'No headlights in the dark', ja: '無灯火', pts: 5 },
  entered_on_yellow: { en: 'Entered the junction on yellow', ja: '黄信号での進入', pts: 2, cap: 8 },
  following_close: { en: 'Gap to the car ahead too short', ja: '車間距離が短い', pts: 2, cap: 10 },
  hard_braking: { en: 'Harsh braking', ja: '急ブレーキ', pts: 2, cap: 10 },
  skid_start: { en: 'Skidded', ja: 'スリップ', pts: 3, cap: 12 },
  high_beam_glare: { en: 'Dazzled oncoming traffic with high beam', ja: 'ハイビームの減光不履行', pts: 2, cap: 6 },
};

/** Expected distance: 2.5 m per second of test (slow, careful driving easily reaches it). */
const MIN_PACE_MPS = 2.5;

export function gradeOf(score: number): string {
  if (score >= 95) return 'A+';
  if (score >= 90) return 'A';
  if (score >= 80) return 'B';
  if (score >= 70) return 'C';
  if (score >= 60) return 'D';
  if (score >= 40) return 'E';
  return 'F';
}

export function verdictOf(score: number): TestVerdict {
  return score >= 80 ? 'ready' : score >= 60 ? 'almost' : 'not_ready';
}

export function scoreDrive(
  events: readonly BehaviourEvent[],
  info: { durationS: number; drivenS: number; distanceM: number; endReason: TestEndReason; goal?: GoalOutcome | null; live?: boolean },
): TestResult {
  const penalised = new Set<number>();
  for (const e of events) if (e.type === 'penalty' && typeof e.data.source_event_seq === 'number') penalised.add(e.data.source_event_seq);

  const byKey = new Map<string, TestMistake & { cap: number }>();
  let at = 0;
  const add = (key: string, en: string, ja: string, pts: number, cap = Infinity) => {
    const m = byKey.get(key) ?? { key, en, ja, count: 0, lost: 0, cap, times: [] as number[] };
    m.count++;
    m.times.push(at);
    m.lost = Math.min(m.cap, m.lost + pts);
    byKey.set(key, m);
  };

  let violations = 0;
  let collisions = 0;
  for (const e of events) {
    at = e.sim_time_s;
    if (e.type === 'penalty') {
      violations++;
      const code = String(e.data.rule_code ?? 'violation');
      add(`p:${code}`, String(e.data.rule_en ?? code), String(e.data.rule_ja ?? code), PENALTY_COST[String(e.data.severity)] ?? 10);
      continue;
    }
    if (penalised.has(e.seq)) continue;
    if (e.type === 'collision') {
      collisions++;
      const what = String(e.data.obstacle_type ?? '');
      const impact = Number(e.data.impact_speed_mps ?? e.speed_mps ?? 0);
      if (what === 'pedestrian') add('hit_pedestrian', 'Hit a pedestrian', '歩行者との接触', 35);
      else if (impact < 1.5) add('bump', 'Light bump', '軽い接触', 3);
      else if (what === 'vehicle' || what === 'police_vehicle') add('hit_vehicle', 'Collided with a vehicle', '車両との衝突', 15);
      else add('hit_object', 'Hit an object (pole, wall, kerb…)', '物との衝突（電柱・壁など）', 8);
      continue;
    }
    if (e.type === 'safety_check' && e.data.done === false) {
      add('safety_check', 'No shoulder check before turning / changing lane', '巻き込み確認・後方確認なし', 3, 12);
      continue;
    }
    const c = EVENT_COSTS[e.type];
    if (c) add(e.type, c.en, c.ja, c.pts, c.cap);
  }

  const goal = info.goal ?? null;
  const set = (key: string, en: string, ja: string, lost: number) => {
    if (lost > 0) byKey.set(key, { key, en, ja, count: 1, lost, cap: lost, times: [] });
  };
  if (goal && !goal.reached && !info.live && (info.endReason === 'time' || info.endReason === 'quit')) {
    const p = goal.parking;
    if (goal.kind === 'park' && p?.reachedBay) {
      set('not_parked', 'Reached the car park but did not park in the bay', '駐車場に着いたが枠内に駐車できなかった', 15);
    } else {
      // Up to 30 points for the share of the route not driven.
      const left = Math.max(0, Math.min(1, goal.remainingM / Math.max(goal.routeM, 1)));
      set('goal_missed', 'Did not reach the goal in time', '時間内に目的地に到着できなかった', Math.max(8, Math.round(30 * left)));
    }
  }
  const pk = goal?.parking;
  if (pk?.parked) {
    if (pk.shunts > 2) set('park_shunts', `Too many shunts to park (${pk.shunts} direction changes)`, `切り返しが多い（${pk.shunts}回）`, Math.min(9, 3 * (pk.shunts - 2)));
    if ((pk.offsetM ?? 0) > 0.45) set('park_offset', 'Not centred in the bay', '枠の中央に止められていない', 4);
    if ((pk.angleDeg ?? 0) > 6) set('park_angle', 'Parked at an angle to the lines', '枠に対して斜めに駐車', 3);
    if (pk.requireReverse && pk.reversedIn === false) set('park_direction', 'Drove into the garage forwards instead of reversing in', '方向変換で前進のまま車庫に入れた', 4);
    if ((pk.timeS ?? 0) > 90) set('park_slow', 'Took a long time to park', '駐車に時間がかかった', 3);
  }

  // Standing still is not driving well: too short a distance for the time costs up to 30 points.
  const expected = MIN_PACE_MPS * Math.min(info.durationS, Math.max(info.drivenS, 1));
  if (!goal && info.endReason === 'time' && info.distanceM < expected) {
    const lost = Math.round(30 * (1 - info.distanceM / expected));
    if (lost > 0) byKey.set('too_little', { key: 'too_little', en: 'Drove too little to judge', ja: '走行距離が短すぎる', count: 1, lost, cap: lost, times: [] });
  }

  const mistakes = [...byKey.values()].map(({ cap: _cap, ...m }) => m).sort((a, b) => b.lost - a.lost);
  let score = Math.max(0, 100 - mistakes.reduce((s, m) => s + m.lost, 0));
  if (info.endReason === 'wrecked') score = Math.min(score, 25);
  if (info.endReason === 'arrested') score = Math.min(score, 15);
  score = Math.round(score);
  return {
    score,
    grade: gradeOf(score),
    verdict: verdictOf(score),
    endReason: info.endReason,
    durationS: info.durationS,
    drivenS: info.drivenS,
    distanceM: info.distanceM,
    mistakes,
    violations,
    collisions,
    goal,
  };
}

/** The running test inside the engine: a countdown in simulation time. */
export class SkillTest {
  status: 'active' | 'done' = 'active';
  endReason: TestEndReason = 'time';
  endedAt: number | null = null;

  constructor(
    readonly durationS: number,
    readonly startTime = 0,
  ) {}

  timeLeft(simTime: number): number {
    const end = this.endedAt ?? simTime;
    return Math.max(0, this.durationS - (end - this.startTime));
  }

  /** Returns true on the step the time runs out. */
  update(simTime: number): boolean {
    if (this.status !== 'active') return false;
    if (simTime - this.startTime >= this.durationS) {
      this.end('time', this.startTime + this.durationS);
      return true;
    }
    return false;
  }

  end(reason: TestEndReason, simTime: number): void {
    if (this.status !== 'active') return;
    this.status = 'done';
    this.endReason = reason;
    this.endedAt = simTime;
  }

  drivenS(simTime: number): number {
    return (this.endedAt ?? simTime) - this.startTime;
  }
}

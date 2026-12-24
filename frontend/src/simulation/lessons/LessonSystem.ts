import { teaching } from './coach';
import { type LessonDef, type LessonStep, type Say, type Rank, rankFor } from './lessons';
import type { CourseGeometry } from '../course/CourseGeometry';
import type { MapDef, ParkingBayDef } from '../maps/types';
import { HABIT_AT, reviewBehaviour, type BehaviourReview } from './behaviour';
import type { BehaviourEvent } from '../telemetry/types';
import { type Vec2, forwardFromYaw, leftFromYaw, wrapAngle, MS_TO_KMH } from '../../utils/math';

export interface Deduction {
  simTime: number;
  points: number;
  ja: string;
  en: string;
  /** What kind of fault it was (event type), for the judgement of the driver's behaviour. */
  key?: string;
}

export interface LessonCar {
  pos: Vec2;
  yaw: number;
  vx: number;
  speed: number;
  indicator: 'left' | 'right' | null;
  gear: 'D' | 'R' | 'N';
  /** Body box corners (for parking checks). */
  corners: Vec2[];
}

const PRAISE: Say[] = [
  { ja: 'いいですね。', en: 'Nice.' },
  { ja: 'その調子です。', en: 'That’s the way.' },
  { ja: '上手ですよ。', en: 'Well driven.' },
];

export type LessonStatus = 'active' | 'passed' | 'failed';

/**
 * Runs one lesson: tracks the current step, speaks instructions (via the
 * `onSay` callback), checks completion, and deducts points from behavioural
 * events in the style of the Japanese skill test.
 */
export class LessonSystem {
  stepIndex = 0;
  score = 100;
  status: LessonStatus = 'active';
  readonly deductions: Deduction[] = [];
  failReason = '';
  failReasonJa = '';
  /** Latest message (instruction or feedback) for the UI. */
  message: Say;
  messageKind: 'instruction' | 'feedback' | 'result' = 'instruction';
  private stepTime = 0;
  private hold = 0;
  private hill = { stopped: false, stopS: 0, rolled: 0, minS: Infinity };
  private course = { entered: false, maxS: 0 };
  private park = { stillFor: 0, reversals: 0, lastGear: 'D' as 'D' | 'R' };
  private indicated = false;
  /** Driving time since the lesson started (challenges are timed on it). */
  elapsed = 0;
  /** Challenge rank once passed. */
  rank: Rank | null = null;
  started = false;

  constructor(
    readonly def: LessonDef,
    private readonly map: MapDef,
    private readonly courseGeo: CourseGeometry,
    private readonly onSay: (s: Say, kind: 'instruction' | 'feedback' | 'warning' | 'result') => void,
  ) {
    this.message = this.opening;
  }

  /** The instructor's greeting, what today is about, and the first instruction. */
  private get opening(): Say {
    const first = this.def.steps[0].say;
    const hi = this.def.intro;
    return hi ? { ja: `${hi.ja}${first.ja}`, en: `${hi.en} ${first.en}` } : first;
  }

  get step(): LessonStep | null {
    return this.def.steps[this.stepIndex] ?? null;
  }

  /** Point the driver should head for (beacon / map marker), if any. */
  target(): Vec2 | null {
    const s = this.step;
    if (!s) return null;
    switch (s.kind) {
      case 'goto':
      case 'stop_at':
        return s.target;
      case 'indicate':
        return s.before;
      case 'park':
        return this.bay(s.bayId)?.center ?? null;
      case 'course':
      case 'hill_start': {
        const p = this.map.coursePieces?.find((c) => c.id === s.courseId);
        return p ? p.points[p.points.length - 1] : null;
      }
      case 'rail': {
        return null;
      }
      default:
        return null;
    }
  }

  start(): void {
    this.started = true;
    this.say(this.opening, 'instruction');
  }

  // Numbers that change go in brackets: they are shown but not spoken, so every line has a recording.
  private say(s: Say, kind: 'instruction' | 'feedback' | 'warning' | 'result') {
    this.message = s;
    this.messageKind = kind === 'warning' ? 'feedback' : kind;
    this.onSay(s, kind);
  }

  private bay(id: string): ParkingBayDef | undefined {
    return this.map.parkingBays?.find((b) => b.id === id);
  }

  private deduct(simTime: number, points: number, ja: string, en: string, speak = true, key = this.faultKey): Deduction {
    const d: Deduction = { simTime, points, ja, en, key };
    this.deductions.push(d);
    this.score = Math.max(0, this.score - points);
    const times = this.deductions.filter((o) => o.key === key).length;
    // The instructor notices when the same thing keeps happening, and says so in time to put it right.
    const again: Say = this.def.challenge || times < 2 ? { ja: '', en: '' }
      : times < HABIT_AT ? { ja: 'これで2回目です。次は気をつけましょう。', en: ' That is the second time, so please watch it.' }
      : { ja: '何度も続いているので、この教習はもう一度練習しましょう。', en: ' This keeps happening, so we will practise this lesson once more.' };
    // Name the mistake, then teach how to do it right. A test only names it.
    const how = this.teach && !this.def.challenge && this.def.stage !== '検定' && times < HABIT_AT ? teaching(key, this.limitKmh)?.how : undefined;
    if (speak) this.say({ ja: `${ja}${this.def.challenge ? `（${points}点減点）。` : `。${how?.ja ?? ''}${again.ja}`}`, en: `${en}${this.def.challenge ? ` (minus ${points})` : ''}.${how ? ` ${how.en}` : ''}${again.en}` }, 'warning');
    if (this.def.passScore >= 100 && this.status === 'active') this.fail(simTime, `${ja}（ノーミス失敗）`, `${en} (no-mistake run over)`);
    return d;
  }

  /** A deduction from outside the step logic (e.g. the start-up routine done out of order). */
  penalise(simTime: number, points: number, ja: string, en: string): Deduction | null {
    if (this.status !== 'active') return null;
    return this.deduct(simTime, points, ja, en, false);
  }

  private fail(simTime: number, ja: string, en: string): void {
    if (this.status !== 'active') return;
    this.status = 'failed';
    this.failReason = en;
    this.failReasonJa = ja;
    this.deductions.push({ simTime, points: this.score, ja: `${ja}（検定中止）`, en: `${en} (test stopped)` });
    this.score = 0;
    const how = this.teach && this.def.stage !== '検定' ? teaching(this.faultKey, this.limitKmh)?.how : undefined;
    this.say({ ja: `${ja}。${how?.ja ?? ''}ここで終了です。`, en: `${en}.${how ? ` ${how.en}` : ''} The lesson ends here.` }, 'result');
  }

  /** How the student drove, area by area. */
  get review(): BehaviourReview {
    return reviewBehaviour(this.deductions);
  }

  private faultKey = 'control';
  /** Explain each mistake, not only name it (Options → Instructor). */
  teach = true;
  private limitKmh = 0;
  /** Faults that are still going on (over the limit, too close…) and when they were last counted. */
  private ongoing = new Map<string, { t: number; ja: string; en: string; points: number }>();

  /** Feed behavioural events; returns a deduction if one was applied. */
  onEvent(e: BehaviourEvent): Deduction | null {
    if (e.type.endsWith('_end')) this.ongoing.delete(e.type.replace(/_end$/, '_start'));
    this.faultKey = e.type;
    if (e.type === 'speeding_start') this.limitKmh = Number(e.data.speed_limit_kmh);
    const d = this.judge(e);
    this.faultKey = 'control';
    if (d && e.type.endsWith('_start')) this.ongoing.set(e.type, { t: e.sim_time_s, ja: d.ja, en: d.en, points: d.points });
    return d;
  }

  /** A fault that simply goes on counts again every 8 seconds: driving like that is a habit, not a slip. */
  private countOngoing(simTime: number): void {
    for (const [key, o] of this.ongoing) {
      if (simTime - o.t < 8) continue;
      o.t = simTime;
      this.deduct(simTime, o.points, `${o.ja}（続いています）`, `${o.en} (still going on)`, true, key);
    }
  }

  private judge(e: BehaviourEvent): Deduction | null {
    if (this.status !== 'active' || !this.started) return null;
    const t = e.sim_time_s;
    switch (e.type) {
      case 'lane_change':
        if (this.step?.kind === 'lane_change' && e.data.direction === this.step.side) this.laneChanged = true;
        return null;
      case 'wheel_off_course':
        return this.deduct(t, 20, `脱輪（${e.data.course_ja}）`, `Wheel off the course (${e.data.course_ja})`);
      case 'wheel_touch_edge':
        return this.deduct(t, 5, '縁石に接触', 'Touched the kerb');
      case 'collision':
        if (e.data.obstacle_type === 'pole') return this.deduct(t, 10, 'ポールに接触', 'Touched a pole');
        if (Number(e.data.impact_speed_mps) > 0.5) {
          this.fail(t, '接触事故', 'Collision');
          return null;
        }
        return null;
      case 'red_light_violation':
        this.fail(t, '信号無視', 'Ran a red light');
        return null;
      case 'railroad_stop_violation':
        this.fail(t, '踏切不停止', 'Did not stop at the level crossing');
        return null;
      case 'stop_sign_violation':
        return this.deduct(t, 20, '一時不停止', 'Did not stop at 止まれ');
      case 'turn_without_signal':
      case 'lane_change_without_signal':
        return this.deduct(t, 5, '合図不履行', 'No indicator');
      case 'speeding_start':
        return this.deduct(t, 10, '速度超過', 'Over the speed limit');
      case 'tailgating_start':
        return this.deduct(t, 10, `車間距離不保持（${e.data.guide_m}m以上あけましょう）`, `Too close to the car in front (keep at least ${e.data.guide_m} m)`);
      case 'following_close':
        return this.deduct(t, 3, `車間距離が短い（${e.data.guide_m}m以上あけましょう）`, `Gap to the car in front too short (keep at least ${e.data.guide_m} m)`);
      case 'off_road_start':
        return this.deduct(t, 10, '路外への逸脱', 'Left the road');
      case 'wrong_side_start':
        return this.deduct(t, 20, '通行区分違反', 'Wrong side of the road');
      case 'hard_braking':
        if (this.step?.kind === 'emergency_stop' || this.sinceEmergency < 5) return null; // asked for
        return this.deduct(t, 5, '急ブレーキ', 'Harsh braking');
      case 'pedestrian_yield_violation':
        return this.deduct(t, 20, '歩行者妨害', 'Did not give way to a pedestrian');
      case 'safety_check':
        if (e.data.done) {
          this.say(
            {
              ja: '安全確認よし。',
              en: 'Good — you checked over your shoulder.',
            },
            'feedback',
          );
          return null;
        }
        return e.data.check === 'left_turn_shoulder'
          ? this.deduct(t, 5, '巻き込み確認なし（左折前に Z で左後方を確認）', 'No left shoulder check before turning left (hold Z)')
          : this.deduct(t, 5, '進路変更の目視なし', `No shoulder check before changing lanes (hold ${e.data.side === 'left' ? 'Z' : 'X'})`);
      case 'headlights_off_in_dark':
        return this.deduct(t, 10, '無灯火（ライトをつけましょう：L キー）', 'Driving in the dark without headlights (press L)');
      case 'high_beam_glare':
        return this.deduct(t, 5, '減光しない（対向車にはロービーム：K キー）', 'High beam dazzled an oncoming car (press K)');
    }
    return null;
  }

  update(dt: number, simTime: number, car: LessonCar): void {
    if (this.status !== 'active') return;
    this.countOngoing(simTime);
    if (this.status !== 'active') return;
    const s = this.step;
    if (!s) return;
    this.stepTime += dt;
    this.sinceEmergency += dt;
    this.elapsed += dt;
    let done = false;
    const dist = (p: Vec2) => Math.hypot(p.x - car.pos.x, p.z - car.pos.z);
    switch (s.kind) {
      case 'goto':
        done = dist(s.target) < (s.radius ?? 5);
        break;
      case 'speed': {
        const kmh = car.speed * MS_TO_KMH;
        this.hold = kmh >= s.minKmh && kmh <= s.maxKmh ? this.hold + dt : 0;
        done = this.hold >= s.holdS;
        break;
      }
      case 'stop_at': {
        if (car.speed < 0.2 && this.stepTime > 1) {
          const d = dist(s.target);
          if (d < s.tolerance + 6) {
            done = true;
            if (d > s.tolerance) this.deduct(simTime, 5, '停止位置不良', `Stopped off the mark (${d.toFixed(1)} m)`);
            else this.say({ ja: `停止位置ぴったりです（誤差${d.toFixed(1)}m）。`, en: `Good stop, right at the mark (${d.toFixed(1)} m).` }, 'feedback');
          }
        }
        break;
      }
      case 'indicate': {
        if (car.indicator === s.side) this.indicated = true;
        if (dist(s.before) < (s.radius ?? 6)) {
          if (!this.indicated) this.deduct(simTime, 5, '合図が遅い', 'Indicator too late', true, 'turn_without_signal');
          done = true;
        }
        break;
      }
      case 'course': {
        const hit = this.courseGeo.locate(car.pos);
        if (hit && hit.piece.id === s.courseId) {
          this.course.entered = true;
          this.course.maxS = Math.max(this.course.maxS, hit.s);
        }
        const line = this.map.coursePieces?.find((c) => c.id === s.courseId);
        const len = line ? polyLength(line.points) : 0;
        done = this.course.entered && this.course.maxS > len - 2 && (!hit || hit.piece.id !== s.courseId);
        break;
      }
      case 'hill_start': {
        const hit = this.courseGeo.locate(car.pos);
        const piece = this.map.coursePieces?.find((c) => c.id === s.courseId);
        if (hit && piece?.hill && hit.piece.id === s.courseId) {
          const onSlope = hit.s > piece.hill.up0 + 3 && hit.s < piece.hill.up1 - 2;
          if (!this.hill.stopped && onSlope && car.speed < 0.15) {
            this.hill = { stopped: true, stopS: hit.s, rolled: 0, minS: hit.s };
            this.say({ ja: '停止しました。後退しないように発進してください。', en: 'Stopped. Now pull away without rolling back.' }, 'feedback');
          }
          if (this.hill.stopped) {
            this.hill.minS = Math.min(this.hill.minS, hit.s);
            const rolled = this.hill.stopS - this.hill.minS;
            if (rolled > 0.5 && this.hill.rolled === 0) {
              this.hill.rolled = rolled;
              this.deduct(simTime, rolled > 1 ? 20 : 10, '坂道で後退', `Rolled back (${rolled.toFixed(1)} m)`);
            }
            if (rolled > 2) this.fail(simTime, '坂道で大きく後退', 'Rolled back more than 2 m');
          }
          if (!this.hill.stopped && hit.s > piece.hill.up1) {
            this.deduct(simTime, 10, '坂道で停止しなかった', 'Did not stop on the slope');
            this.hill.stopped = true;
            this.hill.stopS = hit.s;
            this.hill.minS = hit.s;
          }
          done = this.hill.stopped && hit.s > piece.hill.down0;
        }
        break;
      }
      case 'lane_change':
        done = this.laneChanged;
        break;
      case 'emergency_stop': {
        const m = this.emergency;
        if (!m.at) {
          m.fast = car.speed * MS_TO_KMH >= s.minKmh ? m.fast + dt : 0;
          if (m.fast > 0.8) {
            m.at = { ...car.pos };
            this.say({ ja: 'ブレーキ！', en: 'Brake!' }, 'feedback');
          }
        } else if (car.speed < 0.2) {
          const d = dist(m.at);
          if (d > s.withinM) this.deduct(simTime, d > s.withinM * 1.5 ? 40 : 20, `停止距離が長すぎます（${d.toFixed(0)}m、目標${s.withinM}m以内）`, `Took too far to stop (${d.toFixed(0)} m, aim: within ${s.withinM} m)`);
          else this.say({ ja: `しっかり止まりました（${d.toFixed(0)}m）。とても良い反応です。`, en: `You stopped well (${d.toFixed(0)} m). Very good reaction.` }, 'feedback');
          this.sinceEmergency = 0;
          done = true;
        }
        break;
      }
      case 'rail':
        // Completed by the railroad_stop_compliance event (see onRail).
        done = this.railDone;
        break;
      case 'park': {
        const bay = this.bay(s.bayId);
        if (!bay) {
          done = true;
          break;
        }
        if (car.gear !== 'N' && car.gear !== this.park.lastGear) {
          this.park.reversals++;
          this.park.lastGear = car.gear;
        }
        const inside = car.corners.every((c) => insideBay(c, bay, 0.05));
        const yawErr = Math.abs(wrapAngle(car.yaw - bay.yaw));
        const aligned = Math.min(yawErr, Math.PI - yawErr) < 0.17;
        const facingOk = s.facing === 'any' || bayFacingOut(car.yaw, bay);
        this.park.stillFor = inside && aligned && facingOk && car.speed < 0.1 ? this.park.stillFor + dt : 0;
        if (this.park.stillFor > 1) {
          done = true;
          // 切り返し: more than 3 direction changes counts as extra manoeuvres.
          const extra = Math.max(0, Math.floor((this.park.reversals - 2) / 2));
          if (extra > 0) this.deduct(simTime, 5 * extra, `切り返しが多すぎます（${extra}回）`, `Too many extra manoeuvres (${extra})`);
          else this.say({ ja: 'きれいに入りました。', en: 'Neatly parked.' }, 'feedback');
        }
        break;
      }
    }
    if (done) this.next(simTime);
  }

  private praisedAt = 0;
  private laneChanged = false;
  private emergency: { fast: number; at: Vec2 | null } = { fast: 0, at: null };
  private sinceEmergency = Infinity;
  /** Mark of the 学科 questions after the drive: 5 points off per wrong answer. A lesson needs more right than wrong, a test 90%. */
  applyQuiz(wrong: number, total: number): void {
    if (this.status !== 'passed' || !wrong) return;
    this.deductions.push({ simTime: 0, points: Math.min(this.score, wrong * 5), ja: `学科の誤答 ${wrong}問`, en: `${wrong} wrong answer${wrong > 1 ? 's' : ''} in the questions` });
    this.score = Math.max(0, this.score - wrong * 5);
    const test = this.def.stage === '検定';
    const poor = test ? wrong > total * 0.1 : wrong > total / 2;
    if (!poor && (!test || this.score >= this.def.passScore)) return;
    this.status = 'failed';
    this.failReason = poor ? `Only ${total - wrong} of ${total} questions right (${test ? '90%' : 'more than half'} needed)` : `Score ${this.score} below ${this.def.passScore}`;
    this.failReasonJa = poor ? `学科：${total}問中${total - wrong}問正解（${test ? '90%以上' : '半分以上の正解'}で合格）` : `得点 ${this.score} 点（合格は ${this.def.passScore} 点以上）`;
  }

  private railDone = false;
  onRail(compliant: boolean): void {
    const s = this.step;
    if (s?.kind === 'rail' && compliant) this.railDone = true;
  }

  private next(simTime: number): void {
    this.stepIndex++;
    this.stepTime = 0;
    this.hold = 0;
    this.indicated = false;
    this.railDone = false;
    this.laneChanged = false;
    this.emergency = { fast: 0, at: null };
    this.course = { entered: false, maxS: 0 };
    this.park = { stillFor: 0, reversals: 0, lastGear: 'D' };
    this.hill = { stopped: false, stopS: 0, rolled: 0, minS: Infinity };
    const s = this.step;
    if (s) {
      // A kind word after every other step driven without a mistake.
      const clean = this.deductions.length === this.praisedAt;
      this.praisedAt = this.deductions.length;
      const praise = clean && this.stepIndex % 2 === 0 && this.messageKind !== 'feedback' && this.def.stage !== '検定' ? PRAISE[(this.stepIndex / 2) % PRAISE.length] : null;
      if (praise) {
        this.say({ ja: `${praise.ja}${s.say.ja}`, en: `${praise.en} ${s.say.en}` }, 'instruction');
        return;
      }
      // Give feedback a moment to be heard before the next instruction.
      setTimeoutSafe(() => this.say(s.say, 'instruction'), this.messageKind === 'feedback' ? 1800 : 0);
      return;
    }
    // Challenges go by points, lessons by the driver's behaviour, and the two tests by both.
    const byPoints = !!this.def.challenge || this.def.stage === '検定';
    const retake = !this.def.challenge && this.review.retake;
    this.status = !retake && (!byPoints || this.score >= this.def.passScore) ? 'passed' : 'failed';
    if (retake) {
      this.failReason = 'The same rules were broken again and again, so this lesson has to be taken once more';
      this.failReasonJa = '同じ違反や誤りが繰り返されたため、もう一度この教習を受けましょう';
      this.say({ ja: 'お疲れさまでした。繰り返しの多かったところを、もう一度一緒に練習しましょう。', en: 'Thank you. Some things kept going wrong, so let’s take this lesson together once more.' }, 'result');
      return;
    }
    if (this.status === 'failed') {
      this.failReason = `Score ${this.score} below ${this.def.passScore}`;
      this.failReasonJa = `得点 ${this.score} 点（合格は ${this.def.passScore} 点以上）`;
    }
    if (this.status === 'passed' && this.def.challenge) this.rank = rankFor(this.score, this.elapsed, this.def.challenge.parS);
    const t = this.elapsed.toFixed(1);
    this.say(
      this.rank
        ? { ja: `ゴール！ ランク${this.rank}です（${t}秒、${this.score}点）。`, en: `Finish! Rank ${this.rank} (${t} s, ${this.score} points).` }
        : this.status === 'passed' && !byPoints
        ? { ja: 'お疲れさまでした。安全な運転でした。合格です。', en: 'Well done. You drove safely, and you have passed.' }
        : this.status === 'passed'
        ? { ja: `お疲れさまでした。合格です（${this.score}点）。`, en: `Well done, you have passed (${this.score} points).` }
        : { ja: `お疲れさまでした。今回は不合格です（${this.score}点）。`, en: `Not a pass this time (${this.score} points).` },
      'result',
    );
    void simTime;
  }

  static corners(pos: Vec2, yaw: number, length: number, width: number, centreOffset: number): Vec2[] {
    const f = forwardFromYaw(yaw);
    const l = leftFromYaw(yaw);
    const c = { x: pos.x + f.x * centreOffset, z: pos.z + f.z * centreOffset };
    const out: Vec2[] = [];
    for (const [su, sv] of [
      [1, 1],
      [1, -1],
      [-1, -1],
      [-1, 1],
    ]) {
      out.push({ x: c.x + f.x * su * (length / 2) + l.x * sv * (width / 2), z: c.z + f.z * su * (length / 2) + l.z * sv * (width / 2) });
    }
    return out;
  }
}

function polyLength(pts: Vec2[]): number {
  let L = 0;
  for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
  return L;
}

export function insideBay(p: Vec2, bay: ParkingBayDef, margin = 0): boolean {
  const f = forwardFromYaw(bay.yaw);
  const l = leftFromYaw(bay.yaw);
  const dx = p.x - bay.center.x;
  const dz = p.z - bay.center.z;
  return Math.abs(dx * f.x + dz * f.z) <= bay.length / 2 + margin && Math.abs(dx * l.x + dz * l.z) <= bay.width / 2 + margin;
}

/** For garages: the car's nose points out of the bay (i.e. it was reversed in). */
function bayFacingOut(carYaw: number, bay: ParkingBayDef): boolean {
  // Garages open towards −Z of their long axis (towards the practice lane at lower z).
  const out = bay.yaw + Math.PI;
  return Math.abs(wrapAngle(carYaw - out)) < 0.3;
}

function setTimeoutSafe(fn: () => void, ms: number) {
  if (ms <= 0 || typeof setTimeout === 'undefined') fn();
  else setTimeout(fn, ms);
}

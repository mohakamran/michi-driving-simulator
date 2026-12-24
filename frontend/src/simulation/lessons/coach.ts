import type { Vec2 } from '../../utils/math';
import type { SimulationEngine } from '../engine/SimulationEngine';
import type { CrossingLink } from '../pedestrians/PedestrianSystem';

/**
 * The instructor's teaching: what to say when a rule is broken, and a word of warning before it is.
 * The Mac game in C++ has the same sentences (michi-cpp/src/sim/coach.cpp), so both use the same recordings.
 */
export interface Line {
  ja: string;
  en: string;
}
/** What was wrong and how to do it right. `what` names the fault (free driving), `how` teaches. */
export interface Teaching {
  what: Line;
  how: Line;
}

const row = (whatJa: string, whatEn: string, howJa: string, howEn: string): Teaching => ({ what: { ja: whatJa, en: whatEn }, how: { ja: howJa, en: howEn } });
const ROWS: Record<string, Teaching> = {
  red_light_violation: row('信号無視です。', 'You ran a red light.', '赤信号では、停止線の手前で必ず止まります。', 'At a red light, always stop before the line.'),
  stop_sign_violation: row('一時停止をしていません。', 'You did not stop at the stop sign.', 'タイヤを完全に止めて、左右を確認してから進みましょう。', 'Bring the car to a full stop, look both ways, and then go.'),
  railroad_stop_violation: row('踏切の前で止まっていません。', 'You did not stop at the level crossing.', '踏切の前では必ず止まって、左右の安全を確かめます。', 'Always stop before the crossing and check both ways.'),
  tailgating_start: row('前の車に近すぎます。', 'You are too close to the car in front.', 'アクセルを戻して、間をあけましょう。', 'Ease off and let the gap grow.'),
  following_close: row('車間距離が短いです。', 'The gap in front is getting short.', '少し間をあけましょう。', 'Drop back a little.'),
  off_road_start: row('道路から出ています。', 'You are off the road.', 'ゆっくり道路に戻りましょう。', 'Slow down and steer gently back onto the road.'),
  wrong_side_start: row('反対側を走っています。', 'You are on the wrong side.', '日本は左側通行です。すぐに左側に戻りましょう。', 'In Japan we drive on the left. Move back to the left now.'),
  turn_without_signal: row('合図がありませんでした。', 'You did not signal.', '曲がる30メートル手前で合図を出しましょう。', 'Signal 30 metres before you turn.'),
  lane_change_without_signal: row('合図がありませんでした。', 'You did not signal.', '進路を変える3秒前に合図を出しましょう。', 'Signal 3 seconds before you change lanes.'),
  pedestrian_yield_violation: row('歩行者に道をゆずっていません。', 'You did not give way to a pedestrian.', '横断歩道では、歩行者がいつも先です。手前で止まって待ちましょう。', 'People at a crossing always go first. Stop before it and wait.'),
  pedestrian_near_miss: row('歩行者に近すぎます。', 'That was too close to a pedestrian.', '人のそばでは速度を落として、間をあけましょう。', 'Slow down near people and leave them plenty of room.'),
  hard_braking: row('急ブレーキです。', 'That was harsh braking.', '先をよく見て、早めにやさしくブレーキを踏みましょう。', 'Look well ahead, and brake early and gently.'),
  headlights_off_in_dark: row('ライトがついていません。', 'Your headlights are off.', '暗いときは、必ずライトをつけましょう。', 'Always switch your headlights on in the dark.'),
  high_beam_glare: row('ハイビームのままです。', 'Your high beam is still on.', '対向車がまぶしくないように、ロービームにしましょう。', 'Dip your lights so you do not dazzle the other driver.'),
  wheel_off_course: row('脱輪しました。', 'A wheel went off the course.', '後ろのタイヤは内側を通ります。もう少し大きく、ゆっくり回りましょう。', 'The back wheels cut the corner. Turn a little wider and slower.'),
  wheel_touch_edge: row('縁石に当たりました。', 'You touched the kerb.', 'もう少しゆっくり進みましょう。', 'Go a little slower.'),
  collision: row('ぶつかりました。', 'You have hit something.', 'いったん止まって、落ち着いてからやり直しましょう。', 'Stop, stay calm, and then try again.'),
  safety_check: row('目で確認していません。', 'You did not look over your shoulder.', '鏡に映らないところがあります。必ず目で確認しましょう。', 'The mirrors do not show everything. Always look with your own eyes.'),
  walk_on_red: row('赤信号で渡っています。', 'You are crossing on red.', '歩く人も信号を守ります。青になってから渡りましょう。', 'Walkers must obey the signal too. Cross only when it is green.'),
  walk_on_flash: row('青の点滅で渡り始めました。', 'You started on a flashing green.', '点滅したら、次の青まで待ちましょう。', 'When it flashes, wait for the next green.'),
  walk_off_crossing: row('ここは横断歩道ではありません。', 'This is not a crossing.', '近くの横断歩道を渡りましょう。', 'Use the crosswalk nearby.'),
  cycle_sidewalk_fast: row('歩道では速すぎます。', 'Too fast for the pavement.', '歩道では、歩く速さで走りましょう。', 'On the pavement, ride at walking pace.'),
};
const EARLY = {
  red: { ja: '赤信号です。ブレーキを踏んで、停止線で止まりましょう。', en: 'The light is red. Brake now, and stop at the line.' },
  stop: { ja: '一時停止です。停止線で完全に止まりましょう。', en: 'Stop sign ahead. Come to a full stop at the line.' },
  crossing: { ja: '横断歩道に人がいます。止まって待ちましょう。', en: 'Someone is at the crossing. Slow down and wait for them.' },
  indicator: { ja: '合図が出たままです。', en: 'Your indicator is still on.' },
  handbrake: { ja: '駐車ブレーキがかかっています。', en: 'The parking brake is on.' },
  walk_red: { ja: '赤信号です。青になるまで待ちましょう。', en: 'The signal is red. Wait for the green man.' },
} satisfies Record<string, Line>;

export function teaching(key: string, limitKmh = 0): Teaching | null {
  if (key === 'speeding_start')
    return row('速度超過です。', 'You are over the speed limit.', `ここの制限速度は${limitKmh}キロです。アクセルを戻して、速度を落としましょう。`, `The limit here is ${limitKmh} km/h. Ease off the accelerator and slow down.`);
  return ROWS[key] ?? null;
}
/** Every sentence above, for recording the voice (scripts/voice-lines.mjs). */
export const coachLines = (): Line[] => [
  ...Object.values(EARLY),
  ...[...Object.values(ROWS), ...[20, 30, 40, 50, 60].map((n) => teaching('speeding_start', n)!)].flatMap((t) => [t.what, t.how]),
];

export const both = (t: Teaching): Line => ({ ja: t.what.ja + t.how.ja, en: `${t.what.en} ${t.how.en}` });

/** On foot: the crossing you stand at or walk on. */
interface Kerb {
  link: CrossingLink | null;
  /** Metres to the crossing; 0 on it. */
  away: number;
}
const along = (a: Vec2, b: Vec2) => a.x * b.x + a.z * b.z;
const across = (a: Vec2, b: Vec2) => Math.abs(a.x * b.z - a.z * b.x);
const WALK_RANGE = 45;

export class Coach {
  private readonly said = new Map<string, number>();
  private lastAny = -99;
  private signalOdo = 0;
  private onCrossing = false;
  private onRoad = false;
  constructor(private readonly engine: SimulationEngine) {}

  /** Not the same thing again and again. */
  may(key: string, gap: number): boolean {
    const now = this.engine.simTime;
    if (now - (this.said.get(key) ?? -Infinity) < gap) return false;
    this.said.set(key, now);
    return true;
  }

  /** Free driving: what to say about something that has just happened, if it is worth saying again. */
  advise(type: string, data: Record<string, unknown> = {}): Line | null {
    if (type === 'collision' && !(Number(data.impact_speed_mps) > 0.5)) return null;
    if (type === 'safety_check' && data.done) return null;
    const t = teaching(type, Number(data.speed_limit_kmh));
    const gap = type === 'speeding_start' ? 11 : type === 'following_close' ? 30 : type === 'safety_check' ? 60 : type === 'walk_off_crossing' ? 25 : 10;
    return t && this.may(type, gap) ? both(t) : null;
  }

  private kerb(p: Vec2): Kerb {
    const best: Kerb = { link: null, away: 99 };
    for (const link of this.engine.pedestrians.links) {
      const c = link.crosswalk;
      const r = { x: p.x - c.center.x, z: p.z - c.center.z };
      if (Math.abs(r.x) > WALK_RANGE || Math.abs(r.z) > WALK_RANGE) continue;
      const out = Math.max(0, across(r, c.roadDir) - c.halfSpan);
      const side = Math.max(0, Math.abs(along(r, c.roadDir)) - c.width / 2 - 0.4);
      const away = Math.hypot(out, side);
      if (away < best.away) Object.assign(best, { link, away });
    }
    return best;
  }

  /** On foot the signals count as well. */
  private walking(): Line | null {
    const e = this.engine;
    const w = e.walker!;
    if (w.shop) return null;
    const { link, away } = this.kerb(w.pos);
    const signal = link && away < 7 ? e.pedestrians.signalFor(link, e.signals, e.simTime) : null;
    const on = away === 0;
    const stepped = on && !this.onCrossing;
    this.onCrossing = on;
    const road = !on && e.network.locate(w.pos).kind === 'road';
    const strayed = road && !this.onRoad && away < WALK_RANGE;
    this.onRoad = road;
    if (stepped && signal === 'dont_walk') return this.advise('walk_on_red');
    if (stepped && signal === 'flash') return this.advise('walk_on_flash');
    if (strayed) return this.advise('walk_off_crossing');
    if (!on && signal === 'dont_walk' && away < 2.5 && Math.abs(w.speed) > 0.4 && this.may('walk_red', 12)) return EARLY.walk_red;
    return null;
  }

  /** Looks ahead a few times a second; returns a warning to speak, or nothing. */
  look(): Line | null {
    const e = this.engine;
    if (e.walker) return this.walking();
    this.onCrossing = this.onRoad = false;
    const now = e.simTime;
    if ((e.startup && !e.startup.complete) || now - this.lastAny < 5) return null;
    const car = e.vehicle;
    const v = Math.hypot(car.vx, car.vy);
    const give = (key: keyof typeof EARLY, gap: number): Line | null => {
      if (!this.may(key, gap)) return null;
      this.lastAny = now;
      return EARLY[key];
    };
    // Would you still stop comfortably if you began to brake a second from now?
    const late = (dist: number) => dist - v < 1 || (v * v) / (2 * (dist - v)) > 2.2;
    if (v > 3 && car.vx > 0) {
      const c = e.upcomingControl();
      if (c && c.distanceM > 1 && late(c.distanceM)) {
        const a = e.network.controlApproaches.find((q) => q.id === c.approachId);
        const arrow = e.indicator === 'right' && a?.signalGroup && e.signals.get(a.intersectionId)?.rightArrow(a.signalGroup, now);
        const line = c.control === 'stop' ? give('stop', 14) : c.aspect === 'red' && !arrow ? give('red', 14) : null;
        if (line) return line;
      }
      const f = { x: Math.sin(car.yaw), z: Math.cos(car.yaw) };
      const p = e.frontPoint();
      for (const link of e.pedestrians.links) {
        const w = link.crosswalk;
        const r = { x: w.center.x - p.x, z: w.center.z - p.z };
        const ahead = along(r, f) - w.width / 2;
        if (ahead < 2 || ahead > 45 || across(r, f) > 6 || !late(ahead) || !e.pedestrians.crosswalkBusy(w.id)) continue;
        const line = give('crossing', 16);
        if (line) return line;
      }
      if (e.lastInput.handbrake && e.lastInput.throttle > 0.2) {
        const line = give('handbrake', 20);
        if (line) return line;
      }
    }
    // An indicator left on after the turn
    if (e.indicator === null || v < 3) this.signalOdo = car.odometer;
    else if (car.odometer - this.signalOdo > 180 && Math.abs(car.yawRate) < 0.05) {
      const line = give('indicator', 25);
      if (line) this.signalOdo = car.odometer;
      return line;
    }
    return null;
  }
}

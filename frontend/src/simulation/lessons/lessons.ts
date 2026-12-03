import type { Vec2 } from '../../utils/math';

/**
 * Instructor-led lessons for the driving-school course. Each lesson is a list
 * of steps; the instructor speaks each step's instruction, and the step
 * completes when its condition is met. Deductions (減点) follow the style of
 * the Japanese skill test (技能検定): start at 100, pass at 70 or more.
 *
 * Course lanes (left-hand traffic): centre road z = −1.75 eastbound / +1.75
 * westbound; x = 0 roads x = +1.75 southbound / −1.75 northbound; x = −60
 * roads x = −58.25 southbound / −61.75 northbound; loop north z = −91.75
 * eastbound / −88.25 westbound; loop south z = +88.25 eastbound / +91.75
 * westbound; loop west x = −128.25 southbound; loop east x = +131.75 southbound.
 */
export type Say = { ja: string; en: string };

export type LessonStep =
  | { kind: 'goto'; say: Say; target: Vec2; radius?: number }
  | { kind: 'speed'; say: Say; minKmh: number; maxKmh: number; holdS: number }
  | { kind: 'stop_at'; say: Say; target: Vec2; tolerance: number }
  | { kind: 'indicate'; say: Say; side: 'left' | 'right'; before: Vec2; radius?: number }
  | { kind: 'course'; say: Say; courseId: string }
  | { kind: 'hill_start'; say: Say; courseId: string }
  | { kind: 'rail'; say: Say; crossingId: string }
  | { kind: 'park'; say: Say; bayId: string; facing: 'any' | 'out' };

export interface LessonDef {
  id: string;
  title: string;
  titleJa: string;
  summary: string;
  summaryJa: string;
  stage: '第1段階' | '第2段階' | '検定' | 'チャレンジ';
  start: { position: Vec2; yaw: number };
  steps: LessonStep[];
  passScore: number;
  /** Other student cars on the course. */
  traffic: 'none' | 'low';
  /** Begin parked with the engine off: the 乗車前の確認 / start-up routine comes first. */
  predrive?: boolean;
  /** Lighting / weather for the lesson (default: day, clear). */
  environment?: { timeOfDay: 'day' | 'dusk' | 'night'; weather: 'clear' | 'rain' | 'fog' };
  /** Challenge: timed and ranked (S / A / B / C) against a par time. */
  challenge?: { parS: number };
  /** Parking challenge level (1 = easiest); listed in its own menu section, in level order. */
  parking?: { level: number };
}

export type Rank = 'S' | 'A' | 'B' | 'C';

/** Rank for a passed challenge: S = perfect score inside par, A = 90+ within 1.3× par, B = 80+, else C. */
export function rankFor(score: number, timeS: number, parS: number): Rank {
  if (score >= 100 && timeS <= parS) return 'S';
  if (score >= 90 && timeS <= parS * 1.3) return 'A';
  if (score >= 80) return 'B';
  return 'C';
}

const E = Math.PI / 2; // facing east
const W = -Math.PI / 2;
const S = 0;

const say = (ja: string, en: string): Say => ({ ja, en });

const HILL_STEPS: LessonStep[] = [
  { kind: 'indicate', side: 'left', before: { x: -102, z: -1.75 }, say: say('坂道に入ります。手前で左の合図を出してください。', 'We will enter the hill. Signal left before the turn.') },
  { kind: 'hill_start', courseId: 'hill', say: say('坂の途中で一度停止し、後退しないように発進してください。', 'Stop part-way up the slope, then pull away without rolling back.') },
  { kind: 'goto', target: { x: -112, z: -88.25 }, radius: 7, say: say('坂を下りたら左折して外周に出てください。', 'After the hill, turn left onto the outer loop.') },
];
const SCURVE_STEPS: LessonStep[] = [
  { kind: 'indicate', side: 'left', before: { x: 34, z: -1.75 }, say: say('S字に入ります。左の合図を出して、速度を落としてください。', 'S-curve ahead. Signal left and slow right down.') },
  { kind: 'course', courseId: 'scurve', say: say('縁石に乗り上げないように、ゆっくり進んでください。', 'Go slowly and keep your wheels off the kerbs.') },
];
const CRANK_STEPS: LessonStep[] = [
  { kind: 'indicate', side: 'right', before: { x: 98, z: 1.75 }, say: say('クランクに入ります。右の合図を出してください。', 'Crank ahead. Signal right.') },
  { kind: 'course', courseId: 'crank', say: say('角の手前で止まれる速度で、内輪差に注意して曲がってください。', 'Creep through each corner and watch the inner rear wheel.') },
];

const BASICS_STEPS: LessonStep[] = [
  { kind: 'speed', minKmh: 20, maxKmh: 30, holdS: 3, say: say('ゆっくり発進して、時速20から30キロで走ってください。', 'Pull away gently and drive at 20–30 km/h.') },
  { kind: 'stop_at', target: { x: -40, z: -1.75 }, tolerance: 2.5, say: say('前方の横断歩道の手前で、停止線に合わせて止まってください。', 'Stop just before the crossing ahead.') },
  { kind: 'indicate', side: 'left', before: { x: -14, z: -1.75 }, say: say('次の信号交差点を左折します。30メートル手前で左の合図。', 'Turn left at the signals ahead. Signal left 30 m before.') },
  { kind: 'goto', target: { x: -1.75, z: -30 }, radius: 6, say: say('信号に従って左折してください。', 'Follow the signal and turn left.') },
  { kind: 'goto', target: { x: -1.75, z: -78 }, radius: 6, say: say('この先の「止まれ」で一時停止します。', 'Stop at the 止まれ line ahead.') },
  { kind: 'goto', target: { x: -30, z: -88.25 }, radius: 7, say: say('安全を確認して左折し、外周に出てください。', 'Check it is clear, then turn left onto the outer loop.') },
];

export const LESSONS: LessonDef[] = [
  {
    id: 'getting-started',
    title: 'Getting in and moving off',
    titleJa: '乗車・発進の手順',
    stage: '第1段階',
    summary: 'The first-day routine: look round the car, seatbelt, brake, engine, D, parking brake, signal, check and pull away. Then a short drive and a smooth stop.',
    summaryJa: '最初の教習：車の周りの確認、シートベルト、ブレーキ、エンジン始動、D、サイドブレーキ、合図と確認、発進。その後、短い走行と停止。',
    start: { position: { x: -115, z: -1.75 }, yaw: E },
    traffic: 'none',
    passScore: 70,
    predrive: true,
    steps: [
      { kind: 'speed', minKmh: 10, maxKmh: 25, holdS: 3, say: say('アクセルをゆっくり踏んで、時速10から25キロで進んでください。', 'Ease onto the throttle and hold 10–25 km/h.') },
      { kind: 'stop_at', target: { x: -73, z: -1.75 }, tolerance: 3, say: say('信号の手前の停止線で、なめらかに止まってください。', 'Make a smooth stop at the line before the signals.') },
      { kind: 'goto', target: { x: -40, z: -1.75 }, radius: 6, say: say('信号が青になったら、安全を確認して直進してください。', 'When the light is green, check both ways and go straight over.') },
    ],
  },

  {
    id: 'basics',
    title: 'Basic operation',
    titleJa: '基本操作・外周',
    stage: '第1段階',
    summary: 'Pull away, hold a steady speed, stop precisely, turn at the signalised crossroads and stop at 止まれ.',
    summaryJa: '発進、一定速度での走行、正確な停止、信号交差点での右左折、止まれでの一時停止。',
    start: { position: { x: -115, z: -1.75 }, yaw: E },
    traffic: 'low',
    passScore: 70,
    steps: BASICS_STEPS,
  },
  {
    id: 'intersections',
    title: 'Intersections',
    titleJa: '交差点の通行',
    stage: '第1段階',
    summary: 'Signals, right turns across oncoming traffic, stop signs and the indicator rule (30 m before).',
    summaryJa: '信号、対向車がある右折、一時停止の標識、合図は曲がる30m手前から。',
    start: { position: { x: -115, z: -1.75 }, yaw: E },
    traffic: 'low',
    passScore: 70,
    steps: [
      { kind: 'goto', target: { x: -70, z: -1.75 }, radius: 6, say: say('交差点を直進します。左右の安全を確認してください。', 'Go straight over the crossroads. Check left and right.') },
      { kind: 'indicate', side: 'right', before: { x: -14, z: -1.75 }, say: say('信号交差点を右折します。右の合図を出し、中央に寄せてください。', 'Turn right at the signals. Signal right and keep to the centre.') },
      { kind: 'goto', target: { x: 1.75, z: 30 }, radius: 6, say: say('対向車を待ってから右折してください。', 'Wait for oncoming traffic, then turn right.') },
      { kind: 'goto', target: { x: 1.75, z: 78 }, radius: 6, say: say('「止まれ」で確実に停止してください。', 'Make a full stop at 止まれ.') },
      { kind: 'indicate', side: 'left', before: { x: 1.75, z: 80 }, say: say('左折して外周に出ます。左の合図。', 'Turn left onto the loop. Signal left.') },
      { kind: 'goto', target: { x: 40, z: 88.25 }, radius: 7, say: say('左折したら外周を走ってください。', 'Turn left and follow the outer loop.') },
    ],
  },
  {
    id: 'scurve',
    title: 'S-curve',
    titleJa: 'S字',
    stage: '第1段階',
    summary: 'Narrow S-bend: slow speed, look far ahead, keep the wheels off the kerbs.',
    summaryJa: '狭いS字カーブ。速度を落とし、遠くを見て、縁石に乗り上げないように。',
    start: { position: { x: 14, z: -1.75 }, yaw: E },
    traffic: 'none',
    passScore: 70,
    steps: [...SCURVE_STEPS, { kind: 'goto', target: { x: 25, z: -88.25 }, radius: 7, say: say('出口で左折して外周に出てください。', 'At the exit, turn left onto the loop.') }],
  },
  {
    id: 'crank',
    title: 'Crank',
    titleJa: 'クランク',
    stage: '第1段階',
    summary: 'Two right-angle turns in a narrow lane: crawl, judge the inner wheel path.',
    summaryJa: '狭い道の直角カーブ2つ。ゆっくり進み、内輪差に注意。',
    start: { position: { x: 122, z: 1.75 }, yaw: W },
    traffic: 'none',
    passScore: 70,
    steps: [...CRANK_STEPS, { kind: 'goto', target: { x: 70, z: -88.25 }, radius: 7, say: say('出口で左折して外周に出てください。', 'At the exit, turn left onto the loop.') }],
  },
  {
    id: 'hill',
    title: 'Hill start',
    titleJa: '坂道発進',
    stage: '第1段階',
    summary: 'Stop on the slope and pull away without rolling back (use the brake, then throttle; handbrake if needed).',
    summaryJa: '坂の途中で停止し、後退せずに発進（ブレーキからアクセルへ。必要ならサイドブレーキ）。',
    start: { position: { x: -122, z: -1.75 }, yaw: E },
    traffic: 'none',
    passScore: 70,
    steps: HILL_STEPS,
  },
  {
    id: 'rail',
    title: 'Level crossing',
    titleJa: '踏切の通過',
    stage: '第1段階',
    summary: 'Stop before the crossing, look and listen, cross without changing gear.',
    summaryJa: '踏切の手前で停止し、左右を見て音を聞き、変速せずに渡る。',
    start: { position: { x: -58.25, z: -80 }, yaw: S },
    traffic: 'low',
    passScore: 70,
    steps: [
      { kind: 'rail', crossingId: 'rail1', say: say('踏切の手前で一時停止し、左右の安全を確認してから通過してください。', 'Stop before the crossing, look both ways, then cross.') },
      { kind: 'goto', target: { x: -58.25, z: -12 }, radius: 6, say: say('この先の交差点の手前まで進んでください。', 'Continue to just before the crossroads.') },
    ],
  },
  {
    id: 'parallel',
    title: 'Parallel parking',
    titleJa: '縦列駐車',
    stage: '第2段階',
    summary: 'Pull alongside, then reverse into the bay between the poles without touching them.',
    summaryJa: '駐車枠の横に並び、ポールに触れずにバックで入れる。',
    start: { position: { x: 12, z: 22 }, yaw: E },
    traffic: 'none',
    passScore: 70,
    steps: [
      { kind: 'goto', target: { x: 50, z: 25.5 }, radius: 3, say: say('枠の横を通り過ぎて、前方で一度停止してください。', 'Drive past the bay and stop just ahead of it.') },
      { kind: 'park', bayId: 'par1', facing: 'any', say: say('後退して枠の中に入れてください。ポールに接触しないように。', 'Reverse into the bay without touching the poles.') },
    ],
  },
  {
    id: 'garage',
    title: 'Reverse into a garage',
    titleJa: '方向変換',
    stage: '第2段階',
    summary: 'Drive past the garage, reverse in, then drive out the other way.',
    summaryJa: '車庫を通り過ぎ、バックで入れてから反対方向へ出る。',
    start: { position: { x: 12, z: 60 }, yaw: E },
    traffic: 'none',
    passScore: 70,
    steps: [
      { kind: 'goto', target: { x: 68, z: 61 }, radius: 3, say: say('車庫の前を通り過ぎて停止してください。', 'Drive past the garage and stop.') },
      { kind: 'park', bayId: 'gar2', facing: 'out', say: say('後退して車庫に入れてください。', 'Reverse into the garage.') },
      { kind: 'goto', target: { x: 40, z: 60 }, radius: 4, say: say('前進で出て、左に進んでください。', 'Drive out forwards and turn left.') },
    ],
  },
  {
    id: 'exam',
    title: 'Skill test (技能検定)',
    titleJa: '技能検定',
    stage: '検定',
    predrive: true,
    summary: 'Full course: hill start, level crossing, stop signs, S-curve, crank and reverse parking. 100 points, pass at 70.',
    summaryJa: '全コース：坂道発進、踏切、一時停止、S字、クランク、方向変換。100点から減点、70点以上で合格。',
    start: { position: { x: -122, z: -1.75 }, yaw: E },
    traffic: 'low',
    passScore: 70,
    steps: [
      ...HILL_STEPS,
      { kind: 'goto', target: { x: -128.25, z: -55 }, radius: 7, say: say('角を左折して、外周を南へ進んでください。', 'Turn left at the corner and go south on the loop.') },
      { kind: 'goto', target: { x: -128.25, z: 60 }, radius: 7, say: say('そのまま直進してください。', 'Continue straight on.') },
      { kind: 'goto', target: { x: -95, z: 88.25 }, radius: 7, say: say('角を左折してください。', 'Turn left at the corner.') },
      { kind: 'indicate', side: 'left', before: { x: -68, z: 88.25 }, say: say('次の信号交差点を左折します。合図を出してください。', 'Turn left at the next signals. Signal left.') },
      { kind: 'goto', target: { x: -61.75, z: 50 }, radius: 7, say: say('左折して北へ進んでください。', 'Turn left and head north.') },
      { kind: 'goto', target: { x: -61.75, z: -10 }, radius: 7, say: say('信号に従って交差点を直進してください。', 'Follow the signals and go straight over.') },
      { kind: 'rail', crossingId: 'rail1', say: say('踏切です。一時停止して安全確認。', 'Level crossing: stop and check.') },
      { kind: 'indicate', side: 'right', before: { x: -61.75, z: -80 }, say: say('突き当たりを右折します。右の合図。', 'Turn right at the end. Signal right.') },
      { kind: 'goto', target: { x: -30, z: -91.75 }, radius: 7, say: say('一時停止してから右折してください。', 'Stop, then turn right.') },
      { kind: 'indicate', side: 'right', before: { x: -8, z: -91.75 }, say: say('次の交差点を右折します。', 'Turn right at the next junction.') },
      { kind: 'goto', target: { x: 1.75, z: -60 }, radius: 7, say: say('右折して南へ進んでください。', 'Turn right and head south.') },
      { kind: 'indicate', side: 'left', before: { x: 1.75, z: -12 }, say: say('信号交差点を左折します。', 'Turn left at the signals.') },
      { kind: 'goto', target: { x: 22, z: -1.75 }, radius: 6, say: say('信号に従って左折してください。', 'Follow the signal and turn left.') },
      ...SCURVE_STEPS,
      { kind: 'goto', target: { x: 60, z: -91.75 }, radius: 7, say: say('出口を右折して外周に出てください。', 'At the exit, turn right onto the loop.') },
      { kind: 'goto', target: { x: 131.75, z: -50 }, radius: 7, say: say('角を右折してください。', 'Turn right at the corner.') },
      { kind: 'indicate', side: 'right', before: { x: 131.75, z: -8 }, say: say('突き当たりを右折します。', 'Turn right at the junction.') },
      { kind: 'goto', target: { x: 112, z: 1.75 }, radius: 7, say: say('信号に従って右折してください。', 'Follow the signal and turn right.') },
      ...CRANK_STEPS,
      { kind: 'goto', target: { x: 70, z: -88.25 }, radius: 7, say: say('出口で左折してください。', 'At the exit, turn left.') },
      { kind: 'indicate', side: 'left', before: { x: 8, z: -88.25 }, say: say('次の交差点を左折します。', 'Turn left at the next junction.') },
      { kind: 'goto', target: { x: 1.75, z: -60 }, radius: 7, say: say('一時停止してから左折してください。', 'Stop, then turn left.') },
      { kind: 'goto', target: { x: 1.75, z: 40 }, radius: 7, say: say('信号を直進してください。', 'Go straight over at the signals.') },
      { kind: 'goto', target: { x: 18, z: 60 }, radius: 6, say: say('左折して練習場に入ってください。', 'Turn left into the practice area.') },
      { kind: 'goto', target: { x: 42, z: 61 }, radius: 3, say: say('車庫の前を通り過ぎて停止。', 'Drive past the garage and stop.') },
      { kind: 'park', bayId: 'gar1', facing: 'out', say: say('後退して車庫に入れてください。', 'Reverse into the garage.') },
    ],
  },
  // ── Challenges (チャレンジ): timed, ranked S / A / B / C ──
  {
    id: 'ch-crank',
    title: 'Crank time attack',
    titleJa: 'クランク タイムアタック',
    stage: 'チャレンジ',
    summary: 'Through the crank and out to the loop as quickly as you can — without touching a kerb.',
    summaryJa: '縁石に触れずに、できるだけ早くクランクを抜けて外周へ。',
    start: { position: { x: 122, z: 1.75 }, yaw: W },
    traffic: 'none',
    passScore: 70,
    challenge: { parS: 45 },
    steps: [...CRANK_STEPS, { kind: 'goto', target: { x: 70, z: -88.25 }, radius: 7, say: say('出口で左折して、ゴールへ。', 'Turn left at the exit — that is the finish.') }],
  },
  {
    id: 'ch-scurve',
    title: 'S-curve: no mistakes',
    titleJa: 'S字 ノーミス',
    stage: 'チャレンジ',
    summary: 'One deduction and it is over: the S-curve with a perfect score.',
    summaryJa: '減点1つで不合格。満点でS字を通過。',
    start: { position: { x: 12, z: -1.75 }, yaw: E },
    traffic: 'none',
    passScore: 100,
    challenge: { parS: 40 },
    steps: [...SCURVE_STEPS, { kind: 'goto', target: { x: 60, z: -91.75 }, radius: 7, say: say('出口を右折して、ゴールへ。', 'Turn right at the exit — that is the finish.') }],
  },
  {
    id: 'ch-precision',
    title: 'Precision stops',
    titleJa: '停止位置ピタリ',
    stage: 'チャレンジ',
    summary: 'Stop with the front of the car within 1 m of each line. Pass at 90.',
    summaryJa: '停止線から1m以内にピタリと止める。90点以上で合格。',
    start: { position: { x: -115, z: -1.75 }, yaw: E },
    traffic: 'none',
    passScore: 90,
    challenge: { parS: 50 },
    steps: [
      { kind: 'stop_at', target: { x: -85, z: -1.75 }, tolerance: 1, say: say('前方の目印にピタリと止まってください。', 'Stop exactly on the mark ahead.') },
      { kind: 'stop_at', target: { x: -40, z: -1.75 }, tolerance: 1, say: say('交差点を直進し、横断歩道の手前でピタリと停止。', 'Cross the junction and stop exactly before the crossing.') },
    ],
  },
  {
    id: 'ch-night',
    title: 'Night drive',
    titleJa: '夜間教習',
    stage: 'チャレンジ',
    summary: 'The basic course after dark: headlights, slower speeds and a careful eye at each junction.',
    summaryJa: '夜の基本コース。ライトを点け、速度を控えめに、交差点では慎重に。',
    start: { position: { x: -115, z: -1.75 }, yaw: E },
    traffic: 'low',
    passScore: 70,
    environment: { timeOfDay: 'night', weather: 'clear' },
    challenge: { parS: 90 },
    steps: BASICS_STEPS,
  },
  {
    id: 'ch-rain-hill',
    title: 'Hill start in the rain',
    titleJa: '雨の坂道発進',
    stage: 'チャレンジ',
    summary: 'A wet slope and less grip: stop, then pull away without rolling back.',
    summaryJa: '濡れた坂道でグリップが低下。停止して、後退せずに発進。',
    start: { position: { x: -122, z: -1.75 }, yaw: E },
    traffic: 'none',
    passScore: 70,
    environment: { timeOfDay: 'day', weather: 'rain' },
    challenge: { parS: 60 },
    steps: HILL_STEPS,
  },
  // ── 駐車チャレンジ: parking challenges, easiest to hardest ─────────────────
  {
    id: 'pk-1-nose-in',
    title: 'Lv 1 · Nose in',
    titleJa: 'Lv1 前進で車庫入れ',
    stage: 'チャレンジ',
    summary: 'Drive forwards into garage 2 and stop straight, fully inside the lines. Touching a pole costs points.',
    summaryJa: '前進で車庫2に入り、線の内側にまっすぐ止める。ポールに触れると減点。',
    start: { position: { x: 36, z: 60 }, yaw: E },
    traffic: 'none',
    passScore: 70,
    parking: { level: 1 },
    challenge: { parS: 45 },
    steps: [{ kind: 'park', bayId: 'gar2', facing: 'any', say: say('前進で車庫2に入れて、まっすぐ止めてください。', 'Drive forwards into garage 2 and stop straight.') }],
  },
  {
    id: 'pk-2-reverse-garage',
    title: 'Lv 2 · Reverse into a garage',
    titleJa: 'Lv2 バックで車庫入れ',
    stage: 'チャレンジ',
    summary: 'The classic 方向変換: drive past garage 2, then reverse in so the car ends up facing out.',
    summaryJa: '定番の方向変換。車庫2を通り過ぎてから、バックで入れて前向きに止める。',
    start: { position: { x: 30, z: 60 }, yaw: E },
    traffic: 'none',
    passScore: 70,
    parking: { level: 2 },
    challenge: { parS: 70 },
    steps: [
      { kind: 'goto', target: { x: 68, z: 61 }, radius: 3, say: say('車庫2の前を通り過ぎて停止してください。', 'Drive past garage 2 and stop.') },
      { kind: 'park', bayId: 'gar2', facing: 'out', say: say('後退して車庫に入れてください。', 'Reverse into the garage.') },
    ],
  },
  {
    id: 'pk-3-parallel',
    title: 'Lv 3 · Parallel park',
    titleJa: 'Lv3 縦列駐車',
    stage: 'チャレンジ',
    summary: 'Pull up past bay 1, then reverse in between the poles. Pass at 80.',
    summaryJa: '縦列駐車枠1を通り過ぎてから、ポールの間にバックで入れる。80点以上で合格。',
    start: { position: { x: 12, z: 22 }, yaw: E },
    traffic: 'none',
    passScore: 80,
    parking: { level: 3 },
    challenge: { parS: 75 },
    steps: [
      { kind: 'goto', target: { x: 50, z: 25.5 }, radius: 3, say: say('枠の横を通り過ぎて、前方で一度停止してください。', 'Drive past the bay and stop just ahead of it.') },
      { kind: 'park', bayId: 'par1', facing: 'any', say: say('後退して枠の中に入れてください。', 'Reverse into the bay.') },
    ],
  },
  {
    id: 'pk-4-flawless-garage',
    title: 'Lv 4 · Flawless garage',
    titleJa: 'Lv4 ノーミス車庫入れ',
    stage: 'チャレンジ',
    summary: 'Reverse into the far garage (3) with no deductions at all: one pole touch or extra shuffle ends the run.',
    summaryJa: '一番奥の車庫3にバックで入れる。ポール接触や切り返し過多が1回でもあれば失敗。',
    start: { position: { x: 40, z: 60 }, yaw: E },
    traffic: 'none',
    passScore: 100,
    parking: { level: 4 },
    challenge: { parS: 60 },
    steps: [
      { kind: 'goto', target: { x: 98, z: 61 }, radius: 3, say: say('車庫3の前を通り過ぎて停止してください。', 'Drive past garage 3 and stop.') },
      { kind: 'park', bayId: 'gar3', facing: 'out', say: say('ノーミスで車庫3に入れてください。', 'Reverse into garage 3 — no mistakes.') },
    ],
  },
  {
    id: 'pk-5-night-rain-parallel',
    title: 'Lv 5 · Parallel park, night rain',
    titleJa: 'Lv5 雨の夜の縦列駐車',
    stage: 'チャレンジ',
    summary: 'Parallel park into bay 2 at night in the rain, with no deductions. Use the mirrors.',
    summaryJa: '雨の夜、縦列駐車枠2にノーミスで入れる。ミラーをよく見て。',
    start: { position: { x: 45, z: 22 }, yaw: E },
    traffic: 'none',
    passScore: 100,
    environment: { timeOfDay: 'night', weather: 'rain' },
    parking: { level: 5 },
    challenge: { parS: 80 },
    steps: [
      { kind: 'goto', target: { x: 85, z: 25.5 }, radius: 3, say: say('枠2の横を通り過ぎて、前方で停止してください。', 'Drive past bay 2 and stop just ahead of it.') },
      { kind: 'park', bayId: 'par2', facing: 'any', say: say('後退して枠2に入れてください。', 'Reverse into bay 2.') },
    ],
  },
  {
    id: 'pk-6-double',
    title: 'Lv 6 · Parallel, then garage',
    titleJa: 'Lv6 縦列から車庫入れ',
    stage: 'チャレンジ',
    summary: 'Parallel park in bay 1, pull out, loop round and reverse into garage 1 — both against the clock. Pass at 90.',
    summaryJa: '縦列駐車枠1に入れたら出て、回り込んで車庫1にバックで入れる。タイム勝負。90点以上で合格。',
    start: { position: { x: 12, z: 22 }, yaw: E },
    traffic: 'none',
    passScore: 90,
    parking: { level: 6 },
    challenge: { parS: 150 },
    steps: [
      { kind: 'goto', target: { x: 50, z: 25.5 }, radius: 3, say: say('枠1の横を通り過ぎて停止してください。', 'Drive past bay 1 and stop.') },
      { kind: 'park', bayId: 'par1', facing: 'any', say: say('後退して枠1に入れてください。', 'Reverse into bay 1.') },
      { kind: 'goto', target: { x: 15, z: 60 }, radius: 5, say: say('前に出て、車庫の並ぶ通路の西端へ回ってください。', 'Pull out and go round to the west end of the garage lane.') },
      { kind: 'goto', target: { x: 38, z: 61 }, radius: 3, say: say('東へ進み、車庫1を通り過ぎて停止してください。', 'Head east, drive past garage 1 and stop.') },
      { kind: 'park', bayId: 'gar1', facing: 'out', say: say('後退して車庫1に入れてください。', 'Reverse into garage 1.') },
    ],
  },
];

export const LESSONS_BY_ID: Record<string, LessonDef> = Object.fromEntries(LESSONS.map((l) => [l.id, l]));

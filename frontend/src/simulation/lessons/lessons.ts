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
  | { kind: 'park'; say: Say; bayId: string; facing: 'any' | 'out' }
  | { kind: 'lane_change'; say: Say; side: 'left' | 'right' }
  /** 急制動: reach the speed; at the instructor's shout stop within the distance (m, reaction included). */
  | { kind: 'emergency_stop'; say: Say; minKmh: number; withinM: number };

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
  /** Runs on another map than the school course (路上教習 on public roads). */
  mapId?: string;
  /** Pedestrians about (default: the student's own setting). */
  pedestrians?: 'none' | 'low' | 'medium';
  /** What the instructor says before the first instruction: what today is about and why. */
  intro?: Say;
  /** How many questions (学科) follow the drive, see quiz.ts. */
  quiz?: number;
  /** Other student cars on the course. */
  traffic: 'none' | 'low' | 'medium';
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

const SLALOM_STEPS: LessonStep[] = [
  { kind: 'indicate', side: 'left', before: { x: 62, z: -1.75 }, say: say('連続S字に入ります。左の合図を出して、速度を落としてください。', 'Four bends ahead. Signal left and slow right down.') },
  { kind: 'course', courseId: 'slalom', say: say('曲がりながら、もう次のカーブを見ましょう。', 'While you turn, already look at the next bend.') },
];
const NARROW_STEPS: LessonStep[] = [
  { kind: 'indicate', side: 'left', before: { x: -85, z: -1.75 }, say: say('狭いS字に入ります。左の合図を出してください。', 'Narrow S-curve ahead. Signal left.') },
  { kind: 'course', courseId: 'narrow', say: say('歩く速さで、後輪が縁石に近づいていないか確かめながら進みましょう。', 'Walking pace. Keep checking how close the rear wheels are to the kerb.') },
];
const finish = (x: number, z: number, ja: string, en: string): LessonStep => ({ kind: 'goto', target: { x, z }, radius: 7, say: say(ja, en) });

const BASICS_STEPS: LessonStep[] = [
  { kind: 'speed', minKmh: 20, maxKmh: 30, holdS: 3, say: say('ゆっくり発進して、時速20から30キロで走ってください。', 'Pull away gently and drive at 20–30 km/h.') },
  { kind: 'stop_at', target: { x: -40, z: -1.75 }, tolerance: 2.5, say: say('前方の横断歩道の手前で、停止線に合わせて止まってください。', 'Stop just before the crossing ahead.') },
  { kind: 'indicate', side: 'left', before: { x: -14, z: -1.75 }, say: say('次の信号交差点を左折します。30メートル手前で左の合図。', 'Turn left at the signals ahead. Signal left 30 m before.') },
  { kind: 'goto', target: { x: -1.75, z: -30 }, radius: 6, say: say('信号に従って左折してください。', 'Follow the signal and turn left.') },
  { kind: 'goto', target: { x: -1.75, z: -78 }, radius: 6, say: say('この先の「止まれ」で一時停止します。', 'Stop at the 止まれ line ahead.') },
  { kind: 'goto', target: { x: -30, z: -88.25 }, radius: 7, say: say('安全を確認して左折し、外周に出てください。', 'Check it is clear, then turn left onto the outer loop.') },
];

/** 路上教習: the streets of Sakuragaoka, with ordinary traffic and people. */
const ROAD = { mapId: 'jp-urban-01', traffic: 'low', pedestrians: 'low', passScore: 70 } as const;

/**
 * The course, in the order a Japanese driving school teaches it: 第1段階 on the school's own course up to the
 * 修了検定 (provisional licence), then 第2段階, mostly on public roads, up to the 卒業検定. Each lesson
 * opens when the one before it is passed (see features/simulation/lessonProgress.ts).
 */
export const LESSONS: LessonDef[] = [
  {
    id: 'getting-started',
    intro: say('こんにちは。今日から一緒にがんばりましょう。最初は、安全な乗り方と発進です。', 'Hello, and welcome! Let’s enjoy learning together. Today: getting in safely and moving off.'),
    quiz: 3,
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
    id: 'speed',
    intro: say('今日は速度の調節です。あわてず、ゆっくりで大丈夫ですよ。', 'Today is about controlling your speed. Take your time, there is no rush.'),
    quiz: 3,
    title: 'Speed control and smooth stops',
    titleJa: '速度の調節となめらかな停止',
    stage: '第1段階',
    summary: 'Hold a steady speed with the throttle, slow down early and stop exactly where you mean to.',
    summaryJa: 'アクセルで速度を一定に保ち、早めに減速して、ねらった位置に止まる。',
    start: { position: { x: -102, z: 88.25 }, yaw: E },
    traffic: 'none',
    passScore: 70,
    steps: [
      { kind: 'speed', minKmh: 12, maxKmh: 22, holdS: 3, say: say('まず、時速15キロから20キロくらいで、ゆっくり走りましょう。', 'First, let’s roll along slowly at about 15–20 km/h.') },
      { kind: 'stop_at', target: { x: -20, z: 88.25 }, tolerance: 4, say: say('信号を守って進み、交差点を過ぎたら、目印の位置でなめらかに止まってください。', 'Follow the signal, go past the junction, then make a smooth stop at the marker.') },
      { kind: 'speed', minKmh: 28, maxKmh: 38, holdS: 3, say: say('今度は時速30キロから38キロまで上げて、一定に保ちましょう。', 'Now build up to 30–38 km/h and hold it steady.') },
      { kind: 'stop_at', target: { x: 96, z: 88.25 }, tolerance: 3, say: say('早めにブレーキを踏んで、目印の位置で止まってください。', 'Brake early and stop at the marker.') },
    ],
  },
  {
    id: 'loop',
    intro: say('今日はカーブの曲がり方です。合言葉は「手前で減速」。', 'Today we take corners. The rule is simple: slow down before the corner.'),
    quiz: 3,
    title: 'Corners on the outer loop',
    titleJa: '外周のカーブ',
    stage: '第1段階',
    summary: 'Slow in, steady round, speed up on the way out. Keep left, and look where you want to go.',
    summaryJa: 'カーブの手前で減速し、一定の速度で曲がり、出口で加速。左側を保ち、進む先を見る。',
    start: { position: { x: 16, z: 88.25 }, yaw: E },
    traffic: 'low',
    passScore: 70,
    steps: [
      { kind: 'speed', minKmh: 28, maxKmh: 38, holdS: 2, say: say('外周を時速30キロくらいで走りましょう。', 'Drive the outer loop at around 30 km/h.') },
      { kind: 'goto', target: { x: 128.25, z: 62 }, radius: 7, say: say('先のカーブの手前で時速20キロまで落とし、左に曲がってください。', 'Slow to 20 km/h before the corner, then turn left.') },
      { kind: 'goto', target: { x: 128.25, z: -55 }, radius: 7, say: say('信号に従って、そのまままっすぐ進みましょう。', 'Follow the signal and carry straight on.') },
      { kind: 'goto', target: { x: 95, z: -88.25 }, radius: 7, say: say('次の角も同じです。手前で減速して、左に曲がりましょう。', 'The next corner is the same: slow down first, then turn left.') },
      { kind: 'goto', target: { x: 20, z: -88.25 }, radius: 7, say: say('カーブを出たら、ゆっくり加速してください。', 'Out of the corner, speed up gently.') },
    ],
  },
  {
    id: 'basics',
    intro: say('今日は信号と左折です。左折の前は、Zキーで左後ろの自転車を確認しましょう。', 'Today: signals and left turns. Before turning left, press Z to check for bicycles.'),
    quiz: 3,
    title: 'Signals and left turns',
    titleJa: '信号と左折',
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
    intro: say('今日は右折です。対向車が先、と覚えてくださいね。', 'Today: right turns. Remember, oncoming traffic goes first.'),
    quiz: 3,
    title: 'Right turns at junctions',
    titleJa: '交差点の右折',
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
    id: 'hill',
    intro: say('今日は坂道発進です。後ろに下がらないことが大切です。', 'Today: starting on a hill. The key is not to roll back.'),
    quiz: 3,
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
    intro: say('今日は踏切です。日本では、遮断機が開いていても必ず一時停止します。', 'Today: level crossings. In Japan you must always stop first, even when the gate is open.'),
    quiz: 3,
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
    id: 'curve',
    intro: say('今日は大曲線です。なめらかなハンドル操作を練習しましょう。', 'Today: the wide curve. Let’s practise smooth steering.'),
    quiz: 3,
    title: 'The wide curve',
    titleJa: '大曲線',
    stage: '第1段階',
    summary: 'A long double bend: small, early steering and an even speed.',
    summaryJa: '長い二重カーブ。早めに少しずつハンドルを切り、速度を一定に。',
    start: { position: { x: -52, z: -1.75 }, yaw: E },
    traffic: 'none',
    passScore: 70,
    steps: [
      { kind: 'indicate', side: 'left', before: { x: -27, z: -1.75 }, radius: 7, say: say('左の合図を出して、左側のコースに入りましょう。', 'Signal left and enter the course on the left.') },
      { kind: 'course', courseId: 'curve', say: say('遠くを見て、ハンドルは少しずつ、なめらかに切りましょう。', 'Look far ahead and steer a little at a time, smoothly.') },
      { kind: 'goto', target: { x: -36, z: -88.25 }, radius: 7, say: say('出口で左に曲がり、外周に出てください。', 'At the exit, turn left onto the outer loop.') },
    ],
  },
  {
    id: 'scurve',
    intro: say('今日はS字です。歩くくらいの速さで大丈夫です。', 'Today: the S-curve. Walking pace is perfectly fine.'),
    quiz: 3,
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
    intro: say('今日はクランクです。後ろのタイヤは内側を通ります。これを内輪差といいます。', 'Today: the crank. Your rear wheels cut the corner, so leave room on the inside.'),
    quiz: 3,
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
    id: 'review-1',
    intro: say('今日はみきわめです。いつもどおり運転すれば大丈夫ですよ。', 'Today is the stage review. Just drive as you always do.'),
    quiz: 3,
    title: 'Stage 1 review (みきわめ)',
    titleJa: '第1段階のみきわめ',
    stage: '第1段階',
    summary: 'Everything so far in one drive, to check you are ready for the test: turns, a stop sign and the level crossing.',
    summaryJa: 'これまでの内容を通して走り、検定を受けられるか確認します。右左折、一時停止、踏切。',
    start: { position: { x: -115, z: -1.75 }, yaw: E },
    traffic: 'low',
    passScore: 80,
    steps: [
      ...BASICS_STEPS,
      { kind: 'indicate', side: 'left', before: { x: -46, z: -88.25 }, say: say('次の角を左折します。左の合図を出してください。', 'Turn left at the next junction. Signal left.') },
      { kind: 'rail', crossingId: 'rail1', say: say('左折すると踏切です。手前で必ず一時停止して、左右と音を確認しましょう。', 'After the turn there is a level crossing. Stop before it, look both ways and listen.') },
      { kind: 'goto', target: { x: -58.25, z: -14 }, radius: 6, say: say('踏切を渡ったら、信号の手前まで進んでください。', 'Once across, drive on to just before the signals.') },
    ],
  },
  {
    id: 'exam',
    intro: say('これから修了検定を行います。落ち着いて運転してください。', 'This is the provisional licence test. Stay calm and drive safely.'),
    quiz: 10,
    title: 'Provisional licence test (修了検定)',
    titleJa: '修了検定（仮免許）',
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
      { kind: 'indicate', side: 'right', before: { x: 131.75, z: -8 }, say: say('次の信号を右折します。', 'Turn right at the next signals.') },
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
  {
    id: 'road-1',
    intro: say('仮免許、おめでとうございます。今日から路上です。', 'Congratulations on your provisional licence! Today we go out on real roads.'),
    quiz: 3,
    title: 'First drive on public roads',
    titleJa: '路上教習① 交通の流れに乗る',
    stage: '第2段階',
    summary: 'Out of the school and into the town: keep up with the traffic, keep your distance, keep left.',
    summaryJa: '教習所を出て街へ。交通の流れに合わせ、車間距離をとり、左側を走る。',
    ...ROAD,
    start: { position: { x: -88, z: -4.875 }, yaw: E },
    steps: [
      { kind: 'speed', minKmh: 30, maxKmh: 48, holdS: 3, say: say('ここは制限速度50キロです。流れに合わせて、40キロくらいで走りましょう。', 'The limit here is 50 km/h. Go with the flow, at about 40.') },
      { kind: 'goto', target: { x: 30, z: -4.875 }, radius: 7, say: say('信号を守って、まっすぐ進みます。前の車とは2秒以上あけましょう。', 'Follow the signals and go straight on. Stay at least two seconds behind the car in front.') },
      { kind: 'goto', target: { x: 120, z: -4.875 }, radius: 7, say: say('そのまま左側の車線を進んでください。', 'Carry on in the left lane.') },
      { kind: 'indicate', side: 'left', before: { x: 134, z: -4.875 }, say: say('次の信号を左折します。30メートル手前で左の合図です。', 'Turn left at the next signals. Signal left 30 m before.') },
      { kind: 'goto', target: { x: 148.375, z: -40 }, radius: 7, say: say('横断する人と、左後ろの自転車を確認して、左折しましょう。', 'Check for people crossing and bicycles behind you on the left, then turn left.') },
    ],
  },
  {
    id: 'road-2',
    intro: say('今日は進路変更です。ミラー、合図、目で確認、の順番です。', 'Today: changing lanes. Mirror, signal, then look over your shoulder.'),
    quiz: 3,
    title: 'Changing lanes',
    titleJa: '路上教習② 進路変更',
    stage: '第2段階',
    summary: 'Mirror, signal for 3 seconds, look over your shoulder, then move across smoothly.',
    summaryJa: 'ミラー、合図を3秒、目視、それからなめらかに移る。',
    ...ROAD,
    start: { position: { x: -88, z: -4.875 }, yaw: E },
    steps: [
      { kind: 'speed', minKmh: 25, maxKmh: 48, holdS: 2, say: say('左側の車線を、時速30キロから40キロで走りましょう。', 'Drive in the left lane at 30–40 km/h.') },
      { kind: 'lane_change', side: 'right', say: say('右の車線に移ります。ミラーを見て、右の合図を3秒、Xキーで右後ろを目で確認してから移りましょう。', 'Move to the right lane. Check the mirror, signal right for 3 seconds, look over your shoulder (X), then move.') },
      { kind: 'lane_change', side: 'left', say: say('よくできました。同じように、左の車線に戻りましょう。左後ろはZキーです。', 'Well done. Now go back to the left lane the same way. Z looks left.') },
      { kind: 'goto', target: { x: 120, z: -4.875 }, radius: 7, say: say('そのまま道なりに進んでください。', 'Carry on along the road.') },
    ],
  },
  {
    id: 'road-3',
    intro: say('今日は交通量のある場所での右折です。待つことも運転のうちです。', 'Today: right turns in traffic. Waiting is part of driving too.'),
    quiz: 3,
    title: 'Right turns in traffic',
    titleJa: '路上教習③ 右折と歩行者',
    stage: '第2段階',
    summary: 'Wait for oncoming cars, use the right-turn arrow, give way to everybody crossing.',
    summaryJa: '対向車を待ち、右折矢印を使い、横断する人を必ず先に通す。',
    ...ROAD,
    start: { position: { x: -70, z: -1.625 }, yaw: E },
    steps: [
      { kind: 'indicate', side: 'right', before: { x: -14, z: -1.625 }, say: say('次の信号を右折します。右の合図を出してください。', 'Turn right at the next signals. Signal right.') },
      { kind: 'goto', target: { x: 1.5, z: 28 }, radius: 7, say: say('対向車と、渡っている人を待ちましょう。右向きの青い矢印が出たら進めます。', 'Wait for oncoming cars and people crossing. You may go when the green right arrow appears.') },
      { kind: 'goto', target: { x: 1.5, z: 88 }, radius: 7, say: say('30キロ制限の道です。横断歩道の手前では、渡る人がいないか確認しましょう。', 'This street is limited to 30 km/h. Before each crossing, check whether someone wants to cross.') },
      { kind: 'indicate', side: 'left', before: { x: 1.5, z: 95 }, say: say('次の信号を左折します。左の合図を出してください。', 'Turn left at the next signals. Signal left.') },
      { kind: 'goto', target: { x: 30, z: 108.375 }, radius: 7, say: say('巻き込みに注意して、左折しましょう。', 'Watch for bicycles on your left and turn.') },
    ],
  },
  {
    id: 'road-4',
    intro: say('今日は通学路です。子どもは急に走り出すことがあります。', 'Today: the school zone. Children can run out without warning.'),
    quiz: 3,
    title: 'School zone and stop signs',
    titleJa: '路上教習④ 通学路と一時停止',
    stage: '第2段階',
    summary: 'Down to 20 km/h where children walk, full stops at every 止まれ.',
    summaryJa: '子どもの多い道では20キロ以下。「止まれ」では必ず完全に停止。',
    ...ROAD,
    start: { position: { x: 16, z: -4.875 }, yaw: E },
    steps: [
      { kind: 'indicate', side: 'left', before: { x: 46, z: -4.875 }, radius: 7, say: say('次の信号を左折して、通学路に入ります。左の合図です。', 'Turn left at the next signals into the school zone. Signal left.') },
      { kind: 'goto', target: { x: 60.5, z: -40 }, radius: 6, say: say('ここは通学路です。時速20キロ以下で、飛び出しに備えましょう。', 'This is a school zone. Stay at or below 20 km/h, ready for a child to run out.') },
      { kind: 'goto', target: { x: 60.5, z: -90 }, radius: 6, say: say('この先に「止まれ」があります。停止線の手前で、完全に止まりましょう。', 'There is a 止まれ sign ahead. Come to a full stop before the line.') },
      { kind: 'indicate', side: 'left', before: { x: 60.5, z: -96 }, say: say('左折します。左の合図を出してください。', 'We will turn left. Signal left.') },
      { kind: 'goto', target: { x: 35, z: -108.375 }, radius: 7, say: say('止まって左右を確認してから、左折しましょう。', 'Stop, look both ways, then turn left.') },
    ],
  },
  {
    id: 'parallel',
    intro: say('今日は縦列駐車です。何度切り返しても大丈夫、あわてずに。', 'Today: parallel parking. Take it slowly, and correct as often as you need.'),
    quiz: 3,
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
    intro: say('今日は方向変換です。後ろをよく見て、ゆっくり下がりましょう。', 'Today: reversing into a garage. Look behind you and go slowly.'),
    quiz: 3,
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
    id: 'emergency',
    intro: say('今日は急ブレーキの体験です。ほかの車はいないので、安心してください。', 'Today you will feel an emergency stop. There are no other cars, so don’t worry.'),
    quiz: 3,
    title: 'Emergency stop',
    titleJa: '急ブレーキ（急制動）',
    stage: '第2段階',
    summary: 'Feel how far a car travels before it stops. At the shout, brake as hard as you can, once.',
    summaryJa: '車が止まるまでの距離を体で知る。合図で、一気に強くブレーキを踏む。',
    start: { position: { x: 12, z: 88.25 }, yaw: E },
    traffic: 'none',
    pedestrians: 'none',
    passScore: 70,
    steps: [
      { kind: 'emergency_stop', minKmh: 35, withinM: 22, say: say('時速35キロから40キロまで加速してください。「ブレーキ」と言ったら、すぐに強く踏みましょう。', 'Speed up to 35–40 km/h. When I say “Brake!”, press hard at once.') },
      { kind: 'goto', target: { x: 128.25, z: 62 }, radius: 8, say: say('では、角を左に曲がってください。', 'Now turn left at the corner.') },
      { kind: 'goto', target: { x: 128.25, z: 20 }, radius: 7, say: say('信号の手前まで進みましょう。', 'Drive on to just before the signals.') },
    ],
  },
  {
    id: 'road-night',
    intro: say('今日は夜の運転です。見えにくいぶん、速度を落としましょう。', 'Today: driving at night. You see less, so drive slower.'),
    quiz: 3,
    title: 'Driving at night',
    titleJa: '夜間教習',
    stage: '第2段階',
    summary: 'Lights on, high beam on empty roads, dipped for others, and slower than by day.',
    summaryJa: 'ライトをつけ、対向車がいなければハイビーム、いればロービーム。昼より遅めに。',
    ...ROAD,
    environment: { timeOfDay: 'night', weather: 'clear' },
    start: { position: { x: -88, z: -4.875 }, yaw: E },
    steps: [
      { kind: 'speed', minKmh: 25, maxKmh: 45, holdS: 3, say: say('Lキーでライトをつけてから、ゆっくり発進しましょう。', 'Switch on the lights with L, then pull away gently.') },
      { kind: 'goto', target: { x: -20, z: -4.875 }, radius: 7, say: say('対向車が来たら、Kキーでロービームに切り替えます。', 'When a car comes toward you, dip the lights with K.') },
      { kind: 'goto', target: { x: 120, z: -4.875 }, radius: 7, say: say('夜は歩行者が見えにくくなります。横断歩道の手前では、特に注意しましょう。', 'People are hard to see at night. Take extra care before each crossing.') },
    ],
  },
  {
    id: 'road-rain',
    intro: say('今日は雨の運転です。急な操作をしないことが大切です。', 'Today: driving in the rain. Do nothing suddenly.'),
    quiz: 3,
    title: 'Driving in the rain',
    titleJa: '雨の日の運転',
    stage: '第2段階',
    summary: 'Wet roads need up to one and a half times the distance to stop: slower, further apart, everything gently.',
    summaryJa: '濡れた道では停止距離が約1.5倍。速度を落とし、車間をあけ、操作はやさしく。',
    ...ROAD,
    environment: { timeOfDay: 'day', weather: 'rain' },
    start: { position: { x: -88, z: -4.875 }, yaw: E },
    steps: [
      { kind: 'speed', minKmh: 25, maxKmh: 40, holdS: 3, say: say('雨の日は、いつもより10キロ遅く走りましょう。30キロから40キロです。', 'In rain, drive 10 km/h slower than usual: 30–40 here.') },
      { kind: 'goto', target: { x: 30, z: -4.875 }, radius: 7, say: say('ブレーキは早めに、やさしく踏みましょう。', 'Brake early and gently.') },
      { kind: 'goto', target: { x: 120, z: -4.875 }, radius: 7, say: say('傘で前が見えにくい歩行者もいます。よく見て進みましょう。', 'Some people cannot see you past their umbrella. Watch them carefully.') },
    ],
  },
  {
    id: 'graduation',
    intro: say('これから卒業検定を行います。ここまでよくがんばりましたね。', 'This is your graduation test. You have come a long way.'),
    quiz: 10,
    title: 'Graduation test (卒業検定)',
    titleJa: '卒業検定（路上）',
    stage: '検定',
    summary: 'The final test, on public roads: signals, a school zone, stop signs, turns and pulling over where you are told. Pass at 70.',
    summaryJa: '最後の試験は路上です。信号、通学路、一時停止、右左折、指示された場所への停車。70点以上で合格。',
    ...ROAD,
    predrive: true,
    start: { position: { x: -88, z: -4.875 }, yaw: E },
    steps: [
      { kind: 'goto', target: { x: 25, z: -4.875 }, radius: 7, say: say('では、検定を始めます。まっすぐ進んでください。', 'The test begins. Go straight on, please.') },
      { kind: 'indicate', side: 'left', before: { x: 46, z: -4.875 }, radius: 7, say: say('次の信号を左折してください。', 'Turn left at the next signals.') },
      { kind: 'goto', target: { x: 60.5, z: -85 }, radius: 7, say: say('そのまま直進してください。', 'Go straight on.') },
      { kind: 'indicate', side: 'left', before: { x: 60.5, z: -96 }, say: say('次の信号を左折してください。', 'Turn left at the next signals.') },
      { kind: 'goto', target: { x: 25, z: -108.375 }, radius: 7, say: say('左折したら、道なりに進んでください。', 'After the turn, follow the road.') },
      { kind: 'indicate', side: 'left', before: { x: 15, z: -108.375 }, say: say('次の信号を左折してください。', 'Turn left at the next signals.') },
      { kind: 'goto', target: { x: 1.5, z: -30 }, radius: 7, say: say('小学校の前を通ります。', 'We are passing the primary school.') },
      { kind: 'goto', target: { x: 1.5, z: 85 }, radius: 7, say: say('信号を直進してください。', 'Go straight over at the signals.') },
      { kind: 'indicate', side: 'left', before: { x: 1.5, z: 95 }, say: say('次の信号を左折してください。', 'Turn left at the next signals.') },
      { kind: 'goto', target: { x: 110, z: 108.375 }, radius: 7, say: say('道なりに進んでください。', 'Follow the road.') },
      { kind: 'goto', target: { x: 148.375, z: 60 }, radius: 7, say: say('角を左に曲がってください。', 'Turn left at the corner.') },
      { kind: 'indicate', side: 'left', before: { x: 148.375, z: 15 }, say: say('次の信号を左折してください。', 'Turn left at the next signals.') },
      { kind: 'stop_at', target: { x: 116, z: 4.875 }, tolerance: 6, say: say('病院の前で、左に寄せて停車してください。', 'Pull over to the left and stop in front of the clinic.') },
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
    id: 'ch-slalom',
    title: 'Four-bend S-curve',
    titleJa: '連続S字',
    stage: 'チャレンジ',
    summary: 'Four bends in a row. Always look one bend ahead.',
    summaryJa: '4つのカーブを続けて。いつも次のカーブを見て。',
    start: { position: { x: 50, z: -1.75 }, yaw: E },
    traffic: 'none',
    passScore: 70,
    challenge: { parS: 55 },
    steps: [...SLALOM_STEPS, finish(52, -88.25, '出口を左折して、ゴールへ。', 'Turn left at the exit: that is the finish.')],
  },
  {
    id: 'ch-narrow-s',
    title: 'Narrow S-curve',
    titleJa: '狭いS字',
    stage: 'チャレンジ',
    summary: 'As narrow as the test course: walking pace, no kerbs.',
    summaryJa: '試験コースと同じ狭さ。歩く速さで縁石に触れずに。',
    start: { position: { x: -106, z: -1.75 }, yaw: E },
    traffic: 'none',
    passScore: 70,
    challenge: { parS: 60 },
    steps: [...NARROW_STEPS, finish(-94, -88.25, '出口を左折して、ゴールへ。', 'Turn left at the exit: that is the finish.')],
  },
  {
    id: 'ch-s-tour',
    title: 'S-curve tour',
    titleJa: 'S字めぐり',
    stage: 'チャレンジ',
    summary: 'S-curve, outer loop and the four bends without a break.',
    summaryJa: 'S字、外周、連続S字をノンストップで。',
    start: { position: { x: 12, z: -1.75 }, yaw: E },
    traffic: 'none',
    passScore: 70,
    challenge: { parS: 170 },
    steps: [
      ...SCURVE_STEPS,
      finish(25, -88.25, '出口を左折して外周へ。次の角も左です。', 'Turn left onto the loop, then left again at the next junction.'),
      finish(1.75, -40, '左折して、北通りを中央へ。止まれはありません。', 'Turn left and go down the north road to the centre.'),
      finish(25, -1.75, '信号に従って左折し、中央通りを東へ。', 'Follow the signals, turn left and go east on the centre road.'),
      ...SLALOM_STEPS,
      finish(52, -88.25, '出口を左折して、ゴールへ。', 'Turn left at the exit: that is the finish.'),
    ],
  },
  {
    id: 'ch-s-night-rain',
    title: 'S-curve in the rain at night',
    titleJa: '雨の夜のS字',
    stage: 'チャレンジ',
    summary: 'Slippery bends by the light of your headlamps.',
    summaryJa: 'ライトを頼りに、すべりやすいカーブを。',
    start: { position: { x: 50, z: -1.75 }, yaw: E },
    traffic: 'none',
    passScore: 70,
    environment: { timeOfDay: 'night', weather: 'rain' },
    challenge: { parS: 70 },
    steps: [...SLALOM_STEPS, finish(52, -88.25, '出口を左折して、ゴールへ。', 'Turn left at the exit: that is the finish.')],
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

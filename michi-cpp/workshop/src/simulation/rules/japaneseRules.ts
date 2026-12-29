/**
 * Japanese traffic-violation points (違反点数) and administrative fines (反則金) on general roads.
 *
 * Checked line by line on 29 December 2026 against the Metropolitan Police Department (警視庁) tables,
 * both marked "更新日：2026年4月1日":
 *   fines   https://www.keishicho.metro.tokyo.lg.jp/menkyo/torishimari/tetsuzuki/hansoku.html
 *   points  https://www.keishicho.metro.tokyo.lg.jp/menkyo/torishimari/gyosei/seido/tensu.html
 * To change a fine, edit RULES (ordinary car) or FINES_BY_CLASS (other vehicles) and RULES_CHECKED.
 */
export const RULES_CHECKED = '2026-12-29';
export const RULES_SOURCE_URL = 'https://www.keishicho.metro.tokyo.lg.jp/menkyo/torishimari/tetsuzuki/hansoku.html';

export type RuleCode =
  | 'signal_disregard'
  | 'stop_sign'
  | 'pedestrian_obstruction'
  | 'lane_division'
  | 'sidewalk_driving'
  | 'following_distance'
  | 'signal_failure'
  | 'safe_driving'
  | 'speeding_lt15'
  | 'speeding_15_19'
  | 'speeding_20_24'
  | 'speeding_25_29'
  | 'speeding_30_plus'
  | 'railroad_stop'
  | 'no_lights'
  | 'dimming'
  | 'emergency_obstruction'
  | 'injury_accident'
  | 'cycle_sidewalk'
  | 'speeding_50_plus'
  | 'railroad_closed'
  | 'junction_blocking'
  | 'sudden_braking'
  | 'side_clearance'
  | 'overtaking'
  | 'turn_method'
  | 'priority_road'
  | 'right_turn_priority'
  | 'horn_misuse'
  | 'parking_left';

export interface RuleDef {
  code: RuleCode;
  nameJa: string;
  nameEn: string;
  points: number;
  /** Administrative fine in JPY; null = not eligible for the fine system (criminal procedure). */
  fineJpy: number | null;
}

export const RULES: Record<RuleCode, RuleDef> = {
  cycle_sidewalk: {
    code: 'cycle_sidewalk',
    nameJa: '歩道徐行等義務違反（自転車）',
    nameEn: 'Cycling too fast on the pavement (bicycle)',
    points: 0,
    fineJpy: 3000,
  },
  signal_disregard: { code: 'signal_disregard', nameJa: '信号無視（赤色等）', nameEn: 'Ran a red light', points: 2, fineJpy: 9000 },
  stop_sign: { code: 'stop_sign', nameJa: '指定場所一時不停止等', nameEn: 'Failed to stop at 止まれ', points: 2, fineJpy: 7000 },
  pedestrian_obstruction: {
    code: 'pedestrian_obstruction',
    nameJa: '横断歩行者等妨害等',
    nameEn: 'Did not yield to pedestrian at crossing',
    points: 2,
    fineJpy: 9000,
  },
  lane_division: {
    code: 'lane_division',
    nameJa: '通行区分違反',
    nameEn: 'Drove on the wrong side of the road',
    points: 2,
    fineJpy: 9000,
  },
  sidewalk_driving: {
    code: 'sidewalk_driving',
    nameJa: '通行区分違反（歩道通行）',
    nameEn: 'Drove on the sidewalk',
    points: 2,
    fineJpy: 9000,
  },
  following_distance: {
    code: 'following_distance',
    nameJa: '車間距離不保持',
    nameEn: 'Following too closely',
    points: 1,
    fineJpy: 6000,
  },
  signal_failure: {
    code: 'signal_failure',
    nameJa: '合図不履行',
    nameEn: 'Turned / changed lane without indicating',
    points: 1,
    fineJpy: 6000,
  },
  safe_driving: {
    code: 'safe_driving',
    nameJa: '安全運転義務違反',
    nameEn: 'Unsafe driving (collision)',
    points: 2,
    fineJpy: 9000,
  },
  dimming: { code: 'dimming', nameJa: '減光等義務違反', nameEn: 'Did not dip the high beam for an oncoming car', points: 1, fineJpy: 6000 },
  emergency_obstruction: { code: 'emergency_obstruction', nameJa: '緊急車妨害等違反', nameEn: 'Did not make way for an emergency vehicle', points: 1, fineJpy: 6000 },
  injury_accident: {
    code: 'injury_accident',
    nameJa: '人身事故（安全運転義務違反＋付加点数）',
    nameEn: 'Injury accident with a pedestrian — criminal case',
    points: 5,
    fineJpy: null,
  },
  no_lights: {
    code: 'no_lights',
    nameJa: '無灯火',
    nameEn: 'Driving in the dark without headlights',
    points: 1,
    fineJpy: 6000,
  },
  railroad_stop: {
    code: 'railroad_stop',
    nameJa: '踏切不停止等',
    nameEn: 'Did not stop before the level crossing',
    points: 2,
    fineJpy: 9000,
  },
  speeding_lt15: {
    code: 'speeding_lt15',
    nameJa: '速度超過（15km/h未満）',
    nameEn: 'Speeding (< 15 km/h over)',
    points: 1,
    fineJpy: 9000,
  },
  speeding_15_19: {
    code: 'speeding_15_19',
    nameJa: '速度超過（15〜20km/h未満）',
    nameEn: 'Speeding (15–19 km/h over)',
    points: 1,
    fineJpy: 12000,
  },
  speeding_20_24: {
    code: 'speeding_20_24',
    nameJa: '速度超過（20〜25km/h未満）',
    nameEn: 'Speeding (20–24 km/h over)',
    points: 2,
    fineJpy: 15000,
  },
  speeding_25_29: {
    code: 'speeding_25_29',
    nameJa: '速度超過（25〜30km/h未満）',
    nameEn: 'Speeding (25–29 km/h over)',
    points: 3,
    fineJpy: 18000,
  },
  speeding_30_plus: {
    code: 'speeding_30_plus',
    nameJa: '速度超過（30〜50km/h未満）',
    nameEn: 'Speeding (30–49 km/h over): criminal case',
    points: 6,
    fineJpy: null,
  },
  speeding_50_plus: { code: 'speeding_50_plus', nameJa: '速度超過（50km/h以上）', nameEn: 'Speeding (50+ km/h over): criminal case', points: 12, fineJpy: null },
  railroad_closed: { code: 'railroad_closed', nameJa: '遮断踏切立入り', nameEn: 'Entered a closing level crossing', points: 2, fineJpy: 12000 },
  junction_blocking: { code: 'junction_blocking', nameJa: '交差点等進入禁止違反', nameEn: 'Stopped in a junction, on a crossing or on the track', points: 1, fineJpy: 6000 },
  sudden_braking: { code: 'sudden_braking', nameJa: '急ブレーキ禁止違反', nameEn: 'Braked hard without need, with a vehicle behind', points: 2, fineJpy: 7000 },
  side_clearance: { code: 'side_clearance', nameJa: '歩行者等側方安全通過義務違反', nameEn: 'Passed too close to a person or bicycle', points: 2, fineJpy: 7000 },
  overtaking: { code: 'overtaking', nameJa: '追越し違反', nameEn: 'Overtook where it is prohibited', points: 2, fineJpy: 9000 },
  turn_method: { code: 'turn_method', nameJa: '交差点右左折方法違反', nameEn: 'Turned from the wrong lane', points: 1, fineJpy: 4000 },
  priority_road: { code: 'priority_road', nameJa: '優先道路通行車妨害等', nameEn: 'Pulled out in front of traffic with priority', points: 2, fineJpy: 7000 },
  right_turn_priority: { code: 'right_turn_priority', nameJa: '交差点優先車妨害', nameEn: 'Turned right in front of oncoming traffic', points: 1, fineJpy: 6000 },
  horn_misuse: { code: 'horn_misuse', nameJa: '警音器使用制限違反', nameEn: 'Used the horn without need', points: 0, fineJpy: 3000 },
  parking_left: { code: 'parking_left', nameJa: '放置駐車違反（駐停車禁止場所等）', nameEn: 'Left the vehicle where stopping is prohibited', points: 3, fineJpy: 18000 },
};

/**
 * Fines by vehicle class. The table above is for an ordinary car (普通車). Motorcycles (二輪) and
 * 50 cc mopeds (原付) pay less for the same offence, with the same points. Bicycles (16 and over)
 * are under the blue-ticket system (青切符) since 1 April 2026: fines, no licence points, and only
 * for the listed offences — anything else (e.g. speeding, indicators, following distance) is not a
 * bicycle offence here (undefined).
 */
export const FINES_BY_CLASS: Record<'motorcycle' | 'scooter' | 'bicycle', Partial<Record<RuleCode, number | null>>> = {
  motorcycle: {
    signal_disregard: 7000, stop_sign: 6000, pedestrian_obstruction: 7000, lane_division: 7000, sidewalk_driving: 7000,
    following_distance: 6000, signal_failure: 6000, safe_driving: 7000, speeding_lt15: 7000, speeding_15_19: 9000,
    speeding_20_24: 12000, speeding_25_29: 15000, speeding_30_plus: null, railroad_stop: 7000, no_lights: 6000, dimming: 6000, emergency_obstruction: 6000, injury_accident: null,
    speeding_50_plus: null, railroad_closed: 9000, junction_blocking: 6000, sudden_braking: 6000, side_clearance: 6000, overtaking: 7000, turn_method: 4000, priority_road: 6000, right_turn_priority: 6000, horn_misuse: 3000, parking_left: 10000,
  },
  scooter: {
    signal_disregard: 6000, stop_sign: 5000, pedestrian_obstruction: 6000, lane_division: 6000, sidewalk_driving: 6000,
    following_distance: 5000, signal_failure: 5000, safe_driving: 6000, speeding_lt15: 6000, speeding_15_19: 7000,
    speeding_20_24: 10000, speeding_25_29: 12000, speeding_30_plus: null, railroad_stop: 6000, no_lights: 5000, dimming: 5000, emergency_obstruction: 5000, injury_accident: null,
    speeding_50_plus: null, railroad_closed: 7000, junction_blocking: 5000, sudden_braking: 5000, side_clearance: 5000, overtaking: 6000, turn_method: 3000, priority_road: 5000, right_turn_priority: 5000, horn_misuse: 3000, parking_left: 10000,
  },
  bicycle: {
    signal_disregard: 6000, stop_sign: 5000, pedestrian_obstruction: 6000, lane_division: 6000, cycle_sidewalk: 3000, railroad_stop: 6000, no_lights: 5000, injury_accident: null,
    railroad_closed: 7000, junction_blocking: 5000, sudden_braking: 5000, side_clearance: 5000, overtaking: 6000, turn_method: 3000, priority_road: 5000, right_turn_priority: 5000, horn_misuse: 3000,
  },
};

/** Accumulated points at which a first-time offender's licence is suspended (免許停止). */
export const SUSPENSION_POINTS = 6;
/** Accumulated points at which a first-time offender's licence is revoked (免許取消し). */
export const REVOCATION_POINTS = 15;

/** Article broken and what to do instead, shown on the ticket after a traffic stop. */
export const RULE_ADVICE: Record<RuleCode, { law: string; lawEn: string; en: string; ja: string }> = {
  signal_disregard: { law: '道路交通法 第7条', lawEn: 'Road Traffic Act, Art. 7', en: 'Stop before the stop line on red. On yellow, stop too unless you are too close to stop safely.', ja: '赤信号では停止線の手前で止まります。黄信号でも、安全に止まれない場合を除き止まります。' },
  stop_sign: { law: '道路交通法 第43条', lawEn: 'Road Traffic Act, Art. 43', en: 'At 止まれ the wheels must stop completely at the line, even when nobody is there.', ja: '「止まれ」では、誰もいなくても停止線の直前で完全に止まります。' },
  pedestrian_obstruction: { law: '道路交通法 第38条', lawEn: 'Road Traffic Act, Art. 38', en: 'When someone is crossing or about to cross, stop before the crossing and let them go first.', ja: '横断中・横断しようとする歩行者がいるときは、横断歩道の手前で止まって道を譲ります。' },
  lane_division: { law: '道路交通法 第17条', lawEn: 'Road Traffic Act, Art. 17', en: 'Keep left of the centre line. After a turn, look for the left side first.', ja: '道路の中央から左側を通行します。右左折の後は特に左側を確認しましょう。' },
  sidewalk_driving: { law: '道路交通法 第17条', lawEn: 'Road Traffic Act, Art. 17', en: 'The pavement is for people. Cross it only to enter a property, stopping first.', ja: '歩道は歩行者のものです。出入りで横切るときも、直前で一時停止します。' },
  following_distance: { law: '道路交通法 第26条', lawEn: 'Road Traffic Act, Art. 26', en: 'Leave at least two seconds to the car in front, and more in rain or snow.', ja: '前の車とは2秒以上あけます。雨や雪ではさらに長くとります。' },
  signal_failure: { law: '道路交通法 第53条', lawEn: 'Road Traffic Act, Art. 53', en: 'Indicate 30 m before a turn and 3 seconds before changing lane.', ja: '右左折は30m手前、進路変更は3秒前に合図を出します。' },
  safe_driving: { law: '道路交通法 第70条', lawEn: 'Road Traffic Act, Art. 70', en: 'Choose a speed that lets you stop in the road you can see. After any crash, stop and report it.', ja: '見える範囲で止まれる速度で走ります。事故のときは必ず停止し、警察に届け出ます。' },
  dimming: { law: '道路交通法 第52条', lawEn: 'Road Traffic Act, Art. 52', en: 'Dip to low beam when a vehicle comes towards you or is just ahead.', ja: '対向車や前の車があるときはロービームに切り替えます。' },
  emergency_obstruction: { law: '道路交通法 第40条', lawEn: 'Road Traffic Act, Art. 40', en: 'When you hear a siren, pull over to the left and let it pass. At a junction, clear the junction first, then stop on the left.', ja: 'サイレンが聞こえたら道路の左側に寄って進路を譲ります。交差点の近くでは、交差点を避けて左に寄り、一時停止します。' },
  no_lights: { law: '道路交通法 第52条', lawEn: 'Road Traffic Act, Art. 52', en: 'Switch the headlights on from sunset, in tunnels and in fog.', ja: '日没後やトンネル、霧の中では前照灯をつけます。' },
  railroad_stop: { law: '道路交通法 第33条', lawEn: 'Road Traffic Act, Art. 33', en: 'Stop before every railway crossing, look both ways and listen, then go.', ja: '踏切の直前では必ず止まり、左右と音を確かめてから渡ります。' },
  injury_accident: { law: '自動車運転死傷処罰法 第5条', lawEn: 'Act on Punishment of Acts Inflicting Death or Injury by Driving, Art. 5', en: 'Stop at once, help the injured person, call 119 and 110.', ja: '直ちに停止し、負傷者を救護して、119番と110番に通報します。' },
  cycle_sidewalk: { law: '道路交通法 第63条の4', lawEn: 'Road Traffic Act, Art. 63-4', en: 'On the pavement ride at walking pace on the road side, and stop for people.', ja: '歩道では車道寄りを徐行し、歩行者の妨げになるときは止まります。' },
  railroad_closed: { law: '道路交通法 第33条', lawEn: 'Road Traffic Act, Art. 33', en: 'Never enter once the bell rings. If you are trapped, drive on through the barrier: it gives way.', ja: '警報機が鳴り始めたら、踏切に入ってはいけません。閉じ込められたら、遮断棒を車で押して外に出ます。' },
  junction_blocking: { law: '道路交通法 第50条', lawEn: 'Road Traffic Act, Art. 50', en: 'When traffic ahead is standing, wait before the junction, crosswalk or level crossing, even on green.', ja: '先がつまっているときは、青信号でも交差点・横断歩道・踏切に入らず、手前で待ちます。' },
  sudden_braking: { law: '道路交通法 第24条', lawEn: 'Road Traffic Act, Art. 24', en: 'Brake hard only to avoid danger. Ease off early and brake in several gentle steps.', ja: '危険をさけるとき以外は急ブレーキをかけません。早めにアクセルを戻し、数回に分けて踏みます。' },
  side_clearance: { law: '道路交通法 第18条', lawEn: 'Road Traffic Act, Art. 18', en: 'Leave 1 to 1.5 m beside people and bicycles, or pass at walking pace.', ja: '歩行者や自転車の横を通るときは、1〜1.5mほどあけるか、徐行します。' },
  overtaking: { law: '道路交通法 第30条', lawEn: 'Road Traffic Act, Art. 30', en: 'Do not overtake across a yellow centre line, within 30 m of a junction or crossing, near a crest or in a tunnel.', ja: '黄色の中央線、交差点・踏切・横断歩道の手前30m以内、坂の頂上やトンネルでは追い越しません。' },
  turn_method: { law: '道路交通法 第34条', lawEn: 'Road Traffic Act, Art. 34', en: 'Move to the left edge before a left turn, and to the lane next to the centre before a right turn.', ja: '左折は左端に、右折は中央（右端の車線）に、あらかじめ寄ってから曲がります。' },
  priority_road: { law: '道路交通法 第36条', lawEn: 'Road Traffic Act, Art. 36', en: 'After the stop line, let traffic on the main road pass before you go.', ja: '止まれのあとは、優先道路の車が通り過ぎてから進みます。' },
  right_turn_priority: { law: '道路交通法 第37条', lawEn: 'Road Traffic Act, Art. 37', en: 'When you turn right, let oncoming traffic going straight or turning left go first.', ja: '右折するときは、直進車と左折車を先に行かせます。' },
  horn_misuse: { law: '道路交通法 第54条', lawEn: 'Road Traffic Act, Art. 54', en: 'The horn is for danger or where a sign asks for it, never to say thank you or to hurry others.', ja: 'クラクションは危険をさけるときと標識のある場所だけです。お礼や催促には使いません。' },
  parking_left: { law: '道路交通法 第44条', lawEn: 'Road Traffic Act, Art. 44', en: 'No stopping within 5 m of a junction or crosswalk, or 10 m of a level crossing or bus stop. Use a car park.', ja: '交差点と横断歩道から5m以内、踏切とバス停から10m以内には止められません。駐車場を使いましょう。' },
  ...(Object.fromEntries(
    (['speeding_lt15', 'speeding_15_19', 'speeding_20_24', 'speeding_25_29', 'speeding_30_plus', 'speeding_50_plus'] as const).map((k) => [
      k,
      { law: '道路交通法 第22条', lawEn: 'Road Traffic Act, Art. 22', en: 'Keep to the limit on the sign. Since 1 September 2026, narrow roads with no centre line and no sign are 30 km/h.', ja: '標識の制限速度を守ります。2026年9月1日から、中央線のない生活道路は標識がなくても30km/hです。' },
    ]),
  ) as Record<'speeding_lt15' | 'speeding_15_19' | 'speeding_20_24' | 'speeding_25_29' | 'speeding_30_plus' | 'speeding_50_plus', { law: string; lawEn: string; en: string; ja: string }>),
};

export function speedingRule(excessKmh: number): RuleCode {
  if (excessKmh >= 50) return 'speeding_50_plus';
  if (excessKmh >= 30) return 'speeding_30_plus';
  if (excessKmh >= 25) return 'speeding_25_29';
  if (excessKmh >= 20) return 'speeding_20_24';
  if (excessKmh >= 15) return 'speeding_15_19';
  return 'speeding_lt15';
}

export type Severity = 'minor' | 'standard' | 'serious';

/**
 * Severity tier for display. In Japan bigger offences do not simply carry bigger
 * administrative fines: they score more points and, at the top, leave the fine
 * system altogether (criminal procedure: court, possible licence revocation).
 */
export function severityOf(rule: RuleDef): Severity {
  if (rule.fineJpy === null || rule.points >= 3) return 'serious';
  if (rule.points >= 2 || rule.fineJpy >= 9000) return 'standard';
  return 'minor';
}

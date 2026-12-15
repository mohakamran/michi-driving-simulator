/**
 * Reference schedule of Japanese traffic-violation points (違反点数) and
 * administrative fines (反則金) for an ordinary passenger car (普通車) on
 * general roads. Values follow the National Police Agency schedule as commonly
 * published; they are included as a research/education reference and MUST be
 * checked against current law before being presented as authoritative.
 */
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
  | 'injury_accident'
  | 'cycle_sidewalk';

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
    nameJa: '速度超過（30km/h以上）',
    nameEn: 'Speeding (30+ km/h over) — criminal case',
    points: 6,
    fineJpy: null,
  },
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
    following_distance: 6000, signal_failure: 5000, safe_driving: 7000, speeding_lt15: 7000, speeding_15_19: 9000,
    speeding_20_24: 12000, speeding_25_29: 15000, speeding_30_plus: null, railroad_stop: 7000, no_lights: 6000, dimming: 5000, injury_accident: null,
  },
  scooter: {
    signal_disregard: 6000, stop_sign: 5000, pedestrian_obstruction: 6000, lane_division: 6000, sidewalk_driving: 6000,
    following_distance: 5000, signal_failure: 5000, safe_driving: 6000, speeding_lt15: 6000, speeding_15_19: 7000,
    speeding_20_24: 10000, speeding_25_29: 12000, speeding_30_plus: null, railroad_stop: 6000, no_lights: 5000, dimming: 5000, injury_accident: null,
  },
  bicycle: {
    signal_disregard: 6000, stop_sign: 5000, lane_division: 6000, cycle_sidewalk: 3000, railroad_stop: 7000, no_lights: 5000, injury_accident: null,
  },
};

/** Accumulated points at which a first-time offender's licence is suspended (免許停止). */
export const SUSPENSION_POINTS = 6;

export function speedingRule(excessKmh: number): RuleCode {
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

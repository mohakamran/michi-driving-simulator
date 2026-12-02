import type { BehaviourEvent, TelemetrySample } from './types';
import type { SessionSummary } from './summary';

/**
 * Data for the end-of-session results dashboard and its PDF: chart series
 * (down-sampled for drawing), the route, event markers, speed bands and a few
 * descriptive driving-style figures. Everything is derived from the recorded
 * samples and events — no hidden scoring.
 */
export type MarkerKind = 'violation' | 'collision' | 'harsh' | 'near_miss';

export interface ReportMarker {
  t: number;
  x: number;
  z: number;
  kind: MarkerKind;
  labelEn: string;
  labelJa: string;
}

export interface ReportSeries {
  t: number[];
  speedKmh: number[];
  limitKmh: (number | null)[];
  throttle: number[];
  brake: number[];
  accelLong: number[];
  accelLat: number[];
  x: number[];
  z: number[];
}

export interface SpeedBand {
  label: string;
  fromKmh: number;
  toKmh: number;
  seconds: number;
}

export interface SessionReport {
  series: ReportSeries;
  markers: ReportMarker[];
  bands: SpeedBand[];
  /** Share of moving time within the posted limit (0..1); null when no limit was ever posted. */
  withinLimitShare: number | null;
  /** Share of samples with gentle longitudinal and lateral acceleration (0..1). */
  smoothShare: number;
  /** Share of the session spent stationary (0..1). */
  stoppedShare: number;
  /** Turns and lane changes that were signalled (0..1); null when there were none. */
  signalShare: number | null;
  maxBrakeDecel: number;
  maxLatAccel: number;
}

/** Gentle-driving thresholds (m/s²) used for `smoothShare`. */
export const SMOOTH_LONG = 2.0;
export const SMOOTH_LAT = 2.5;
const MOVING_KMH = 3;
/** Accelerations above this (m/s²) come from collisions, not from driving. */
const IMPULSE = 15;

const MARKER_TYPES: Partial<Record<BehaviourEvent['type'], MarkerKind>> = {
  penalty: 'violation',
  collision: 'collision',
  hard_braking: 'harsh',
  sudden_acceleration: 'harsh',
  pedestrian_near_miss: 'near_miss',
};

function markerLabel(e: BehaviourEvent): { en: string; ja: string } {
  switch (e.type) {
    case 'penalty':
      return { en: String(e.data.rule_en), ja: String(e.data.rule_ja) };
    case 'collision': {
      const o = String(e.data.obstacle_type ?? '');
      return o === 'pedestrian'
        ? { en: 'Collision with a pedestrian', ja: '歩行者と接触' }
        : o === 'vehicle'
          ? { en: 'Collision with a vehicle', ja: '車両と衝突' }
          : { en: 'Collision', ja: '衝突' };
    }
    case 'hard_braking':
      return { en: 'Hard braking', ja: '急ブレーキ' };
    case 'sudden_acceleration':
      return { en: 'Sudden acceleration', ja: '急発進' };
    case 'pedestrian_near_miss':
      return { en: 'Pedestrian near miss', ja: '歩行者ヒヤリ' };
    default:
      return { en: e.type, ja: e.type };
  }
}

/** Evenly thinned indices (always keeps the first and last sample). */
export function thinIndices(n: number, max: number): number[] {
  if (n <= max) return Array.from({ length: n }, (_, i) => i);
  const out: number[] = [];
  const step = (n - 1) / (max - 1);
  for (let i = 0; i < max; i++) out.push(Math.round(i * step));
  return out;
}

export function buildReport(samples: TelemetrySample[], events: BehaviourEvent[], summary: SessionSummary, maxPoints = 900): SessionReport {
  const idx = thinIndices(samples.length, maxPoints);
  const pick = <T>(f: (s: TelemetrySample) => T) => idx.map((i) => f(samples[i]));
  const series: ReportSeries = {
    t: pick((s) => s.sim_time_s),
    speedKmh: pick((s) => s.speed_kmh),
    limitKmh: pick((s) => s.speed_limit_kmh),
    throttle: pick((s) => s.throttle_input),
    brake: pick((s) => s.brake_input),
    accelLong: pick((s) => s.accel_long_mps2),
    accelLat: pick((s) => s.accel_lat_mps2),
    x: pick((s) => s.pos_x_m),
    z: pick((s) => s.pos_z_m),
  };

  const markers: ReportMarker[] = [];
  for (const e of events) {
    const kind = MARKER_TYPES[e.type];
    if (!kind) continue;
    const l = markerLabel(e);
    markers.push({ t: e.sim_time_s, x: e.pos_x_m, z: e.pos_z_m, kind, labelEn: l.en, labelJa: l.ja });
  }

  // Time per speed band (sample-to-sample durations).
  const edges = [0, 10, 20, 30, 40, 50, 60];
  const bands: SpeedBand[] = edges.map((from, i) => {
    const to = edges[i + 1] ?? Infinity;
    return { label: to === Infinity ? `${from}+` : `${from}–${to}`, fromKmh: from, toKmh: to, seconds: 0 };
  });
  let moving = 0;
  let within = 0;
  let limited = false;
  let smooth = 0;
  let stopped = 0;
  let maxBrake = 0;
  let maxLat = 0;
  for (let i = 0; i < samples.length; i++) {
    const s = samples[i];
    const dt = i + 1 < samples.length ? samples[i + 1].sim_time_s - s.sim_time_s : 0;
    const band = bands.find((b) => s.speed_kmh >= b.fromKmh && s.speed_kmh < b.toKmh) ?? bands[bands.length - 1];
    band.seconds += dt;
    if (s.speed_kmh >= MOVING_KMH) {
      moving += dt;
      if (s.speed_limit_kmh !== null) {
        limited = true;
        if (s.speed_kmh <= s.speed_limit_kmh + 0.5) within += dt;
      } else within += dt;
    } else stopped += dt;
    if (Math.abs(s.accel_long_mps2) < SMOOTH_LONG && Math.abs(s.accel_lat_mps2) < SMOOTH_LAT) smooth++;
    // Collision impulses are not driving inputs: ignore physically impossible spikes.
    if (Math.abs(s.accel_long_mps2) <= IMPULSE) maxBrake = Math.max(maxBrake, -s.accel_long_mps2);
    if (Math.abs(s.accel_lat_mps2) <= IMPULSE) maxLat = Math.max(maxLat, Math.abs(s.accel_lat_mps2));
  }
  const total = summary.duration_s || 1;
  const manoeuvres = summary.turns + summary.lane_changes;
  return {
    series,
    markers,
    bands,
    withinLimitShare: limited && moving > 0 ? within / moving : null,
    smoothShare: samples.length ? smooth / samples.length : 1,
    stoppedShare: Math.min(1, stopped / total),
    signalShare: manoeuvres > 0 ? 1 - (summary.turns_without_signal + summary.lane_changes_without_signal) / manoeuvres : null,
    maxBrakeDecel: maxBrake,
    maxLatAccel: maxLat,
  };
}

/** The session summary as a two-column CSV (metric, value); penalties listed after. */
export function summaryToCsv(summary: SessionSummary, report: SessionReport): string {
  const esc = (v: unknown) => {
    const s = v === null || v === undefined ? '' : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const rows: [string, unknown][] = [];
  for (const [k, v] of Object.entries(summary)) if (k !== 'penalties') rows.push([k, typeof v === 'number' ? +v.toFixed(4) : v]);
  rows.push(['within_limit_share', report.withinLimitShare === null ? null : +report.withinLimitShare.toFixed(4)]);
  rows.push(['smooth_share', +report.smoothShare.toFixed(4)]);
  rows.push(['stopped_share', +report.stoppedShare.toFixed(4)]);
  rows.push(['signal_share', report.signalShare === null ? null : +report.signalShare.toFixed(4)]);
  rows.push(['max_brake_decel_mps2', +report.maxBrakeDecel.toFixed(3)]);
  rows.push(['max_lat_accel_mps2', +report.maxLatAccel.toFixed(3)]);
  for (const b of report.bands) rows.push([`time_${b.label.replace('–', '_').replace('+', '_plus')}_kmh_s`, +b.seconds.toFixed(2)]);
  let out = 'metric,value\n' + rows.map(([k, v]) => `${esc(k)},${esc(v)}`).join('\n') + '\n';
  if (summary.penalties.length) {
    out += '\npenalty_time_s,rule_en,rule_ja,points,fine_jpy\n';
    out += summary.penalties.map((p) => [p.sim_time_s.toFixed(2), p.rule_en, p.rule_ja, p.points, p.fine_jpy].map(esc).join(',')).join('\n') + '\n';
  }
  return out;
}

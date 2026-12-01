import type { BehaviourEvent, TelemetrySample } from './types';

/**
 * Descriptive session summary computed only from recorded samples and events.
 * These are raw behavioural counts and kinematic statistics, not validated
 * psychological measures.
 */
export interface SessionSummary {
  duration_s: number;
  distance_m: number;
  mean_speed_kmh: number;
  max_speed_kmh: number;
  mean_abs_accel_long_mps2: number;
  samples: number;
  events: number;
  collisions: number;
  red_light_violations: number;
  entered_on_yellow: number;
  stop_sign_violations: number;
  hard_braking: number;
  sudden_acceleration: number;
  speeding_episodes: number;
  off_road_episodes: number;
  wrong_side_episodes: number;
  lane_changes: number;
  vehicle_resets: number;
}

export function summarise(samples: TelemetrySample[], events: BehaviourEvent[]): SessionSummary {
  const n = samples.length;
  const last = samples[n - 1];
  let sumV = 0;
  let maxV = 0;
  let sumA = 0;
  for (const s of samples) {
    sumV += s.speed_kmh;
    maxV = Math.max(maxV, s.speed_kmh);
    sumA += Math.abs(s.accel_long_mps2);
  }
  const count = (t: BehaviourEvent['type']) => events.filter((e) => e.type === t).length;
  return {
    duration_s: last?.sim_time_s ?? 0,
    distance_m: last?.distance_m ?? 0,
    mean_speed_kmh: n ? sumV / n : 0,
    max_speed_kmh: maxV,
    mean_abs_accel_long_mps2: n ? sumA / n : 0,
    samples: n,
    events: events.length,
    collisions: count('collision'),
    red_light_violations: count('red_light_violation'),
    entered_on_yellow: count('entered_on_yellow'),
    stop_sign_violations: count('stop_sign_violation'),
    hard_braking: count('hard_braking'),
    sudden_acceleration: count('sudden_acceleration'),
    speeding_episodes: count('speeding_start'),
    off_road_episodes: count('off_road_start'),
    wrong_side_episodes: count('wrong_side_start'),
    lane_changes: count('lane_change'),
    vehicle_resets: count('vehicle_reset'),
  };
}

/** Flat event table for CSV: event payload keys become `data_<key>` columns. */
export function eventsToCsv(events: BehaviourEvent[]): string {
  const dataKeys = [...new Set(events.flatMap((e) => Object.keys(e.data)))].sort();
  const cols = ['seq', 'sim_time_s', 'sim_step', 'type', 'pos_x_m', 'pos_z_m', 'speed_mps', ...dataKeys.map((k) => `data_${k}`)];
  const esc = (v: unknown) => {
    if (v === null || v === undefined) return '';
    const s = String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const rows = events.map((e) =>
    [e.seq, e.sim_time_s, e.sim_step, e.type, e.pos_x_m.toFixed(4), e.pos_z_m.toFixed(4), e.speed_mps.toFixed(4), ...dataKeys.map((k) => e.data[k])]
      .map(esc)
      .join(','),
  );
  return [cols.join(','), ...rows].join('\n') + '\n';
}

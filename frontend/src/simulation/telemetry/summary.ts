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
  turns: number;
  turns_without_signal: number;
  lane_changes_without_signal: number;
  tailgating_episodes: number;
  pedestrian_encounters: number;
  pedestrian_yield_violations: number;
  pedestrian_near_misses: number;
  pedestrian_collisions: number;
  vehicle_collisions: number;
  destinations_reached: number;
  /** Road situations met (roadworks, animals, ambulances…) and how many were handled well. */
  situations: number;
  situations_handled: number;
  skids: number;
  abs_activations: number;
  signal_reminders: number;
  headlights_off_in_dark: number;
  high_beam_glare: number;
  safety_checks: number;
  safety_checks_missed: number;
  /** Share of samples with the headlights on, 0..1. */
  headlights_on_share: number;
  /** Mean / minimum estimated road illuminance over the drive (lx, model estimate). */
  mean_road_illuminance_lx: number;
  min_road_illuminance_lx: number;
  penalty_points: number;
  penalty_fines_jpy: number;
  penalties: {
    sim_time_s: number;
    rule_ja: string;
    rule_en: string;
    points: number;
    fine_jpy: number | null;
  }[];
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
  const penalties = events
    .filter((e) => e.type === 'penalty')
    .map((e) => ({
      sim_time_s: e.sim_time_s,
      rule_ja: String(e.data.rule_ja),
      rule_en: String(e.data.rule_en),
      points: Number(e.data.points),
      fine_jpy: e.data.fine_jpy === null ? null : Number(e.data.fine_jpy),
    }));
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
    turns: count('turn'),
    turns_without_signal: count('turn_without_signal'),
    lane_changes_without_signal: count('lane_change_without_signal'),
    tailgating_episodes: count('tailgating_start'),
    pedestrian_encounters: count('pedestrian_encounter'),
    pedestrian_yield_violations: count('pedestrian_yield_violation'),
    pedestrian_near_misses: count('pedestrian_near_miss'),
    pedestrian_collisions: events.filter((e) => e.type === 'collision' && e.data.obstacle_type === 'pedestrian').length,
    vehicle_collisions: events.filter((e) => e.type === 'collision' && e.data.obstacle_type === 'vehicle').length,
    destinations_reached: count('destination_reached'),
    situations: count('situation_result'),
    situations_handled: events.filter((e) => e.type === 'situation_result' && e.data.outcome === 'good').length,
    skids: count('skid_start'),
    abs_activations: count('abs_activation'),
    signal_reminders: count('signal_reminder'),
    headlights_off_in_dark: count('headlights_off_in_dark'),
    high_beam_glare: count('high_beam_glare'),
    safety_checks: count('safety_check'),
    safety_checks_missed: events.filter((e) => e.type === 'safety_check' && !e.data.done).length,
    headlights_on_share: n ? samples.filter((x) => x.headlights_on).length / n : 0,
    mean_road_illuminance_lx: n ? samples.reduce((a, x) => a + (x.road_illuminance_lx ?? 0), 0) / n : 0,
    min_road_illuminance_lx: n ? samples.reduce((a, x) => Math.min(a, x.road_illuminance_lx ?? 0), Infinity) : 0,
    penalty_points: penalties.reduce((a, p) => a + p.points, 0),
    penalty_fines_jpy: penalties.reduce((a, p) => a + (p.fine_jpy ?? 0), 0),
    penalties,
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

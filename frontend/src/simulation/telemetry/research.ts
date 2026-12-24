import { create } from 'zustand';
import { TELEMETRY_COLUMNS } from './TelemetryRecorder';
import type { BehaviourEventType } from './types';
import type { SessionSummary } from './summary';

/**
 * Research tools: participant / condition labels, a data dictionary (codebook)
 * for every exported column, and a local log of finished sessions that can be
 * exported as one CSV (one row per session) for analysis in R, SPSS, Excel or
 * Python. Everything stays in this browser; nothing is uploaded.
 */

// ── Participant and condition ─────────────────────────────────────────────

export interface ResearchInfo {
  participantId: string;
  condition: string;
  notes: string;
}

const INFO_KEY = 'michi.research';
const loadInfo = (): ResearchInfo => {
  try {
    const v = JSON.parse(localStorage.getItem(INFO_KEY) ?? 'null');
    if (v && typeof v === 'object')
      return {
        participantId: String(v.participantId ?? ''),
        condition: String(v.condition ?? ''),
        notes: String(v.notes ?? ''),
      };
  } catch {
    /* ignore */
  }
  return { participantId: '', condition: '', notes: '' };
};

export const useResearch = create<ResearchInfo & { setInfo: (p: Partial<ResearchInfo>) => void }>((set, get) => ({
  ...loadInfo(),
  setInfo: (p) => {
    set(p);
    const { participantId, condition, notes } = get();
    try {
      localStorage.setItem(INFO_KEY, JSON.stringify({ participantId, condition, notes }));
    } catch {
      /* ignore */
    }
  },
}));

/** Safe for file names: letters, digits, dash and underscore. */
export const fileSafe = (s: string): string =>
  s
    .trim()
    .replace(/[^A-Za-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);

// ── Session log ───────────────────────────────────────────────────────────

/** One finished session, flat (one CSV row). */
export type SessionRow = Record<string, string | number | null>;

const LOG_KEY = 'michi.sessionLog';
const LOG_MAX = 2000;

export function loadSessionLog(): SessionRow[] {
  try {
    const v = JSON.parse(localStorage.getItem(LOG_KEY) ?? '[]');
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

/** Adds (or replaces, by session_id) a session in the local log. */
export function saveSessionRow(row: SessionRow): void {
  const log = loadSessionLog().filter((r) => r.session_id !== row.session_id);
  log.push(row);
  try {
    localStorage.setItem(LOG_KEY, JSON.stringify(log.slice(-LOG_MAX)));
  } catch {
    /* storage full: keep going without the log */
  }
}

export function clearSessionLog(): void {
  try {
    localStorage.removeItem(LOG_KEY);
  } catch {
    /* ignore */
  }
}

/** Flat per-session row: identifiers, conditions, then every numeric summary measure. */
export function sessionRow(
  meta: {
    session_id: string;
    participant_id: string;
    condition: string;
    notes: string;
    started_at_utc: string;
    ended_at_utc: string;
    map_id: string;
    mode: string;
    vehicle_id: string;
    transmission?: string;
    time_of_day: string;
    darkness: number;
    weather: string;
    weather_intensity: number;
    street_lights: number;
    traffic: string;
    pedestrians: string;
    lesson_score: number | null;
    lesson_passed: number | null;
    test_score?: number | null;
    reaction_median_s?: number | null;
    hazard_collisions?: number | null;
    mission_status: string | null;
    simulation_version: string;
  },
  summary: SessionSummary,
): SessionRow {
  const row: SessionRow = { ...meta };
  for (const [k, v] of Object.entries(summary)) if (typeof v === 'number') row[k] = +v.toFixed(4);
  return row;
}

const esc = (v: unknown) => {
  const s = v === null || v === undefined ? '' : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export function rowsToCsv(rows: SessionRow[]): string {
  if (!rows.length) return '';
  const cols: string[] = [];
  for (const r of rows) for (const k of Object.keys(r)) if (!cols.includes(k)) cols.push(k);
  return cols.join(',') + '\n' + rows.map((r) => cols.map((c) => esc(r[c])).join(',')).join('\n') + '\n';
}

// ── Codebook ──────────────────────────────────────────────────────────────

type Entry = [unit: string, description: string];

/** Telemetry columns (one row per sample, 10 Hz by default). */
export const TELEMETRY_CODEBOOK: Record<(typeof TELEMETRY_COLUMNS)[number], Entry> = {
  sample_index: ['count', 'Sample number from 0'],
  sim_time_s: ['s', 'Simulation time since the drive started (pauses excluded)'],
  sim_step: ['count', 'Physics step number (fixed 120 Hz)'],
  pos_x_m: ['m', 'Car position, east (+) / west (−)'],
  pos_y_m: ['m', 'Car height above the ground plane'],
  pos_z_m: ['m', 'Car position, south (+) / north (−)'],
  yaw_rad: ['rad', 'Heading angle in world coordinates; 0 faces south (+Z), positive = turned left'],
  heading_deg: ['deg', 'Compass heading: 0 = north, 90 = east'],
  pitch_rad: ['rad', 'Body pitch (+ = nose up)'],
  roll_rad: ['rad', 'Body roll'],
  yaw_rate_radps: ['rad/s', 'Rate of turn (+ = turning left)'],
  speed_mps: ['m/s', 'Speed'],
  speed_kmh: ['km/h', 'Speed'],
  vel_long_mps: ['m/s', 'Velocity along the car (+ forward, − reversing)'],
  vel_lat_mps: ['m/s', 'Sideways velocity (+ = left)'],
  accel_long_mps2: ['m/s²', 'Longitudinal acceleration (− = braking)'],
  accel_lat_mps2: ['m/s²', 'Lateral acceleration (+ = to the left)'],
  steer_input: ['−1..1', 'Steering command (+ = left); wheel or keyboard'],
  steer_angle_rad: ['rad', 'Front road-wheel angle'],
  throttle_input: ['0..1', 'Accelerator pedal command after keyboard ramping'],
  brake_input: ['0..1', 'Brake pedal command'],
  handbrake: ['0/1', 'Handbrake applied'],
  gear: ['D/R/N', 'Direction: drive, reverse or neutral'],
  gear_selected: ['label', 'Gear engaged: P R N D1–D6 on an automatic, R N 1–6 on a manual'],
  engine_rpm: ['rpm', 'Engine speed (model)'],
  location_kind: ['category', 'road / intersection / sidewalk / offroad / course'],
  road_id: ['id', 'Road the car is on (map definition id)'],
  lane: ['index', 'Lane from the kerb (0 = leftmost); empty if not on a road'],
  speed_limit_kmh: ['km/h', 'Posted speed limit at the car'],
  distance_m: ['m', 'Cumulative distance driven'],
  damage_pct: ['%', 'Vehicle damage from collisions'],
  indicator: ['category', 'Turn indicator: left / right / none'],
  lead_gap_m: ['m', 'Bumper-to-bumper gap to the vehicle ahead (empty if none within 80 m)'],
  lead_time_headway_s: ['s', 'Time headway to the vehicle ahead (gap ÷ own speed)'],
  nearest_pedestrian_m: ['m', 'Distance to the nearest pedestrian'],
  time_of_day: ['category', 'morning / day / afternoon / dusk / night'],
  weather: ['category', 'clear / rain / snow / fog'],
  destination_id: ['id', 'Current navigation destination (empty if none)'],
  route_remaining_m: ['m', 'Route distance left to the destination'],
  penalty_points: ['points', 'Cumulative Japanese violation points (違反点数) this drive'],
  darkness: ['0..1', 'Darkness setting for dusk / night (0 = light, 1 = darkest)'],
  weather_intensity: ['0..1', 'Rain / snow / fog strength setting'],
  street_lights: ['0..1', 'Street-lighting level setting (0 = off, 0.5 = standard, 1 = bright)'],
  road_friction: ['×', 'Tyre–road friction multiplier for the weather (1 = dry)'],
  grip_used: ['0..1', 'Share of available tyre grip in use (friction circle)'],
  sideslip_deg: ['deg', 'Body sideslip angle (+ = sliding left); large values = skidding'],
  abs_active: ['0/1', 'Anti-lock brakes intervening'],
  head_yaw_deg: ['deg', 'Driver head-turn (+ = left): look keys Z / X / G or mouse'],
  headlights_on: ['0/1', 'Headlights on'],
  headlights: ['category', 'Headlight switch: off / low / high'],
  road_illuminance_lx: [
    'lx',
    'ESTIMATED horizontal illuminance on the road at the car: point-source inverse-square model of nearby street lamps (road lamp 2000 cd at 8.1 m, security light 280 cd at 6.2 m, scaled by street_lights) plus a sky term. A model estimate, not a photometric measurement of the rendered image.',
  ],
};

/** Event types (events CSV; payload keys appear as data_<key> columns). */
export const EVENT_CODEBOOK: Partial<Record<BehaviourEventType, string>> = {
  session_start: 'Drive started; payload holds the scenario and conditions',
  collision: 'Contact with a vehicle, pedestrian, pole, wall or prop; impact speed in m/s',
  hard_braking: 'Deceleration beyond the hard-braking threshold',
  sudden_acceleration: 'Acceleration beyond the threshold',
  speeding_start: 'Speed above the posted limit (start of episode)',
  speeding_end: 'End of a speeding episode with its maximum speed',
  red_light_violation: 'Crossed a stop line on red, or rode across a zebra crossing on a red pedestrian light (on_crosswalk = true) (信号無視)',
  gear_change: 'Driver moved the selector or changed gear; data: from, to, transmission (AT/MT), speed_kmh',
  gear_refused: 'A shift was refused: reverse while moving, or a manual downshift that would over-rev; data: gear, reason',
  vehicle_wrecked: 'Damage reached 100 %: the car was out of action and the drive ended; data: collisions, damage_pct',
  crossing_button_pressed: 'A pedestrian pressed the button of a push-button crossing (押しボタン式信号) ahead of the driver; data: crossing_id, distance_m, time_to_red_s',
  entered_on_yellow: 'Crossed a stop line on yellow',
  stop_sign_compliance: 'Came to a full stop at 止まれ',
  stop_sign_violation: 'Did not stop at 止まれ',
  off_road_start: 'Left the carriageway (sidewalk / off-road)',
  wrong_side_start: 'Drove on the right-hand (wrong) side',
  lane_change: 'Lane change; signalled = indicator used',
  lane_change_without_signal: 'Lane change without the indicator (合図不履行)',
  turn: 'Turn at an intersection; signalled = indicator used',
  turn_without_signal: 'Turn without the indicator (合図不履行)',
  signal_reminder: 'Real-time reminder: turning with no indicator on',
  tailgating_start: 'Following too closely (車間距離不保持): gap under half the guideline distance (speed − 15 m up to 60 km/h, speed in m above; doubled when wet) and under 1.5 s for 3 s; data: time_headway_s, gap_m, guide_m, speed_kmh',
  battery_low: 'Electric bicycle: battery down to 20 %',
  battery_empty: 'Electric bicycle: battery empty, assist off; data: speed_kmh',
  battery_charge_start: 'Electric bicycle: rider stopped and started a battery swap (J); data: battery_pct',
  battery_charge_refused: 'Electric bicycle: tried to recharge while moving; data: reason',
  battery_recharged: 'Electric bicycle: battery full again',
  pedestrian_behaviour:
    'A pedestrian within 80 m did something risky: red_light_cross (crossed against the signal after waiting), flash_start (started on the flashing signal), no_look_cross (child ran out at an unsignalised crossing), distracted_cross (phone user started late). data: behaviour, pedestrian_kind (child/teen/adult/elderly), pedestrian_gender, distracted, distance_to_driver_m, driver_speed_kmh',
  cycle_on_sidewalk: 'Bicycle: entered the pavement (allowed only slowly, pedestrians first); data: speed_kmh',
  cycle_sidewalk_fast: 'Bicycle: faster than ~10 km/h on the pavement for 3 s (歩道徐行等義務違反, blue ticket ¥3,000); data: speed_kmh',
  two_stage_turn: 'Reserved: two-stage right turn (二段階右折) by a moped or bicycle',
  following_close: 'Warning: gap to the car ahead under the guideline distance for 1.5 s; data: gap_m, guide_m, speed_kmh',
  pedestrian_yield_violation: 'Did not give way to a pedestrian at a crossing',
  pedestrian_near_miss: 'Passed a pedestrian too closely or too fast',
  railroad_stop_violation: 'Did not stop before a level crossing',
  situation_start: 'A road situation began: situation = roadworks / breakdown / cargo / slippery / child / lead_brake / animal / ambulance',
  situation_result: 'It ended: outcome = good (handled well) / fast (no contact, but above 40 km/h) / hit (collision) / blocked (did not make way for the ambulance)',
  skid_start: 'Car began to slide (large sideslip or saturated grip)',
  skid_end: 'Slide ended',
  abs_activation: 'ABS intervened under braking',
  safety_check: 'Shoulder check before a left turn (巻き込み確認) or lane change; done = looked that way in time',
  headlights_change: 'Headlight switch changed (off / low / high)',
  headlights_off_in_dark: 'Driving with headlights off when they are required (無灯火)',
  high_beam_glare: 'High beam on with an oncoming car within 120 m (減光 not done)',
  penalty: 'A violation point / fine was assessed; rule and amount in the payload',
  lesson_deduction: 'Instructor deducted points in a lesson',
  lesson_complete: 'Lesson finished with score and pass / fail',
  mission_complete: 'Mission reached the destination in time',
  skill_test_complete: 'Test my driving finished; data: score (0–100), grade, verdict, end_reason, mistakes, distance_m, goal_kind, goal_reached',
  test_goal_set: 'Test my driving goal chosen at random; data: kind (point / park), goal, route_length_m, stops, goal_x, goal_z',
  test_stop_reached: 'Test my driving: a stop on the way to the goal reached; data: stop, of, time_s',
  horn: 'Horn sounded (bell on a bicycle), logged when released; data: duration_s, speed_kmh',
  test_goal_reached: 'Test goal reached or car parked; data: kind, time_s, park_offset_m, park_angle_deg, park_shunts (direction changes), park_time_s',
  hazard_onset: 'Reaction test: a hazard began; data: hazard (child = a child runs into the road, lead = the vehicle ahead brakes hard), index, speed_kmh, gap_m, ttc_s',
  hazard_response:
    'Reaction test: result of one hazard; data: response (brake / steer / none / already_braking), reaction_s (onset to brake pedal or clear steering; empty if none), throttle_release_s, speed_at_onset_kmh, min_gap_m, outcome (stopped / avoided / collision)',
  hazard_test_complete: 'Reaction test finished; data: hazards, median_reaction_s, collisions, stopped, avoided',
  mission_failed: 'Mission ran out of time or failed',
  environment_change: 'Time of day, weather or lighting changed during the drive',
};

/** Session summary measures (summary CSV and the session log). */
export const SUMMARY_CODEBOOK: Record<string, Entry> = {
  duration_s: ['s', 'Drive length'],
  reaction_median_s: ['s', 'Reaction test: median time from hazard onset to braking or steering'],
  hazard_collisions: ['count', 'Reaction test: hazards that ended in a collision'],
  distance_m: ['m', 'Distance driven'],
  mean_speed_kmh: ['km/h', 'Mean speed over all samples'],
  max_speed_kmh: ['km/h', 'Highest speed'],
  mean_abs_accel_long_mps2: ['m/s²', 'Mean absolute longitudinal acceleration (smoothness)'],
  turns_without_signal: ['count', 'Turns without the indicator'],
  lane_changes_without_signal: ['count', 'Lane changes without the indicator'],
  situations: ['count', 'Road situations met (roadworks, broken-down car, cargo, slippery patch, child, hard braking ahead, animal, ambulance)'],
  situations_handled: ['count', 'Road situations handled well (slowly and without contact, or made way)'],
  skids: ['count', 'Skid episodes'],
  abs_activations: ['count', 'ABS interventions'],
  signal_reminders: ['count', 'Indicator reminders shown'],
  headlights_off_in_dark: ['count', '無灯火 episodes'],
  high_beam_glare: ['count', 'High beam left on toward oncoming cars'],
  safety_checks: ['count', 'Shoulder checks required (left turns + lane changes)'],
  safety_checks_missed: ['count', 'Required shoulder checks not done'],
  headlights_on_share: ['0..1', 'Share of the drive with headlights on'],
  mean_road_illuminance_lx: ['lx', 'Mean estimated road illuminance (model estimate)'],
  min_road_illuminance_lx: ['lx', 'Lowest estimated road illuminance (model estimate)'],
  penalty_points: ['points', 'Total violation points'],
  penalty_fines_jpy: ['JPY', 'Total administrative fines (反則金)'],
};

/** Codebook as CSV: file, column, unit, description. */
export function codebookCsv(): string {
  const rows: string[][] = [['file', 'column', 'unit', 'description']];
  for (const c of TELEMETRY_COLUMNS) rows.push(['telemetry.csv', c, ...TELEMETRY_CODEBOOK[c]]);
  rows.push(['events.csv', 'seq', 'count', 'Event number']);
  rows.push(['events.csv', 'type', 'category', 'Event type (see the event rows below)']);
  rows.push(['events.csv', 'sim_time_s', 's', 'Simulation time of the event']);
  for (const [t, d] of Object.entries(EVENT_CODEBOOK)) rows.push(['events.csv', `type = ${t}`, 'event', d!]);
  for (const [k, [u, d]] of Object.entries(SUMMARY_CODEBOOK)) rows.push(['summary.csv / sessions.csv', k, u, d]);
  rows.push(['sessions.csv', 'participant_id / condition / notes', 'text', 'Entered by the researcher in the garage (Research box) before the drive']);
  rows.push(['sessions.csv', 'darkness / weather_intensity / street_lights', '0..1', 'Condition settings at the start of the drive']);
  return rows.map((r) => r.map(esc).join(',')).join('\n') + '\n';
}

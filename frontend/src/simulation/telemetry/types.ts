/**
 * Research data model (client side). Column names here are the stable export
 * names used by future CSV/JSON exports. All quantities are SI unless the
 * column name states otherwise (e.g. `_kmh`, `_deg`).
 */
export interface TelemetrySample {
  sample_index: number;
  sim_time_s: number;
  sim_step: number;
  pos_x_m: number;
  pos_y_m: number;
  pos_z_m: number;
  yaw_rad: number;
  /** Compass heading: 0 = north (−Z), 90 = east (+X). */
  heading_deg: number;
  pitch_rad: number;
  roll_rad: number;
  yaw_rate_radps: number;
  speed_mps: number;
  speed_kmh: number;
  vel_long_mps: number;
  vel_lat_mps: number;
  accel_long_mps2: number;
  accel_lat_mps2: number;
  steer_input: number; // −1..1, + = left
  steer_angle_rad: number;
  /** Pedal command 0..1 after keyboard ramp shaping (not raw key state). */
  throttle_input: number;
  brake_input: number;
  handbrake: 0 | 1;
  gear: 'D' | 'R';
  location_kind: string;
  road_id: string;
  lane: number | null;
  speed_limit_kmh: number | null;
  distance_m: number;
  damage_pct: number;
}

export type BehaviourEventType =
  | 'session_start'
  | 'session_pause'
  | 'session_resume'
  | 'vehicle_reset'
  | 'collision'
  | 'hard_braking'
  | 'sudden_acceleration'
  | 'speeding_start'
  | 'speeding_end'
  | 'stop_line_crossed'
  | 'red_light_violation'
  | 'entered_on_yellow'
  | 'stopped_at_red'
  | 'red_wait_end'
  | 'stop_sign_compliance'
  | 'stop_sign_violation'
  | 'off_road_start'
  | 'off_road_end'
  | 'wrong_side_start'
  | 'wrong_side_end'
  | 'lane_change';

export type EventValue = number | string | boolean | null;

export interface BehaviourEvent {
  seq: number;
  sim_time_s: number;
  sim_step: number;
  type: BehaviourEventType;
  pos_x_m: number;
  pos_z_m: number;
  speed_mps: number;
  data: Record<string, EventValue>;
}

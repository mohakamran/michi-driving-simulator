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
  gear: 'D' | 'R' | 'N';
  /** Gear actually engaged: P R N D on an automatic (D1–D6 while driving), R N 1–6 on a manual. */
  gear_selected: string;
  /** Engine speed (rpm). */
  engine_rpm: number;
  location_kind: string;
  road_id: string;
  lane: number | null;
  speed_limit_kmh: number | null;
  distance_m: number;
  damage_pct: number;
  indicator: 'left' | 'right' | 'none';
  /** Bumper-to-bumper gap to the AI vehicle ahead in the same path (m); null if none within 80 m. */
  lead_gap_m: number | null;
  lead_time_headway_s: number | null;
  nearest_pedestrian_m: number | null;
  time_of_day: string;
  weather: string;
  destination_id: string;
  route_remaining_m: number | null;
  penalty_points: number;
  /** Environment settings: darkness, weather strength and street lighting, each 0..1 (see codebook). */
  darkness: number;
  weather_intensity: number;
  street_lights: number;
  /** Tyre–road friction multiplier for the weather (1 = dry). */
  road_friction: number;
  /** Share of available tyre grip in use, 0..1. */
  grip_used: number;
  /** Body sideslip angle (deg): + = sliding to the left. */
  sideslip_deg: number;
  abs_active: 0 | 1;
  /** Driver head-turn command (deg, + = left): keys Z / X / G or mouse look. */
  head_yaw_deg: number;
  headlights_on: 0 | 1;
  /** Headlight setting: off / low (dipped) / high (main beam). */
  headlights: 'off' | 'low' | 'high';
  /** Estimated horizontal illuminance on the road at the car (lx), from street lamps + sky. Model estimate. */
  road_illuminance_lx: number;
}

export type BehaviourEventType =
  | 'session_start'
  | 'session_pause'
  | 'session_resume'
  | 'vehicle_reset'
  | 'collision'
  | 'vehicle_wrecked'
  | 'hard_braking'
  | 'sudden_acceleration'
  | 'speeding_start'
  | 'speeding_end'
  | 'stop_line_crossed'
  | 'red_light_violation'
  | 'crossing_button_pressed'
  | 'gear_change'
  | 'gear_refused'
  | 'entered_on_yellow'
  | 'stopped_at_red'
  | 'red_wait_end'
  | 'stop_sign_compliance'
  | 'stop_sign_violation'
  | 'off_road_start'
  | 'off_road_end'
  | 'wrong_side_start'
  | 'wrong_side_end'
  | 'lane_change'
  | 'lane_change_without_signal'
  | 'turn'
  | 'turn_without_signal'
  | 'indicator_on'
  | 'indicator_off'
  | 'tailgating_start'
  | 'following_close'
  | 'cycle_on_sidewalk'
  | 'pedestrian_behaviour'
  | 'battery_low'
  | 'battery_empty'
  | 'battery_charge_start'
  | 'battery_charge_refused'
  | 'battery_recharged'
  | 'cycle_sidewalk_fast'
  | 'two_stage_turn'
  | 'tailgating_end'
  | 'pedestrian_encounter'
  | 'pedestrian_encounter_end'
  | 'pedestrian_yield_violation'
  | 'pedestrian_near_miss'
  | 'penalty'
  | 'environment_change'
  | 'destination_set'
  | 'destination_reached'
  | 'mission_start'
  | 'mission_complete'
  | 'skill_test_complete'
  | 'test_goal_set'
  | 'test_goal_reached'
  | 'test_stop_reached'
  | 'horn'
  | 'hazard_onset'
  | 'hazard_response'
  | 'hazard_test_complete'
  | 'situation_start'
  | 'situation_result'
  | 'mission_failed'
  | 'pedestrian_knocked_down'
  | 'police_dispatched'
  | 'police_arrest'
  | 'police_stop_signal'
  | 'police_ticket'
  | 'police_stop_refused'
  | 'wheel_off_course'
  | 'wheel_touch_edge'
  | 'railroad_stop_compliance'
  | 'railroad_stop_violation'
  | 'lesson_start'
  | 'lesson_step'
  | 'lesson_deduction'
  | 'lesson_complete'
  | 'predrive_step'
  | 'vehicle_left'
  | 'vehicle_entered'
  | 'shop_entered'
  | 'shop_left'
  | 'product_taken'
  | 'purchase'
  | 'predrive_complete'
  | 'predrive_hint'
  | 'predrive_skipped'
  | 'parking_result'
  | 'skid_start'
  | 'skid_end'
  | 'abs_activation'
  | 'safety_check'
  | 'signal_reminder'
  | 'headlights_change'
  | 'headlights_off_in_dark'
  | 'high_beam_glare';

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

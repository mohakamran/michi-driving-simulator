import type { TelemetrySample } from './types';

/**
 * Samples vehicle state at a fixed rate in SIMULATION time. The engine calls
 * `onStep` once per physics step; a sample is taken whenever the step index
 * reaches the next sampling boundary. Because sampling is tied to simulation
 * steps, a dropped render frame only delays (never skips) samples.
 */
export class TelemetryRecorder {
  readonly samples: TelemetrySample[] = [];
  readonly stepsPerSample: number;
  private drainedUpTo = 0;

  constructor(
    readonly sampleHz: number,
    readonly physicsHz: number,
  ) {
    const ratio = physicsHz / sampleHz;
    if (!Number.isInteger(ratio) || ratio < 1) {
      throw new Error(`Telemetry rate ${sampleHz} Hz must divide physics rate ${physicsHz} Hz`);
    }
    this.stepsPerSample = ratio;
  }

  shouldSample(step: number): boolean {
    return step % this.stepsPerSample === 0;
  }

  record(build: (index: number) => TelemetrySample): void {
    this.samples.push(build(this.samples.length));
  }

  /** Return samples not yet handed to the persistence layer. */
  drain(): TelemetrySample[] {
    const out = this.samples.slice(this.drainedUpTo);
    this.drainedUpTo = this.samples.length;
    return out;
  }

  get latest(): TelemetrySample | undefined {
    return this.samples[this.samples.length - 1];
  }
}

export const TELEMETRY_COLUMNS: (keyof TelemetrySample)[] = [
  'sample_index',
  'sim_time_s',
  'sim_step',
  'pos_x_m',
  'pos_y_m',
  'pos_z_m',
  'yaw_rad',
  'heading_deg',
  'pitch_rad',
  'roll_rad',
  'yaw_rate_radps',
  'speed_mps',
  'speed_kmh',
  'vel_long_mps',
  'vel_lat_mps',
  'accel_long_mps2',
  'accel_lat_mps2',
  'steer_input',
  'steer_angle_rad',
  'throttle_input',
  'brake_input',
  'handbrake',
  'gear',
  'gear_selected',
  'engine_rpm',
  'location_kind',
  'road_id',
  'lane',
  'speed_limit_kmh',
  'distance_m',
  'damage_pct',
  'indicator',
  'lead_gap_m',
  'lead_time_headway_s',
  'nearest_pedestrian_m',
  'time_of_day',
  'weather',
  'destination_id',
  'route_remaining_m',
  'penalty_points',
  'darkness',
  'weather_intensity',
  'street_lights',
  'road_friction',
  'grip_used',
  'sideslip_deg',
  'abs_active',
  'head_yaw_deg',
  'headlights_on',
  'headlights',
  'road_illuminance_lx',
];

/** RFC-4180 CSV with a header row; null → empty cell. */
export function samplesToCsv(samples: TelemetrySample[]): string {
  const esc = (v: unknown): string => {
    if (v === null || v === undefined) return '';
    const s = typeof v === 'number' ? (Number.isFinite(v) ? String(+v.toFixed(6)) : '') : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [TELEMETRY_COLUMNS.join(',')];
  for (const s of samples) lines.push(TELEMETRY_COLUMNS.map((c) => esc(s[c])).join(','));
  return lines.join('\n') + '\n';
}

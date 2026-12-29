export type TimeOfDay = 'morning' | 'day' | 'afternoon' | 'dusk' | 'night';
/** Morning, midday and afternoon are daylight: street lamps off, headlights not required. */
export const isDaylight = (t: TimeOfDay): boolean => t === 'morning' || t === 'day' || t === 'afternoon';
export type Weather = 'clear' | 'rain' | 'fog' | 'snow';
export interface EnvironmentConfig {
  timeOfDay: TimeOfDay;
  weather: Weather;
  /** How dark dusk / night is, 0 (light, moonlit) .. 1 (pitch dark). Default 0.5. Ignored by day. */
  darkness?: number;
  /** Rain / snow / fog strength, 0 (light) .. 1 (heavy). Default 0.5. Ignored when clear. */
  intensity?: number;
  /** Street lighting level at dusk / night, 0 (switched off) .. 1 (bright arterial). Default 0.5 (standard). */
  streetLights?: number;
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
/** Darkness 0..1 (defaults to 0.5). */
export const envDarkness = (e: EnvironmentConfig): number => clamp01(e.darkness ?? 0.5);
/** Street-lighting level 0..1 (defaults to 0.5 = standard). */
export const envStreetLights = (e: EnvironmentConfig): number => clamp01(e.streetLights ?? 0.5);
/** Weather intensity 0..1 (defaults to 0.5). */
export const envIntensity = (e: EnvironmentConfig): number => clamp01(e.intensity ?? 0.5);

import type { WheelConfig } from './GamepadControls';
import { DEFAULT_WHEEL } from './wheelDefaults';

/**
 * Known sim-racing wheels and game controllers, recognised from the Gamepad
 * API id string. Chrome / Edge report e.g.
 *   "Logitech G29 Driving Force Racing Wheel (Vendor: 046d Product: c24f)"
 * and Firefox "046d-c24f-Logitech G29 Driving Force Racing Wheel".
 *
 * Axis and button numbers below are the usual browser layout for each device
 * family. They differ between operating systems, driver modes and firmware,
 * so a profile is only a starting point: the calibration wizard in the
 * garage always has the last word. Force feedback is not available to web
 * pages, so wheels work as position sensors only.
 */
export interface WheelProfile {
  id: string;
  brand: string;
  /** Models this profile covers, for the UI. */
  models: string;
  kind: 'wheel' | 'pedals' | 'gamepad';
  /** Typical physical rotation lock-to-lock (degrees), for the UI. */
  rotationDeg?: number;
  /** Pedal axes differ between models or modes: ask the player to press them once. */
  varies?: boolean;
  match: (id: string, vendor: string, product: string) => boolean;
  config: Partial<WheelConfig>;
}

/** Vendor / product ids (hex, lower case) from a Gamepad id string. */
export function parseIds(id: string): { vendor: string; product: string } {
  const chrome = /Vendor:\s*([0-9a-f]{4})\s*Product:\s*([0-9a-f]{4})/i.exec(id);
  if (chrome)
    return {
      vendor: chrome[1].toLowerCase(),
      product: chrome[2].toLowerCase(),
    };
  const ff = /^([0-9a-f]{1,4})-([0-9a-f]{1,4})-/i.exec(id);
  if (ff)
    return {
      vendor: ff[1].toLowerCase().padStart(4, '0'),
      product: ff[2].toLowerCase().padStart(4, '0'),
    };
  return { vendor: '', product: '' };
}

const has = (id: string, ...words: string[]) => words.some((w) => id.toLowerCase().includes(w.toLowerCase()));

/** Separate throttle and brake axes, pedals at rest = +1, pressed = −1 (most wheels in Chrome). */
const SPLIT_PEDALS = {
  throttle: { axis: 2, rest: 1, full: -1 },
  brake: { axis: 5, rest: 1, full: -1 },
};

export const WHEEL_PROFILES: WheelProfile[] = [
  {
    id: 'pedal-set',
    brand: 'USB pedals',
    models: 'Fanatec / Heusinkveld / Thrustmaster T-LCM / MOZA SR-P (USB)',
    kind: 'pedals',
    match: (id) => has(id, 'pedal', 'T-LCM', 'SR-P', 'Heusinkveld'),
    config: {
      throttle: { axis: 0, rest: -1, full: 1 },
      brake: { axis: 1, rest: -1, full: 1 },
    },
  },
  {
    id: 'logitech-g29',
    brand: 'Logitech',
    models: 'G29 / G920 / G923 / G PRO',
    kind: 'wheel',
    rotationDeg: 900,
    match: (id, v, p) => (v === '046d' && ['c24f', 'c262', 'c266', 'c26e', 'c268', 'c272'].includes(p)) || has(id, 'G29', 'G920', 'G923'),
    // Paddles 4 / 5, cross 0, square 1, circle 2, triangle 3, R2 / L2 6 / 7, options 9, centre button 23,
    // Driving Force Shifter 12–18 (PlayStation layout).
    config: {
      steerAxis: 0,
      ...SPLIT_PEDALS,
      buttons: {
        indicatorLeft: 5,
        indicatorRight: 4,
        handbrake: 1,
        drive: 3,
        reverse: 0,
        camera: 2,
        pause: 9,
        autostart: 8,
        horn: 23,
        gearUp: 4,
        gearDown: 5,
        indicatorLeft2: 7,
        indicatorRight2: 6,
        gears: [12, 13, 14, 15, 16, 17],
        gearR: 18,
      },
    },
  },
  {
    id: 'logitech-classic',
    brand: 'Logitech',
    models: 'G27 / G25 / Driving Force GT / Momo',
    kind: 'wheel',
    varies: true,
    rotationDeg: 900,
    match: (id, v, p) => (v === '046d' && ['c29b', 'c299', 'c29a', 'c298', 'c295', 'ca03'].includes(p)) || has(id, 'G27', 'G25', 'Driving Force GT', 'MOMO'),
    config: {
      steerAxis: 0,
      throttle: { axis: 2, rest: 1, full: -1 },
      brake: { axis: 3, rest: 1, full: -1 },
      buttons: {
        indicatorLeft: 5,
        indicatorRight: 4,
        handbrake: 1,
        drive: 3,
        reverse: 0,
        camera: 2,
        pause: 9,
        autostart: 8,
        horn: -1,
        gearUp: 4,
        gearDown: 5,
      },
    },
  },
  {
    id: 'thrustmaster',
    brand: 'Thrustmaster',
    models: 'T300 RS / T150 / T248 / TMX / T-GT / TX / T128',
    kind: 'wheel',
    varies: true,
    rotationDeg: 900,
    match: (id, v) => v === '044f' || has(id, 'Thrustmaster', 'T300', 'T150', 'T248', 'TMX'),
    config: {
      steerAxis: 0,
      throttle: { axis: 2, rest: 1, full: -1 },
      brake: { axis: 5, rest: 1, full: -1 },
      buttons: {
        indicatorLeft: 1,
        indicatorRight: 0,
        handbrake: 2,
        drive: 3,
        reverse: 4,
        camera: 5,
        pause: 9,
        autostart: 8,
        horn: -1,
        gearUp: 0,
        gearDown: 1,
      },
    },
  },
  {
    id: 'fanatec',
    brand: 'Fanatec',
    models: 'CSL DD / GT DD Pro / ClubSport / Podium / CSL Elite',
    kind: 'wheel',
    varies: true,
    rotationDeg: 1080,
    match: (id, v) => v === '0eb7' || has(id, 'Fanatec', 'FANATEC'),
    config: {
      steerAxis: 0,
      throttle: { axis: 1, rest: 1, full: -1 },
      brake: { axis: 2, rest: 1, full: -1 },
      buttons: {
        indicatorLeft: 4,
        indicatorRight: 5,
        handbrake: 1,
        drive: 3,
        reverse: 0,
        camera: 2,
        pause: 9,
        autostart: 8,
        horn: -1,
        gearUp: 5,
        gearDown: 4,
      },
    },
  },
  {
    id: 'moza',
    brand: 'MOZA',
    models: 'R3 / R5 / R9 / R12 / R16 / R21 bases',
    kind: 'wheel',
    varies: true,
    rotationDeg: 900,
    match: (id, v) => v === '346e' || has(id, 'MOZA', 'Gudsen'),
    config: {
      steerAxis: 0,
      throttle: { axis: 2, rest: -1, full: 1 },
      brake: { axis: 3, rest: -1, full: 1 },
      buttons: {
        indicatorLeft: 4,
        indicatorRight: 5,
        handbrake: 1,
        drive: 3,
        reverse: 0,
        camera: 2,
        pause: 9,
        autostart: 8,
        horn: -1,
        gearUp: 5,
        gearDown: 4,
      },
    },
  },
  {
    id: 'simagic',
    brand: 'Simagic / Simucube / Cammus',
    models: 'Alpha / M10 / Simucube 2 / Cammus C5, C12',
    kind: 'wheel',
    varies: true,
    rotationDeg: 900,
    match: (id, v) => v === '3670' || v === '16d0' || has(id, 'Simagic', 'Simucube', 'Cammus'),
    config: {
      steerAxis: 0,
      throttle: { axis: 1, rest: -1, full: 1 },
      brake: { axis: 2, rest: -1, full: 1 },
      buttons: {
        indicatorLeft: 0,
        indicatorRight: 1,
        handbrake: 2,
        drive: 3,
        reverse: 4,
        camera: 5,
        pause: 7,
        autostart: 6,
        horn: -1,
        gearUp: 1,
        gearDown: 0,
      },
    },
  },
  {
    id: 'hori-pxn',
    brand: 'HORI / PXN',
    models: 'Racing Wheel Apex / Overdrive, PXN V900 / V10',
    kind: 'wheel',
    varies: true,
    rotationDeg: 270,
    match: (id, v) => v === '0f0d' || v === '11ff' || has(id, 'HORI', 'PXN'),
    config: {
      steerAxis: 0,
      throttle: { axis: 2, rest: 1, full: -1 },
      brake: { axis: 5, rest: 1, full: -1 },
      steerRange: 1,
      buttons: {
        indicatorLeft: 4,
        indicatorRight: 5,
        handbrake: 1,
        drive: 3,
        reverse: 0,
        camera: 2,
        pause: 9,
        autostart: 8,
        horn: -1,
        gearUp: 5,
        gearDown: 4,
      },
    },
  },
  {
    id: 'gamepad',
    brand: 'Game controller',
    models: 'Xbox / PlayStation / Switch Pro (standard layout)',
    kind: 'gamepad',
    match: (id) => has(id, 'STANDARD GAMEPAD', 'Xbox', 'DualSense', 'DualShock', 'Wireless Controller', 'Pro Controller'),
    // Left stick steers; right / left triggers (analog buttons 7 / 6) are the pedals.
    config: {
      steerAxis: 0,
      steerRange: 1,
      deadzone: 0.08,
      throttle: { axis: 7, rest: 0, full: 1, source: 'button' },
      brake: { axis: 6, rest: 0, full: 1, source: 'button' },
      buttons: {
        indicatorLeft: 4,
        indicatorRight: 5,
        handbrake: 0,
        drive: 3,
        reverse: 2,
        camera: 1,
        pause: 9,
        autostart: 8,
        horn: -1,
      },
    },
  },
];

/** The profile for a device id (null if unknown — use the calibration wizard). */
export function profileFor(id: string): WheelProfile | null {
  const { vendor, product } = parseIds(id);
  return WHEEL_PROFILES.find((p) => p.match(id, vendor, product)) ?? null;
}

/** A complete wheel config from a profile, keeping the user's on/off and sensitivity. */
export function configFromProfile(p: WheelProfile, deviceId: string, prev: WheelConfig = DEFAULT_WHEEL): WheelConfig {
  return {
    ...prev,
    ...p.config,
    buttons: { ...DEFAULT_WHEEL.buttons, ...(p.config.buttons ?? {}) },
    deviceId,
    profileId: p.id,
    enabled: true,
  };
}

import type { DriverInput, Gear } from '../physics/vehicleDynamics';
import { HORN } from './horn';

/**
 * Steering wheel / pedal support via the browser Gamepad API (works with
 * USB wheels such as Logitech G29/G923 or Thrustmaster T-series in Chrome,
 * Edge and Firefox). Axis numbering differs between devices and operating
 * systems, so every axis and button is mapped through a calibration that is
 * stored in localStorage. Force feedback is not available to web pages.
 */
export interface PedalAxis {
  axis: number;
  /** Raw axis value with the pedal released and fully pressed. */
  rest: number;
  full: number;
  /** Read an axis (wheels, pedals) or an analog button value (game-controller triggers). */
  source?: 'axis' | 'button';
}

export interface WheelConfig {
  enabled: boolean;
  /** Gamepad id string (to find the device again). */
  deviceId: string;
  /** Built-in profile applied to this device ('' = calibrated by hand). */
  profileId?: string;
  steerAxis: number;
  steerInvert: boolean;
  /** Fraction of the wheel's physical rotation that maps to full lock (1 = whole range). */
  steerRange: number;
  deadzone: number;
  throttle: PedalAxis;
  brake: PedalAxis;
  buttons: {
    indicatorLeft: number;
    indicatorRight: number;
    handbrake: number;
    drive: number;
    reverse: number;
    camera: number;
    pause: number;
    /** Start-up routine: get the car ready to pull away (lessons that start parked). −1 = none. */
    autostart: number;
    /** Horn (held); −1 = not assigned. */
    horn: number;
  };
}

export const DEFAULT_WHEEL: WheelConfig = {
  enabled: false,
  deviceId: '',
  steerAxis: 0,
  steerInvert: false,
  steerRange: 1,
  deadzone: 0.02,
  throttle: { axis: 2, rest: 1, full: -1 },
  brake: { axis: 5, rest: 1, full: -1 },
  // Typical G29 layout in Chrome: paddles 4/5, X=0, square=1, circle=2, triangle=3, options=9.
  buttons: {
    indicatorLeft: 5,
    indicatorRight: 4,
    handbrake: 1,
    drive: 3,
    reverse: 0,
    camera: 2,
    pause: 9,
    autostart: 8,
    horn: -1, // assign in Settings → Controls
  },
};

const KEY = 'michi.wheel';

export function loadWheelConfig(): WheelConfig {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...DEFAULT_WHEEL, ...JSON.parse(raw), buttons: { ...DEFAULT_WHEEL.buttons, ...JSON.parse(raw).buttons } };
  } catch {
    /* ignore */
  }
  return DEFAULT_WHEEL;
}

export function saveWheelConfig(c: WheelConfig): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(c));
  } catch {
    /* ignore */
  }
}

export function findPad(c: WheelConfig): Gamepad | null {
  if (typeof navigator === 'undefined' || !navigator.getGamepads) return null;
  const pads = navigator.getGamepads().filter((p): p is Gamepad => !!p);
  return pads.find((p) => p.id === c.deviceId) ?? pads[0] ?? null;
}

/** Raw value of a pedal from its axis, or from an analog button (gamepad triggers). */
export function read(pad: Gamepad, a: PedalAxis): number {
  return a.source === 'button' ? (pad.buttons[a.axis]?.value ?? 0) : (pad.axes[a.axis] ?? 0);
}

/** Normalised pedal position 0..1 from a raw axis value. */
export function pedal(raw: number, a: PedalAxis): number {
  const span = a.full - a.rest;
  if (Math.abs(span) < 1e-3) return 0;
  return Math.min(1, Math.max(0, (raw - a.rest) / span));
}

export type WheelAction = 'indicator_left' | 'indicator_right' | 'camera' | 'pause' | 'shift' | 'autostart';

/** Reads the wheel each frame; tracks gear and button edges. */
export class WheelInput {
  gear: Gear = 'D';
  private prevButtons: boolean[] = [];

  constructor(public config: WheelConfig) {}

  read(onAction: (a: WheelAction) => void): DriverInput | null {
    const c = this.config;
    if (!c.enabled) return null;
    const pad = findPad(c);
    if (!pad) return null;
    const ax = (i: number) => pad.axes[i] ?? 0;
    let steer = ax(c.steerAxis) / Math.max(0.05, c.steerRange);
    if (Math.abs(steer) < c.deadzone) steer = 0;
    steer = Math.max(-1, Math.min(1, steer));
    // Wheel turned left gives a negative axis on most devices; + steer = left in the simulator.
    steer = c.steerInvert ? steer : -steer;
    const btn = (i: number) => !!pad.buttons[i]?.pressed;
    const edge = (i: number) => btn(i) && !this.prevButtons[i];
    if (edge(c.buttons.drive)) {
      this.gear = 'D';
      onAction('shift'); // P → D during the start-up routine
    }
    if (c.buttons.autostart >= 0 && edge(c.buttons.autostart)) onAction('autostart');
    if (edge(c.buttons.reverse)) this.gear = 'R';
    if (edge(c.buttons.indicatorLeft)) onAction('indicator_left');
    if (edge(c.buttons.indicatorRight)) onAction('indicator_right');
    if (edge(c.buttons.camera)) onAction('camera');
    if (edge(c.buttons.pause)) onAction('pause');
    HORN.wheel = c.buttons.horn >= 0 && btn(c.buttons.horn);
    this.prevButtons = pad.buttons.map((b) => b.pressed);
    return {
      steer,
      throttle: pedal(read(pad, c.throttle), c.throttle),
      brake: pedal(read(pad, c.brake), c.brake),
      handbrake: btn(c.buttons.handbrake),
      gearRequest: this.gear,
    };
  }
}

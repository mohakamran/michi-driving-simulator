import type { DriverInput, Gear } from '../physics/vehicleDynamics';
import { HORN } from './horn';
import { DEFAULT_WHEEL } from './wheelDefaults';
import { connectedPads, type Pad } from './pads';

/**
 * Steering wheel / pedal support via the browser Gamepad API (works with
 * USB wheels such as Logitech G29/G923 or Thrustmaster T-series in Chrome,
 * Edge and Firefox; the Mac app reads them from USB itself, see pads.ts). Axis numbering differs between devices and operating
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
  /** Pedals with their own USB cable ('' / missing = connected to the wheel). */
  pedalsId?: string;
  /** The player has shown every axis in the set-up steps. */
  calibrated?: boolean;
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
    /** Manual gearbox: next gear up / down. In a manual car these win over an indicator on the same paddle. */
    gearUp?: number;
    gearDown?: number;
    /** Indicators to use instead while the paddles change gear. */
    indicatorLeft2?: number;
    indicatorRight2?: number;
    /** H-pattern shifter: buttons of gears 1–6 and reverse. */
    gears?: number[];
    gearR?: number;
  };
}

export { DEFAULT_WHEEL } from './wheelDefaults';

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

export function findPad(c: WheelConfig, pads: Pad[] = connectedPads()): Pad | null {
  return pads.find((p) => p.id === c.deviceId) ?? (c.deviceId ? null : (pads[0] ?? null));
}

/** Raw value of a pedal from its axis, or from an analog button (gamepad triggers). */
export function read(pad: Pad, a: PedalAxis): number {
  return a.source === 'button' ? (pad.buttons[a.axis]?.value ?? 0) : (pad.axes[a.axis] ?? 0);
}

/** Normalised pedal position 0..1 from a raw axis value. */
export function pedal(raw: number, a: PedalAxis): number {
  const span = a.full - a.rest;
  if (Math.abs(span) < 1e-3) return 0;
  return Math.min(1, Math.max(0, (raw - a.rest) / span));
}

export type WheelAction = 'indicator_left' | 'indicator_right' | 'camera' | 'pause' | 'shift' | 'autostart' | 'shift_up' | 'shift_down';

/** Reads the wheel each frame; tracks gear and button edges. */
export class WheelInput {
  gear: Gear = 'D';
  private prevButtons: boolean[] = [];
  private shifted = false;

  constructor(public config: WheelConfig) {}

  /**
   * Browsers report 0 for an axis until it first moves, which would read as a pedal pressed half-way. A pedal
   * counts only from the moment it has been seen at rest.
   */
  private awake = { throttle: false, brake: false };
  private foot(pad: Pad | null, which: 'throttle' | 'brake'): number {
    if (!pad) return 0;
    const a = this.config[which];
    const raw = read(pad, a);
    if (a.source === 'button') return pedal(raw, a);
    if (raw !== 0 && pedal(raw, a) < 0.15) this.awake[which] = true;
    const v = this.awake[which] ? pedal(raw, a) : 0;
    return v < 0.02 ? 0 : v;
  }

  read(onAction: (a: WheelAction) => void, car: { manual: boolean; gear: number } = { manual: false, gear: 1 }): DriverInput | null {
    const c = this.config;
    if (!c.enabled) return null;
    const pads = connectedPads();
    const pad = findPad(c, pads);
    if (!pad) return null;
    const pedals = c.pedalsId ? (pads.find((p) => p.id === c.pedalsId) ?? null) : pad;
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
    const b = c.buttons;
    const paddles = car.manual ? [b.gearUp, b.gearDown] : [];
    if (car.manual) {
      if (edge(b.gearUp ?? -1)) onAction('shift_up');
      if (edge(b.gearDown ?? -1)) onAction('shift_down');
      // H-pattern: one step per frame until the car is in the gear of the lever.
      const lever = b.gears ? b.gears.findIndex(btn) + 1 : 0;
      const want = lever || (btn(b.gearR ?? -1) ? -1 : 0);
      if (want && want !== car.gear && !this.shifted) onAction(want > car.gear ? 'shift_up' : 'shift_down');
      this.shifted = !!want && want !== car.gear && !this.shifted;
    }
    const signal = (main: number, spare?: number) => edge(paddles.includes(main) ? (spare ?? -1) : main) || (spare !== undefined && edge(spare));
    if (signal(b.indicatorLeft, b.indicatorLeft2)) onAction('indicator_left');
    if (signal(b.indicatorRight, b.indicatorRight2)) onAction('indicator_right');
    if (edge(c.buttons.camera)) onAction('camera');
    if (edge(c.buttons.pause)) onAction('pause');
    HORN.wheel = c.buttons.horn >= 0 && btn(c.buttons.horn);
    this.prevButtons = pad.buttons.map((b) => b.pressed);
    return {
      steer,
      throttle: this.foot(pedals, 'throttle'),
      brake: this.foot(pedals, 'brake'),
      handbrake: btn(c.buttons.handbrake),
      gearRequest: this.gear,
    };
  }
}

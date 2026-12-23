import type { WheelConfig } from './GamepadControls';

/** Used until a device is recognised or set up. */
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

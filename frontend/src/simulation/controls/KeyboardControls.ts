import type { RawControls } from './InputShaper';
import { HEAD_LOOK } from './headLook';
import { HORN } from './horn';

export type ControlAction =
  | 'reset'
  | 'camera'
  | 'pause'
  | 'debug'
  | 'indicator_left'
  | 'indicator_right'
  | 'map'
  | 'time_of_day'
  | 'weather'
  | 'violations'
  | 'help'
  | 'manual'
  | 'mute'
  | 'seatbelt'
  /** Get out of / into the vehicle, and act on foot. */
  | 'interact'
  | 'ignition'
  | 'shift'
  | 'autostart'
  | 'fullscreen'
  | 'headlights'
  | 'high_beam'
  | 'rear_camera'
  | 'shift_up'
  | 'shift_down'
  | 'reverse'
  | 'recharge';

const DRIVE_KEYS: Record<string, keyof RawControls> = {
  KeyW: 'up',
  ArrowUp: 'up',
  KeyS: 'down',
  ArrowDown: 'down',
  KeyA: 'left',
  ArrowLeft: 'left',
  KeyD: 'right',
  ArrowRight: 'right',
  Space: 'handbrake',
};

const ACTION_KEYS: Record<string, ControlAction> = {
  KeyR: 'reset',
  KeyC: 'camera',
  Escape: 'pause',
  KeyP: 'pause',
  F2: 'fullscreen',
  KeyL: 'headlights',
  KeyK: 'high_beam',
  KeyO: 'rear_camera',
  Period: 'shift_up',
  Comma: 'shift_down',
  Backspace: 'reverse',
  KeyJ: 'recharge',
  Digit0: 'rear_camera',
  Numpad0: 'rear_camera',
  F3: 'debug',
  KeyQ: 'indicator_left',
  KeyE: 'indicator_right',
  KeyM: 'map',
  KeyT: 'time_of_day',
  KeyY: 'weather',
  KeyV: 'violations',
  KeyH: 'help',
  KeyB: 'manual',
  KeyN: 'mute',
  KeyF: 'seatbelt',
  KeyI: 'ignition',
  ShiftLeft: 'shift',
  ShiftRight: 'shift',
  Enter: 'autostart',
  NumpadEnter: 'autostart',
};

/** Held key that sounds the horn (bell on a bicycle). */
const HORN_KEY = 'KeyU';

/** Held keys that turn the driver's head (glance through the side windows). */
const LOOK_KEYS: Record<string, 'left' | 'right' | 'back'> = {
  KeyZ: 'left',
  KeyX: 'right',
  KeyG: 'back',
};

/**
 * Browser keyboard adapter. Uses `KeyboardEvent.code` so WASD works on any
 * keyboard layout (including JIS / kana input modes). Prevents page scrolling
 * from arrows / space while driving, and releases all keys on window blur so
 * a key can never get "stuck" when focus is lost.
 */
export class KeyboardControls {
  readonly state: RawControls = { up: false, down: false, left: false, right: false, handbrake: false };
  private onAction: (a: ControlAction) => void;
  private attached = false;

  constructor(onAction: (a: ControlAction) => void) {
    this.onAction = onAction;
  }

  private keydown = (e: KeyboardEvent) => {
    if (isTypingTarget(e.target)) return;
    const k = DRIVE_KEYS[e.code];
    if (k) {
      this.state[k] = true;
      e.preventDefault();
      return;
    }
    const lk = LOOK_KEYS[e.code];
    if (lk) {
      HEAD_LOOK[lk] = true;
      e.preventDefault();
      return;
    }
    if (e.code === HORN_KEY) {
      HORN.key = true;
      e.preventDefault();
      return;
    }
    const a = ACTION_KEYS[e.code];
    // Enter on a focused button or link keeps its normal meaning.
    if (a === 'autostart' && e.target instanceof Element && e.target.closest('button, a, [role="button"]')) return;
    if (a) {
      e.preventDefault();
      if (!e.repeat) this.onAction(a);
    }
  };

  private keyup = (e: KeyboardEvent) => {
    const lk = LOOK_KEYS[e.code];
    if (lk) HEAD_LOOK[lk] = false;
    if (e.code === HORN_KEY) HORN.key = false;
    const k = DRIVE_KEYS[e.code];
    if (k) {
      this.state[k] = false;
      e.preventDefault();
    }
  };

  private blur = () => this.releaseAll();

  attach(): void {
    if (this.attached) return;
    this.attached = true;
    window.addEventListener('keydown', this.keydown);
    window.addEventListener('keyup', this.keyup);
    window.addEventListener('blur', this.blur);
  }

  detach(): void {
    if (!this.attached) return;
    this.attached = false;
    window.removeEventListener('keydown', this.keydown);
    window.removeEventListener('keyup', this.keyup);
    window.removeEventListener('blur', this.blur);
    this.releaseAll();
  }

  releaseAll(): void {
    HORN.key = false;
    this.state.up = this.state.down = this.state.left = this.state.right = this.state.handbrake = false;
    HEAD_LOOK.left = HEAD_LOOK.right = HEAD_LOOK.back = false;
  }
}

function isTypingTarget(t: EventTarget | null): boolean {
  const el = t as HTMLElement | null;
  return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable);
}

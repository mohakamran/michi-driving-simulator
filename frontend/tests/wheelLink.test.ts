import { describe, expect, it } from 'vitest';
import { WheelLearner } from '../src/simulation/controls/calibrate';
import { DEFAULT_WHEEL, WheelInput, pedal } from '../src/simulation/controls/GamepadControls';
import type { Pad } from '../src/simulation/controls/pads';
import { planLink } from '../src/simulation/controls/wheelLink';

const G29 = 'Logitech G29 Driving Force Racing Wheel (Vendor: 046d Product: c24f)';
const FANATEC = 'FANATEC Wheel (Vendor: 0eb7 Product: 0020)';
const PEDALS = 'FANATEC ClubSport Pedals V3 (Vendor: 0eb7 Product: 1839)';
const pad = (id: string, axes: number[]): Pad => ({ id, axes, buttons: Array.from({ length: 25 }, () => ({ pressed: false, value: 0 })) });

describe('plugging in a wheel', () => {
  it('uses a G29 at once', () => {
    const { state, config } = planLink([{ id: G29 }], [], DEFAULT_WHEEL, {});
    expect(state?.kind).toBe('ready');
    expect(config?.enabled).toBe(true);
    expect(planLink([{ id: G29 }], [], config!, {}).config).toBeUndefined();
  });

  it('asks a Fanatec owner to show the pedals once, then remembers the wheel', () => {
    const first = planLink([{ id: FANATEC }, { id: PEDALS }], [], DEFAULT_WHEEL, {});
    expect(first.state?.kind).toBe('setup');
    expect(first.config?.enabled).toBe(false);
    expect(first.config?.pedalsId).toBe(PEDALS);
    // Nothing changes until it is set up.
    expect(planLink([{ id: FANATEC }, { id: PEDALS }], [], first.config!, {})).toEqual({ state: first.state });
    const done = { ...first.config!, enabled: true, calibrated: true };
    expect(planLink([{ id: FANATEC }, { id: PEDALS }], [], DEFAULT_WHEEL, { [FANATEC]: done })).toMatchObject({ state: { kind: 'ready' }, config: done });
  });

  it('says when the driver is missing or the wheel is in console mode', () => {
    const usb = (vendor: string, product: string, ok: boolean) => [{ vendor, product, name: '', ok }];
    expect(planLink([], usb('0eb7', '0020', false), DEFAULT_WHEEL, {}).state).toMatchObject({ kind: 'driver', maker: { software: 'Fanatec App' } });
    expect(planLink([], usb('0eb7', '0020', true), DEFAULT_WHEEL, {}).state?.kind).toBe('wake');
    expect(planLink([{ id: 'Logitech Driving Force (Vendor: 046d Product: c294)' }], [], DEFAULT_WHEEL, {}).state).toMatchObject({ kind: 'driver', consoleMode: true });
    // A Logitech mouse is not a wheel.
    expect(planLink([], usb('046d', 'c52b', true), DEFAULT_WHEEL, {}).state).toBeNull();
  });
});

describe('guided set-up', () => {
  /** Play a list of [axes of wheel, axes of pedals, seconds]. */
  const play = (l: WheelLearner, frames: [number[], number[], number][]) => {
    for (const [w, p, s] of frames) for (let k = 0; k < s * 60; k++) l.update([pad(FANATEC, w), pad(PEDALS, p)], 1 / 60);
  };
  it('learns steering and separate USB pedals although untouched axes read 0', () => {
    const l = new WheelLearner(FANATEC);
    play(l, [[[0, 0], [0, 0], 0.5], [[-0.05, 0], [0, 0], 0.1], [[-0.6, 0], [0, 0], 0.1], [[-1, 0], [0, 0], 1]]);
    expect(l.step).toBe('centre');
    play(l, [[[0.01, 0], [0, 0], 0.2]]);
    expect(l.step).toBe('throttle');
    play(l, [[[0, 0], [0.95, 0], 0.1], [[0, 0], [0, 0], 0.1], [[0, 0], [-1, 0], 0.6], [[0, 0], [1, 0], 0.6]]);
    expect(l.step).toBe('brake');
    play(l, [[[0, 0], [1, 0.97], 0.1], [[0, 0], [1, -0.5], 0.3], [[0, 0], [1, 1], 0.6]]);
    expect(l.step).toBe('done');
    const c = l.apply(DEFAULT_WHEEL);
    expect(c).toMatchObject({ enabled: true, calibrated: true, steerAxis: 0, steerInvert: false, pedalsId: PEDALS, deviceId: FANATEC });
    expect(c.throttle).toMatchObject({ axis: 0, rest: 1, full: -1 });
    expect(c.brake.axis).toBe(1);
    expect(pedal(-1, c.throttle)).toBe(1);
  });
});

describe('driving with a wheel', () => {
  it('does not pull away by itself before a pedal has moved', () => {
    const cfg = planLink([{ id: G29 }], [], DEFAULT_WHEEL, {}).config!;
    const input = new WheelInput(cfg);
    let axes = [0, 0, 0, 0, 0, 0];
    Object.defineProperty(navigator, 'getGamepads', { configurable: true, value: () => [pad(G29, axes)] });
    expect(input.read(() => undefined)?.throttle).toBe(0);
    axes = [0, 0, 1, 0, 0, 1];
    input.read(() => undefined);
    axes = [0, 0, -1, 0, 0, 1];
    expect(input.read(() => undefined)?.throttle).toBe(1);
    expect(input.read(() => undefined)?.brake).toBe(0);
  });
});

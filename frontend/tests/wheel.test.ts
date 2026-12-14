import { describe, expect, it } from 'vitest';
import { configFromProfile, parseIds, profileFor } from '../src/simulation/controls/wheelProfiles';
import { pedal, read } from '../src/simulation/controls/GamepadControls';

describe('wheel profiles', () => {
  it('parses Chrome and Firefox gamepad ids', () => {
    expect(parseIds('Logitech G29 Driving Force Racing Wheel (STANDARD GAMEPAD Vendor: 046d Product: c24f)')).toEqual({ vendor: '046d', product: 'c24f' });
    expect(parseIds('46d-c24f-Logitech G29 Driving Force Racing Wheel')).toEqual({ vendor: '046d', product: 'c24f' });
  });

  it('recognises common wheels and controllers', () => {
    expect(profileFor('Logitech G923 Racing Wheel (Vendor: 046d Product: c266)')?.id).toBe('logitech-g29');
    expect(profileFor('Logitech G27 Racing Wheel (Vendor: 046d Product: c29b)')?.id).toBe('logitech-classic');
    expect(profileFor('Thrustmaster T300RS Racing wheel (Vendor: 044f Product: b66e)')?.id).toBe('thrustmaster');
    expect(profileFor('FANATEC CSL Elite Wheel Base (Vendor: 0eb7 Product: 0e03)')?.id).toBe('fanatec');
    expect(profileFor('Gudsen MOZA R5 Base (Vendor: 346e Product: 0004)')?.id).toBe('moza');
    expect(profileFor('Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 0b13)')?.id).toBe('gamepad');
    expect(profileFor('Some Unknown Device (Vendor: 1234 Product: 5678)')).toBeNull();
  });

  it('gamepad triggers act as analog pedals', () => {
    const cfg = configFromProfile(profileFor('Xbox Wireless Controller (STANDARD GAMEPAD)')!, 'x');
    const pad = {
      axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 16 }, (_, i) => ({
        pressed: i === 7,
        touched: false,
        value: i === 7 ? 0.6 : 0,
      })),
    } as unknown as Gamepad;
    expect(pedal(read(pad, cfg.throttle), cfg.throttle)).toBeCloseTo(0.6);
    expect(pedal(read(pad, cfg.brake), cfg.brake)).toBe(0);
    expect(cfg.enabled).toBe(true);
  });
});

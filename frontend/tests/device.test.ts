import { describe, expect, it } from 'vitest';
import { deviceOf } from '../src/utils/device';

const desk = { touchPoints: 0, coarse: false, shortSide: 900 };
const hand = { touchPoints: 5, coarse: true };
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15';

describe('which device is this', () => {
  it('suggests the right download on computers', () => {
    expect(deviceOf({ ...desk, ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/140' })).toBe('windows');
    expect(deviceOf({ ...desk, ua: MAC })).toBe('mac');
    expect(deviceOf({ ...desk, ua: 'Mozilla/5.0 (X11; Linux x86_64) Chrome/140' })).toBe('other');
    expect(deviceOf({ ...desk, ua: 'Mozilla/5.0 (X11; CrOS x86_64 14541) Chrome/140' })).toBe('other');
  });
  it('keeps a Windows computer with a touch screen a Windows computer', () => {
    expect(deviceOf({ ...hand, shortSide: 800, ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/140' })).toBe('windows');
  });
  it('knows an iPad that calls itself a Mac', () => {
    expect(deviceOf({ ...hand, shortSide: 744, ua: MAC })).toBe('tablet');
    expect(deviceOf({ ...hand, shortSide: 800, ua: 'Mozilla/5.0 (Linux; Android 14; SM-X710) Chrome/140 Safari/537.36' })).toBe('tablet');
  });
  it('knows phones', () => {
    expect(deviceOf({ ...hand, shortSide: 393, ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Mobile/15E148' })).toBe('phone');
    expect(deviceOf({ ...hand, shortSide: 412, ua: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/140 Mobile Safari/537.36' })).toBe('phone');
    expect(deviceOf({ ...hand, shortSide: 412, ua: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) Chrome/140 Safari/537.36' })).toBe('phone');
  });
});

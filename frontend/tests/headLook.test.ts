import { afterEach, describe, expect, it } from 'vitest';
import { HEAD_LOOK, headTarget } from '../src/simulation/controls/headLook';

describe('Head look (Z / X / G)', () => {
  afterEach(() => {
    HEAD_LOOK.left = HEAD_LOOK.right = HEAD_LOOK.back = false;
  });
  it('G looks back over the left shoulder', () => {
    HEAD_LOOK.back = true;
    expect(headTarget().yaw).toBeCloseTo(2.5);
  });
  it('G + X looks back over the right shoulder', () => {
    HEAD_LOOK.back = true;
    HEAD_LOOK.right = true;
    expect(headTarget().yaw).toBeCloseTo(-2.5);
  });
  it('Z and X alone glance left and right', () => {
    HEAD_LOOK.left = true;
    expect(headTarget().yaw).toBeGreaterThan(1);
    HEAD_LOOK.left = false;
    HEAD_LOOK.right = true;
    expect(headTarget().yaw).toBeLessThan(-1);
  });
});

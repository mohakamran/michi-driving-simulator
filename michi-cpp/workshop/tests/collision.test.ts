import { describe, expect, it } from 'vitest';
import { obbVsCircle, obbVsObb, SpatialHash, type OBB } from '../src/simulation/physics/collision';

const box = (x: number, z: number, hu: number, hv: number, yaw = 0): OBB => ({ kind: 'obb', center: { x, z }, halfU: hu, halfV: hv, yaw });

describe('collision primitives', () => {
  it('detects separated and overlapping boxes', () => {
    expect(obbVsObb(box(0, 0, 2, 1), box(0, 5, 1, 1))).toBeNull();
    const c = obbVsObb(box(0, 0, 2, 1), box(0, 2.5, 1, 1));
    expect(c).not.toBeNull();
    expect(c!.depth).toBeCloseTo(0.5, 5);
    // Normal points from obstacle toward the dynamic box (−Z here).
    expect(c!.normal.z).toBeCloseTo(-1, 5);
  });

  it('handles rotated boxes', () => {
    const a = box(0, 0, 2, 1, Math.PI / 4);
    expect(obbVsObb(a, box(3, 3, 0.5, 0.5))).toBeNull();
    expect(obbVsObb(a, box(1.2, 1.2, 0.5, 0.5))).not.toBeNull();
  });

  it('detects box vs circle', () => {
    expect(obbVsCircle(box(0, 0, 2, 1), { kind: 'circle', center: { x: 0, z: 3 }, radius: 0.5 })).toBeNull();
    const c = obbVsCircle(box(0, 0, 2, 1), { kind: 'circle', center: { x: 0, z: 2.3 }, radius: 0.5 });
    expect(c!.depth).toBeCloseTo(0.2, 5);
    expect(c!.normal.z).toBeCloseTo(-1, 5);
  });

  it('spatial hash returns nearby obstacles only', () => {
    const h = new SpatialHash(10);
    h.insert('pole', { kind: 'circle', center: { x: 0, z: 0 }, radius: 0.2 });
    h.insert('pole', { kind: 'circle', center: { x: 100, z: 100 }, radius: 0.2 });
    expect(h.query({ x: 1, z: 1 }, 3)).toHaveLength(1);
    expect(h.query({ x: 50, z: 50 }, 3)).toHaveLength(0);
  });
});

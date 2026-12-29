import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { findWheels, type Soup } from '../src/simulation/vehicles/wheelPieces';

const soup = (g: THREE.BufferGeometry, x: number, y: number, z: number, group: string): Soup => {
  const q = (g.index ? g.toNonIndexed() : g).translate(x, y, z);
  return { positions: q.attributes.position.array, group };
};
const tyre = () => new THREE.CylinderGeometry(0.31, 0.31, 0.2, 24).rotateZ(Math.PI / 2);
const HUBS = [[0.72, 1.28], [-0.72, 1.28], [0.72, -1.27], [-0.72, -1.27]];
/** The estimate of the axles is a little wrong, as it is for real models. */
const frame = { xc: 0, y0: 0, zFront: 1.24, zRear: -1.3, unit: 1 };

describe('cutting the wheels out of a car model', () => {
  const tyres = HUBS.map(([x, z]) => soup(tyre(), x, 0.31, z, 'rubber'));
  const rim = soup(new THREE.CylinderGeometry(0.2, 0.2, 0.1, 16).rotateZ(Math.PI / 2), 0.76, 0.31, 1.28, 'alloy');
  const caliper = soup(new THREE.BoxGeometry(0.06, 0.12, 0.08), 0.7, 0.42, 1.36, 'brake');
  const arch = soup(new THREE.BoxGeometry(0.2, 0.1, 0.5), 0.72, 0.68, 1.28, 'rubber');
  const shell = soup(new THREE.BoxGeometry(1.6, 0.8, 4), 0, 0.8, 0, 'paint');
  const all = [...tyres, rim, caliper, arch, shell];
  const r = findWheels(all, frame)!;

  it('finds each tyre’s true centre, not the estimated one', () => {
    r.wheels.forEach((w, i) => {
      expect(w.hub[0]).toBeCloseTo(HUBS[i][0], 3);
      expect(w.hub[1]).toBeCloseTo(0.31, 3);
      expect(w.hub[2]).toBeCloseTo(HUBS[i][1], 3);
      expect(w.radius).toBeCloseTo(0.31, 2);
    });
  });
  it('gives every wheel its whole tyre and rim', () => {
    tyres.forEach((_, i) => expect([...r.owner[i]].every((o) => o === i)).toBe(true));
    expect([...r.owner[4]].every((o) => o === 0)).toBe(true);
  });
  it('leaves brakes, wheel arches and body where they are', () => {
    for (const i of [5, 6, 7]) expect([...r.owner[i]].every((o) => o === -1)).toBe(true);
  });
  it('says so when a car has no separate tyres', () => {
    expect(findWheels([shell], frame)).toBeNull();
  });
});

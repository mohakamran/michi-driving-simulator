import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { buildBikeModel, pedal } from '../src/simulation/vehicles/bikeModel';

/** World position of the right pedal (the box at the end of the right crank arm). */
function rightPedal(model: ReturnType<typeof buildBikeModel>): THREE.Vector3 {
  const crank = model.root.userData.crank as THREE.Group;
  crank.updateWorldMatrix(true, true);
  const arm = crank.children[0];
  const pedalBox = arm.children[arm.children.length - 1];
  return pedalBox.getWorldPosition(new THREE.Vector3());
}

describe('bicycle pedalling', () => {
  it('turns the cranks forwards: the pedal at the front of the stroke moves down', () => {
    const m = buildBikeModel('bicycle', '#ffffff', { lights: false, rider: true, pedalling: true });
    pedal(m, 0); // right pedal straight ahead (+z)
    const a = rightPedal(m);
    pedal(m, 0.3);
    const b = rightPedal(m);
    expect(a.z).toBeGreaterThan(b.z - 0.05); // at the front
    expect(b.y).toBeLessThan(a.y - 0.03); // going down, not up
    // Top of the stroke comes just before the front: at −π/2 the pedal is at the top.
    pedal(m, -Math.PI / 2);
    expect(rightPedal(m).y).toBeGreaterThan(a.y + 0.1);
  });

  it("keeps the rider's right shoe on the right pedal", () => {
    const m = buildBikeModel('bicycle', '#ffffff', { lights: false, rider: true, pedalling: true });
    type Leg = { side: number; shoe: THREE.Object3D };
    const leg = (m.root.userData.legs as Leg[]).find((l) => l.side > 0)!;
    for (const ang of [0, 0.8, 1.6, 2.4, 3.2, 4.0, 4.8, 5.6]) {
      pedal(m, ang);
      const p = rightPedal(m);
      leg.shoe.updateWorldMatrix(true, false);
      const s = leg.shoe.getWorldPosition(new THREE.Vector3());
      expect(Math.hypot(p.y - s.y, p.z - s.z)).toBeLessThan(0.12);
    }
  });
});

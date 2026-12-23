import * as THREE from 'three';
import type { BikeKind } from '../vehicles/bikeModel';
import type { loadOwnBody } from './PeopleRenderer';
import { RiderRenderer, type RiderPose } from './RiderRenderer';

const HERE = new THREE.Matrix4();

/** Menu and website pictures: put a real person on a two-wheeler in place of the simple figure. Returns a function that turns the pedals. */
export function seatRider(bike: THREE.Group, people: Awaited<ReturnType<typeof loadOwnBody>>): ((crank: number) => void) | null {
  const kind = bike.userData.bikeKind as BikeKind | undefined;
  const pose = bike.userData.riderPose as RiderPose | undefined;
  if (!kind || !pose) return null;
  const r = new RiderRenderer([{ kind, pose, look: 1 }], false, people);
  bike.traverse((o) => {
    if (o.userData.rider) o.visible = false;
  });
  bike.add(r.root);
  const draw = (crank: number) => {
    r.begin();
    r.draw(0, { matrix: HERE, speed: 5, crank }, 1);
    r.end();
  };
  draw(0.9);
  return draw;
}

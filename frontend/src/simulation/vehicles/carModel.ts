import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { VehicleParams } from './params';
import { licensePlateTexture } from '../world/textures';

/**
 * Procedural low-poly compact car (original design). Local frame: +Z forward,
 * +X = vehicle LEFT, +Y up; origin at the CG projected to the ground.
 * Right-hand drive: the steering wheel sits on the −X (right) side.
 */
export interface CarModel {
  root: THREE.Group;
  body: THREE.Group; // pitch / roll applied here
  wheels: { mesh: THREE.Object3D; front: boolean; left: boolean }[];
  frontWheelPivots: THREE.Object3D[];
  steeringWheel: THREE.Object3D | null;
  brakeLights: THREE.MeshStandardMaterial | null;
  reverseLights: THREE.MeshStandardMaterial | null;
}

const sharedWheel = (() => {
  let cache: { tyre: THREE.BufferGeometry; rim: THREE.BufferGeometry; tyreMat: THREE.Material; rimMat: THREE.Material } | null = null;
  return () => {
    if (!cache) {
      const tyre = new THREE.CylinderGeometry(0.3, 0.3, 0.19, 18);
      tyre.rotateZ(Math.PI / 2);
      const rim = new THREE.CylinderGeometry(0.19, 0.19, 0.2, 10);
      rim.rotateZ(Math.PI / 2);
      cache = {
        tyre,
        rim,
        tyreMat: new THREE.MeshStandardMaterial({ color: '#1b1b1c', roughness: 0.9 }),
        rimMat: new THREE.MeshStandardMaterial({ color: '#b9bcc0', metalness: 0.6, roughness: 0.35 }),
      };
    }
    return cache;
  };
})();

export function buildCarModel(p: VehicleParams, color: string, opts: { interior: boolean; lights: boolean }): CarModel {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const paint = new THREE.MeshStandardMaterial({ color, metalness: 0.35, roughness: 0.38 });
  const glass = new THREE.MeshStandardMaterial({
    color: '#1b252d',
    metalness: 0.2,
    roughness: 0.1,
    transparent: opts.interior,
    opacity: opts.interior ? 0.82 : 1,
  });
  const trim = new THREE.MeshStandardMaterial({ color: '#202224', roughness: 0.7 });
  const L = p.length;
  const W = p.width;
  const zc = p.bodyCentreOffset; // body centre relative to CG

  // Lower body.
  const lower = new THREE.Mesh(new RoundedBoxGeometry(W, 0.62, L, 3, 0.12), paint);
  lower.position.set(0, 0.62, zc);
  body.add(lower);
  // Hood slope / nose.
  const hood = new THREE.Mesh(new RoundedBoxGeometry(W - 0.06, 0.16, 0.95, 2, 0.06), paint);
  hood.position.set(0, 0.95, zc + L / 2 - 0.62);
  hood.rotation.x = 0.1;
  body.add(hood);
  // Cabin (tall-ish hatchback).
  const cabinLen = 2.35;
  const cabin = new THREE.Mesh(new RoundedBoxGeometry(W - 0.12, 0.62, cabinLen, 3, 0.1), glass);
  cabin.position.set(0, 1.22, zc - 0.28);
  body.add(cabin);
  const roof = new THREE.Mesh(new RoundedBoxGeometry(W - 0.1, 0.08, cabinLen - 0.2, 2, 0.04), paint);
  roof.position.set(0, 1.55, zc - 0.32);
  body.add(roof);
  // Pillars so the cabin reads as a car from outside and frames the driver view.
  const pillarGeo = new THREE.BoxGeometry(0.07, 0.66, 0.08);
  for (const sx of [1, -1]) {
    const a = new THREE.Mesh(pillarGeo, paint);
    a.position.set(sx * (W / 2 - 0.1), 1.2, zc - 0.28 + cabinLen / 2 - 0.12);
    a.rotation.x = -0.45;
    body.add(a);
    const c = new THREE.Mesh(pillarGeo, paint);
    c.position.set(sx * (W / 2 - 0.08), 1.22, zc - 0.28 - cabinLen / 2 + 0.06);
    body.add(c);
    const b = new THREE.Mesh(pillarGeo, paint);
    b.position.set(sx * (W / 2 - 0.07), 1.22, zc - 0.25);
    body.add(b);
  }
  // Bumpers.
  for (const sz of [1, -1]) {
    const bumper = new THREE.Mesh(new RoundedBoxGeometry(W + 0.02, 0.22, 0.18, 2, 0.06), trim);
    bumper.position.set(0, 0.42, zc + sz * (L / 2 - 0.05));
    body.add(bumper);
  }
  // Mirrors.
  for (const sx of [1, -1]) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.12, 0.1), paint);
    m.position.set(sx * (W / 2 + 0.08), 1.0, zc + 0.75);
    body.add(m);
  }
  // Lights.
  let brakeLights: THREE.MeshStandardMaterial | null = null;
  let reverseLights: THREE.MeshStandardMaterial | null = null;
  const headMat = new THREE.MeshStandardMaterial({ color: '#f4f6f8', emissive: '#fffbe8', emissiveIntensity: 0.25 });
  const tailMat = new THREE.MeshStandardMaterial({ color: '#8d0d10', emissive: '#ff1a1a', emissiveIntensity: 0.2 });
  const revMat = new THREE.MeshStandardMaterial({ color: '#dddddd', emissive: '#ffffff', emissiveIntensity: 0 });
  if (opts.lights) {
    brakeLights = tailMat;
    reverseLights = revMat;
  }
  for (const sx of [1, -1]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.05), headMat);
    hl.position.set(sx * (W / 2 - 0.3), 0.82, zc + L / 2 + 0.005);
    body.add(hl);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.22, 0.05), tailMat);
    tl.position.set(sx * (W / 2 - 0.2), 0.9, zc - L / 2 - 0.005);
    body.add(tl);
    const rl = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.08, 0.05), revMat);
    rl.position.set(sx * (W / 2 - 0.45), 0.86, zc - L / 2 - 0.006);
    body.add(rl);
  }
  // Number plates (front/rear).
  const plateMat = new THREE.MeshStandardMaterial({ map: licensePlateTexture(), roughness: 0.5 });
  const plateGeo = new THREE.PlaneGeometry(0.33, 0.165);
  const pf = new THREE.Mesh(plateGeo, plateMat);
  pf.position.set(0, 0.45, zc + L / 2 + 0.1);
  body.add(pf);
  const pr = new THREE.Mesh(plateGeo, plateMat);
  pr.position.set(0, 0.62, zc - L / 2 - 0.035);
  pr.rotation.y = Math.PI;
  body.add(pr);

  // Interior (only for the player car).
  let steeringWheel: THREE.Object3D | null = null;
  if (opts.interior) {
    const dashMat = new THREE.MeshStandardMaterial({ color: '#26282b', roughness: 0.85 });
    const dash = new THREE.Mesh(new THREE.BoxGeometry(W - 0.2, 0.2, 0.45), dashMat);
    dash.position.set(0, 0.9, zc + 0.72);
    // Dark floor / footwell so the body shell is not visible from inside.
    const floor = new THREE.Mesh(new THREE.BoxGeometry(W - 0.16, 0.03, 2.3), dashMat);
    floor.position.set(0, 0.945, zc - 0.3);
    body.add(floor);
    body.add(dash);
    const hoodInner = new THREE.Mesh(new THREE.BoxGeometry(W - 0.2, 0.04, 0.35), dashMat);
    hoodInner.position.set(0, 1.01, zc + 0.9);
    hoodInner.rotation.x = 0.4;
    body.add(hoodInner);
    // Instrument cluster facing the driver (right side, −X).
    const clusterMat = new THREE.MeshStandardMaterial({ color: '#0d0f12', emissive: '#16324a', emissiveIntensity: 0.6 });
    const cluster = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.12, 0.05), clusterMat);
    cluster.position.set(-p.driverEye.right, 1.02, zc + 0.54);
    cluster.rotation.x = -0.35;
    body.add(cluster);
    const col = new THREE.Group();
    col.position.set(-p.driverEye.right, 0.9, zc + 0.38);
    col.rotation.x = -0.42;
    const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.022, 8, 24), dashMat);
    col.add(wheel);
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.035, 0.02), dashMat);
    col.add(spoke);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.04, 10), dashMat);
    hub.rotation.x = Math.PI / 2;
    col.add(hub);
    body.add(col);
    steeringWheel = col;
    // Seats.
    const seatMat = new THREE.MeshStandardMaterial({ color: '#3a3d42', roughness: 0.95 });
    for (const sx of [1, -1]) {
      const seat = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.55, 0.12), seatMat);
      seat.position.set(sx * 0.36, 1.0, zc - 0.62);
      seat.rotation.x = -0.15;
      body.add(seat);
    }
    // Rear-view mirror.
    const rvm = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.055, 0.02), dashMat);
    rvm.position.set(0, 1.4, zc + 0.62);
    body.add(rvm);
  }

  // Wheels.
  const wg = sharedWheel();
  const wheels: CarModel['wheels'] = [];
  const frontWheelPivots: THREE.Object3D[] = [];
  for (const front of [true, false]) {
    for (const left of [true, false]) {
      const pivot = new THREE.Group();
      pivot.position.set((left ? 1 : -1) * (p.trackWidth / 2), p.wheelRadius, front ? p.cgToFront : -p.cgToRear);
      const spin = new THREE.Group();
      spin.add(new THREE.Mesh(wg.tyre, wg.tyreMat));
      const rim = new THREE.Mesh(wg.rim, wg.rimMat);
      spin.add(rim);
      // Spoke marker so rotation is visible.
      const mark = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.3, 0.05), wg.rimMat);
      spin.add(mark);
      pivot.add(spin);
      root.add(pivot);
      wheels.push({ mesh: spin, front, left });
      if (front) frontWheelPivots.push(pivot);
    }
  }

  root.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) {
      o.castShadow = true;
    }
  });
  return { root, body, wheels, frontWheelPivots, steeringWheel, brakeLights, reverseLights };
}

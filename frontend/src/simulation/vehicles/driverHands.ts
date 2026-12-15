import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

/**
 * Anatomical driver's hands gripping the steering-wheel rim (procedural).
 *
 * Each hand is built in the wheel's local frame (rim in the XY plane, +Z
 * toward the driver) for the 9 o'clock (sx = −1) or 3 o'clock (sx = +1)
 * position: a sculpted back of the hand with knuckles and tendons, four
 * fingers of three phalanges each that wrap round the rim tube, a two-segment
 * thumb lying along the front of the rim with a nail, a wrist and a shirt
 * cuff (plus a wristwatch on the left hand).
 */
export const SKIN_MAT = new THREE.MeshPhysicalMaterial({
  color: '#bf8463',
  roughness: 0.52,
  sheen: 0.25,
  sheenRoughness: 0.5,
  sheenColor: new THREE.Color('#e8b096'),
  clearcoat: 0.08,
  clearcoatRoughness: 0.6,
});
const KNUCKLE_MAT = new THREE.MeshPhysicalMaterial({ color: '#b07454', roughness: 0.6, sheen: 0.2, sheenColor: new THREE.Color('#e0a88c') });
const NAIL_MAT = new THREE.MeshStandardMaterial({ color: '#e2b3a2', roughness: 0.3, metalness: 0 });
const CUFF_MAT = new THREE.MeshStandardMaterial({ color: '#eef1f5', roughness: 0.85 });
const WATCH_STRAP = new THREE.MeshStandardMaterial({ color: '#2a2018', roughness: 0.6 });
const WATCH_CASE = new THREE.MeshStandardMaterial({ color: '#c7cace', roughness: 0.25, metalness: 0.9 });
const WATCH_FACE = new THREE.MeshStandardMaterial({ color: '#f5f3ea', roughness: 0.3 });

const UP = new THREE.Vector3(0, 1, 0);

/** Capsule between two points (a tapered limb segment). */
function limb(a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number, mat: THREE.Material): THREE.Mesh {
  const len = a.distanceTo(b);
  const geo = new THREE.CylinderGeometry(r1, r0, len, 10, 1);
  const m = new THREE.Mesh(geo, mat);
  m.position.copy(a).add(b).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(UP, b.clone().sub(a).normalize());
  return m;
}

function joint(p: THREE.Vector3, r: number, mat: THREE.Material): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), mat);
  m.position.copy(p);
  return m;
}

export function buildGripHand(sx: 1 | -1, rimRadius: number, tube: number, opts: { watch?: boolean; glove?: THREE.Material; cuff?: THREE.Material } = {}): { group: THREE.Group; wrist: THREE.Object3D } {
  const g = new THREE.Group();
  // Gloved hands (motorcyclists) use one material for skin, knuckles and nails.
  const SKIN = opts.glove ?? SKIN_MAT;
  const KNUCKLE = opts.glove ?? KNUCKLE_MAT;
  const NAIL = opts.glove ?? NAIL_MAT;
  const CUFF = opts.cuff ?? CUFF_MAT;
  // Point at angle φ round the rim tube (φ = 0 outward, +90° toward the driver), height y along the rim.
  const at = (phi: number, r: number, y: number) =>
    new THREE.Vector3(sx * (rimRadius + r * Math.cos(phi)), y, r * Math.sin(phi));

  // ── Fingers: index (top) to little finger (bottom), wrapping outside → behind → inside of the rim.
  const fingers = [
    { y: 0.026, r: 0.0088, len: 1.0 },
    { y: 0.008, r: 0.0091, len: 1.06 },
    { y: -0.010, r: 0.0087, len: 1.0 },
    { y: -0.026, r: 0.0076, len: 0.86 },
  ];
  const knuckles: THREE.Vector3[] = [];
  for (const f of fingers) {
    const rr = tube + f.r + 0.001;
    // Knuckle (MCP) sits on the outer/front quarter; phalanges follow the tube.
    const start = 0.5;
    const spans = [1.2, 1.0, 0.8].map((s) => s * f.len);
    let phi = start;
    let prev = at(phi, rr + 0.004, f.y);
    knuckles.push(prev);
    g.add(joint(prev, f.r * 1.15, KNUCKLE));
    spans.forEach((sp, i) => {
      const next = at(phi - sp, rr, f.y - i * 0.0015);
      const rA = f.r * (1 - i * 0.1);
      const rB = f.r * (0.92 - i * 0.1);
      g.add(limb(prev, next, rA, rB, SKIN));
      g.add(joint(next, rB * 1.02, i === 2 ? SKIN : KNUCKLE));
      phi -= sp;
      prev = next;
    });
  }

  // ── Back of the hand: a curved slab from the knuckle row toward the wrist.
  const kTop = knuckles[0];
  const kBot = knuckles[3];
  const kMid = kTop.clone().add(kBot).multiplyScalar(0.5);
  // The wrist is toward the driver and slightly outward/down of the rim.
  const wristPos = at(1.05, 0.072, -0.022);
  const palmLen = kMid.distanceTo(wristPos);
  // Back of the hand: flat, slightly domed slab (thickness × length × width before orientation).
  const palmGeo = new RoundedBoxGeometry(0.024, palmLen * 1.02, 0.074, 4, 0.0115);
  {
    // Dome the back and taper toward the wrist.
    const pa = palmGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pa.count; i++) {
      const y = pa.getY(i) / (palmLen * 0.51); // −1 knuckles … +1 wrist
      const z = pa.getZ(i) / 0.037;
      pa.setZ(i, pa.getZ(i) * (1 - 0.22 * Math.max(0, y)));
      if (pa.getX(i) > 0) pa.setX(i, pa.getX(i) + 0.004 * (1 - z * z));
    }
    palmGeo.computeVertexNormals();
  }
  const palm = new THREE.Mesh(palmGeo, SKIN);
  palm.position.copy(kMid).lerp(wristPos, 0.5);
  // Orient: local Y along knuckles→wrist, local Z across the fingers (rim tangent = world Y).
  const yAxis = wristPos.clone().sub(kMid).normalize();
  const zAxis = UP.clone().sub(yAxis.clone().multiplyScalar(UP.dot(yAxis))).normalize();
  const xAxis = new THREE.Vector3().crossVectors(yAxis, zAxis).normalize();
  palm.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(xAxis, yAxis, zAxis));
  g.add(palm);
  // Extensor tendons: faint ridges from each knuckle toward the wrist.
  for (const k of knuckles) {
    const end = k.clone().lerp(wristPos, 0.75);
    end.y = THREE.MathUtils.lerp(k.y, wristPos.y, 0.85);
    const lift = xAxis.clone().multiplyScalar(-sx * 0.0);
    g.add(limb(k.clone().add(lift), end.add(lift), 0.0042, 0.0032, SKIN));
  }

  // ── Thumb: from the base of the palm, lying along the front of the rim, pointing up the rim.
  const tBase = at(1.35, tube + 0.022, -0.008).lerp(wristPos, 0.3);
  const t1 = at(1.45, tube + 0.011, 0.02);
  const t2 = at(1.35, tube + 0.009, 0.046);
  g.add(limb(tBase, t1, 0.0125, 0.0105, SKIN));
  g.add(joint(t1, 0.0105, KNUCKLE));
  g.add(limb(t1, t2, 0.0102, 0.0088, SKIN));
  g.add(joint(t2, 0.0088, SKIN));
  const nail = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), NAIL);
  nail.scale.set(0.0062, 0.0014, 0.0085);
  nail.position.copy(at(1.37, tube + 0.0176, 0.041));
  nail.lookAt(nail.position.clone().add(new THREE.Vector3(sx * Math.cos(1.37), 0, Math.sin(1.37))));
  nail.rotateX(Math.PI / 2);
  g.add(nail);
  // Thenar muscle joining thumb to the palm.
  const thenar = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), SKIN);
  thenar.scale.set(0.017, 0.026, 0.016);
  thenar.position.copy(tBase).lerp(wristPos, 0.35);
  g.add(thenar);

  // ── Wrist and shirt cuff.
  const wrist = new THREE.Object3D();
  wrist.position.copy(wristPos).add(new THREE.Vector3(sx * 0.01, -0.018, 0.05));
  g.add(wrist);
  g.add(limb(wristPos, wrist.position, 0.022, 0.024, SKIN));
  const cuffDir = wrist.position.clone().sub(wristPos).normalize();
  const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.034, 0.05, 16, 1, true), CUFF);
  cuff.material.side = THREE.DoubleSide;
  cuff.position.copy(wrist.position).addScaledVector(cuffDir, 0.012);
  cuff.quaternion.setFromUnitVectors(UP, cuffDir);
  g.add(cuff);
  if (opts.watch) {
    const strap = new THREE.Mesh(new THREE.TorusGeometry(0.025, 0.004, 6, 20), WATCH_STRAP);
    strap.position.copy(wristPos).lerp(wrist.position, 0.55);
    strap.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), cuffDir);
    g.add(strap);
    const face = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.006, 20), WATCH_CASE);
    const out = new THREE.Vector3(sx, 0.15, 0.25).normalize();
    face.position.copy(strap.position).addScaledVector(out, 0.026);
    face.quaternion.setFromUnitVectors(UP, out);
    g.add(face);
    const dial = new THREE.Mesh(new THREE.CircleGeometry(0.0098, 20), WATCH_FACE);
    dial.position.copy(face.position).addScaledVector(out, 0.0032);
    dial.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), out);
    g.add(dial);
  }

  g.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh) {
      m.castShadow = false;
      m.receiveShadow = false;
    }
  });
  return { group: g, wrist };
}

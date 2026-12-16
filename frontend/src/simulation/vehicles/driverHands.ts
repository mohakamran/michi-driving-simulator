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
  color: '#b5775a',
  roughness: 0.6,
  sheen: 0.15,
  sheenRoughness: 0.5,
  sheenColor: new THREE.Color('#e8b096'),
  clearcoat: 0.08,
  clearcoatRoughness: 0.6,
});
const KNUCKLE_MAT = new THREE.MeshPhysicalMaterial({ color: '#b07454', roughness: 0.6, sheen: 0.2, sheenColor: new THREE.Color('#e0a88c') });
const NAIL_MAT = new THREE.MeshStandardMaterial({ color: '#e2b3a2', roughness: 0.3, metalness: 0 });
export const CUFF_MAT = new THREE.MeshStandardMaterial({ color: '#d9dde2', roughness: 0.92 });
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

/**
 * A finger (or thumb) as one smooth tube through its joints, tapering from r0 at the knuckle to r1,
 * with a rounded tip.
 */
function smoothFinger(pts: THREE.Vector3[], r0: number, r1: number, mat: THREE.Material): THREE.Mesh {
  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
  const SEG = 14;
  const RAD = 10;
  const geo = new THREE.TubeGeometry(curve, SEG, 1, RAD, false);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const c = new THREE.Vector3();
  const v = new THREE.Vector3();
  for (let i = 0; i <= SEG; i++) {
    const t = i / SEG;
    curve.getPointAt(t, c);
    // Taper, with a slight swelling at each joint and a rounded tip.
    const joints = 0.04 * Math.cos(t * Math.PI * 2 * (pts.length - 1)) ** 2;
    const tip = t > 0.86 ? Math.sqrt(Math.max(0, 1 - ((t - 0.86) / 0.14) ** 2)) : 1;
    const r = THREE.MathUtils.lerp(r0, r1, t) * (1 + joints) * Math.max(0.35, tip);
    for (let j = 0; j <= RAD; j++) {
      const k = i * (RAD + 1) + j;
      v.fromBufferAttribute(pos, k).sub(c).multiplyScalar(r).add(c);
      pos.setXYZ(k, v.x, v.y, v.z);
    }
  }
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, mat);
  // Rounded fingertip cap.
  const capR = r1 * 0.36;
  const end = curve.getPointAt(1);
  const cap = new THREE.Mesh(new THREE.SphereGeometry(capR, 10, 8), mat);
  cap.position.copy(end);
  m.add(cap);
  return m;
}

function joint(p: THREE.Vector3, r: number, mat: THREE.Material): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), mat);
  m.position.copy(p);
  return m;
}

export function buildGripHand(sx: 1 | -1, rimRadius: number, tube: number, opts: { watch?: boolean; glove?: THREE.Material; cuff?: THREE.Material; bare?: boolean } = {}): { group: THREE.Group; wrist: THREE.Object3D } {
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
    const base = at(phi, rr + 0.004, f.y);
    knuckles.push(base);
    // Knuckle: a low, flattened bump (not a ball).
    const kn = joint(base, f.r * 1.12, KNUCKLE);
    kn.scale.set(1, 0.9, 0.85);
    g.add(kn);
    // One smooth, tapering finger following the rim (no separate segments and balls).
    const pts = [base];
    spans.forEach((sp, i) => {
      phi -= sp;
      pts.push(at(phi, rr, f.y - (i + 1) * 0.0015));
    });
    g.add(smoothFinger(pts, f.r, f.r * 0.72, SKIN));
    // Fingertip nail on the back of the last joint (visible from inside the rim on the far side).
    void NAIL;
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
  g.add(smoothFinger([tBase, t1, t2], 0.0125, 0.0086, SKIN));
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

  // ── Wrist and shirt cuff. `bare`: the arm mesh brings its own cuff and wrist, ending in the heel of
  // the palm, so the hand adds none (no separate rings to show gaps).
  if (opts.bare) {
    const w = new THREE.Object3D();
    w.position.copy(wristPos).lerp(kMid, 0.12);
    g.add(w);
    g.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).castShadow = false;
    });
    return { group: g, wrist: w };
  }
  const wrist = new THREE.Object3D();
  wrist.position.copy(wristPos).add(new THREE.Vector3(sx * 0.01, -0.018, 0.05));
  g.add(wrist);
  g.add(limb(wristPos, wrist.position, 0.022, 0.024, SKIN));
  const cuffDir = wrist.position.clone().sub(wristPos).normalize();
  const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.031, 0.029, 0.034, 20, 1, false), CUFF); // closed: never see inside it
  cuff.material.side = THREE.DoubleSide;
  cuff.position.copy(wrist.position).addScaledVector(cuffDir, 0.008);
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

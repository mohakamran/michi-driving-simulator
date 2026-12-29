import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

/**
 * Mirror geometry shared by the exterior body (housings) and the cockpit
 * (live glass): Japanese-car style door mirrors (rounded, taller on the outer
 * side) and a frameless-look rear-view mirror on a windscreen stem.
 *
 * Frames: shapes are drawn in the XY plane with +Y up; a mirror group is
 * rotated by π about Y so its local +Z points rearward (toward the driver),
 * which is the direction the glass faces.
 */

/** Closed polygon with rounded corners (radius per corner). */
function roundedPoly(pts: [number, number][], radii: number[]): THREE.Shape {
  const s = new THREE.Shape();
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const p = new THREE.Vector2(...pts[i]);
    const prev = new THREE.Vector2(...pts[(i + n - 1) % n]);
    const next = new THREE.Vector2(...pts[(i + 1) % n]);
    const r = radii[i];
    const a = p.clone().add(prev.clone().sub(p).setLength(Math.min(r, prev.distanceTo(p) / 2)));
    const b = p.clone().add(next.clone().sub(p).setLength(Math.min(r, next.distanceTo(p) / 2)));
    if (i === 0) s.moveTo(a.x, a.y);
    else s.lineTo(a.x, a.y);
    s.quadraticCurveTo(p.x, p.y, b.x, b.y);
  }
  s.closePath();
  return s;
}

/**
 * Door-mirror outline, `o` = +1 when the outer (away from the car) edge is at
 * local +X, −1 when it is at local −X. `grow` enlarges it (for bezel / housing).
 */
export function doorMirrorShape(o: 1 | -1, grow = 0): THREE.Shape {
  const w = 0.2 + grow * 2;
  const h = 0.118 + grow * 2;
  const pts: [number, number][] = [
    [(-w / 2) * o, h * 0.36], // inner top (lower than the outer side)
    [(w / 2) * o, h * 0.5], // outer top
    [(w / 2) * o, -h * 0.5], // outer bottom
    [(-w / 2) * o, -h * 0.42], // inner bottom
  ];
  const r = 0.035 + grow;
  const radii = [r * 0.7, r * 1.25, r, r * 0.6];
  // Keep the winding counter-clockwise so ShapeGeometry faces +Z.
  return o === 1 ? roundedPoly(pts, radii) : roundedPoly([...pts].reverse(), [...radii].reverse());
}

export function rearMirrorShape(grow = 0): THREE.Shape {
  const w = 0.27 + grow * 2;
  const h = 0.072 + grow * 2;
  // Slightly wider at the bottom, like a modern frameless mirror.
  return roundedPoly(
    [
      [-w / 2 + 0.008, h / 2],
      [w / 2 - 0.008, h / 2],
      [w / 2, -h / 2],
      [-w / 2, -h / 2],
    ],
    [0.03 + grow, 0.03 + grow, 0.026 + grow, 0.026 + grow],
  );
}

/** Flat geometry for a shape with UVs spanning [0,1] over its bounds; `flipU` mirrors the image. */
export function glassGeometry(shape: THREE.Shape, flipU = true): THREE.BufferGeometry {
  const g = new THREE.ShapeGeometry(shape, 16);
  g.computeBoundingBox();
  const bb = g.boundingBox!;
  const pos = g.attributes.position as THREE.BufferAttribute;
  const uv = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const u = (pos.getX(i) - bb.min.x) / (bb.max.x - bb.min.x);
    const v = (pos.getY(i) - bb.min.y) / (bb.max.y - bb.min.y);
    uv.setXY(i, flipU ? 1 - u : u, v);
  }
  return g;
}

const BEZEL = new THREE.MeshStandardMaterial({ color: '#141516', roughness: 0.55 });
const DARK = new THREE.MeshStandardMaterial({ color: '#1e2023', roughness: 0.7 });

/** The live mirror surface: slightly darker than the scene, like real silvered glass. */
export function mirrorGlassMaterial(tex: THREE.Texture | undefined): THREE.Material {
  if (!tex) return new THREE.MeshStandardMaterial({ color: '#5d6a75', metalness: 1, roughness: 0.15 });
  return new THREE.MeshBasicMaterial({ map: tex, color: '#dde3ea', toneMapped: false });
}

/** Outward sign in the mirror group's local frame for a mirror at vehicle x (group is rotated by π). */
export const outwardLocal = (x: number): 1 | -1 => (x > 0 ? -1 : 1);

/**
 * Exterior door-mirror assembly (painted shell, black base and arm) at the
 * mirror centre `m` (vehicle frame). The glass recess faces rearward.
 */
export function buildDoorMirrorHousing(m: THREE.Vector3, bodyHalfWidth: number, paint: THREE.Material): THREE.Group {
  const g = new THREE.Group();
  g.position.copy(m);
  g.rotation.y = Math.PI + (m.x > 0 ? 0.12 : -0.12);
  const o = outwardLocal(m.x);
  // Shell: extruded outline, bevelled, from just in front of the glass forward.
  const shell = new THREE.Mesh(
    new THREE.ExtrudeGeometry(doorMirrorShape(o, 0.012), { depth: 0.06, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.012, bevelSegments: 4, curveSegments: 14 }),
    paint,
  );
  shell.position.z = -0.075; // extrudes toward +Z; ends just behind the glass
  shell.scale.z = 0.9;
  g.add(shell);
  // Black rubber bezel round the glass.
  const bezel = new THREE.Mesh(new THREE.ShapeGeometry(doorMirrorShape(o, 0.007), 16), BEZEL);
  bezel.position.z = 0.004;
  g.add(bezel);
  // Black triangular base on the door (sail panel) and the arm to the shell.
  const armLen = Math.abs(m.x) - bodyHalfWidth + 0.02;
  const arm = new THREE.Mesh(new THREE.BoxGeometry(armLen, 0.04, 0.07), DARK);
  arm.position.set(-o * (armLen / 2 + 0.04), -0.035, -0.04);
  g.add(arm);
  const sail = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.09, 0.16), DARK);
  sail.position.set(-o * (armLen + 0.04), -0.03, -0.06);
  g.add(sail);
  return g;
}

/** Cockpit glass for a door mirror (bezel is on the exterior housing). */
export function buildDoorMirrorGlass(m: THREE.Vector3, mat: THREE.Material): THREE.Mesh {
  const glass = new THREE.Mesh(glassGeometry(doorMirrorShape(outwardLocal(m.x))), mat);
  glass.position.copy(m);
  glass.position.z += 0.001;
  glass.rotation.y = Math.PI + (m.x > 0 ? 0.12 : -0.12);
  // Lift the glass just off the bezel so it never z-fights.
  glass.translateZ(0.006);
  return glass;
}

/**
 * Rear-view mirror on a stem from the windscreen, with a sensor cover behind.
 * `pos` is the glass centre; it is turned to face `eye`. Returns the group and the glass mesh.
 */
export function buildRearViewMirror(
  pos: THREE.Vector3,
  eye: THREE.Vector3,
  glassMat: THREE.Material,
  mountY: number,
  housingMat: THREE.Material,
  scale = 1,
): { group: THREE.Group; glass: THREE.Mesh } {
  const group = new THREE.Group();
  const body = new THREE.Group();
  body.position.copy(pos);
  body.lookAt(eye);
  body.scale.setScalar(scale);
  // lookAt points +Z at the eye: glass in front, shell behind.
  const shell = new THREE.Mesh(
    new THREE.ExtrudeGeometry(rearMirrorShape(0.004), { depth: 0.012, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.006, bevelSegments: 3, curveSegments: 12 }),
    housingMat,
  );
  shell.position.z = -0.03;
  body.add(shell);
  const bezel = new THREE.Mesh(new THREE.ShapeGeometry(rearMirrorShape(0.003), 12), BEZEL);
  bezel.position.z = 0.0;
  body.add(bezel);
  const glass = new THREE.Mesh(glassGeometry(rearMirrorShape()), glassMat);
  glass.position.z = 0.002;
  body.add(glass);
  group.add(body);
  // Stem up to the windscreen and the sensor / mount cover.
  const top = new THREE.Vector3(pos.x, mountY, pos.z + 0.07);
  const from = pos.clone().add(new THREE.Vector3(0, 0.02, 0.03));
  const len = from.distanceTo(top);
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.012, len, 8), housingMat);
  stem.position.copy(from).add(top).multiplyScalar(0.5);
  stem.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), top.clone().sub(from).normalize());
  group.add(stem);
  const cover = new THREE.Mesh(new RoundedBoxGeometry(0.045, 0.03, 0.03, 3, 0.012), housingMat);
  cover.position.copy(top);
  group.add(cover);
  return { group, glass };
}

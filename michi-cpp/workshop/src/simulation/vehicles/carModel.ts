import * as THREE from 'three';
import { buildDoorMirrorHousing } from './mirrors';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { VehicleParams } from './params';
import { MESH_FOR_STYLE, addLamps, buildMeshShell, type MeshCarId } from './meshCars';
import { fitReal, realVehicle, type RealId } from './realVehicles';

/** Which realistic downloaded model a style uses (when loaded); others keep the Quaternius or procedural body. */
export const REAL_FOR_STYLE: Partial<Record<CarBodyStyle, RealId>> = {
  liftback: 'prius',
  sedan: 'crown',
  taxi: 'crown',
  kei: 'wagonr',
  kei_truck: 'carry',
  kei_van: 'hiace',
  minivan: 'alphard',
  hatch: 'swift',
  suv: 'cx5',
  sports: 'silvia',
  wagon: 'mazda6',
};
import { licensePlateTexture } from '../world/textures';

/**
 * Procedural cars (original, unbranded designs) built from extruded side
 * profiles: wheel arches, raked screens and a tapered glasshouse.
 * Local frame: +Z forward, +X = vehicle LEFT, +Y up; origin at the model
 * reference point on the ground (CG for the player, body centre for AI).
 *
 * Light materials are named ('head', 'tail', 'reverse', 'blinkL', 'blinkR',
 * 'paint') so the AI renderer can drive them per instance.
 */
export type CarBodyStyle = 'hatch' | 'kei' | 'sedan' | 'minivan' | 'sports' | 'taxi' | 'suv' | 'wagon' | 'kei_truck' | 'kei_van' | 'liftback';

export type { Profile };

export interface CarSpec {
  style: CarBodyStyle;
  length: number;
  width: number;
  /** Body centre relative to the model origin along +Z. */
  bodyCentre: number;
  frontAxle: number;
  rearAxle: number;
  track: number;
  wheelRadius: number;
}

export interface CarModel {
  root: THREE.Group;
  body: THREE.Group; // pitch / roll applied here
  wheels: { mesh: THREE.Object3D; front: boolean; left: boolean }[];
  frontWheelPivots: THREE.Object3D[];
  brakeLights: THREE.MeshStandardMaterial | null;
  reverseLights: THREE.MeshStandardMaterial | null;
  headLights: THREE.MeshStandardMaterial;
  blinkers: { left: THREE.MeshStandardMaterial; right: THREE.MeshStandardMaterial };
  glass: THREE.MeshPhysicalMaterial;
  /** Side-mirror housing centres (vehicle frame), for mirror glass. */
  mirrors: THREE.Vector3[];
  /** Silhouette numbers the interior builder needs. */
  profile: Profile & { length: number; width: number; zc: number };
  style: CarBodyStyle;
  /**
   * Outside body from a downloaded model (meshCars.ts), when this style has one. `procedural` are the
   * hand-built body parts, kept for the driver's-seat view (an open shell around the interior):
   * call showExterior(model, inside) to switch.
   */
  exterior?: { shell: THREE.Group; procedural: THREE.Object3D[]; top: number; halfWidth: number };
}

/** Show the downloaded outside body, or (from the driver's seat) the procedural open shell. */
export function showExterior(model: CarModel, inside: boolean): void {
  const ex = model.exterior;
  if (!ex) return;
  ex.shell.visible = !inside;
  for (const o of ex.procedural) o.visible = inside;
}

/** Side-profile control values. u = fraction of length from centre (+ = front). */
interface Profile {
  yb: number; // sill / bottom
  bumperTop: number;
  hoodFront: number;
  belt: number;
  roof: number;
  uWs: number; // windscreen base
  uRoofF: number;
  uRoofR: number;
  uRearBase: number; // rear glass base
  trunk?: { u: number; y: number }; // three-box tail deck
  bed?: number; // open cargo bed floor height (pickup / 軽トラ)
  tumble: number; // roof width as a fraction of body width
}

/** Height of the dash for eyes and a window sill at these heights. */
export const dashTopOf = (eye: number, belt: number): number => Math.min(eye - 0.26, Math.max(belt + 0.1, eye - 0.32));

const PROFILES: Record<CarBodyStyle, Profile> = {
  hatch: { yb: 0.2, bumperTop: 0.5, hoodFront: 0.68, belt: 0.93, roof: 1.5, uWs: 0.2, uRoofF: 0.03, uRoofR: -0.37, uRearBase: -0.47, tumble: 0.86 },
  kei: { yb: 0.18, bumperTop: 0.52, hoodFront: 0.74, belt: 0.92, roof: 1.73, uWs: 0.34, uRoofF: 0.24, uRoofR: -0.46, uRearBase: -0.49, tumble: 0.92 },
  sedan: { yb: 0.18, bumperTop: 0.52, hoodFront: 0.68, belt: 0.87, roof: 1.43, uWs: 0.18, uRoofF: 0.04, uRoofR: -0.2, uRearBase: -0.3, trunk: { u: -0.33, y: 0.93 }, tumble: 0.84 },
  taxi: { yb: 0.18, bumperTop: 0.52, hoodFront: 0.68, belt: 0.87, roof: 1.43, uWs: 0.18, uRoofF: 0.04, uRoofR: -0.2, uRearBase: -0.3, trunk: { u: -0.33, y: 0.93 }, tumble: 0.84 },
  minivan: { yb: 0.2, bumperTop: 0.56, hoodFront: 0.8, belt: 1.02, roof: 1.83, uWs: 0.31, uRoofF: 0.19, uRoofR: -0.47, uRearBase: -0.49, tumble: 0.9 },
  suv: { yb: 0.3, bumperTop: 0.64, hoodFront: 0.9, belt: 1.06, roof: 1.66, uWs: 0.22, uRoofF: 0.06, uRoofR: -0.41, uRearBase: -0.48, tumble: 0.86 },
  wagon: { yb: 0.18, bumperTop: 0.5, hoodFront: 0.68, belt: 0.9, roof: 1.47, uWs: 0.2, uRoofF: 0.05, uRoofR: -0.42, uRearBase: -0.48, tumble: 0.85 },
  kei_truck: { yb: 0.26, bumperTop: 0.58, hoodFront: 0.96, belt: 1.0, roof: 1.78, uWs: 0.4, uRoofF: 0.33, uRoofR: 0.1, uRearBase: 0.08, bed: 0.74, tumble: 0.93 },
  // 軽バン: near-vertical windscreen over a stub nose, flat roof to a square tail.
  kei_van: { yb: 0.24, bumperTop: 0.56, hoodFront: 0.84, belt: 0.98, roof: 1.86, uWs: 0.4, uRoofF: 0.31, uRoofR: -0.485, uRearBase: -0.495, tumble: 0.95 },
  // Hybrid liftback: low nose, long windscreen and a long sloping tail with a kamm cut.
  liftback: { yb: 0.17, bumperTop: 0.48, hoodFront: 0.64, belt: 0.88, roof: 1.45, uWs: 0.22, uRoofF: 0.02, uRoofR: -0.14, uRearBase: -0.45, tumble: 0.83 },
  sports: { yb: 0.14, bumperTop: 0.45, hoodFront: 0.58, belt: 0.82, roof: 1.27, uWs: 0.1, uRoofF: -0.06, uRoofR: -0.24, uRearBase: -0.43, tumble: 0.8 },
};

/**
 * Side silhouette of a body style as an SVG path (front to the right) in a
 * 100 × 40 box, for menu cards. Wheel centres are returned separately.
 */
export function silhouettePath(style: CarBodyStyle): { d: string; wheels: number[]; r: number } {
  const P = PROFILES[style];
  const x = (u: number) => ((u + 0.5) * 96 + 2).toFixed(1);
  const y = (h: number) => (40 - h * 19).toFixed(1);
  const pts: string[] = [`M${x(-0.5)},${y(P.yb + 0.1)}`];
  if (P.bed !== undefined) pts.push(`L${x(-0.5)},${y(P.bed + 0.3)}`, `L${x(P.uRearBase - 0.02)},${y(P.bed + 0.3)}`, `L${x(P.uRearBase)},${y(P.roof)}`);
  else if (P.trunk) pts.push(`L${x(-0.5)},${y(P.trunk.y - 0.1)}`, `L${x(P.trunk.u)},${y(P.trunk.y)}`, `L${x(P.uRearBase)},${y(P.belt + 0.05)}`);
  else pts.push(`L${x(-0.5)},${y(P.belt - 0.15)}`, `L${x(P.uRearBase)},${y(P.belt + 0.05)}`);
  pts.push(`Q${x(P.uRoofR - 0.02)},${y(P.roof)} ${x(P.uRoofR)},${y(P.roof)}`, `L${x(P.uRoofF)},${y(P.roof)}`, `Q${x(P.uRoofF + 0.03)},${y(P.roof - 0.02)} ${x(P.uWs)},${y(P.belt + 0.03)}`);
  pts.push(`L${x(0.44)},${y(P.hoodFront)}`, `Q${x(0.5)},${y(P.hoodFront - 0.02)} ${x(0.5)},${y(P.bumperTop - 0.05)}`, `L${x(0.5)},${y(P.yb + 0.1)}`, 'Z');
  const short = style === 'kei' || style === 'kei_truck' || style === 'kei_van';
  return { d: pts.join(' '), wheels: short ? [Number(x(-0.34)), Number(x(0.33))] : [Number(x(-0.32)), Number(x(0.31))], r: style === 'suv' ? 7 : short ? 5.4 : 6.2 };
}

export function specFromParams(p: VehicleParams, style: CarBodyStyle = 'hatch'): CarSpec {
  return {
    style,
    length: p.length,
    width: p.width,
    bodyCentre: p.bodyCentreOffset,
    frontAxle: p.cgToFront,
    rearAxle: -p.cgToRear,
    track: p.trackWidth,
    wheelRadius: p.wheelRadius,
  };
}

/** Spec for an AI car whose origin is the body centre. */
export function aiSpec(style: CarBodyStyle, length: number, width: number): CarSpec {
  const short = style === 'kei' || style === 'kei_truck' || style === 'kei_van';
  return {
    style,
    length,
    width,
    bodyCentre: 0,
    frontAxle: length / 2 - (short ? 0.6 : 0.88),
    rearAxle: -length / 2 + (short ? 0.52 : 0.82),
    track: width - 0.2,
    wheelRadius: short ? 0.28 : style === 'suv' ? 0.36 : 0.32,
  };
}

const named = <T extends THREE.Material>(m: T, name: string): T => {
  m.name = name;
  return m;
};

const wheelCache = new Map<number, THREE.BufferGeometry[]>();
const tyreMat = new THREE.MeshStandardMaterial({ color: '#161718', roughness: 0.92 });
const rimMat = new THREE.MeshStandardMaterial({ color: '#c9cdd2', metalness: 0.95, roughness: 0.18 });
const darkMat = named(new THREE.MeshStandardMaterial({ color: '#141516', roughness: 0.6 }), 'trim');

function wheelGeos(r: number, low = false): THREE.BufferGeometry[] {
  const key = r + (low ? 1000 : 0);
  let c = wheelCache.get(key);
  if (!c) {
    const tyre = new THREE.TorusGeometry(r - 0.07, 0.085, low ? 5 : 10, low ? 12 : 24);
    tyre.rotateY(Math.PI / 2);
    const side = new THREE.CylinderGeometry(r - 0.06, r - 0.06, 0.2, low ? 10 : 20);
    side.rotateZ(Math.PI / 2);
    const rim = new THREE.CylinderGeometry(r * 0.62, r * 0.62, 0.21, low ? 10 : 20);
    rim.rotateZ(Math.PI / 2);
    const spokes: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 5; i++) {
      const b = new THREE.BoxGeometry(0.03, r * 1.1, 0.07);
      b.rotateX((i / 5) * Math.PI * 2);
      b.translate(0.11, 0, 0);
      spokes.push(b);
    }
    c = [tyre, side, rim, ...(low ? spokes.slice(0, 3) : spokes)];
    wheelCache.set(key, c);
  }
  return c;
}

/** Extrude a side profile across the car width, centred, with optional tumblehome taper. */
function extrudeProfile(shape: THREE.Shape, width: number, bevel: number, taper?: { y0: number; y1: number; to: number }, curveSegments = 10, bevelSegments = 3): THREE.BufferGeometry {
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: width - 2 * bevel,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel * 0.8,
    bevelSegments,
    curveSegments,
  });
  g.translate(0, 0, -(width - 2 * bevel) / 2);
  if (taper) {
    const pos = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      const t = Math.min(1, Math.max(0, (y - taper.y0) / (taper.y1 - taper.y0)));
      pos.setZ(i, pos.getZ(i) * (1 + (taper.to - 1) * t));
    }
  }
  g.rotateY(-Math.PI / 2); // shape +x → vehicle +Z, extrusion → vehicle X
  g.computeVertexNormals();
  return g;
}

/**
 * Where the door mirrors go (centre height and fore-aft position, vehicle frame). The usual place is
 * just above the window sill at the foot of the windscreen, but from a right-hand driving seat the
 * far (left) mirror is seen across the whole cabin: the sight line passes over the end of the dash
 * and right past the inner A-pillar trim (both laid out in CarInterior). The mirror is raised and
 * moved back along the door until that line clears both, so the driver can always see it — as in a
 * real car, where it shows in the front corner of the side window.
 */
function doorMirrorPlace(spec: CarSpec | VehicleParams, W: number, P: { belt: number; roof: number; tumble: number }, wsZ: number, roofFZ: number): { y: number; z: number } {
  const base = { y: P.belt + 0.11, z: wsZ - 0.12 };
  if (!('driverEye' in spec) || !spec.driverEye) return base;
  const eye = { x: -spec.driverEye.right, y: spec.cgHeight + spec.driverEye.up, z: spec.driverEye.forward };
  const xMirror = W / 2 + 0.13;
  // Over the dash end, plus bevel and pad.
  const dashTop = dashTopOf(eye.y, P.belt) + 0.03;
  const xDash = W / 2 - 0.06;
  const overDash = eye.y - (eye.y - dashTop) * ((xMirror - eye.x) / (xDash - eye.x));
  const y = Math.max(base.y, overDash + 0.06); // the glass (≈0.1 m tall) shows above that line
  // Behind the inner A-pillar trim: a line from (sill, windscreen base) up and back to the roof front.
  const a = { y: P.belt + 0.02, z: wsZ - 0.06 };
  const b = { y: P.roof - 0.03, z: roofFZ - 0.02 };
  const xPillar = W / 2 - 0.12;
  const f = (xPillar - eye.x) / (xMirror - eye.x); // how far along the sight line the pillar stands
  const ySight = eye.y + f * (y - eye.y);
  const zPillar = a.z + ((ySight - a.y) / (b.y - a.y)) * (b.z - a.z);
  // Mirror half-width ≈ 0.1 m (seen at the mirror) and the trim's half-depth 0.045 m + margin (at the pillar).
  const zMax = eye.z + (zPillar - 0.09 - eye.z) / f - 0.12;
  return { y, z: Math.min(base.z, zMax) };
}

export function buildCarModel(
  spec: CarSpec | VehicleParams,
  color: string,
  opts: {
    lights: boolean;
    style?: CarBodyStyle;
    lod?: 'high' | 'low';
    /** Second colour for doors, pillars and roof (patrol-car livery). */ twoTone?: string;
    /** Outside body: a downloaded model (default: the one for the style, if any), or false for the procedural body only. */
    mesh?: MeshCarId | false;
    /** Realistic model (default: the one for the style, if loaded), or false to skip. */
    real?: RealId | false;
  },
): CarModel {
  const s: CarSpec = 'style' in spec ? spec : specFromParams(spec, opts.style ?? 'hatch');
  const P = PROFILES[s.style];
  const low = opts.lod === 'low';
  // Low detail (AI / parked cars): plain boxes instead of rounded ones, coarser curves.
  const RB = (w: number, h: number, d: number, seg: number, r: number): THREE.BufferGeometry =>
    low ? new THREE.BoxGeometry(w, h, d) : new RoundedBoxGeometry(w, h, d, seg, r);
  const curveSeg = low ? 5 : 10;
  const bevelSeg = low ? 1 : 3;
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const paint = named(new THREE.MeshPhysicalMaterial({ color, metalness: 0.55, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.08 }), 'paint');
  const paint2 = opts.twoTone ? named(new THREE.MeshPhysicalMaterial({ color: opts.twoTone, metalness: 0.3, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.08 }), 'paint2') : paint;
  const glass = named(
    new THREE.MeshPhysicalMaterial({ color: '#0b1218', metalness: 0.55, roughness: 0.06, transparent: true, opacity: 0.88, side: THREE.DoubleSide, depthWrite: false }),
    'glass',
  );
  const L = s.length;
  const W = s.width;
  const zc = s.bodyCentre;
  const X = (u: number) => zc + u * L; // profile u → vehicle z
  const xr = X(-0.5);
  const xf = X(0.5);
  const rA = s.wheelRadius + 0.07;

  // ── Lower body (sill to belt line) with wheel arches ──────────────────
  const lower = new THREE.Shape();
  lower.moveTo(xr + 0.12, P.yb);
  const arch = (cx: number) => {
    lower.lineTo(cx - rA, P.yb);
    lower.lineTo(cx - rA, s.wheelRadius);
    lower.absarc(cx, s.wheelRadius, rA, Math.PI, 0, true);
    lower.lineTo(cx + rA, P.yb);
  };
  arch(s.rearAxle);
  arch(s.frontAxle);
  lower.lineTo(xf - 0.15, P.yb);
  lower.quadraticCurveTo(xf + 0.02, P.yb + 0.02, xf, P.bumperTop - 0.12);
  lower.quadraticCurveTo(xf + 0.02, P.bumperTop, xf - 0.06, P.hoodFront - 0.02);
  lower.quadraticCurveTo(xf - 0.12, P.hoodFront + 0.02, xf - 0.3, P.hoodFront + 0.03);
  lower.lineTo(X(P.uWs), P.belt + 0.02);
  // Open cabin tub (door skins are added separately), so the interior is not filled.
  const floorY = P.yb + 0.22;
  const cabF = X(P.uWs) - 0.06;
  const cabR = X(P.uRearBase) + (P.trunk ? 0.06 : 0.1);
  lower.lineTo(cabF, P.belt + 0.02);
  lower.lineTo(cabF, floorY);
  lower.lineTo(cabR, floorY);
  lower.lineTo(cabR, P.belt + 0.02);
  if (P.bed !== undefined) {
    // Cab back wall, then the low cargo-bed floor to the tail.
    lower.lineTo(cabR + 0.06, P.belt + 0.02);
    lower.lineTo(cabR + 0.06, P.bed);
    lower.lineTo(xr, P.bed);
  } else if (P.trunk) {
    lower.lineTo(X(P.uRearBase), P.belt + 0.02);
    lower.quadraticCurveTo(X(P.trunk.u), P.trunk.y, X(P.trunk.u - 0.04), P.trunk.y);
    lower.lineTo(xr + 0.1, P.trunk.y - 0.01);
    lower.quadraticCurveTo(xr - 0.02, P.trunk.y - 0.03, xr, P.trunk.y - 0.15);
  } else {
    lower.lineTo(X(P.uRearBase) + 0.04, P.belt + 0.02);
    lower.quadraticCurveTo(xr - 0.02, P.belt, xr, P.belt - 0.22);
  }
  lower.lineTo(xr - 0.01, P.yb + 0.12);
  lower.quadraticCurveTo(xr, P.yb, xr + 0.12, P.yb);
  const lowerMesh = new THREE.Mesh(extrudeProfile(lower, W, 0.07, undefined, curveSeg, bevelSeg), paint);
  body.add(lowerMesh);
  // Door skins closing the sides of the cabin tub.
  const door = new THREE.Shape();
  door.moveTo(cabF + 0.03, floorY - 0.02);
  door.lineTo(cabF + 0.03, P.belt + 0.02);
  door.lineTo(cabR - 0.03, P.belt + 0.02);
  door.lineTo(cabR - 0.03, floorY - 0.02);
  door.lineTo(cabF + 0.03, floorY - 0.02);
  for (const sx of [1, -1]) {
    const skin = new THREE.Mesh(extrudeProfile(door, 0.1, 0.02, undefined, 1, 1), paint2);
    skin.position.x = sx * (W / 2 - 0.06);
    body.add(skin);
  }

  // ── Glasshouse (tapered) ───────────────────────────────────────────────
  const cabin = new THREE.Shape();
  cabin.moveTo(X(P.uWs) - 0.02, P.belt);
  cabin.quadraticCurveTo(X(P.uRoofF) + 0.12, P.roof - 0.04, X(P.uRoofF), P.roof);
  cabin.lineTo(X(P.uRoofR), P.roof);
  cabin.quadraticCurveTo(X(P.uRoofR) - 0.08, P.roof - 0.03, X(P.uRearBase), P.belt);
  cabin.lineTo(X(P.uWs) - 0.02, P.belt);
  const taper = { y0: P.belt, y1: P.roof, to: P.tumble };
  const glassMesh = new THREE.Mesh(extrudeProfile(cabin, W - 0.1, 0.03, taper, curveSeg, bevelSeg), glass);
  glassMesh.renderOrder = 1;
  body.add(glassMesh);

  // Roof skin and pillars in body colour (slightly larger than the glass at the top).
  const roof = new THREE.Shape();
  roof.moveTo(X(P.uRoofF) + 0.02, P.roof - 0.03);
  roof.lineTo(X(P.uRoofR) - 0.02, P.roof - 0.03);
  roof.lineTo(X(P.uRoofR) - 0.02, P.roof + 0.025);
  roof.lineTo(X(P.uRoofF) + 0.02, P.roof + 0.025);
  roof.lineTo(X(P.uRoofF) + 0.02, P.roof - 0.03);
  body.add(new THREE.Mesh(extrudeProfile(roof, W * P.tumble - 0.04, 0.02, undefined, curveSeg, 1), paint2));
  const pillar = (u0: number, y0: number, u1: number, y1: number, th = 0.07) => {
    const a = new THREE.Vector3(0, y0, X(u0));
    const b = new THREE.Vector3(0, y1, X(u1));
    const len = a.distanceTo(b);
    for (const sx of [1, -1]) {
      const wTop = (W * P.tumble) / 2 - 0.03;
      const wBot = W / 2 - 0.07;
      const m = new THREE.Mesh(new THREE.BoxGeometry(th, len, 0.07), paint2);
      const mid = a.clone().add(b).multiplyScalar(0.5);
      m.position.set(sx * (wBot + wTop) / 2, mid.y, mid.z);
      m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
      body.add(m);
    }
  };
  pillar(P.uWs - 0.01, P.belt, P.uRoofF, P.roof); // A
  pillar(P.uRoofR, P.roof, P.uRearBase, P.belt, 0.09); // C / D
  const bU = (P.uWs + P.uRoofR) / 2 - 0.02; // B pillar
  pillar(bU, P.belt, bU - 0.01, P.roof, 0.08);

  // Chrome / black window-line trim and wipers.
  const chrome = named(new THREE.MeshStandardMaterial({ color: '#d7dbe0', metalness: 1, roughness: 0.12 }), 'chrome');
  for (const sx of [1, -1]) {
    const trimLen = (P.uWs - P.uRearBase) * L;
    const t = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.018, trimLen), chrome);
    t.position.set(sx * (W / 2 - 0.035), P.belt + 0.03, X((P.uWs + P.uRearBase) / 2));
    body.add(t);
  }
  for (const wx of [-0.32, 0.18]) {
    const wiper = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.015, 0.025), darkMat);
    wiper.position.set(wx, P.belt + 0.035, X(P.uWs) + 0.02);
    wiper.rotation.z = 0.06;
    body.add(wiper);
  }

  // ── Details ────────────────────────────────────────────────────────────
  // Bumpers / lower trim, grille, side sills.
  const bumperF = new THREE.Mesh(RB(W - 0.04, 0.16, 0.12, 2, 0.05), darkMat);
  bumperF.position.set(0, P.yb + 0.12, xf - 0.01);
  body.add(bumperF);
  const bumperR = bumperF.clone();
  bumperR.position.z = xr + 0.01;
  body.add(bumperR);
  const grille = new THREE.Mesh(new THREE.BoxGeometry(W * 0.5, 0.12, 0.04), darkMat);
  grille.position.set(0, P.bumperTop - 0.02, xf + 0.005);
  body.add(grille);
  const mirrors: THREE.Vector3[] = [];
  const mp = doorMirrorPlace(spec, W, P, X(P.uWs), X(P.uRoofF));
  for (const sx of [1, -1]) {
    mirrors.push(new THREE.Vector3(sx * (W / 2 + 0.13), mp.y, mp.z));
    const sill = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.07, L * 0.45), darkMat);
    sill.position.set(sx * (W / 2 - 0.01), P.yb + 0.08, (s.frontAxle + s.rearAxle) / 2);
    body.add(sill);
    // Door seams and handles.
    for (const u of [P.uWs - 0.02, bU, s.style === 'sedan' || s.style === 'taxi' ? P.uRearBase + 0.04 : P.uRoofR + 0.02]) {
      const seam = new THREE.Mesh(new THREE.BoxGeometry(0.005, P.belt - P.yb - 0.15, 0.012), darkMat);
      seam.position.set(sx * (W / 2 + 0.001), (P.belt + P.yb) / 2 + 0.05, X(u));
      body.add(seam);
    }
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.03, 0.14), darkMat);
    handle.position.set(sx * (W / 2 + 0.005), P.belt - 0.12, X(bU) + 0.18);
    body.add(handle);
    // Side mirror: shaped housing with bezel, arm and sail panel (glass is added by the cockpit).
    body.add(buildDoorMirrorHousing(mirrors[mirrors.length - 1], W / 2, paint));
  }
  if (s.style === 'minivan') {
    for (const sx of [1, -1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.02, L * 0.3), darkMat);
      rail.position.set(sx * (W / 2 + 0.002), P.belt + 0.02, X(-0.28));
      body.add(rail);
    }
  }
  if (P.bed !== undefined) {
    // 軽トラ cargo bed: three drop-side gates (body colour) with a headboard guard.
    const gateH = 0.3;
    const bedF = X(P.uRearBase) + 0.18;
    const bedLen = bedF - xr;
    for (const sx of [1, -1]) {
      const gate = new THREE.Mesh(new THREE.BoxGeometry(0.04, gateH, bedLen), paint);
      gate.position.set(sx * (W / 2 - 0.02), P.bed + gateH / 2, (bedF + xr) / 2);
      body.add(gate);
      for (let i = 1; i < 3; i++) {
        const hinge = new THREE.Mesh(new THREE.BoxGeometry(0.045, gateH * 0.8, 0.02), darkMat);
        hinge.position.set(sx * (W / 2 - 0.015), P.bed + gateH / 2, xr + (bedLen * i) / 3);
        body.add(hinge);
      }
    }
    const tailGate = new THREE.Mesh(new THREE.BoxGeometry(W, gateH, 0.04), paint);
    tailGate.position.set(0, P.bed + gateH / 2, xr + 0.02);
    body.add(tailGate);
    const floor = new THREE.Mesh(new THREE.BoxGeometry(W - 0.08, 0.02, bedLen), darkMat);
    floor.position.set(0, P.bed + 0.01, (bedF + xr) / 2);
    body.add(floor);
    // Guard frame (鳥居) behind the cab.
    for (const sx of [1, -1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.04, P.roof - P.bed + 0.05, 0.04), darkMat);
      post.position.set(sx * (W / 2 - 0.1), (P.roof + P.bed) / 2, bedF - 0.05);
      body.add(post);
    }
    const bar = new THREE.Mesh(new THREE.BoxGeometry(W - 0.16, 0.05, 0.05), darkMat);
    bar.position.set(0, P.roof + 0.05, bedF - 0.05);
    body.add(bar);
  }
  if (s.style === 'suv') {
    // Black wheel-arch and lower cladding, skid plate.
    for (const sx of [1, -1]) {
      for (const ax of [s.frontAxle, s.rearAxle]) {
        const arc = new THREE.Mesh(new THREE.TorusGeometry(s.wheelRadius + 0.1, 0.045, 6, 16, Math.PI), darkMat);
        arc.rotation.y = Math.PI / 2;
        arc.position.set(sx * (W / 2 + 0.01), s.wheelRadius, ax);
        body.add(arc);
      }
    }
    const skid = new THREE.Mesh(new THREE.BoxGeometry(W * 0.6, 0.06, 0.05), chrome);
    skid.position.set(0, P.yb + 0.04, xf + 0.02);
    body.add(skid);
  }
  if (s.style === 'suv' || s.style === 'wagon') {
    for (const sx of [1, -1]) {
      const railBar = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.035, (P.uRoofF - P.uRoofR) * L * 0.92), s.style === 'suv' ? chrome : darkMat);
      railBar.position.set(sx * ((W * P.tumble) / 2 - 0.08), P.roof + 0.07, X((P.uRoofF + P.uRoofR) / 2));
      body.add(railBar);
      for (const u of [P.uRoofF - 0.02, P.uRoofR + 0.02]) {
        const foot = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.06, 0.06), darkMat);
        foot.position.set(sx * ((W * P.tumble) / 2 - 0.08), P.roof + 0.03, X(u));
        body.add(foot);
      }
    }
  }
  if (s.style === 'sports') {
    const spoiler = new THREE.Mesh(RB(W * 0.8, 0.04, 0.22, 2, 0.015), darkMat);
    spoiler.position.set(0, P.belt + 0.1, xr + 0.15);
    body.add(spoiler);
  }
  if (s.style === 'liftback') {
    // Split-tail spoiler at the kamm edge.
    const lip = new THREE.Mesh(RB(W * 0.86, 0.035, 0.1, 2, 0.012), paint);
    lip.position.set(0, P.belt + 0.02, X(P.uRearBase) - 0.02);
    body.add(lip);
  }
  if (s.style === 'kei_van') {
    // Roof bars for ladders / boxes and a sliding-door rail.
    for (const u of [P.uRoofF - 0.05, (P.uRoofF + P.uRoofR) / 2, P.uRoofR + 0.05]) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(W * P.tumble - 0.12, 0.03, 0.04), darkMat);
      bar.position.set(0, P.roof + 0.07, X(u));
      body.add(bar);
    }
    for (const sx of [1, -1]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.02, L * 0.28), darkMat);
      rail.position.set(sx * (W / 2 + 0.002), P.belt - 0.03, X(-0.3));
      body.add(rail);
    }
  }
  if (s.style === 'taxi') {
    const andon = new THREE.Mesh(
      RB(0.42, 0.2, 0.2, 2, 0.04),
      named(new THREE.MeshStandardMaterial({ color: '#f4efe0', emissive: '#ffcf6a', emissiveIntensity: 0.4 }), 'andon'),
    );
    andon.position.set(0, P.roof + 0.12, X((P.uRoofF + P.uRoofR) / 2));
    body.add(andon);
    for (const sx of [1, -1]) {
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.06, L - 0.9), named(new THREE.MeshStandardMaterial({ color: '#c8a03a' }), 'stripe'));
      stripe.position.set(sx * (W / 2 + 0.006), P.belt - 0.2, zc);
      body.add(stripe);
    }
  }

  // ── Lights ─────────────────────────────────────────────────────────────
  const headMat = named(new THREE.MeshStandardMaterial({ color: '#f4f6f8', emissive: '#fffbe8', emissiveIntensity: 0.25, metalness: 0.3, roughness: 0.1 }), 'head');
  const tailMat = named(new THREE.MeshStandardMaterial({ color: '#7a0b0e', emissive: '#ff1a1a', emissiveIntensity: 0.2, roughness: 0.2 }), 'tail');
  const revMat = named(new THREE.MeshStandardMaterial({ color: '#dddddd', emissive: '#ffffff', emissiveIntensity: 0 }), 'reverse');
  const blinkL = named(new THREE.MeshStandardMaterial({ color: '#c98a2a', emissive: '#ffa21a', emissiveIntensity: 0 }), 'blinkL');
  const blinkR = named(new THREE.MeshStandardMaterial({ color: '#c98a2a', emissive: '#ffa21a', emissiveIntensity: 0 }), 'blinkR');
  const headY = (P.bumperTop + P.hoodFront) / 2;
  const tailY = P.bed !== undefined ? P.bed - 0.1 : P.trunk ? P.trunk.y - 0.1 : P.belt - 0.12;
  for (const sx of [1, -1]) {
    const hl = new THREE.Mesh(RB(0.42, 0.14, 0.12, 2, 0.04), headMat);
    hl.position.set(sx * (W / 2 - 0.28), headY + 0.02, xf + 0.02);
    hl.rotation.y = sx * -0.25;
    body.add(hl);
    const tl = new THREE.Mesh(RB(0.34, 0.17, 0.1, 2, 0.03), tailMat);
    tl.position.set(sx * (W / 2 - 0.21), tailY, xr - 0.03);
    body.add(tl);
    const rl = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.06, 0.04), revMat);
    rl.position.set(sx * (W / 2 - 0.42), tailY - 0.02, xr - 0.008);
    body.add(rl);
    const bm = sx > 0 ? blinkL : blinkR; // +X is the vehicle's left
    const bf = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.06, 0.05), bm);
    bf.position.set(sx * (W / 2 - 0.08), headY - 0.09, xf - 0.07);
    body.add(bf);
    // Rear turn signal: an amber strip under the tail lamp (rear combination lamp), flush with
    // the lamp face so it is clearly visible from behind.
    const br = new THREE.Mesh(RB(0.32, 0.08, 0.08, 1, 0.02), bm);
    br.position.set(sx * (W / 2 - 0.21), tailY - 0.13, xr - 0.04);
    body.add(br);
    const side = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.03, 0.09), bm);
    side.position.set(sx * (W / 2 + 0.16), P.belt + 0.06, X(P.uWs) - 0.05);
    body.add(side);
  }
  // Number plates.
  const plateMat = named(new THREE.MeshStandardMaterial({ map: licensePlateTexture(s.style === 'taxi' ? 'business' : s.style === 'kei' || s.style === 'kei_truck' || s.width < 1.5 ? 'kei' : 'private'), roughness: 0.5 }), 'plate');
  const plateGeo = new THREE.PlaneGeometry(0.33, 0.165);
  const pf = new THREE.Mesh(plateGeo, plateMat);
  pf.position.set(0, P.yb + 0.24, xf + 0.065);
  body.add(pf);
  const pr = new THREE.Mesh(plateGeo, plateMat);
  pr.position.set(0, tailY - 0.12, xr - 0.04);
  pr.rotation.y = Math.PI;
  body.add(pr);

  // ── Wheels ─────────────────────────────────────────────────────────────
  const [tyre, sideG, rim, ...spokes] = wheelGeos(s.wheelRadius, low);
  const wheels: CarModel['wheels'] = [];
  const frontWheelPivots: THREE.Object3D[] = [];
  for (const front of [true, false]) {
    for (const left of [true, false]) {
      const pivot = new THREE.Group();
      pivot.position.set((left ? 1 : -1) * (s.track / 2), s.wheelRadius, front ? s.frontAxle : s.rearAxle);
      const spin = new THREE.Group();
      spin.add(new THREE.Mesh(tyre, tyreMat));
      spin.add(new THREE.Mesh(sideG, tyreMat));
      const rimMesh = new THREE.Mesh(rim, rimMat);
      spin.add(rimMesh);
      for (const sp of spokes) {
        const m = new THREE.Mesh(sp, rimMat);
        if (!left) m.scale.x = -1;
        spin.add(m);
      }
      pivot.add(spin);
      root.add(pivot);
      wheels.push({ mesh: spin, front, left });
      if (front) frontWheelPivots.push(pivot);
    }
  }

  root.traverse((o) => {
    if ((o as THREE.Mesh).isMesh && (o as THREE.Mesh).material !== glass) o.castShadow = true;
  });
  let exterior: CarModel['exterior'];
  const realId = opts.real === false || opts.mesh ? undefined : (opts.real ?? REAL_FOR_STYLE[s.style]);
  const real = realId ? realVehicle(realId, low) : undefined;
  const meshId = real || opts.mesh === false ? undefined : (opts.mesh ?? MESH_FOR_STYLE[s.style]);
  if (real) {
    const procedural = [...body.children];
    const fit = fitReal(real, s.frontAxle, s.rearAxle, { paint, glass, head: headMat, tail: tailMat }, low);
    body.add(fit.group);
    addLamps(fit.group, fit.box, fit.scale * real.radius, { blinkL, blinkR, reverse: revMat, plate: plateMat, glass }, realId === 'cx5' || realId === 'mr2');
    for (const q of fit.plates) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.33, 0.165, 0.012), plateMat);
      m.position.copy(q.at).add(new THREE.Vector3(0, 0, q.front ? 0.006 : -0.006));
      if (!q.front) m.rotation.y = Math.PI;
      fit.group.add(m);
    }
    for (const o of procedural) o.visible = false;
    // The model's own wheels replace the procedural ones, turning about their own hubs.
    wheels.forEach((w, i) => {
      const fw = fit.wheels[i];
      if (!fw) return;
      w.mesh.parent!.position.copy(fw.hub);
      for (const c of w.mesh.children) c.visible = false;
      w.mesh.add(fw.group);
    });
    exterior = { shell: fit.group, procedural, top: fit.box.max.y, halfWidth: (fit.box.max.x - fit.box.min.x) / 2 };
  } else if (meshId) {
    const procedural = [...body.children];
    const sh = buildMeshShell(meshId, s, { paint, paint2, glass, head: headMat, tail: tailMat, reverse: revMat, blinkL, blinkR, plate: plateMat });
    body.add(sh.group);
    exterior = { shell: sh.group, procedural, top: sh.top, halfWidth: sh.halfWidth };
    for (const o of procedural) o.visible = false;
  }
  return {
    exterior,
    root,
    body,
    wheels,
    frontWheelPivots,
    brakeLights: opts.lights ? tailMat : null,
    reverseLights: opts.lights ? revMat : null,
    headLights: headMat,
    blinkers: { left: blinkL, right: blinkR },
    glass,
    mirrors,
    profile: { ...P, length: L, width: W, zc },
    style: s.style,
  };
}

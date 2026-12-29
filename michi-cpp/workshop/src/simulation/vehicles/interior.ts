import * as THREE from 'three';
const tr = (en: string, _ja: string) => en;
import { buildDoorMirrorGlass, buildRearViewMirror, mirrorGlassMaterial } from './mirrors';
import type { HandTarget } from '../world/RiderRenderer';
import { COCKPIT_THEMES, cockpitMaterials, type CockpitTheme } from './cockpitThemes';
import { toCreasedNormals } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { CarModel } from './carModel';
import type { VehicleParams } from './params';

/**
 * Right-hand-drive cockpit for the participant's car: shaped dashboard,
 * live instrument cluster, steering wheel with the driver's hands (turns with
 * the steering input), centre console with gear selector and infotainment
 * screen, door trims, seats, headliner, sun visors and mirrors.
 */
export interface CockpitState {
  speedKmh: number;
  throttle: number;
  steerInput: number; // −1..1, + = left
  /** Selector / gear shown on the cluster: P R N D, or 1–6 on a manual. */
  gear: string;
  /** Engine speed from the gearbox model (rpm); falls back to a virtual automatic. */
  rpm?: number;
  handbrake: boolean;
  indicator: 'left' | 'right' | null;
  blinkOn: boolean;
  headlights: boolean;
  /** Main beam on (blue tell-tale). */
  highBeam?: boolean;
  /** Dark outside (dusk, night, heavy weather): dims the cabin fill light. */
  dark?: boolean;
  limitKmh: number | null;
  clock: string;
  navLine1: string;
  navLine2: string;
  missionLine: string;
}

/** Fine leather-like grain so large trim surfaces don't look flat. */
function grainTexture(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = '#808080';
  g.fillRect(0, 0, 256, 256);
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 9000; i++) {
    const v = Math.floor(100 + rnd() * 60);
    g.fillStyle = `rgb(${v},${v},${v})`;
    g.fillRect(rnd() * 256, rnd() * 256, 1 + rnd() * 2, 1 + rnd() * 2);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(6, 6);
  return t;
}
const GRAIN = grainTexture();
const CARPET = new THREE.MeshStandardMaterial({ color: '#1b1c1e', roughness: 1 });
const RUBBER = new THREE.MeshStandardMaterial({ color: '#0c0d0e', roughness: 0.8 });
const SILVER = new THREE.MeshStandardMaterial({ color: '#a9adb3', roughness: 0.3, metalness: 0.85 });

/** Side window glass from inside: nearly clear, slightly tinted, reflecting the sky. */
const SIDE_GLASS = new THREE.MeshPhysicalMaterial({ color: '#33473f', metalness: 0, roughness: 0.03, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 1.4, clearcoat: 1 });
/** Black ceramic (frit) band printed round the edge of the glass. */
const GLASS_BAND = new THREE.MeshBasicMaterial({ color: '#0b0c0d', transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide });

/** Wheel angle (rad) the hands follow before the rim slides through them. */
const HAND_FOLLOW = 0.5;
const RIM_R = 0.185;

/** Rounded rectangle about the origin, with its own radius at the top and at the bottom. */
function roundRect(w: number, h: number, top: number, bottom: number): THREE.Shape {
  const s = new THREE.Shape();
  const [x, y] = [w / 2, h / 2];
  s.moveTo(-x + bottom, -y);
  s.lineTo(x - bottom, -y);
  s.quadraticCurveTo(x, -y, x, -y + bottom);
  s.lineTo(x, y - top);
  s.quadraticCurveTo(x, y, x - top, y);
  s.lineTo(-x + top, y);
  s.quadraticCurveTo(-x, y, -x, y - top);
  s.lineTo(-x, -y + bottom);
  s.quadraticCurveTo(-x, -y, -x + bottom, -y);
  return s;
}

export class CarInterior {
  readonly group = new THREE.Group();
  private wheel = new THREE.Group();
  /** Where the hands hold the rim (left, right): base angles in the wheel's own frame, and the push-pull offset. */
  private grips: [number, number] = [0, 0];
  private slip = 0;
  /**
   * The left and right hand on the rim, in the car body's frame. The palm lies on the rim from the driver's
   * side, knuckles outward and the fingers closing behind it; the grip runs slightly across the rim, so that
   * the wrist stays in line with the forearm.
   */
  hands(): [HandTarget, HandTarget] {
    return this.grips.map((base) => {
      const f = base - this.slip;
      const [c, n] = [Math.cos(f), Math.sin(f)];
      const down = c < 0 ? 1 : -1; // along the rim from the thumb down to the little finger
      const q = this.wheel.quaternion;
      return {
        at: new THREE.Vector3(c * RIM_R, n * RIM_R, 0).applyQuaternion(q).add(this.wheel.position),
        axis: new THREE.Vector3(-n * down, c * down, -0.6).normalize().applyQuaternion(q),
        dir: new THREE.Vector3(c * 0.7, n * 0.7, -1).applyQuaternion(q).normalize(),
      };
    }) as [HandTarget, HandTarget];
  }
  /** Soft daylight fill inside the cabin (dimmed when the headlights are on). */
  private cabinFill: THREE.PointLight | null = null;
  private cluster: {
    canvas: HTMLCanvasElement;
    ctx: CanvasRenderingContext2D;
    tex: THREE.CanvasTexture;
  };
  private screen: {
    canvas: HTMLCanvasElement;
    ctx: CanvasRenderingContext2D;
    tex: THREE.CanvasTexture;
  };
  private lastDraw = 0;
  readonly mirrorPlanes: THREE.Mesh[] = [];
  private theme: CockpitTheme;

  constructor(p: VehicleParams, car: CarModel, mirrorTextures: { rear: THREE.Texture; side: THREE.Texture[] } | null) {
    const pr = car.profile;
    const W = pr.width;
    const L = pr.length;
    const X = (u: number) => pr.zc + u * L;
    const eye = new THREE.Vector3(-p.driverEye.right, p.cgHeight + p.driverEye.up, p.driverEye.forward);
    this.eye.copy(eye);
    const g = this.group;
    const theme = (this.theme = COCKPIT_THEMES[car.style] ?? COCKPIT_THEMES.hatch);
    // Per-class cabin materials (shadow the shared defaults inside the constructor).
    const { UPPER, SOFT, STITCH, TRIM, LEATHER, FABRIC, HEADLINER } = cockpitMaterials(theme, GRAIN);
    const belt = pr.belt;
    const wsZ = X(pr.uWs);

    // ── Dashboard: extruded side profile across the cabin ────────────────
    // Laid out relative to the driver's eye so the cluster and the top of the
    // wheel sit in view below the road, as in a real car.
    const dashRear = Math.min(eye.z + 0.62, wsZ - 0.22);
    // High seating (kei truck, minivan): keep the dash within ~0.25 m below the eye so the meters stay in view.
    const dashTop = Math.min(eye.y - 0.19, Math.max(belt + 0.14, eye.y - 0.25));
    const D = W - 0.16;
    // Everything on the dash is placed against one flat, upright face at z = dashRear (between the
    // padded lip and the trim strip), always in front of it, so nothing can sink into the dash.
    const shape = new THREE.Shape();
    shape.moveTo(wsZ - 0.02, belt + 0.01);
    shape.quadraticCurveTo(wsZ - 0.2, dashTop + 0.01, dashRear + 0.09, dashTop);
    shape.quadraticCurveTo(dashRear, dashTop - 0.002, dashRear, dashTop - 0.045);
    shape.lineTo(dashRear, dashTop - 0.172);
    shape.quadraticCurveTo(dashRear + 0.03, dashTop - 0.18, dashRear + 0.05, dashTop - 0.2);
    shape.lineTo(dashRear + 0.14, dashTop - 0.44);
    shape.lineTo(wsZ - 0.06, dashTop - 0.48);
    shape.lineTo(wsZ - 0.02, belt + 0.01);
    const dash = new THREE.ExtrudeGeometry(shape, { depth: D, bevelEnabled: false, curveSegments: 14 });
    dash.translate(0, 0, -D / 2);
    dash.rotateY(-Math.PI / 2);
    g.add(new THREE.Mesh(toCreasedNormals(dash, 0.7), UPPER));
    const put = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, parent: THREE.Object3D = g) => {
      const o = new THREE.Mesh(geo, m);
      o.position.set(x, y, z);
      parent.add(o);
      return o;
    };
    const DARK = new THREE.MeshStandardMaterial({ color: '#08090a', roughness: 0.9 });
    const GLOSS = new THREE.MeshStandardMaterial({ color: '#0a0b0c', roughness: 0.15, metalness: 0.3 });
    const BUTTON = new THREE.MeshStandardMaterial({ color: '#202225', roughness: 0.6 });
    // Trim strip with its stitched seam, softer lower dash, bulkhead below it (no bodywork in sight).
    put(new RoundedBoxGeometry(D, 0.022, 0.014, 2, 0.005), TRIM, 0, dashTop - 0.166, dashRear - 0.002);
    put(new THREE.BoxGeometry(D, 0.003, 0.003), STITCH, 0, dashTop - 0.149, dashRear - 0.001);
    put(new RoundedBoxGeometry(D, 0.2, 0.12, 3, 0.03), SOFT, 0, dashTop - 0.29, dashRear + 0.1);
    put(new THREE.BoxGeometry(D, 0.6, 0.03), UPPER, 0, dashTop - 0.66, dashRear + 0.17);
    // Black cowl under the windscreen, over the painted edge of the body.
    put(new RoundedBoxGeometry(W - 0.14, 0.16, 0.26, 2, 0.012), RUBBER, 0, belt + 0.022, wsZ - 0.03);
    // Glove box in front of the passenger: a lid with a latch.
    const px = -eye.x;
    put(new RoundedBoxGeometry(0.44, 0.15, 0.02, 2, 0.008), DARK, px, dashTop - 0.29, dashRear + 0.042);
    put(new RoundedBoxGeometry(0.432, 0.142, 0.022, 2, 0.008), SOFT, px, dashTop - 0.29, dashRear + 0.04);
    put(new RoundedBoxGeometry(0.07, 0.016, 0.01, 2, 0.004), BUTTON, px, dashTop - 0.245, dashRear + 0.027);
    // Round vents at both ends.
    for (const sx of [1, -1]) {
      const vent = new THREE.Group();
      vent.position.set(sx * (W / 2 - 0.165), dashTop - 0.1, dashRear - 0.004);
      vent.rotation.y = Math.PI;
      g.add(vent);
      put(new THREE.CircleGeometry(0.04, 28), DARK, 0, 0, 0.001, vent);
      put(new THREE.TorusGeometry(0.041, 0.006, 10, 32), SILVER, 0, 0, 0.003, vent);
      for (let i = -1; i <= 1; i++) put(new THREE.BoxGeometry(i ? 0.064 : 0.076, 0.004, 0.006), TRIM, 0, i * 0.018, 0.005, vent);
      put(new RoundedBoxGeometry(0.012, 0.014, 0.008, 1, 0.003), SILVER, 0, 0, 0.01, vent);
    }
    // Soft cabin fill light: inside the roof the sun barely reaches the dash, so without it the
    // whole cockpit renders as a flat black shape.
    const cabinFill = new THREE.PointLight('#fff4e6', 1.4, 1.8, 1.6);
    cabinFill.position.set(eye.x * 0.5, eye.y + 0.05, eye.z + 0.15);
    g.add(cabinFill);
    this.cabinFill = cabinFill;

    // ── Instrument cluster ───────────────────────────────────────────────
    const cc = document.createElement('canvas');
    cc.width = 640;
    cc.height = 240;
    const ctex = new THREE.CanvasTexture(cc);
    ctex.colorSpace = THREE.SRGBColorSpace;
    ctex.anisotropy = 4;
    this.cluster = { canvas: cc, ctx: cc.getContext('2d')!, tex: ctex };
    const meterMat = new THREE.MeshBasicMaterial({ map: ctex, toneMapped: false });
    if (theme.centerMeter) {
      // Centre meter (kei, minivan): a hooded pod on top of the dash, turned to the driver. The display is
      // the pod's own front face.
      const pod = new THREE.Group();
      pod.position.set(eye.x * 0.22, dashTop + 0.042, dashRear + 0.09);
      pod.lookAt(eye.x, dashTop + 0.12, eye.z);
      put(new RoundedBoxGeometry(0.29, 0.1, 0.1, 4, 0.022), UPPER, 0, 0, -0.05, pod);
      put(new RoundedBoxGeometry(0.27, 0.088, 0.004, 2, 0.002), GLOSS, 0, 0, 0.001, pod);
      put(new THREE.PlaneGeometry(0.224, 0.084), meterMat, 0, 0, 0.0045, pod);
      const brow = put(new RoundedBoxGeometry(0.29, 0.01, 0.045, 2, 0.004), UPPER, 0, 0.05, 0.012, pod);
      brow.rotation.x = 0.12;
      g.add(pod);
    } else {
      // Binnacle behind the wheel: a hooded frame standing out of the dash, the meters set back inside it.
      const w = 0.36;
      const h = 0.158;
      const cy = Math.min(dashTop - 0.068, eye.y - 0.27);
      const frame = roundRect(w, h, 0.05, 0.025);
      frame.holes.push(roundRect(w - 0.03, h - 0.03, 0.038, 0.014));
      const bin = new THREE.Group();
      bin.position.set(eye.x, cy, dashRear - 0.05);
      bin.rotation.y = Math.PI;
      const fg = new THREE.ExtrudeGeometry(frame, { depth: 0.12, bevelEnabled: true, bevelThickness: 0.004, bevelSize: 0.004, bevelSegments: 2, curveSegments: 10 });
      put(toCreasedNormals(fg, 0.6), UPPER, 0, 0, -0.12, bin);
      put(new THREE.PlaneGeometry(w - 0.02, h - 0.02), GLOSS, 0, 0, -0.042, bin);
      const face = put(new THREE.PlaneGeometry(0.324, 0.1215), meterMat, 0, 0, -0.036, bin);
      face.rotation.x = -0.08; // leaned back a little, towards the eyes
      g.add(bin);
    }

    // ── Steering wheel + column + hands ──────────────────────────────────
    const wheelCenter = new THREE.Vector3(eye.x, Math.max(dashTop - 0.15, eye.y - 0.37), dashRear - 0.21);
    this.wheel.position.copy(wheelCenter);
    // Face the driver, tilted (top toward the driver).
    this.wheel.lookAt(new THREE.Vector3(eye.x, eye.y + 0.1, eye.z - 0.25));
    const rim = new THREE.Mesh(new THREE.TorusGeometry(RIM_R, 0.0155, 14, 56), LEATHER);
    this.wheel.add(rim);
    const hub = new THREE.Mesh(new RoundedBoxGeometry(0.13, 0.1, 0.06, 3, 0.025), LEATHER);
    hub.position.z = 0.02;
    this.wheel.add(hub);
    const badge = new THREE.Mesh(new THREE.CircleGeometry(0.018, 16), SILVER);
    badge.position.z = 0.051;
    this.wheel.add(badge);
    for (const [ang, len] of [
      [0, 0.12],
      [Math.PI, 0.12],
      [-Math.PI / 2, 0.11],
    ] as [number, number][]) {
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(len, 0.035, 0.018), LEATHER);
      spoke.position.set(Math.cos(ang) * 0.11, Math.sin(ang) * 0.11, 0.01);
      spoke.rotation.z = ang;
      this.wheel.add(spoke);
      // Buttons on the horizontal spokes.
      if (ang !== -Math.PI / 2) {
        const btn = new THREE.Mesh(new RoundedBoxGeometry(0.034, 0.02, 0.006, 1, 0.002), BUTTON);
        btn.position.set(Math.cos(ang) * 0.09, 0.012, 0.022);
        this.wheel.add(btn);
      }
    }
    this.wheel.userData.base = this.wheel.quaternion.clone();
    g.add(this.wheel);
    const column = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.28, 12), UPPER);
    const colDir = new THREE.Vector3(0, 0, 1).applyQuaternion(this.wheel.quaternion).negate();
    column.position.copy(wheelCenter).addScaledVector(colDir, 0.15);
    column.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), colDir);
    g.add(column);
    const shroud = new THREE.Mesh(new RoundedBoxGeometry(0.1, 0.2, 0.085, 3, 0.025), UPPER);
    shroud.position.copy(wheelCenter).addScaledVector(colDir, 0.16);
    shroud.quaternion.copy(column.quaternion);
    g.add(shroud);
    // Indicator / wiper stalks.
    for (const sx of [1, -1]) {
      const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.13, 8), UPPER);
      stalk.position.copy(wheelCenter).addScaledVector(colDir, 0.07).add(new THREE.Vector3(sx * 0.08, 0, 0));
      stalk.rotation.z = Math.PI / 2;
      g.add(stalk);
    }
    // Hands at ~9:15, slightly above horizontal (see `hands()`): left hand first.
    this.grips = [Math.PI - 0.22, 0.22];

    // Inner pillar trims (fabric-wrapped A-pillars) and door window frames.
    for (const sx of [1, -1]) {
      const a = new THREE.Vector3(sx * (W / 2 - 0.12), belt + 0.02, X(pr.uWs) - 0.06);
      const b = new THREE.Vector3(sx * ((W * pr.tumble) / 2 - 0.08), pr.roof - 0.03, X(pr.uRoofF) - 0.02);
      const len = a.distanceTo(b);
      const trim = new THREE.Mesh(new RoundedBoxGeometry(0.07, len, 0.09, 2, 0.025), HEADLINER);
      trim.position.copy(a).add(b).multiplyScalar(0.5);
      trim.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
      g.add(trim);
    }

    // ── Centre console, gear selector, infotainment ──────────────────────
    // Walk-through cabins (dash shifter) only have a low tray between the seats.
    const consoleMesh = new THREE.Mesh(new RoundedBoxGeometry(0.26, theme.dashShift ? 0.1 : 0.28, 0.85, 3, 0.04), SOFT);
    consoleMesh.position.set(0, dashTop - (theme.dashShift ? 0.66 : 0.55), dashRear - 0.25);
    g.add(consoleMesh);
    const sc = document.createElement('canvas');
    sc.width = 384;
    sc.height = 224;
    const stex = new THREE.CanvasTexture(sc);
    stex.colorSpace = THREE.SRGBColorSpace;
    stex.anisotropy = 4;
    this.screen = { canvas: sc, ctx: sc.getContext('2d')!, tex: stex };
    // Centre fascia: one upright panel in front of the dash face carrying, from the top down, the navigation
    // screen (or the kei truck's radio), two vents, the hazard switch and the climate controls.
    // Its frame: +z toward the driver, z = 0 on the panel's front.
    const stack = new THREE.Group();
    stack.position.set(-Math.sign(eye.x) * Math.max(0, 0.345 - Math.abs(eye.x)), dashTop - 0.178, dashRear - 0.03);
    stack.rotation.y = Math.PI;
    g.add(stack);
    put(new RoundedBoxGeometry(0.3, 0.335, 0.16, 4, 0.018), UPPER, 0, 0, -0.08, stack);
    const screenMat = new THREE.MeshBasicMaterial({ map: stex, toneMapped: false });
    if (theme.screen) {
      put(new RoundedBoxGeometry(0.27, 0.164, 0.014, 3, 0.006), GLOSS, 0, 0.078, 0.004, stack);
      put(new THREE.PlaneGeometry(0.252, 0.147), screenMat, 0, 0.078, 0.0116, stack);
    } else {
      put(new RoundedBoxGeometry(0.22, 0.078, 0.014, 3, 0.006), GLOSS, 0, 0.1, 0.004, stack);
      put(new THREE.PlaneGeometry(0.13, 0.045), screenMat, 0, 0.102, 0.0116, stack);
      for (const kx of [-0.088, 0.088]) {
        const dial = put(new THREE.CylinderGeometry(0.014, 0.015, 0.016, 20), SILVER, kx, 0.1, 0.018, stack);
        dial.rotation.x = Math.PI / 2;
      }
    }
    const vy = theme.screen ? -0.032 : 0.032;
    for (const vx of [-0.069, 0.069]) {
      put(new RoundedBoxGeometry(0.126, 0.04, 0.01, 2, 0.004), SILVER, vx, vy, 0.001, stack);
      put(new RoundedBoxGeometry(0.118, 0.032, 0.01, 2, 0.003), DARK, vx, vy, 0.0025, stack);
      for (let i = -1; i <= 1; i++) put(new THREE.BoxGeometry(0.114, 0.0025, 0.006), TRIM, vx, vy + i * 0.009, 0.007, stack);
    }
    // Hazard switch between two plain buttons.
    for (const bx of [-0.05, 0, 0.05]) put(new RoundedBoxGeometry(0.036, 0.018, 0.01, 2, 0.003), BUTTON, bx, -0.068, 0.002, stack);
    const tri = put(new THREE.CircleGeometry(0.007, 3), new THREE.MeshBasicMaterial({ color: '#e0322c' }), 0, -0.069, 0.0078, stack);
    tri.rotation.z = Math.PI / 2;
    // Climate: a panel with three dials and two small lamps.
    put(new RoundedBoxGeometry(0.27, 0.062, 0.012, 3, 0.006), TRIM, 0, -0.118, 0.002, stack);
    for (const kx of [-0.09, 0, 0.09]) {
      const dial = put(new THREE.CylinderGeometry(0.02, 0.022, 0.02, 28), SILVER, kx, -0.118, 0.017, stack);
      dial.rotation.x = Math.PI / 2;
      put(new THREE.CircleGeometry(0.0165, 24), BUTTON, kx, -0.118, 0.0272, stack);
      put(new THREE.PlaneGeometry(0.0022, 0.011), new THREE.MeshBasicMaterial({ color: '#dfe6ea' }), kx, -0.111, 0.0275, stack);
    }
    for (const [lx, lc] of [[-0.045, '#3fb6ff'], [0.045, '#ffb347']] as const) put(new THREE.PlaneGeometry(0.01, 0.003), new THREE.MeshBasicMaterial({ color: lc }), lx, -0.104, 0.0085, stack);
    const lever = new THREE.Group();
    if (theme.dashShift) lever.position.set(eye.x * 0.4, dashTop - 0.24, dashRear - 0.04);
    else lever.position.set(0, dashTop - 0.41, dashRear - 0.3);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.012, 0.12, 8), SILVER);
    shaft.position.y = 0.06;
    lever.add(shaft);
    const knob = new THREE.Mesh(new THREE.SphereGeometry(0.03, 12, 10), LEATHER);
    knob.position.y = 0.13;
    knob.scale.set(1, 1.3, 1);
    lever.add(knob);
    lever.rotation.x = theme.dashShift ? -1.0 : -0.2;
    g.add(lever);
    for (const dz of [-0.35, -0.45]) {
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.01, 16), UPPER);
      cup.position.set(0.05, dashTop - 0.405, dashRear + dz);
      g.add(cup);
    }

    // ── Door trims, seats, floor, headliner, visors ──────────────────────
    const cabinLen = (pr.uWs - pr.uRearBase) * L;
    const cabinMid = (X(pr.uWs) + X(pr.uRearBase)) / 2;
    // Side windows framed as in a real car. On tall cabins (minivan, kei, kei van) the body's belt line
    // sits ~0.5 m under the eye, so a glance sideways showed neither the door below nor the roof
    // above — only the street, as if there were no window. Real doors put the sill ~0.3–0.36 m under
    // the eye and the window top ~0.25–0.3 m above it, whatever the car's height.
    const sillY = Math.max(belt + 0.035, eye.y - 0.36);
    const railY = Math.min(pr.roof - 0.06, eye.y + 0.28);
    const sideLen = cabinLen * 0.75;
    const sideZ = cabinMid + 0.1;
    const innerX = W / 2 - 0.1;
    const roofX = (W * pr.tumble) / 2 - 0.08;
    // Side of the cabin at height y (the glasshouse leans in toward the roof).
    const sideX = (y: number) => THREE.MathUtils.lerp(innerX, roofX, THREE.MathUtils.clamp((y - belt) / (pr.roof - belt), 0, 1));
    const bU = (pr.uWs + pr.uRoofR) / 2 - 0.02; // B pillar (as the body)
    // The sloping front edge of the door window, along the A pillar; the roof rail ends there.
    const zA = (y: number) => THREE.MathUtils.lerp(X(pr.uWs) - 0.08, X(pr.uRoofF) - 0.02, THREE.MathUtils.clamp((y - belt) / (pr.roof - belt), 0, 1));
    const railBack = sideZ - sideLen / 2;
    const railLen = zA(railY) - railBack;
    const railZ = railBack + railLen / 2;
    for (const sx of [1, -1]) {
      const doorTop = sillY;
      const doorH = doorTop - (belt - 0.39);
      const door = new THREE.Mesh(new THREE.BoxGeometry(0.06, doorH, sideLen), SOFT);
      door.position.set(sx * innerX, doorTop - doorH / 2, sideZ);
      g.add(door);
      const arm = new THREE.Mesh(new RoundedBoxGeometry(0.09, 0.05, 0.4, 2, 0.02), FABRIC);
      arm.position.set(sx * (W / 2 - 0.16), Math.min(belt - 0.12, eye.y - 0.5), eye.z + 0.05);
      g.add(arm);
      // Window sill: a rounded cap along the top of the door.
      const cap = new THREE.Mesh(new RoundedBoxGeometry(0.09, 0.03, sideLen, 2, 0.012), TRIM);
      cap.position.set(sx * (innerX - 0.005), doorTop + 0.005, sideZ);
      g.add(cap);
      // Roof rail over the window and the headliner panel that rises from it to the roof.
      const rx = sideX(railY);
      const rail = new THREE.Mesh(new RoundedBoxGeometry(0.07, 0.035, railLen, 2, 0.014), HEADLINER);
      rail.position.set(sx * rx, railY + 0.0175, railZ);
      g.add(rail);
      if (pr.roof - 0.04 - railY > 0.03) {
        const a = new THREE.Vector3(sx * rx, railY + 0.03, 0);
        const b = new THREE.Vector3(sx * (roofX - 0.04), pr.roof - 0.04, 0);
        const len = a.distanceTo(b);
        const header = new THREE.Mesh(new THREE.BoxGeometry(0.02, len, railLen), HEADLINER);
        header.position.set((a.x + b.x) / 2, (a.y + b.y) / 2, railZ);
        header.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
        g.add(header);
      }
      // Side glass seen from inside: faint tint, sky reflections and a dark ceramic band along the top
      // and the pillars, so the window reads as glass (the body glass is almost clear from inside).
      const zB = X(bU);
      const panes: [number, number, number, number][] = [
        // front door window: B pillar → A pillar (its front edge follows the sloping A pillar)
        [zB + 0.04, zA(doorTop), zA(railY), zB + 0.04],
        // rear door window
        [Math.max(X(pr.uRoofR) + 0.05, X(pr.uRearBase) + 0.25), zB - 0.04, zB - 0.04, Math.max(X(pr.uRoofR) + 0.05, X(pr.uRearBase) + 0.25)],
      ];
      for (const [z0, z1, z2, z3] of panes) {
        if (z1 - z0 < 0.1) continue;
        const sh = new THREE.Shape();
        sh.moveTo(z0, doorTop);
        sh.lineTo(z1, doorTop);
        sh.lineTo(z2, railY);
        sh.lineTo(z3, railY);
        sh.lineTo(z0, doorTop);
        const geo = new THREE.ShapeGeometry(sh);
        geo.rotateY(-Math.PI / 2); // shape x → car z
        const pane = new THREE.Mesh(geo, SIDE_GLASS);
        pane.position.x = sx * (sideX((doorTop + railY) / 2) + 0.012);
        pane.renderOrder = 3;
        g.add(pane);
        // Ceramic band along the top edge.
        const band = new THREE.Shape();
        band.moveTo(z3, railY - 0.035);
        band.lineTo(z2 - (z2 - z1) * (0.035 / (railY - doorTop)), railY - 0.035);
        band.lineTo(z2, railY);
        band.lineTo(z3, railY);
        band.lineTo(z3, railY - 0.035);
        const bg = new THREE.ShapeGeometry(band);
        bg.rotateY(-Math.PI / 2);
        const bandMesh = new THREE.Mesh(bg, GLASS_BAND);
        bandMesh.position.x = sx * (sideX(railY) + 0.006);
        bandMesh.renderOrder = 4;
        g.add(bandMesh);
      }
      // B pillar trim between the front and rear windows.
      const bar = (y0: number, z0: number, y1: number, z1: number, w: number, t: number, m: THREE.Material, inset: number) => {
        const p0 = new THREE.Vector3(sx * (sideX(y0) - inset), y0, z0);
        const p1 = new THREE.Vector3(sx * (sideX(y1) - inset), y1, z1);
        const o = new THREE.Mesh(new RoundedBoxGeometry(t, p0.distanceTo(p1), w, 2, Math.min(t, w) * 0.4), m);
        o.position.copy(p0).add(p1).multiplyScalar(0.5);
        o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), p1.sub(p0).normalize());
        g.add(o);
      };
      bar(belt - 0.07, X(bU), railY + 0.02, X(bU), 0.15, 0.08, HEADLINER, 0.016);
      // The door's window frame: rubber channels the glass runs in, along the A pillar, the B pillar and the sill.
      bar(doorTop, zA(doorTop) - 0.005, railY, zA(railY) - 0.005, 0.022, 0.03, RUBBER, -0.004);
      bar(doorTop, zB + 0.082, railY, zB + 0.082, 0.018, 0.03, RUBBER, -0.004);
      const lip = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.014, zA(doorTop) - zB - 0.05), RUBBER);
      lip.position.set(sx * (sideX(doorTop) + 0.006), doorTop + 0.024, (zA(doorTop) + zB + 0.05) / 2);
      g.add(lip);
      // On the door: pull handle, window switches, speaker.
      const dx = innerX - 0.034;
      const pull = new THREE.Mesh(new RoundedBoxGeometry(0.012, 0.022, 0.1, 2, 0.005), SILVER);
      pull.position.set(sx * dx, doorTop - 0.09, eye.z + 0.36);
      g.add(pull);
      const sw = new THREE.Mesh(new RoundedBoxGeometry(0.05, 0.012, 0.12, 2, 0.005), RUBBER);
      sw.position.set(sx * (W / 2 - 0.16), Math.min(belt - 0.12, eye.y - 0.5) + 0.028, eye.z + 0.2);
      g.add(sw);
      const speaker = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.08, 0.01, 28), RUBBER);
      speaker.rotation.z = Math.PI / 2;
      speaker.position.set(sx * dx, belt - 0.28, eye.z + 0.42);
      g.add(speaker);
      // Seats.
      const seatX = sx < 0 ? eye.x : -eye.x;
      const cushion = new THREE.Mesh(new RoundedBoxGeometry(0.5, 0.12, 0.5, 3, 0.05), FABRIC);
      cushion.position.set(seatX, eye.y - 0.72, eye.z + 0.05);
      g.add(cushion);
      const back = new THREE.Mesh(new RoundedBoxGeometry(0.5, 0.62, 0.12, 3, 0.05), FABRIC);
      back.position.set(seatX, eye.y - 0.32, eye.z - 0.27);
      back.rotation.x = -0.18;
      g.add(back);
      const rest = new THREE.Mesh(new RoundedBoxGeometry(0.26, 0.18, 0.1, 3, 0.04), FABRIC);
      rest.position.set(seatX, eye.y + 0.08, eye.z - 0.36);
      g.add(rest);
      // Sun visor.
      const visor = new THREE.Mesh(new RoundedBoxGeometry(0.34, 0.16, 0.025, 2, 0.01), HEADLINER);
      visor.position.set(sx * 0.33, pr.roof - 0.078, X(pr.uRoofF) - 0.12);
      visor.rotation.x = Math.PI / 2 - 0.12;
      g.add(visor);
    }
    const floor = new THREE.Mesh(new THREE.BoxGeometry(W - 0.12, 0.03, cabinLen), CARPET);
    const floorY = pr.yb + 0.3; // just above the floor of the body's open tub (whose paint would show)
    floor.position.set(0, floorY, cabinMid);
    g.add(floor);
    this.feet = [new THREE.Vector3(eye.x + 0.13, floorY + 0.03, dashRear - 0.02), new THREE.Vector3(eye.x - 0.06, floorY + 0.06, dashRear + 0.02)];
    const pedal = (x: number, w: number) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.1, 0.02), TRIM);
      m.position.set(x, floorY + 0.12, dashRear + 0.1);
      m.rotation.x = -0.6;
      g.add(m);
    };
    pedal(eye.x + 0.08, 0.08); // brake
    pedal(eye.x - 0.06, 0.05); // accelerator
    const headliner = new THREE.Mesh(new THREE.PlaneGeometry(W * pr.tumble, (pr.uRoofF - pr.uRoofR) * L + 0.1), HEADLINER);
    headliner.rotation.x = Math.PI / 2;
    headliner.position.set(0, pr.roof - 0.057, X((pr.uRoofF + pr.uRoofR) / 2));
    g.add(headliner);

    // ── Mirrors (rear view on a windscreen stem + door mirror glass) ─────
    // Hung from the windscreen a little below the roof line, ~0.65 m ahead of the driver's eye.
    // A real mirror sits ~0.6–0.7 m ahead of the eye and only a little above it, so it never fills the
    // top of the view. Its mount is found on the windscreen line (roof front → base) at the chosen
    // height: in low, raked cabins that is lower and further forward than the roof joint.
    const glassAt = (y: number) => {
      const t = Math.min(1, Math.max(0, (pr.roof - y) / (pr.roof - pr.belt)));
      return X(pr.uRoofF) + t * (X(pr.uWs) - X(pr.uRoofF));
    };
    const yW = pr.roof + 0.16 * (pr.belt - pr.roof);
    let rvY = Math.min(yW - 0.1, eye.y + 0.1);
    // Low roofs (sports cars, raised seats): drop it down the glass until it is ~0.55 m ahead.
    while (glassAt(rvY + 0.085) - 0.07 - eye.z < 0.55 && rvY > eye.y + 0.05) rvY -= 0.02;
    const mountY = rvY + 0.085;
    // Seen from the driver it should sit ~25–30° to the side (it looked 40°+ in short cabins): hang it
    // as far forward as the glass allows and a little toward the driver of the centre line.
    const rvFwd = glassAt(mountY) - 0.05;
    const rvSide = Math.max(0, Math.abs(eye.x) - Math.tan(0.5) * (rvFwd - eye.z));
    const rvPos = new THREE.Vector3(Math.sign(eye.x) * Math.min(0.12, rvSide), rvY, rvFwd);
    const rvDist = rvPos.distanceTo(eye);
    const rvScale = Math.min(0.88, Math.max(0.5, rvDist / 0.92));
    const rvm = buildRearViewMirror(rvPos, eye, mirrorGlassMaterial(mirrorTextures?.rear), mountY, UPPER, rvScale);
    g.add(rvm.group);
    this.mirrorPlanes.push(rvm.glass);
    car.mirrors.forEach((m, i) => {
      const glass = buildDoorMirrorGlass(m, mirrorGlassMaterial(mirrorTextures?.side[i]));
      g.add(glass);
      this.mirrorPlanes.push(glass);
    });

    // Keep the cockpit readable: no roof/pillar shadows inside, and a soft cabin fill light.
    g.traverse((o) => {
      const mesh = o as THREE.Mesh;
      if (mesh.isMesh) {
        mesh.receiveShadow = false;
        mesh.castShadow = false;
      }
    });
    const fill = new THREE.PointLight('#fff4e6', 0.6, 1.6, 1.5);
    fill.position.set(eye.x * 0.5, eye.y + 0.05, eye.z + 0.25);
    g.add(fill);
  }

  readonly eye = new THREE.Vector3();
  /** Where the driver's feet rest (left, right): beside the pedals. */
  feet: [THREE.Vector3, THREE.Vector3];

  /** Update moving parts every frame; redraw screens at ~12 Hz. */
  update(state: CockpitState, now: number, navMap?: (g: CanvasRenderingContext2D, w: number, h: number) => void): void {
    // Steering wheel follows the driver's input (~90° each way at full keyboard input). The wheel's
    // local +z faces the driver, so a positive angle turns it anticlockwise as the driver sees it:
    // steering left (+) turns the rim — and the hands on it — to the left.
    const q = (this.wheel.userData.base as THREE.Quaternion).clone();
    q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), state.steerInput * 1.55));
    this.wheel.quaternion.copy(q);
    if (this.cabinFill) this.cabinFill.intensity = (state.dark ?? state.headlights) ? 0.25 : 1.4;
    // Push-pull steering (as taught at Japanese driving schools): the hands turn with the rim up to
    // ~35°, then the rim slides through them, so the forearms never swing across the windscreen.
    const angle = state.steerInput * 1.55;
    const excess = angle - Math.max(-HAND_FOLLOW, Math.min(HAND_FOLLOW, angle));
    this.slip = excess;
    this.wheel.updateMatrixWorld(true);

    if (now - this.lastDraw < 80) return;
    this.lastDraw = now;
    this.drawCluster(state);
    this.drawScreen(state, navMap);
  }

  private drawCluster(s: CockpitState): void {
    const { ctx: g, canvas, tex } = this.cluster;
    const W = canvas.width;
    const H = canvas.height;
    const style = this.theme.cluster;
    const accent = this.theme.accent;
    g.fillStyle = style === 'basic' ? '#0b0c0d' : '#05070a';
    g.fillRect(0, 0, W, H);
    const dial = (cx: number, cy: number, r: number, value: number, max: number, majors: number, label: string, opts: { red?: number; div?: number; face?: string } = {}) => {
      const a0 = Math.PI * 0.75;
      const a1 = Math.PI * 2.25;
      if (opts.face) {
        g.fillStyle = opts.face;
        g.beginPath();
        g.arc(cx, cy, r + 6, 0, Math.PI * 2);
        g.fill();
      }
      g.lineWidth = 4;
      g.strokeStyle = '#2a3440';
      g.beginPath();
      g.arc(cx, cy, r, a0, a1);
      g.stroke();
      if (opts.red !== undefined) {
        g.strokeStyle = '#d02a1e';
        g.lineWidth = 6;
        g.beginPath();
        g.arc(cx, cy, r - 2, a0 + (a1 - a0) * (opts.red / max), a1);
        g.stroke();
      }
      g.fillStyle = '#e6eefb';
      g.font = `bold ${Math.round(r * 0.17)}px system-ui`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      for (let i = 0; i <= majors; i++) {
        const a = a0 + ((a1 - a0) * i) / majors;
        g.strokeStyle = '#e6eefb';
        g.lineWidth = 3;
        g.beginPath();
        g.moveTo(cx + Math.cos(a) * (r - 4), cy + Math.sin(a) * (r - 4));
        g.lineTo(cx + Math.cos(a) * (r - 16), cy + Math.sin(a) * (r - 16));
        g.stroke();
        g.fillText(String(Math.round((max * i) / majors / (opts.div ?? 1))), cx + Math.cos(a) * (r - 32), cy + Math.sin(a) * (r - 32));
      }
      const a = a0 + (a1 - a0) * Math.min(value / max, 1.02);
      g.strokeStyle = accent;
      g.lineWidth = 5;
      g.beginPath();
      g.moveTo(cx, cy);
      g.lineTo(cx + Math.cos(a) * (r - 10), cy + Math.sin(a) * (r - 10));
      g.stroke();
      g.fillStyle = '#202830';
      g.beginPath();
      g.arc(cx, cy, 12, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = '#8aa0b8';
      g.font = '13px system-ui';
      g.fillText(label, cx, cy + r * 0.62);
    };
    const text = (t: string, x: number, y: number, font: string, color: string) => {
      g.font = font;
      g.fillStyle = color;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(t, x, y);
    };
    const limitSign = (x: number, y: number, r = 22) => {
      if (s.limitKmh === null) return;
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fillStyle = '#fff';
      g.fill();
      g.lineWidth = r * 0.23;
      g.strokeStyle = '#d0201e';
      g.stroke();
      text(String(s.limitKmh), x, y + 1, `bold ${Math.round(r * 0.82)}px system-ui`, '#1d3f95');
    };
    const gearColour = s.gear === 'R' ? '#ffb300' : s.gear === 'N' || s.gear === 'P' ? '#ffffff' : '#7cf29a';
    const rpm = s.rpm ?? virtualRpm(s.speedKmh, s.throttle);

    if (style === 'twin') {
      // Tachometer left, speedometer right (km/h), digital centre.
      dial(120, 125, 100, rpm, 8000, 8, '×1000 r/min', { red: 6500, div: 1000 });
      dial(W - 120, 125, 100, s.speedKmh, 180, 9, 'km/h');
      text(String(Math.round(s.speedKmh)), W / 2, 118, 'bold 54px system-ui', '#ffffff');
      text('km/h', W / 2, 152, '14px system-ui', '#8aa0b8');
      text(s.gear, W / 2 - 30, 196, 'bold 32px system-ui', gearColour);
      limitSign(W / 2 + 30, 196, 19);
    } else if (style === 'sport') {
      // Big central tachometer with digital speed inside, like a sports coupé.
      dial(W / 2, 128, 108, rpm, 9000, 9, '×1000 r/min', { red: 7000, div: 1000, face: '#0d0f12' });
      text(String(Math.round(s.speedKmh)), W / 2, 150, 'bold 40px system-ui', '#ffffff');
      text('km/h', W / 2, 180, '13px system-ui', '#8aa0b8');
      text(s.gear, W / 2 - 200, 125, 'bold 56px system-ui', gearColour);
      text('GEAR', W / 2 - 200, 170, '12px system-ui', '#8aa0b8');
      limitSign(W / 2 + 200, 125, 30);
      // Shift light bar.
      for (let i = 0; i < 10; i++) {
        const on = rpm > 4000 + i * 350;
        g.fillStyle = on ? (i < 6 ? '#2ee06d' : i < 8 ? '#ffb300' : '#ff3b2f') : '#1a1d22';
        g.fillRect(W / 2 - 150 + i * 31, 6, 24, 8);
      }
    } else if (style === 'center' || style === 'digital') {
      // Digital meter: large speed, tach bar graph, gear, eco lamp, limit.
      const segs = 24;
      for (let i = 0; i < segs; i++) {
        const on = rpm / 7000 > i / segs;
        g.fillStyle = on ? (i > 19 ? '#ff3b2f' : accent) : '#16202a';
        g.fillRect(70 + i * 21, 52 + (segs - i) * 0.6, 16, 14 + i * 0.5);
      }
      text(String(Math.round(s.speedKmh)), W / 2 - 30, 148, 'bold 78px system-ui', '#ffffff');
      text('km/h', W / 2 + 60, 168, '16px system-ui', '#8aa0b8');
      g.fillStyle = '#16202a';
      g.fillRect(W - 170, 110, 70, 70);
      text(s.gear, W - 135, 146, 'bold 44px system-ui', gearColour);
      if (s.throttle < 0.35 && s.speedKmh > 3) text('ECO', 110, 150, 'bold 22px system-ui', '#2ee06d');
      limitSign(110, 200, 20);
      // Fuel bar.
      g.fillStyle = '#16202a';
      g.fillRect(W - 230, 205, 160, 10);
      g.fillStyle = accent;
      g.fillRect(W - 230, 205, 112, 10);
      text('E          F', W - 150, 228, '11px system-ui', '#8aa0b8');
    } else {
      // Basic: one large speedometer (kei truck / taxi) and small lamps.
      dial(W / 2, 128, 106, s.speedKmh, 140, 7, '', { face: '#111214' });
      text(String(Math.round(s.speedKmh)), W / 2, 182, 'bold 34px system-ui', '#ffffff');
      text('km/h', W / 2, 208, '13px system-ui', '#8aa0b8');
      text(s.gear, W / 2 + 190, 120, 'bold 40px system-ui', gearColour);
      limitSign(W / 2 - 190, 120, 26);
      g.fillStyle = '#16202a';
      g.fillRect(W / 2 + 160, 170, 80, 8);
      g.fillStyle = '#e6eefb';
      g.fillRect(W / 2 + 160, 170, 50, 8);
      text('FUEL', W / 2 + 200, 192, '11px system-ui', '#8aa0b8');
    }

    const arrow = (x: number, dir: 1 | -1, on: boolean) => {
      g.fillStyle = on ? '#2ee06d' : '#16301f';
      g.beginPath();
      g.moveTo(x + dir * 18, 26);
      g.lineTo(x, 12);
      g.lineTo(x, 40);
      g.closePath();
      g.fill();
      g.fillRect(dir > 0 ? x - 14 : x, 21, 14, 10);
    };
    const ay = style === 'sport' ? 70 : 0;
    g.save();
    g.translate(0, ay);
    arrow(W / 2 - (style === 'sport' ? 200 : 70), -1, s.indicator === 'left' && s.blinkOn);
    arrow(W / 2 + (style === 'sport' ? 200 : 70), 1, s.indicator === 'right' && s.blinkOn);
    g.restore();
    if (s.headlights) text('◐ ≡', W / 2 - 120, 30, 'bold 16px system-ui', s.highBeam ? '#3aa0ff' : '#3ddc84');
    if (s.handbrake) text('(P)', W / 2 + 120, 30, 'bold 18px system-ui', '#ff3b30');
    tex.needsUpdate = true;
  }

  private drawScreen(s: CockpitState, navMap?: (g: CanvasRenderingContext2D, w: number, h: number) => void): void {
    const { ctx: g, canvas, tex } = this.screen;
    const W = canvas.width;
    const H = canvas.height;
    if (!this.theme.screen) {
      // Segment-style radio display.
      g.fillStyle = '#0b1a10';
      g.fillRect(0, 0, W, H);
      g.fillStyle = '#7dff9a';
      g.font = 'bold 120px monospace';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText('RADIO', W / 2, H / 2, W - 20);
      tex.needsUpdate = true;
      return;
    }
    // Car navigation: the live map, the next instruction on a banner over it, a line of status below.
    g.textAlign = 'left';
    g.textBaseline = 'alphabetic';
    g.fillStyle = '#2f3a2f';
    g.fillRect(0, 0, W, H);
    navMap?.(g, W, H);
    g.fillStyle = 'rgba(8,24,52,0.9)';
    g.fillRect(0, 0, W, s.navLine1 ? 62 : 34);
    if (s.navLine1) {
      g.font = 'bold 27px system-ui';
      g.fillStyle = '#ffffff';
      g.fillText(s.navLine1, 14, 30, W - 28);
      g.font = '19px system-ui';
      g.fillStyle = '#b9d3f5';
      g.fillText(s.navLine2, 14, 54, W - 28);
    } else {
      g.font = '19px system-ui';
      g.fillStyle = '#dbe8fa';
      g.fillText(tr('Free drive', '自由走行'), 14, 24, W - 28);
    }
    if (s.missionLine) {
      g.fillStyle = 'rgba(8,24,52,0.85)';
      g.fillRect(0, H - 32, W, 32);
      g.fillStyle = '#ffd166';
      g.font = 'bold 19px system-ui';
      g.fillText(s.missionLine, 14, H - 10, W - 28);
    }
    tex.needsUpdate = true;
  }
}

/** Display-only tachometer reading from a simple virtual 6-speed automatic. */
export function virtualRpm(speedKmh: number, throttle: number): number {
  const kmhPer1000 = [7, 12, 18, 25, 32, 39];
  const upshift = 2200 + throttle * 2800;
  let gear = 0;
  while (gear < kmhPer1000.length - 1 && (speedKmh / kmhPer1000[gear]) * 1000 > upshift) gear++;
  return Math.max(750 + throttle * 600, (speedKmh / kmhPer1000[gear]) * 1000);
}

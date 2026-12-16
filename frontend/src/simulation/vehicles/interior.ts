import * as THREE from 'three';
import { Arm, fabricWeave, solveElbow } from './arm';
import { tr } from '../../i18n';
import { buildDoorMirrorGlass, buildRearViewMirror, mirrorGlassMaterial } from './mirrors';
import { buildGripHand, CUFF_MAT, SKIN_MAT } from './driverHands';
import { COCKPIT_THEMES, cockpitMaterials, type CockpitTheme } from './cockpitThemes';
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
const SILVER = new THREE.MeshStandardMaterial({ color: '#a9adb3', roughness: 0.3, metalness: 0.85 });
const SKIN = new THREE.MeshStandardMaterial({ color: '#d9ad8a', roughness: 0.6 });
// Jacket sleeve (navy wool) over a white shirt: the shirt cuff shows at the wrist, as on a real driver.
const SLEEVE = new THREE.MeshStandardMaterial({ color: '#2c3646', roughness: 0.92, bumpMap: fabricWeave(), bumpScale: 0.6 });

/** Side window glass from inside: nearly clear, slightly tinted, reflecting the sky. */
const SIDE_GLASS = new THREE.MeshPhysicalMaterial({ color: '#2e4650', metalness: 0, roughness: 0.04, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide, envMapIntensity: 1.4, clearcoat: 1 });
/** Black ceramic (frit) band printed round the edge of the glass. */
const GLASS_BAND = new THREE.MeshBasicMaterial({ color: '#0b0c0d', transparent: true, opacity: 0.85, depthWrite: false, side: THREE.DoubleSide });

/** Wheel angle (rad) the hands follow before the rim slides through them. */
const HAND_FOLLOW = 0.5;

export class CarInterior {
  readonly group = new THREE.Group();
  private wheel = new THREE.Group();
  private hands: THREE.Object3D[] = [];
  private arms: Arm[] = [];
  private shoulders: THREE.Vector3[] = [];
  private poles: THREE.Vector3[] = [];
  private elbowTmp = new THREE.Vector3();
  /** Per-hand holders inside the wheel frame (base angle in userData.base). */
  private holders: THREE.Group[] = [];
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
  private tmpA = new THREE.Vector3();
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
    const shape = new THREE.Shape();
    shape.moveTo(wsZ - 0.02, belt + 0.01);
    shape.quadraticCurveTo(wsZ - 0.2, dashTop + 0.02, dashRear + 0.1, dashTop);
    shape.quadraticCurveTo(dashRear - 0.01, dashTop - 0.01, dashRear, dashTop - 0.12);
    shape.lineTo(dashRear + 0.1, dashTop - 0.42);
    shape.lineTo(wsZ - 0.1, dashTop - 0.48);
    shape.lineTo(wsZ - 0.02, belt + 0.01);
    const dash = new THREE.ExtrudeGeometry(shape, { depth: W - 0.16, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 2, curveSegments: 10 });
    dash.translate(0, 0, -(W - 0.16) / 2);
    dash.rotateY(-Math.PI / 2);
    const dashMesh = new THREE.Mesh(dash, UPPER);
    g.add(dashMesh);
    // Defroster strip / upper pad.
    // Kept on top of the dash, between its rear edge and the windscreen, so on an upright-screen cab
    // (kei truck) it never pokes out of the dash face in front of the radio.
    const padRear = dashRear + 0.04;
    const padFront = Math.max(padRear + 0.06, wsZ - 0.06);
    const pad = new THREE.Mesh(new THREE.BoxGeometry(W - 0.2, 0.012, padFront - padRear), UPPER);
    pad.position.set(0, Math.max((belt + dashTop) / 2 + 0.03, dashTop + 0.004), (padRear + padFront) / 2);
    g.add(pad);
    // Stitched seam along the dash top edge.
    const seam = new THREE.Mesh(new THREE.BoxGeometry(W - 0.24, 0.004, 0.004), STITCH);
    seam.position.set(0, dashTop - 0.012, dashRear + 0.06);
    g.add(seam);
    // Lower dash in the lighter two-tone colour.
    const lowerDash = new THREE.Mesh(new RoundedBoxGeometry(W - 0.2, 0.22, 0.2, 3, 0.04), SOFT);
    lowerDash.position.set(0, dashTop - 0.3, dashRear + 0.12);
    g.add(lowerDash);
    // Trim strip across the dash.
    const strip = new THREE.Mesh(new THREE.BoxGeometry(W - 0.22, 0.025, 0.01), TRIM);
    strip.position.set(0, dashTop - 0.2, dashRear + 0.02);
    g.add(strip);
    // Air vents: round ones with a bright ring at both ends of the dash, framed slatted ones in the centre.
    const VENT_HOLE = new THREE.MeshStandardMaterial({ color: '#08090a', roughness: 0.9 });
    for (const sx of [1, -1]) {
      const x = sx * (W / 2 - 0.2);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.008, 8, 28), SILVER);
      ring.position.set(x, dashTop - 0.085, dashRear - 0.004);
      g.add(ring);
      const hole = new THREE.Mesh(new THREE.CircleGeometry(0.044, 24), VENT_HOLE);
      hole.position.set(x, dashTop - 0.085, dashRear - 0.002);
      hole.rotation.y = Math.PI;
      g.add(hole);
      for (let i = -1; i <= 1; i++) {
        const vane = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.006, 0.012), TRIM);
        vane.position.set(x, dashTop - 0.085 + i * 0.022, dashRear - 0.008);
        g.add(vane);
      }
      const knob = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.012, 0.012), SILVER);
      knob.position.set(x, dashTop - 0.085, dashRear - 0.016);
      g.add(knob);
    }
    // Centre vents either side of the navigation screen (not behind it, where they poked through the glass).
    const ventX = (theme.screen ? 0.135 : 0.105) + 0.085;
    for (const x of [-ventX, ventX]) {
      const frame = new THREE.Mesh(new RoundedBoxGeometry(0.15, 0.06, 0.02, 2, 0.008), SILVER);
      frame.position.set(x, dashTop - 0.075, dashRear + 0.004);
      g.add(frame);
      const hole = new THREE.Mesh(new THREE.BoxGeometry(0.135, 0.047, 0.004), VENT_HOLE);
      hole.position.set(x, dashTop - 0.075, dashRear - 0.007);
      g.add(hole);
      for (let i = 0; i < 4; i++) {
        const slat = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.004, 0.012), TRIM);
        slat.position.set(x, dashTop - 0.093 + i * 0.012, dashRear - 0.012);
        g.add(slat);
      }
    }
    // Soft cabin fill light: inside the roof the sun barely reaches the dash, so without it the
    // whole cockpit renders as a flat black shape.
    const cabinFill = new THREE.PointLight('#fff4e6', 1.4, 1.8, 1.6);
    cabinFill.position.set(eye.x * 0.5, eye.y + 0.05, eye.z + 0.15);
    g.add(cabinFill);
    this.cabinFill = cabinFill;

    // ── Instrument cluster with binnacle hood ────────────────────────────
    const cc = document.createElement('canvas');
    cc.width = 640;
    cc.height = 240;
    const ctex = new THREE.CanvasTexture(cc);
    ctex.colorSpace = THREE.SRGBColorSpace;
    this.cluster = { canvas: cc, ctx: cc.getContext('2d')!, tex: ctex };
    // Centre meter (kei / minivan): a wide display on top of the dash, angled to the driver.
    const clusterPos = theme.centerMeter
      ? new THREE.Vector3(eye.x * 0.12, dashTop + 0.055, dashRear + 0.15)
      : new THREE.Vector3(eye.x, Math.min(dashTop - 0.075, eye.y - 0.27), dashRear - 0.05);
    const face = new THREE.Mesh(
      new THREE.PlaneGeometry(theme.centerMeter ? 0.3 : 0.34, theme.centerMeter ? 0.1 : 0.128),
      new THREE.MeshBasicMaterial({ map: ctex, toneMapped: false }),
    );
    face.position.copy(clusterPos);
    face.lookAt(eye);
    face.renderOrder = 2;
    g.add(face);
    // Binnacle hood: a curved shell over the meters (shades them, as in a real car).
    const hoodW = theme.centerMeter ? 0.33 : 0.37;
    const hoodR = theme.centerMeter ? 0.07 : 0.095;
    const hood = new THREE.Mesh(new THREE.CylinderGeometry(hoodR, hoodR, hoodW, 24, 1, true, -Math.PI / 2, Math.PI), UPPER);
    hood.material = (UPPER as THREE.MeshStandardMaterial).clone();
    (hood.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
    hood.rotation.z = Math.PI / 2;
    hood.scale.set(1, 1, 0.55);
    hood.position.set(clusterPos.x, clusterPos.y + 0.005, clusterPos.z + 0.07);
    g.add(hood);
    if (theme.centerMeter) {
      // Meter pod body on the dash top, and a plain panel behind the wheel.
      const pod = new THREE.Mesh(new RoundedBoxGeometry(0.36, 0.12, 0.12, 3, 0.03), UPPER);
      pod.position.set(clusterPos.x, clusterPos.y, clusterPos.z + 0.07);
      g.add(pod);
      const blank = new THREE.Mesh(new RoundedBoxGeometry(0.3, 0.1, 0.03, 2, 0.02), TRIM);
      blank.position.set(eye.x, Math.min(dashTop - 0.075, eye.y - 0.27), dashRear - 0.03);
      blank.lookAt(eye);
      g.add(blank);
    }

    // ── Steering wheel + column + hands ──────────────────────────────────
    const wheelCenter = new THREE.Vector3(eye.x, Math.max(dashTop - 0.15, eye.y - 0.37), dashRear - 0.21);
    this.wheel.position.copy(wheelCenter);
    // Face the driver, tilted (top toward the driver).
    this.wheel.lookAt(new THREE.Vector3(eye.x, eye.y + 0.1, eye.z - 0.25));
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.185, 0.021, 10, 40), LEATHER);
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
        const btn = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.02, 0.006), TRIM);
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
    // Indicator / wiper stalks.
    for (const sx of [1, -1]) {
      const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.13, 8), UPPER);
      stalk.position.copy(wheelCenter).addScaledVector(colDir, 0.07).add(new THREE.Vector3(sx * 0.08, 0, 0));
      stalk.rotation.z = Math.PI / 2;
      g.add(stalk);
    }
    // Hands gripping at ~9:15 (they turn with the wheel): jointed fingers round the rim, thumb along the front.
    for (const sx of [1, -1] as const) {
      const holder = new THREE.Group();
      holder.rotation.z = sx * 0.22; // slightly above horizontal on both sides
      holder.userData.base = holder.rotation.z;
      this.holders.push(holder);
      // +X in the wheel frame is the driver's right, so the watch goes on the −X (left) wrist.
      const { group: hand, wrist } = buildGripHand(sx, 0.185, 0.021, { bare: true });
      holder.add(hand);
      this.wheel.add(holder);
      this.hands.push(wrist);
      // Whole arm from the shoulder (fixed to the driver's body) to the wrist on the rim, rebuilt each
      // frame; the elbow is solved so it bends outward and down, as a relaxed driver's does.
      const arm = new Arm({ sleeve: SLEEVE, cloth: 0.011, sleeveEnd: 0.9, cuff: CUFF_MAT, cuffEnd: 0.955, skin: SKIN_MAT }, sx > 0 ? -1 : 1);
      g.add(arm.group);
      this.arms.push(arm);
      this.shoulders.push(new THREE.Vector3(eye.x - sx * 0.19, eye.y - 0.25, eye.z - 0.1));
      this.poles.push(new THREE.Vector3(-sx * 1, -1.1, -0.3));
    }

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
    const stack = new THREE.Mesh(new RoundedBoxGeometry(0.3, 0.34, 0.1, 3, 0.03), UPPER);
    stack.position.set(0, dashTop - 0.24, dashRear + 0.04);
    stack.rotation.x = -0.25;
    g.add(stack);
    const sc = document.createElement('canvas');
    sc.width = 384;
    sc.height = 224;
    const stex = new THREE.CanvasTexture(sc);
    stex.colorSpace = THREE.SRGBColorSpace;
    this.screen = { canvas: sc, ctx: sc.getContext('2d')!, tex: stex };
    // Kei truck: a small radio display instead of a navigation screen.
    const screenMesh = new THREE.Mesh(
      theme.screen ? new THREE.PlaneGeometry(0.24, 0.14) : new THREE.PlaneGeometry(0.18, 0.05),
      new THREE.MeshBasicMaterial({ map: stex, toneMapped: false }),
    );
    const bezel = new THREE.Mesh(
      new RoundedBoxGeometry(theme.screen ? 0.27 : 0.21, theme.screen ? 0.165 : 0.075, 0.015, 2, 0.008),
      new THREE.MeshStandardMaterial({ color: '#0a0b0c', roughness: 0.15, metalness: 0.3 }),
    );
    // Where the navigation screen goes. Most cars: standing on top of the dash in the middle, tilted back a
    // little on a short stand, like a modern head unit. Cars with the meters on top of the dash (kei,
    // minivan) and the kei truck's radio: set flush into the centre stack, at the stack's own angle,
    // so it never floats in front of the sloping dash face.
    const stackFace = -0.0505; // the stack's face toward the driver (stack-local z)
    // Every car: the navigation screen (or the kei truck's radio) is set flush into the upright upper
    // face of the dash, centred between the vents and facing straight back — never perched on top or
    // hanging under the dash lip.
    const flush = new THREE.Group();
    flush.position.set(0, dashTop - (theme.screen ? 0.085 : 0.075), dashRear - 0.012);
    flush.rotation.y = Math.PI;
    screenMesh.position.z = 0.009;
    flush.add(screenMesh, bezel);
    g.add(flush);
    // Hazard switch (red triangle on a dark button) and climate panel on the stack face.
    const hazard = new THREE.Mesh(new RoundedBoxGeometry(0.03, 0.03, 0.012, 2, 0.004), TRIM);
    hazard.position.set(0, 0.09, stackFace - 0.004);
    stack.add(hazard);
    const tri = new THREE.Mesh(new THREE.CircleGeometry(0.009, 3), new THREE.MeshBasicMaterial({ color: '#d8262b' }));
    tri.position.set(0, hazard.position.y - 0.001, stackFace - 0.0105);
    tri.rotation.set(0, Math.PI, Math.PI / 2);
    stack.add(tri);
    const climate = new THREE.Group();
    climate.position.set(0, 0.01, stackFace - 0.006);
    const panel = new THREE.Mesh(new RoundedBoxGeometry(0.26, 0.07, 0.012, 2, 0.006), TRIM);
    climate.add(panel);
    for (const kx of [-0.085, 0, 0.085]) {
      const knobC = new THREE.Mesh(new THREE.CylinderGeometry(0.019, 0.021, 0.022, 20), SILVER);
      knobC.rotation.x = Math.PI / 2;
      knobC.position.set(kx, 0, -0.016);
      climate.add(knobC);
      const capC = new THREE.Mesh(new THREE.CircleGeometry(0.015, 20), new THREE.MeshStandardMaterial({ color: '#151618', roughness: 0.5 }));
      capC.position.set(kx, 0, -0.0275);
      capC.rotation.y = Math.PI;
      climate.add(capC);
    }
    for (const bx of [-0.042, 0.042]) {
      const b = new THREE.Mesh(new RoundedBoxGeometry(0.03, 0.016, 0.008, 1, 0.003), new THREE.MeshStandardMaterial({ color: '#202225', roughness: 0.6 }));
      b.position.set(bx, 0.012, -0.01);
      climate.add(b);
      const led = new THREE.Mesh(new THREE.PlaneGeometry(0.008, 0.002), new THREE.MeshBasicMaterial({ color: bx < 0 ? '#3fb6ff' : '#ffb347' }));
      led.position.set(bx, 0.017, -0.0145);
      led.rotation.y = Math.PI;
      climate.add(led);
    }
    stack.add(climate);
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
      const rail = new THREE.Mesh(new RoundedBoxGeometry(0.07, 0.035, sideLen, 2, 0.014), HEADLINER);
      rail.position.set(sx * rx, railY + 0.0175, sideZ);
      g.add(rail);
      if (pr.roof - 0.04 - railY > 0.03) {
        const a = new THREE.Vector3(sx * rx, railY + 0.03, 0);
        const b = new THREE.Vector3(sx * (roofX - 0.04), pr.roof - 0.04, 0);
        const len = a.distanceTo(b);
        const header = new THREE.Mesh(new THREE.BoxGeometry(0.02, len, sideLen), HEADLINER);
        header.position.set((a.x + b.x) / 2, (a.y + b.y) / 2, sideZ);
        header.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
        g.add(header);
      }
      // Side glass seen from inside: faint tint, sky reflections and a dark ceramic band along the top
      // and the pillars, so the window reads as glass (the body glass is almost clear from inside).
      const zA = (y: number) => THREE.MathUtils.lerp(X(pr.uWs) - 0.08, X(pr.uRoofF) - 0.02, THREE.MathUtils.clamp((y - belt) / (pr.roof - belt), 0, 1));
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
      const bp = new THREE.Mesh(new RoundedBoxGeometry(0.05, railY - doorTop, 0.1, 2, 0.02), HEADLINER);
      bp.position.set(sx * (sideX((railY + doorTop) / 2) - 0.01), (railY + doorTop) / 2, X(bU));
      g.add(bp);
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
      visor.position.set(sx * 0.33, pr.roof - 0.055, X(pr.uRoofF) - 0.12);
      visor.rotation.x = Math.PI / 2 - 0.12;
      g.add(visor);
    }
    const floor = new THREE.Mesh(new THREE.BoxGeometry(W - 0.12, 0.03, cabinLen), UPPER);
    floor.position.set(0, pr.yb + 0.15, cabinMid);
    g.add(floor);
    const pedal = (x: number, w: number) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.1, 0.02), TRIM);
      m.position.set(x, pr.yb + 0.3, dashRear + 0.15);
      m.rotation.x = -0.6;
      g.add(m);
    };
    pedal(eye.x + 0.08, 0.08); // brake
    pedal(eye.x - 0.06, 0.05); // accelerator
    const headliner = new THREE.Mesh(new THREE.PlaneGeometry(W * pr.tumble - 0.1, (pr.uRoofF - pr.uRoofR) * L), HEADLINER);
    headliner.rotation.x = Math.PI / 2;
    headliner.position.set(0, pr.roof - 0.04, X((pr.uRoofF + pr.uRoofR) / 2));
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
    const rvScale = Math.min(0.88, Math.max(0.7, rvDist / 0.8));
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

  private eye = new THREE.Vector3();

  /**
   * Seated instructor (教官) in the left (passenger) seat — the instructor's
   * side in a right-hand-drive training car — in a white shirt and dark tie.
   */
  addInstructor(): void {
    const e = this.eye;
    const x = -e.x; // mirror of the driver's seat
    const shirt = new THREE.MeshStandardMaterial({ color: '#eef2f6', roughness: 0.8 });
    const trousers = new THREE.MeshStandardMaterial({ color: '#2c3440', roughness: 0.9 });
    const skin = SKIN;
    const hair = new THREE.MeshStandardMaterial({ color: '#1a1714', roughness: 0.9 });
    const g = new THREE.Group();
    g.position.set(x, e.y - 0.72, e.z + 0.05);
    const add = (geo: THREE.BufferGeometry, m: THREE.Material, px: number, py: number, pz: number, rx = 0, rz = 0) => {
      const mesh = new THREE.Mesh(geo, m);
      mesh.position.set(px, py, pz);
      mesh.rotation.set(rx, 0, rz);
      g.add(mesh);
      return mesh;
    };
    add(new THREE.CapsuleGeometry(0.17, 0.32, 6, 12).scale(1, 1, 0.65), shirt, 0, 0.42, -0.25, -0.15);
    add(new THREE.BoxGeometry(0.05, 0.28, 0.01), new THREE.MeshStandardMaterial({ color: '#1f2f55' }), 0, 0.5, -0.135, -0.15);
    add(new THREE.CylinderGeometry(0.045, 0.05, 0.1, 10), skin, 0, 0.74, -0.27);
    const head = add(new THREE.SphereGeometry(0.105, 18, 14).scale(0.92, 1.1, 1), skin, 0, 0.88, -0.27);
    add(new THREE.SphereGeometry(0.11, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55).scale(0.95, 1.05, 1.05), hair, 0, 0.9, -0.28);
    head.rotation.y = -0.5; // glancing at the student / road
    for (const sx of [-1, 1]) {
      add(new THREE.CapsuleGeometry(0.075, 0.38, 4, 10), trousers, sx * 0.1, 0.06, 0.0, Math.PI / 2 - 0.1);
      add(new THREE.CapsuleGeometry(0.06, 0.36, 4, 10), trousers, sx * 0.1, -0.18, 0.24, 0.15);
      add(new THREE.CapsuleGeometry(0.045, 0.26, 4, 10), shirt, sx * 0.2, 0.46, -0.2, 0.15, sx * 0.12);
      add(new THREE.CapsuleGeometry(0.04, 0.24, 4, 10), shirt, sx * 0.19, 0.25, -0.05, Math.PI / 2 - 0.4);
      add(new THREE.SphereGeometry(0.04, 10, 8), skin, sx * 0.17, 0.2, 0.1);
    }
    // Clipboard on the lap.
    add(new THREE.BoxGeometry(0.24, 0.01, 0.32), new THREE.MeshStandardMaterial({ color: '#a07850' }), 0, 0.26, 0.12, 0.25);
    g.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) m.castShadow = false;
    });
    this.group.add(g);
  }

  /** Update moving parts every frame; redraw screens at ~12 Hz. */
  update(state: CockpitState, now: number): void {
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
    for (const h of this.holders) h.rotation.z = (h.userData.base as number) - excess;
    this.wheel.updateMatrixWorld(true);

    // Arms from the shoulders to the hands on the rim. The sleeve stops just short of the wrist so the
    // shirt cuff shows.
    for (let i = 0; i < 2; i++) {
      this.hands[i].getWorldPosition(this.tmpA);
      this.group.worldToLocal(this.tmpA);
      const S = this.shoulders[i];
      solveElbow(S, this.tmpA, 0.3, 0.27, this.poles[i], this.elbowTmp);
      this.arms[i].update(S, this.elbowTmp, this.tmpA);
    }

    if (now - this.lastDraw < 80) return;
    this.lastDraw = now;
    this.drawCluster(state);
    this.drawScreen(state);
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
      text(String(Math.round(s.speedKmh)), W / 2, 82, 'bold 46px system-ui', '#ffffff');
      text('km/h', W / 2, 112, '14px system-ui', '#8aa0b8');
      text(s.gear, W / 2, 150, 'bold 30px system-ui', gearColour);
      limitSign(W / 2, 205);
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
      dial(W / 2, 128, 106, s.speedKmh, 140, 7, 'km/h', { face: '#111214' });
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

  private drawScreen(s: CockpitState): void {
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
      g.fillText('AM 1287', W / 2, H / 2, W - 20); // radio station only, no clock
      tex.needsUpdate = true;
      return;
    }
    const grd = g.createLinearGradient(0, 0, 0, H);
    grd.addColorStop(0, '#0c1a2e');
    grd.addColorStop(1, '#081220');
    g.fillStyle = grd;
    g.fillRect(0, 0, W, H);
    g.fillStyle = '#8fb6e8';
    g.font = '18px system-ui';
    g.textAlign = 'left';
    g.fillText(tr('NAVI', 'ナビ'), 16, 30);
    // No clock on the screen. The right edge sits behind the meter hood from the driver's seat: keep text left.
    g.font = 'bold 30px system-ui';
    g.fillStyle = '#ffffff';
    g.fillText(s.navLine1 || tr('Free drive', '自由走行'), 16, 92, W - 90);
    g.font = '20px system-ui';
    g.fillStyle = '#b9d3f5';
    g.fillText(s.navLine2, 16, 126, W - 90);
    if (s.missionLine) {
      g.fillStyle = '#ffd166';
      g.font = 'bold 22px system-ui';
      g.fillText(s.missionLine, 16, 182, W - 90);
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

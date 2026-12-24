import type { RealId } from '../vehicles/realVehicles';
import * as THREE from 'three';
import { isTwoWheel, type TrafficSystem, type TrafficAgent, type CarStyle } from '../traffic/TrafficSystem';
import { aiSpec, type CarBodyStyle } from '../vehicles/carModel';
import { heavyEyeOf, isHeavy } from '../vehicles/heavyVehicles';
import { bikeParts, carEye, carParts, heavyParts, LIGHT_COLORS, type CarPart } from '../vehicles/carInstancing';
import { wrapAngle } from '../../utils/math';

interface StyleBatch {
  agents: TrafficAgent[];
  parts: { part: CarPart; mesh: THREE.InstancedMesh }[];
  /** 教習車 roof sign (driving-school fleet), placed at roof height. */
  sign: { mesh: THREE.InstancedMesh; y: number; z: number } | null;
}

const ROOF: Partial<Record<CarStyle, number>> = { sedan: 1.43, hatch: 1.5, minivan: 1.83, kei: 1.73, suv: 1.66, wagon: 1.47, kei_van: 1.86, liftback: 1.45, sports: 1.3 };
let signTex: THREE.Texture | null = null;
function trainerSignTexture(): THREE.Texture {
  if (signTex) return signTex;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const g = c.getContext('2d')!;
  g.fillStyle = '#ffffff';
  g.fillRect(0, 0, 256, 64);
  g.fillStyle = '#1b3f8f';
  g.fillRect(0, 0, 256, 10);
  g.fillRect(0, 54, 256, 10);
  g.fillStyle = '#c0161d';
  g.font = 'bold 40px "Hiragino Sans", "Yu Gothic", sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('教 習 車', 128, 33);
  signTex = new THREE.CanvasTexture(c);
  signTex.colorSpace = THREE.SRGBColorSpace;
  return signTex;
}

/** Wheelbases of the alternative bodies (m), so they keep their real size. */
const WHEELBASE: Partial<Record<RealId, number>> = { cx5: 2.7, silvia: 2.525 };
function variantSpec(style: CarBodyStyle, length: number, width: number, real?: RealId) {
  const spec = aiSpec(style, length, width);
  const wb = real && WHEELBASE[real];
  return wb ? { ...spec, frontAxle: wb / 2, rearAxle: -wb / 2 } : spec;
}

/** Instanced rendering of AI vehicles with brake lights, headlights and indicators. */
import { loadPeople } from './PeopleRenderer';
import { instructorSpec, motoristSpec, RiderRenderer, type RiderPose, type RiderSpec } from './RiderRenderer';
import { buildBikeModel, type BikeKind } from '../vehicles/bikeModel';

export interface ViewRange {
  x: number;
  z: number;
  /** Unit vector the camera looks along. */
  dx: number;
  dz: number;
  /** Drawing distance ahead (m); behind (seen in the mirrors) it is half of that. */
  range: number;
}
export function inRange(v: ViewRange, x: number, z: number): boolean {
  const ex = x - v.x;
  const ez = z - v.z;
  const d2 = ex * ex + ez * ez;
  const r = ex * v.dx + ez * v.dz > -10 ? v.range : v.range / 2;
  return d2 < r * r;
}

/** People in cars are drawn up to here (m); farther off they cannot be made out through the glass. */
const DRIVER_RANGE = 60;

export class TrafficRenderer {
  readonly root = new THREE.Group();
  private batches: StyleBatch[] = [];
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private p = new THREE.Vector3();
  private one = new THREE.Vector3(1, 1, 1);
  private up = new THREE.Vector3(0, 1, 0);
  private fwd = new THREE.Vector3(0, 0, 1);
  private qr = new THREE.Quaternion();
  private c = new THREE.Color();

  constructor(traffic: TrafficSystem, shadows: boolean) {
    // One batch per style; cyclists alternate between the game's own bicycles and the downloaded ones.
    // Sports cars alternate between two bodies in the same way.
    const VARIANTS: Partial<Record<CarStyle, (RealId | undefined)[]>> = { bicycle: [undefined, 'citybike', 'ebike'], sports: ['silvia', 'mr2'] };
    const byStyle = new Map<string, { style: CarStyle; real?: RealId; agents: TrafficAgent[] }>();
    const seen = new Map<CarStyle, number>();
    for (const a of traffic.agents) {
      const n = seen.get(a.style) ?? 0;
      seen.set(a.style, n + 1);
      const list = VARIANTS[a.style];
      const real = list?.[n % list.length];
      const key = `${a.style}|${real ?? ''}`;
      (byStyle.get(key) ?? byStyle.set(key, { style: a.style, real, agents: [] }).get(key)!).agents.push(a);
    }
    const riding = [...byStyle.values()].filter((g) => isTwoWheel(g.style)).flatMap((g) => g.agents.map((a) => ({ a, style: g.style, real: g.real })));
    this.loadRiders(riding, shadows).catch((e) => console.warn('riders not loaded; keeping the simple figures', e));
    const driving = [...byStyle.values()].filter((g) => !isTwoWheel(g.style)).flatMap((g) => g.agents.map((a) => ({ a, style: g.style, real: g.real })));
    this.loadDrivers(driving).catch((e) => console.warn('drivers not loaded', e));
    for (const { style, real, agents } of byStyle.values()) {
      const parts = (isTwoWheel(style) ? bikeParts(real === 'ebike' ? 'ebike' : style, real) : isHeavy(style) ? heavyParts(style) : carParts(variantSpec(style as CarBodyStyle, agents[0].length, agents[0].width, real), real)).map((part) => {
        const mesh = new THREE.InstancedMesh(part.geometry, part.material, agents.length);
        if (part.material.transparent) mesh.renderOrder = 1; // windows over the people inside
        mesh.castShadow = shadows && (part.role === 'paint' || part.role === 'static');
        mesh.receiveShadow = shadows && part.role === 'paint';
        mesh.frustumCulled = false; // instances move across the whole map
        if (part.role !== 'static') {
          agents.forEach((a, i) => mesh.setColorAt(i, this.c.set(part.role === 'paint' ? a.color : '#000000')));
        }
        this.root.add(mesh);
        return { part, mesh };
      });
      let sign: StyleBatch['sign'] = null;
      if (agents.some((a) => a.trainer)) {
        // A-frame roof board facing forward and back, plus side faces with the same sign.
        const geo = new THREE.BoxGeometry(0.72, 0.2, 0.16);
        const mats = [
          new THREE.MeshStandardMaterial({ color: '#ffffff' }),
          new THREE.MeshStandardMaterial({ color: '#ffffff' }),
          new THREE.MeshStandardMaterial({ color: '#ffffff' }),
          new THREE.MeshStandardMaterial({ color: '#ffffff' }),
          new THREE.MeshStandardMaterial({ map: trainerSignTexture() }),
          new THREE.MeshStandardMaterial({ map: trainerSignTexture() }),
        ];
        const mesh = new THREE.InstancedMesh(geo, mats, agents.length);
        mesh.frustumCulled = false;
        this.root.add(mesh);
        sign = { mesh, y: (ROOF[style] ?? 1.5) + 0.12, z: -agents[0].length * 0.06 };
      }
      this.batches.push({ agents, parts, sign });
    }
  }

  /** Only vehicles that can be seen are drawn: `view` is the camera's position, heading and range. */
  /** Realistic riders for the two-wheelers, once the people have loaded; until then the simple figures ride. */
  private async loadRiders(agents: { a: TrafficAgent; style: CarStyle; real?: RealId }[], shadows: boolean): Promise<void> {
    if (!agents.length) return;
    const assets = await loadPeople();
    const poses = new Map<string, RiderPose>();
    const specs = agents.map(({ a, style, real }) => {
      const kind = (real === 'ebike' ? 'ebike' : style) as BikeKind;
      const key = `${kind}|${real ?? ''}`;
      if (!poses.has(key)) poses.set(key, buildBikeModel(kind, '#fff', { lights: false, rider: false, light: true, real }).root.userData.riderPose as RiderPose);
      return { kind, pose: poses.get(key)!, look: a.id };
    });
    this.riders = new RiderRenderer(specs, shadows, assets);
    agents.forEach(({ a }, i) => this.riderOf.set(a, { i, crank: a.id, look: 0 }));
    this.root.add(this.riders.root);
  }
  /** Someone at the wheel of every AI car, bus and truck; an instructor beside the driver of a training car. */
  private async loadDrivers(cars: { a: TrafficAgent; style: CarStyle; real?: RealId }[]): Promise<void> {
    if (!cars.length) return;
    const assets = await loadPeople();
    const specs: RiderSpec[] = [];
    for (const { a, style, real } of cars) {
      let eye: THREE.Vector3;
      if (isHeavy(style)) eye = heavyEyeOf(style);
      else eye = carEye(variantSpec(style as CarBodyStyle, a.length, a.width, real), real);
      const seat = { i: specs.length, teacher: -1, look: 0 };
      const driver = motoristSpec(eye, a.id);
      specs.push(driver);
      if (a.trainer) {
        seat.teacher = specs.length;
        specs.push(instructorSpec({ eye, feet: driver.pose.feet }));
      }
      this.driverOf.set(a, seat);
    }
    this.drivers = new RiderRenderer(specs, false, assets);
    this.root.add(this.drivers.root);
  }
  private drivers: RiderRenderer | null = null;
  private driverOf = new Map<TrafficAgent, { i: number; teacher: number; look: number }>();
  private riders: RiderRenderer | null = null;
  private riderOf = new Map<TrafficAgent, { i: number; crank: number; look: number }>();
  private lastTime = 0;

  update(alpha: number, simTime: number, night: number, view?: ViewRange): void {
    const blink = Math.floor(simTime * 2.5) % 2 === 0;
    const head = night > 0.3 ? LIGHT_COLORS.headNight : LIGHT_COLORS.headDay;
    const dt = Math.min(0.1, Math.max(0, simTime - this.lastTime));
    this.lastTime = simTime;
    this.riders?.begin();
    this.drivers?.begin();
    for (const b of this.batches) {
      let n = 0;
      for (const a of b.agents) {
        const x = a.prev.x + (a.pose.x - a.prev.x) * alpha;
        const z = a.prev.z + (a.pose.z - a.prev.z) * alpha;
        if (view && !inRange(view, x, z)) continue;
        const i = n++;
        const yaw = a.prev.yaw + wrapAngle(a.pose.yaw - a.prev.yaw) * alpha;
        this.q.setFromAxisAngle(this.up, yaw);
        if (a.lean) this.q.multiply(this.qr.setFromAxisAngle(this.fwd, -a.lean)); // bikes lean into turns
        this.m.compose(this.p.set(x, a.elev, z), this.q, this.one);
        const rd = this.riders && this.riderOf.get(a);
        if (rd) {
          rd.crank += (a.v / 2.07 / 2.1) * Math.PI * 2 * dt;
          // Riders look where they are going to turn, and glance about at a stop.
          const want = a.indicator === 'left' ? 0.55 : a.indicator === 'right' ? -0.55 : a.v < 0.5 ? Math.sin(simTime * 0.7 + a.id) * 0.5 : 0;
          rd.look += (want - rd.look) * Math.min(1, dt * 3);
          this.riders!.draw(rd.i, { matrix: this.m, speed: a.v, crank: rd.crank, look: rd.look }, dt);
        }
        const seat = this.drivers && a.park?.phase !== 'parked' && this.driverOf.get(a);
        if (seat && (!view || Math.hypot(x - view.x, z - view.z) < DRIVER_RANGE)) {
          // Eyes go where the car is about to turn, or over the shoulder when reversing.
          const want = a.reversing ? 1.1 : a.indicator === 'left' ? 0.5 : a.indicator === 'right' ? -0.5 : a.v < 0.5 ? Math.sin(simTime * 0.6 + a.id) * 0.35 : 0;
          seat.look += (want - seat.look) * Math.min(1, dt * 3);
          this.drivers!.draw(seat.i, { matrix: this.m, speed: a.v, crank: 0, look: seat.look }, dt);
          if (seat.teacher >= 0) this.drivers!.draw(seat.teacher, { matrix: this.m, speed: a.v, crank: 0, look: seat.look * 0.6 }, dt);
        }
        if (b.sign) {
          const sm = new THREE.Matrix4().makeTranslation(0, a.trainer ? b.sign.y : -10, b.sign.z);
          b.sign.mesh.setMatrixAt(i, sm.premultiply(this.m));
        }
        for (const { part, mesh } of b.parts) {
          mesh.setMatrixAt(i, this.m);
          switch (part.role) {
            case 'paint':
              mesh.setColorAt(i, this.c.set(a.color));
              break;
            case 'head':
              mesh.setColorAt(i, head);
              break;
            case 'tail':
              mesh.setColorAt(i, a.braking ? LIGHT_COLORS.tailBrake : night > 0.3 ? LIGHT_COLORS.tailNight : LIGHT_COLORS.tailOff);
              break;
            case 'blinkL':
              mesh.setColorAt(i, (a.indicator === 'left' || a.hazardLights) && blink ? LIGHT_COLORS.blinkOn : LIGHT_COLORS.blinkOff);
              break;
            case 'blinkR':
              mesh.setColorAt(i, (a.indicator === 'right' || a.hazardLights) && blink ? LIGHT_COLORS.blinkOn : LIGHT_COLORS.blinkOff);
              break;
          }
        }
      }
      for (const mesh of [...b.parts.map((x) => x.mesh), ...(b.sign ? [b.sign.mesh] : [])]) {
        mesh.count = n;
        mesh.visible = n > 0 && !(this.riders && (mesh.material as THREE.Material).userData?.rider);
      }
      if (!n) continue;
      if (b.sign) b.sign.mesh.instanceMatrix.needsUpdate = true;
      for (const { mesh, part } of b.parts) {
        mesh.instanceMatrix.needsUpdate = true;
        if (part.role !== 'static' && mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      }
    }
    this.riders?.end();
    this.drivers?.end();
  }
}

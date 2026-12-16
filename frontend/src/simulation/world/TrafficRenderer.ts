import type { RealId } from '../vehicles/realVehicles';
import * as THREE from 'three';
import { isTwoWheel, type TrafficSystem, type TrafficAgent, type CarStyle } from '../traffic/TrafficSystem';
import { aiSpec, type CarBodyStyle } from '../vehicles/carModel';
import { bikeParts, carParts, LIGHT_COLORS, type CarPart } from '../vehicles/carInstancing';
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

/** Instanced rendering of AI vehicles with brake lights, headlights and indicators. */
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
    const REAL_CYCLE: Partial<Record<string, RealId>> = { bicycle: 'citybike', ebike: 'ebike' };
    const byStyle = new Map<string, { style: CarStyle; real?: RealId; agents: TrafficAgent[] }>();
    const seen = new Map<CarStyle, number>();
    for (const a of traffic.agents) {
      const n = seen.get(a.style) ?? 0;
      seen.set(a.style, n + 1);
      const real = n % 2 === 1 ? REAL_CYCLE[a.style] : undefined;
      const key = `${a.style}|${real ?? ''}`;
      (byStyle.get(key) ?? byStyle.set(key, { style: a.style, real, agents: [] }).get(key)!).agents.push(a);
    }
    for (const { style, real, agents } of byStyle.values()) {
      const parts = (isTwoWheel(style) ? bikeParts(style, real) : carParts(aiSpec(style as CarBodyStyle, agents[0].length, agents[0].width))).map((part) => {
        const mesh = new THREE.InstancedMesh(part.geometry, part.material, agents.length);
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

  update(alpha: number, simTime: number, night: number): void {
    const blink = Math.floor(simTime * 2.5) % 2 === 0;
    const head = night > 0.3 ? LIGHT_COLORS.headNight : LIGHT_COLORS.headDay;
    for (const b of this.batches) {
      b.agents.forEach((a, i) => {
        const x = a.prev.x + (a.pose.x - a.prev.x) * alpha;
        const z = a.prev.z + (a.pose.z - a.prev.z) * alpha;
        const yaw = a.prev.yaw + wrapAngle(a.pose.yaw - a.prev.yaw) * alpha;
        this.q.setFromAxisAngle(this.up, yaw);
        if (a.lean) this.q.multiply(this.qr.setFromAxisAngle(this.fwd, -a.lean)); // bikes lean into turns
        this.m.compose(this.p.set(x, a.elev, z), this.q, this.one);
        if (b.sign) {
          const sm = new THREE.Matrix4().makeTranslation(0, a.trainer ? b.sign.y : -10, b.sign.z);
          b.sign.mesh.setMatrixAt(i, sm.premultiply(this.m));
        }
        for (const { part, mesh } of b.parts) {
          mesh.setMatrixAt(i, this.m);
          switch (part.role) {
            case 'head':
              mesh.setColorAt(i, head);
              break;
            case 'tail':
              mesh.setColorAt(i, a.braking ? LIGHT_COLORS.tailBrake : night > 0.3 ? LIGHT_COLORS.tailNight : LIGHT_COLORS.tailOff);
              break;
            case 'blinkL':
              mesh.setColorAt(i, a.indicator === 'left' && blink ? LIGHT_COLORS.blinkOn : LIGHT_COLORS.blinkOff);
              break;
            case 'blinkR':
              mesh.setColorAt(i, a.indicator === 'right' && blink ? LIGHT_COLORS.blinkOn : LIGHT_COLORS.blinkOff);
              break;
          }
        }
      });
      if (b.sign) b.sign.mesh.instanceMatrix.needsUpdate = true;
      for (const { mesh, part } of b.parts) {
        mesh.instanceMatrix.needsUpdate = true;
        if (part.role !== 'static' && part.role !== 'paint' && mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      }
    }
  }
}

import * as THREE from 'three';
import type { TrafficSystem, TrafficAgent, CarStyle } from '../traffic/TrafficSystem';
import { aiSpec } from '../vehicles/carModel';
import { carParts, LIGHT_COLORS, type CarPart } from '../vehicles/carInstancing';
import { wrapAngle } from '../../utils/math';

interface StyleBatch {
  agents: TrafficAgent[];
  parts: { part: CarPart; mesh: THREE.InstancedMesh }[];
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
  private c = new THREE.Color();

  constructor(traffic: TrafficSystem, shadows: boolean) {
    const byStyle = new Map<CarStyle, TrafficAgent[]>();
    for (const a of traffic.agents) (byStyle.get(a.style) ?? byStyle.set(a.style, []).get(a.style)!).push(a);
    for (const [style, agents] of byStyle) {
      const spec = aiSpec(style === 'taxi' ? 'taxi' : style, agents[0].length, agents[0].width);
      const parts = carParts(spec).map((part) => {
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
      this.batches.push({ agents, parts });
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
        this.m.compose(this.p.set(x, 0, z), this.q.setFromAxisAngle(this.up, yaw), this.one);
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
      for (const { mesh, part } of b.parts) {
        mesh.instanceMatrix.needsUpdate = true;
        if (part.role !== 'static' && part.role !== 'paint' && mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      }
    }
  }
}

import * as THREE from 'three';
import type { SimulationEngine } from '../../simulation/engine/SimulationEngine';
import { forwardFromYaw, leftFromYaw } from '../../utils/math';

const MAX = 1400;
const STEP = 0.35; // m between marks

/**
 * Tyre marks left on the road: dark rubber streaks when the car skids or the
 * ABS is working, and grey tyre tracks pressed into snow. A ring buffer of
 * flat quads (one draw call) that fade out as they are overwritten.
 */
export class SkidMarks {
  readonly mesh: THREE.InstancedMesh;
  private readonly colours: Float32Array;
  private next = 0;
  private last: { x: number; z: number } | null = null;
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly s = new THREE.Vector3();
  private readonly p = new THREE.Vector3();
  private readonly up = new THREE.Vector3(0, 1, 0);

  constructor() {
    const geo = new THREE.PlaneGeometry(1, 1);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color: '#ffffff',
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    });
    this.mesh = new THREE.InstancedMesh(geo, mat, MAX);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
    this.colours = new Float32Array(MAX * 3);
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(this.colours, 3);
    // Park unused instances out of sight.
    this.m.makeScale(0, 0, 0);
    for (let i = 0; i < MAX; i++) this.mesh.setMatrixAt(i, this.m);
    this.mesh.count = MAX;
  }

  update(engine: SimulationEngine): void {
    const v = engine.vehicle;
    const snow = engine.environment.weather === 'snow';
    const marking = engine.slipState === 'skid' || engine.slipState === 'abs' || (snow && Math.abs(v.vx) > 0.5);
    if (!marking) {
      this.last = null;
      return;
    }
    if (this.last && Math.hypot(v.pos.x - this.last.x, v.pos.z - this.last.z) < STEP) return;
    const len = this.last ? Math.hypot(v.pos.x - this.last.x, v.pos.z - this.last.z) : STEP;
    this.last = { x: v.pos.x, z: v.pos.z };
    const p = engine.params;
    const f = forwardFromYaw(v.yaw);
    const l = leftFromYaw(v.yaw);
    const half = p.width / 2 - 0.22;
    // Rubber marks are near-black; snow tracks are a shaded grey.
    const c = snow && engine.slipState === null ? [0.62, 0.66, 0.72] : [0.06, 0.06, 0.06];
    const axles = engine.slipState === 'abs' || snow ? [p.cgToFront, -p.cgToRear] : [-p.cgToRear];
    this.q.setFromAxisAngle(this.up, v.yaw);
    for (const a of axles) {
      for (const side of [-1, 1]) {
        const x = v.pos.x + f.x * a + l.x * side * half;
        const z = v.pos.z + f.z * a + l.z * side * half;
        this.p.set(x, engine.groundHeight({ x, z }) + 0.02, z);
        this.s.set(0.2, 1, len + 0.05);
        this.m.compose(this.p, this.q, this.s);
        const i = this.next;
        this.mesh.setMatrixAt(i, this.m);
        this.colours.set(c, i * 3);
        this.next = (this.next + 1) % MAX;
      }
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    this.mesh.instanceColor!.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}

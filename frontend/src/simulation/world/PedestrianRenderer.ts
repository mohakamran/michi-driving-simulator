import * as THREE from 'three';
import type { PedestrianSystem } from '../pedestrians/PedestrianSystem';
import { CURB_HEIGHT } from '../maps/RoadNetwork';
import { wrapAngle } from '../../utils/math';

const SKIN = ['#f1d3b8', '#e5bf9b', '#d8a985', '#c99570'];
const UMBRELLA = ['#1f2a44', '#e9e9e9', '#7a1e2b', '#2f5d3a', '#3b3b3b', '#c8d7e6'];

/**
 * Instanced low-poly pedestrians with a procedural walk cycle (swinging legs
 * and arms). In rain most pedestrians carry umbrellas.
 */
export class PedestrianRenderer {
  readonly root = new THREE.Group();
  private parts: Record<string, THREE.InstancedMesh> = {};
  private m = new THREE.Matrix4();
  private base = new THREE.Matrix4();
  private t = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private v = new THREE.Vector3();
  private s = new THREE.Vector3();
  private up = new THREE.Vector3(0, 1, 0);
  private x = new THREE.Vector3(1, 0, 0);
  private hidden = new THREE.Matrix4().makeScale(0, 0, 0);
  rain = false;

  constructor(private readonly peds: PedestrianSystem, shadows: boolean) {
    const n = peds.peds.length;
    const mk = (name: string, geo: THREE.BufferGeometry, mat: THREE.Material) => {
      const im = new THREE.InstancedMesh(geo, mat, n);
      im.castShadow = shadows;
      im.frustumCulled = false;
      this.parts[name] = im;
      this.root.add(im);
      return im;
    };
    const white = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.85 });
    const torso = mk('torso', new THREE.BoxGeometry(0.4, 0.58, 0.22), white);
    const legL = mk('legL', new THREE.BoxGeometry(0.14, 0.82, 0.15).translate(0, -0.41, 0), white.clone());
    const legR = mk('legR', new THREE.BoxGeometry(0.14, 0.82, 0.15).translate(0, -0.41, 0), white.clone());
    const armL = mk('armL', new THREE.BoxGeometry(0.09, 0.58, 0.1).translate(0, -0.29, 0), white.clone());
    const armR = mk('armR', new THREE.BoxGeometry(0.09, 0.58, 0.1).translate(0, -0.29, 0), white.clone());
    const head = mk('head', new THREE.SphereGeometry(0.115, 10, 8), white.clone());
    mk('hair', new THREE.SphereGeometry(0.122, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#16130f' }));
    const umb = mk('umbrella', new THREE.ConeGeometry(0.55, 0.28, 10, 1, true), new THREE.MeshStandardMaterial({ color: '#ffffff', side: THREE.DoubleSide }));
    mk('shaft', new THREE.CylinderGeometry(0.012, 0.012, 0.9, 5), new THREE.MeshStandardMaterial({ color: '#333' }));
    const c = new THREE.Color();
    peds.peds.forEach((p, i) => {
      torso.setColorAt(i, c.set(p.shirt));
      legL.setColorAt(i, c.set(p.trousers));
      legR.setColorAt(i, c.set(p.trousers));
      armL.setColorAt(i, c.set(p.shirt));
      armR.setColorAt(i, c.set(p.shirt));
      head.setColorAt(i, c.set(SKIN[i % SKIN.length]));
      umb.setColorAt(i, c.set(UMBRELLA[i % UMBRELLA.length]));
    });
  }

  update(alpha: number): void {
    const P = this.parts;
    this.peds.peds.forEach((p, i) => {
      const x = p.prev.x + (p.pose.x - p.prev.x) * alpha;
      const z = p.prev.z + (p.pose.z - p.prev.z) * alpha;
      const yaw = p.prev.yaw + wrapAngle(p.pose.yaw - p.prev.yaw) * alpha;
      const k = p.height / 1.72;
      const moving = p.mode === 'walk' || p.mode === 'cross';
      const swing = moving ? Math.sin(p.phase) * 0.5 : 0;
      const bob = moving ? Math.abs(Math.cos(p.phase)) * 0.03 : 0;
      const groundY = p.mode === 'cross' ? 0 : CURB_HEIGHT;
      this.base.compose(this.v.set(x, groundY + bob, z), this.q.setFromAxisAngle(this.up, yaw), this.s.set(k, k, k));
      const place = (name: string, ox: number, oy: number, oz: number, rx = 0) => {
        this.t.makeRotationAxis(this.x, rx).setPosition(ox, oy, oz);
        this.m.multiplyMatrices(this.base, this.t);
        P[name].setMatrixAt(i, this.m);
      };
      place('legL', 0.1, 0.86, 0, swing);
      place('legR', -0.1, 0.86, 0, -swing);
      place('torso', 0, 1.15, 0);
      const umbrella = this.rain && i % 3 !== 0;
      place('armL', 0.26, 1.42, 0, umbrella ? -1.2 : -swing * 0.8);
      place('armR', -0.26, 1.42, 0, -0.0 + (umbrella ? 0 : swing * 0.8));
      place('head', 0, 1.58, 0);
      place('hair', 0, 1.6, -0.01);
      if (umbrella) {
        place('umbrella', 0.18, 2.08, 0.15);
        place('shaft', 0.2, 1.7, 0.15);
      } else {
        P.umbrella.setMatrixAt(i, this.hidden);
        P.shaft.setMatrixAt(i, this.hidden);
      }
    });
    for (const im of Object.values(P)) im.instanceMatrix.needsUpdate = true;
  }
}

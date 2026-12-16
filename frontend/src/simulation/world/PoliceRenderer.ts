import * as THREE from 'three';
import type { PoliceSystem } from '../police/PoliceSystem';
import { aiSpec, buildCarModel } from '../vehicles/carModel';
import { wrapAngle } from '../../utils/math';

function doorTexture(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const g = c.getContext('2d')!;
  g.clearRect(0, 0, 512, 128);
  g.fillStyle = '#111';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = 'bold 64px "Hiragino Sans", "Yu Gothic", "Noto Sans JP", sans-serif';
  g.fillText('警察', 180, 66);
  g.font = 'bold 42px Arial, sans-serif';
  g.fillText('POLICE', 380, 70);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/**
 * Patrol car (black/white livery, red rotating light bar with a real red
 * light at night) driven by the PoliceSystem.
 */
export class PoliceRenderer {
  readonly root = new THREE.Group();
  private barMats: THREE.MeshStandardMaterial[] = [];
  private flash: THREE.PointLight;

  constructor(private readonly police: PoliceSystem) {
    const spec = aiSpec('sedan', police.length, police.width);
    const car = buildCarModel(spec, '#141518', { lights: true, style: 'sedan', twoTone: '#f4f4f2', mesh: 'Cop' });
    car.headLights.emissiveIntensity = 2.5;
    this.root.add(car.root);
    const roofY = car.exterior ? car.exterior.top - 0.02 : car.profile.roof;
    const roofZ = car.exterior ? -0.15 : (car.profile.uRoofF + car.profile.uRoofR) / 2 * car.profile.length;
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.08, 0.32), new THREE.MeshStandardMaterial({ color: '#222' }));
    base.position.set(0, roofY + 0.07, roofZ);
    this.root.add(base);
    for (let i = 0; i < 4; i++) {
      const m = new THREE.MeshStandardMaterial({ color: '#5a0505', emissive: '#ff1a1a', emissiveIntensity: 0, transparent: true, opacity: 0.95 });
      const lens = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.13, 0.28), m);
      lens.position.set(-0.48 + i * 0.32, roofY + 0.17, roofZ);
      this.root.add(lens);
      this.barMats.push(m);
    }
    const tex = doorTexture();
    for (const sx of [1, -1]) {
      const plate = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.35), new THREE.MeshBasicMaterial({ map: tex, transparent: true }));
      plate.position.set(sx * ((car.exterior?.halfWidth ?? police.width / 2) + 0.012), car.profile.belt - 0.22, 0.1);
      plate.rotation.y = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
      this.root.add(plate);
    }
    this.flash = new THREE.PointLight('#ff2a1a', 0, 40, 1.5);
    this.flash.position.set(0, roofY + 0.5, roofZ);
    this.root.add(this.flash);
    this.root.visible = false;
  }

  update(alpha: number, time: number, night: number): void {
    const u = this.police.unit;
    this.root.visible = !!u;
    if (!u) return;
    const x = u.prev.x + (u.pose.x - u.prev.x) * alpha;
    const z = u.prev.z + (u.pose.z - u.prev.z) * alpha;
    const yaw = u.prev.yaw + wrapAngle(u.pose.yaw - u.prev.yaw) * alpha;
    this.root.position.set(x, 0, z);
    this.root.rotation.y = yaw;
    const on = this.police.sirenOn || this.police.state === 'arrested';
    // Rotating-beacon effect: a bright spot sweeps across the four lenses.
    const phase = (time * 6) % 4;
    this.barMats.forEach((m, i) => {
      const d = Math.min(Math.abs(phase - i), 4 - Math.abs(phase - i));
      m.emissiveIntensity = on ? Math.max(0.3, 5 * (1 - d / 1.5)) : 0;
    });
    this.flash.intensity = on ? (0.3 + night) * 25 * (0.5 + 0.5 * Math.sin(time * 18)) : 0;
  }
}

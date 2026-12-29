import * as THREE from 'three';
import { aiSpec, buildCarModel, type CarModel } from '../vehicles/carModel';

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

/** The patrol car: black and white, 警察 on the doors, four red lenses in the light bar (materials bar0…3, lit by the game). */
export function buildPatrolCar(length: number, width: number): CarModel {
  const car = buildCarModel(aiSpec('sedan', length, width), '#141518', { lights: true, style: 'sedan', twoTone: '#f4f4f2', mesh: 'Cop' });
  const roofY = car.exterior ? car.exterior.top - 0.02 : car.profile.roof;
  const roofZ = car.exterior ? -0.15 : ((car.profile.uRoofF + car.profile.uRoofR) / 2) * car.profile.length;
  const base = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.08, 0.32), new THREE.MeshStandardMaterial({ color: '#222' }));
  base.position.set(0, roofY + 0.07, roofZ);
  car.body.add(base);
  for (let i = 0; i < 4; i++) {
    const lens = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.13, 0.28), new THREE.MeshStandardMaterial({ name: `bar${i}`, color: '#5a0505', emissive: '#ff1a1a', emissiveIntensity: 0 }));
    lens.position.set(-0.48 + i * 0.32, roofY + 0.17, roofZ);
    car.body.add(lens);
  }
  const tex = doorTexture();
  for (const sx of [1, -1]) {
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.35), new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.4 }));
    plate.position.set(sx * ((car.exterior?.halfWidth ?? width / 2) + 0.012), car.profile.belt - 0.22, 0.1);
    plate.rotation.y = sx > 0 ? Math.PI / 2 : -Math.PI / 2;
    car.body.add(plate);
  }
  return car;
}

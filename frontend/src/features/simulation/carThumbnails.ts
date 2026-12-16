import { useEffect, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { buildVehicleModel } from '../../simulation/vehicles/vehicleModel';
import type { VehicleModel } from '../../simulation/vehicles/catalog';
import { useRealVehicles } from '../../simulation/vehicles/realVehicles';

/**
 * Studio "photos" of the cars for the garage cards, rendered from the same 3D
 * models you drive. One shared off-screen renderer draws each car once per
 * colour; the results are cached as PNG data URLs.
 */
const W = 360;
const H = 200;
const cache = new Map<string, string>();
const queue: {
  key: string;
  model: VehicleModel;
  color: string;
  done: (url: string) => void;
}[] = [];
let studio: {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
} | null = null;
let busy = false;

function getStudio() {
  if (studio) return studio;
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: true,
    preserveDrawingBuffer: true,
  });
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.setSize(W, H, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  pmrem.dispose();
  const key = new THREE.DirectionalLight('#ffffff', 2.2);
  key.position.set(4, 6, 3);
  scene.add(key, new THREE.AmbientLight('#ffffff', 0.3));
  // Soft contact shadow under the car.
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(64, 64, 4, 64, 64, 64);
  grad.addColorStop(0, 'rgba(0,0,0,0.55)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.MeshBasicMaterial({
      map: new THREE.CanvasTexture(c),
      transparent: true,
      depthWrite: false,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.name = 'shadow';
  scene.add(shadow);
  const camera = new THREE.PerspectiveCamera(24, W / H, 0.1, 100);
  studio = { renderer, scene, camera };
  return studio;
}

function renderOne(model: VehicleModel, color: string): string {
  const { renderer, scene, camera } = getStudio();
  const car = buildVehicleModel(model, color, { lights: true });
  car.headLights.emissiveIntensity = 1.4;
  scene.add(car.root);
  // Frame the car from its bounding box: three-quarter front view, as in a brochure.
  const box = new THREE.Box3().setFromObject(car.root);
  const size = box.getSize(new THREE.Vector3());
  const centre = box.getCenter(new THREE.Vector3());
  const shadow = scene.getObjectByName('shadow')!;
  shadow.position.set(centre.x, 0.005, centre.z);
  shadow.scale.set(size.x * 1.5, size.z * 1.25, 1);
  const r = Math.max(size.x, size.y * 1.6, size.z) * 1.5;
  const dir = new THREE.Vector3(0.78, 0.36, 0.62).normalize();
  camera.position.copy(centre).addScaledVector(dir, r);
  camera.lookAt(centre.x, centre.y * 0.8, centre.z);
  renderer.render(scene, camera);
  const url = renderer.domElement.toDataURL('image/png');
  scene.remove(car.root);
  car.root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.geometry) m.geometry.dispose();
  });
  return url;
}

function pump() {
  if (busy || !queue.length) return;
  busy = true;
  const run = () => {
    const job = queue.shift();
    if (job) {
      let url = cache.get(job.key);
      if (!url) {
        try {
          url = renderOne(job.model, job.color);
        } catch {
          url = '';
        }
        cache.set(job.key, url);
      }
      job.done(url);
    }
    busy = false;
    pump();
  };
  // One car per frame keeps the menu responsive.
  requestAnimationFrame(run);
}

/** Data URL of a studio render of this car in this colour ('' while rendering or if WebGL is unavailable). */
export function useCarThumbnail(model: VehicleModel, color: string): string {
  // Rendered once the realistic models have loaded, so the cards show the cars you will drive.
  const realReady = useRealVehicles();
  const key = `${model.id}|${color}|${realReady}`;
  const [url, setUrl] = useState(() => cache.get(key) ?? '');
  useEffect(() => {
    const hit = cache.get(key);
    if (hit !== undefined) {
      setUrl(hit);
      return;
    }
    if (!realReady) return;
    let live = true;
    queue.push({ key, model, color, done: (u) => live && setUrl(u) });
    pump();
    return () => {
      live = false;
    };
  }, [key, model, color, realReady]);
  return url;
}

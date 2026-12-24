import * as THREE from 'three';
import { cabinStudio, carStudio, propStudio, rideStudio, riderStudio, trafficStudio } from './studio';

/** One picture: camera position, the point looked at, and the vertical field of view (degrees). */
export type SheetView = [from: [number, number, number], to: [number, number, number], fov?: number];

/**
 * Development only: photograph the running game from any points and save one sheet as
 * `public/video/dev-<name>.jpg`. In the browser console: `await __sheet('name', [[[x,y,z],[x,y,z],40]])`.
 */
export function exposeContactSheet(gl: THREE.WebGLRenderer, scene: THREE.Scene): void {
  (window as unknown as Record<string, unknown>).__riders = (x: number, y: number, z: number, speed?: number, own?: boolean) => riderStudio(scene, new THREE.Vector3(x, y, z), speed, own);
  (window as unknown as Record<string, unknown>).__cars = (x: number, y: number, z: number) => carStudio(scene, new THREE.Vector3(x, y, z));
  (window as unknown as Record<string, unknown>).__cabins = (x: number, y: number, z: number) => cabinStudio(scene, new THREE.Vector3(x, y, z));
  (window as unknown as Record<string, unknown>).__rides = (x: number, y: number, z: number, steer?: number, own?: boolean) => rideStudio(scene, new THREE.Vector3(x, y, z), steer, own);
  (window as unknown as Record<string, unknown>).__props = (x: number, y: number, z: number, urls: string[], gap?: number, height?: number) => propStudio(scene, new THREE.Vector3(x, y, z), urls, gap, height);
  (window as unknown as Record<string, unknown>).__traffic = (x: number, y: number, z: number, xray?: boolean) => trafficStudio(scene, new THREE.Vector3(x, y, z), xray);
  (window as unknown as Record<string, unknown>).__sheet = async (name: string, views: SheetView[], cols = 2, quality = 0.88): Promise<string> => {
    // A single view is a full-size picture (for the website).
    const [w, h] = views.length === 1 ? [1920, 1080] : [640, 440];
    const sheet = document.createElement('canvas');
    sheet.width = w * cols;
    sheet.height = h * Math.ceil(views.length / cols);
    const ctx = sheet.getContext('2d')!;
    const size = gl.getSize(new THREE.Vector2());
    const dpr = gl.getPixelRatio();
    gl.setPixelRatio(1);
    gl.setSize(w, h, false);
    views.forEach(([from, to, fov = 45], i) => {
      const cam = new THREE.PerspectiveCamera(fov, w / h, 0.05, 6000);
      cam.position.set(...from);
      cam.lookAt(...to);
      cam.updateMatrixWorld();
      gl.setRenderTarget(null);
      gl.clear();
      gl.render(scene, cam);
      ctx.drawImage(gl.domElement, (i % cols) * w, Math.floor(i / cols) * h);
    });
    gl.setPixelRatio(dpr);
    gl.setSize(size.x, size.y, false);
    const blob = await new Promise<Blob | null>((r) => sheet.toBlob(r, 'image/jpeg', quality));
    await fetch(`/__save-trailer?name=dev-${name}.jpg`, { method: 'POST', body: blob });
    return `dev-${name}.jpg`;
  };
}

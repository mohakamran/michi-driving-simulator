import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { useT } from '../../i18n';

/**
 * Back monitor (バックモニター): the rear-camera view Japanese cars show on the
 * navigation screen when reversing. The scene renders a wide-angle camera on
 * the rear bumper into a small render target; this module carries the pixels
 * and guide lines to a dashboard-style panel shown in every camera view.
 *
 * Guide lines follow the Japanese convention: red at 0.5 m, yellow at 1 m,
 * green at 2 m and 3 m behind the bumper (fixed, car-width), plus yellow
 * predicted-path lines that bend with the steering.
 */
export const BACK_W = 320;
export const BACK_H = 200;

export interface GuideLine {
  color: string;
  /** Screen points 0..1 (x from left, y from top), already mirrored. */
  pts: [number, number][];
  width: number;
}

export const backMonitor = {
  active: false,
  version: 0,
  pixels: new Uint8Array(BACK_W * BACK_H * 4),
  guides: [] as GuideLine[],
};

/** Sets up the rear camera for a car (body frame: +X left, +Z forward, origin at the CG on the ground). */
export function makeBackCamera(rearZ: number, height: number): { cam: THREE.PerspectiveCamera; rt: THREE.WebGLRenderTarget } {
  const cam = new THREE.PerspectiveCamera(78, BACK_W / BACK_H, 0.05, 90);
  cam.position.set(0, height, rearZ + 0.02);
  cam.lookAt(new THREE.Vector3(0, 0, rearZ - 1.6));
  const rt = new THREE.WebGLRenderTarget(BACK_W, BACK_H, { samples: 0 });
  rt.texture.colorSpace = THREE.SRGBColorSpace;
  return { cam, rt };
}

const tmp = new THREE.Vector3();

/** Guide lines in screen space for the current steering angle. */
export function computeGuides(opts: {
  cam: THREE.PerspectiveCamera;
  body: THREE.Object3D;
  rearZ: number;
  rearAxleZ: number;
  halfWidth: number;
  wheelbase: number;
  steerAngle: number;
}): GuideLine[] {
  const { cam, body, rearZ, rearAxleZ, halfWidth, wheelbase, steerAngle } = opts;
  cam.updateMatrixWorld();
  const project = (x: number, z: number): [number, number] | null => {
    tmp.set(x, 0.02, z);
    body.localToWorld(tmp);
    tmp.project(cam);
    if (tmp.z > 1 || tmp.z < -1) return null;
    // Mirror horizontally (a back camera shows the scene as a mirror would).
    return [1 - (tmp.x + 1) / 2, 1 - (tmp.y + 1) / 2];
  };
  const lines: GuideLine[] = [];
  // Distance marks behind the bumper.
  for (const [d, color] of [
    [0.5, '#ff3b30'],
    [1, '#ffd60a'],
    [2, '#34c759'],
    [3, '#34c759'],
  ] as const) {
    const a = project(halfWidth, rearZ - d);
    const b = project(-halfWidth, rearZ - d);
    if (a && b) lines.push({ color, pts: [a, b], width: d === 0.5 ? 3 : 2 });
  }
  // Fixed car-width lines (straight back), drawn in segments coloured by distance.
  for (const side of [1, -1]) {
    const seg = (d0: number, d1: number, color: string) => {
      const a = project(side * halfWidth, rearZ - d0);
      const b = project(side * halfWidth, rearZ - d1);
      if (a && b) lines.push({ color, pts: [a, b], width: 2 });
    };
    seg(0.05, 0.5, '#ff3b30');
    seg(0.5, 1, '#ffd60a');
    seg(1, 3, '#34c759');
  }
  // Predicted path of the rear corners while reversing with this steering angle.
  if (Math.abs(steerAngle) > 0.01) {
    const R = wheelbase / Math.tan(steerAngle); // signed: + = centre on the left (+X)
    for (const side of [1, -1]) {
      const pts: [number, number][] = [];
      for (let s = 0; s <= 3.2; s += 0.2) {
        const theta = -s / R; // reversing turns the other way round the same centre
        const px = side * halfWidth - R;
        const pz = rearZ - rearAxleZ;
        const c = Math.cos(theta);
        const sn = Math.sin(theta);
        // Rotate about +Y around the turning centre (R, rearAxleZ).
        const x = px * c + pz * sn + R;
        const z = -px * sn + pz * c + rearAxleZ;
        const p = project(x, z);
        if (p) pts.push(p);
      }
      if (pts.length > 1) lines.push({ color: '#ffcc00', pts, width: 3 });
    }
  }
  return lines;
}

/** Dashboard-style panel showing the back monitor (reverse gear / parking challenges). */
export function BackMonitorPanel() {
  const t = useT();
  const canvas = useRef<HTMLCanvasElement>(null);
  const [active, setActive] = useState(false);
  useEffect(() => {
    let raf = 0;
    let seen = -1;
    let img: ImageData | null = null;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      if (backMonitor.active !== active) setActive(backMonitor.active);
      const c = canvas.current;
      if (!c || !backMonitor.active || backMonitor.version === seen) return;
      seen = backMonitor.version;
      const g = c.getContext('2d')!;
      img ??= g.createImageData(BACK_W, BACK_H);
      // WebGL rows run bottom-up; flip vertically and mirror horizontally.
      const src = backMonitor.pixels;
      const dst = img.data;
      for (let y = 0; y < BACK_H; y++) {
        const sy = BACK_H - 1 - y;
        for (let x = 0; x < BACK_W; x++) {
          const si = (sy * BACK_W + (BACK_W - 1 - x)) * 4;
          const di = (y * BACK_W + x) * 4;
          dst[di] = src[si];
          dst[di + 1] = src[si + 1];
          dst[di + 2] = src[si + 2];
          dst[di + 3] = 255;
        }
      }
      g.putImageData(img, 0, 0);
      g.lineCap = 'round';
      for (const l of backMonitor.guides) {
        g.strokeStyle = l.color;
        g.lineWidth = l.width;
        g.beginPath();
        l.pts.forEach(([x, y], i) => (i ? g.lineTo(x * BACK_W, y * BACK_H) : g.moveTo(x * BACK_W, y * BACK_H)));
        g.stroke();
      }
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [active]);
  if (!active) return null;
  return (
    <div className="pointer-events-none absolute bottom-24 left-3 lg:left-1/2 lg:-translate-x-1/2 overflow-hidden rounded-xl border-4 border-slate-900 bg-black shadow-2xl ring-1 ring-white/20">
      <canvas ref={canvas} width={BACK_W} height={BACK_H} className="block h-[180px] w-[288px] sm:h-[200px] sm:w-[320px]" />
      <div className="absolute top-1 left-2 rounded bg-black/55 px-1.5 text-[10px] font-semibold text-white">📷 {t('Rear camera', 'バックモニター')}</div>
      <div className="absolute right-0 bottom-0 left-0 bg-black/60 px-2 py-0.5 text-center text-[10px] text-amber-200">
        {t('Check around the car directly as well — the camera is an aid', '周囲の安全を直接確認してください')}
      </div>
    </div>
  );
}

import { Canvas } from '@react-three/fiber';
import * as THREE from 'three';
import type { SimulationEngine } from '../../simulation/engine/SimulationEngine';
import { QUALITY_PROFILES, useSettings } from '../../stores/settingsStore';
import { SimulationScene } from './SimulationScene';
import type { WheelAction } from '../../simulation/controls/GamepadControls';
import { HEAD_LOOK } from '../../simulation/controls/headLook';
import { useSimStore } from '../../stores/simStore';
import { useRealVehicles } from '../../simulation/vehicles/realVehicles';

/** Mouse drag = look around (driver view). */
const dragHandlers = (() => {
  let last: { x: number; y: number } | null = null;
  return {
    onPointerDown: (e: React.PointerEvent) => {
      if (useSimStore.getState().cameraMode !== 'driver' || e.button !== 0) return;
      last = { x: e.clientX, y: e.clientY };
      HEAD_LOOK.dragging = true;
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    },
    onPointerMove: (e: React.PointerEvent) => {
      if (!last) return;
      HEAD_LOOK.mouseYaw = Math.max(-2.6, Math.min(2.6, HEAD_LOOK.mouseYaw - (e.clientX - last.x) * 0.005));
      HEAD_LOOK.mousePitch = Math.max(-0.6, Math.min(0.5, HEAD_LOOK.mousePitch - (e.clientY - last.y) * 0.004));
      last = { x: e.clientX, y: e.clientY };
    },
    onPointerUp: () => {
      last = null;
      HEAD_LOOK.dragging = false;
    },
  };
})();

export function SimulationCanvas({ engine, onAction }: { engine: SimulationEngine; onAction?: (a: WheelAction) => void }) {
  const quality = useSettings((s) => s.quality);
  const profile = QUALITY_PROFILES[quality];
  // The realistic vehicle models load first (a second or two), so every car is built with them.
  const vehiclesReady = useRealVehicles();
  if (!vehiclesReady)
    return (
      <div className="absolute inset-0 grid place-items-center bg-slate-950 text-sm text-slate-300" role="status">
        Loading vehicles… / 車両を読み込み中…
      </div>
    );
  return (
    <div className="absolute inset-0" style={{ touchAction: 'none' }} {...dragHandlers} onPointerCancel={dragHandlers.onPointerUp}>
    <Canvas
      key={quality /* recreate the GL context when antialias/shadow settings change */}
      shadows={profile.shadows ? { type: THREE.PCFShadowMap } : false}
      dpr={[1, profile.maxDpr]}
      gl={{
        antialias: profile.antialias,
        powerPreference: 'high-performance',
        // Dev only: lets trailer.html copy frames for the release video (?capture).
        preserveDrawingBuffer: import.meta.env.DEV && location.search.includes('capture'),
      }}
      camera={{ fov: 62, near: 0.1, far: 1500, position: [0, 5, -10] }}
      onCreated={({ gl }) => {
        gl.toneMapping = THREE.ACESFilmicToneMapping;
        gl.toneMappingExposure = 1.0;
        if (import.meta.env.DEV) (window as unknown as { __gl?: THREE.WebGLRenderer }).__gl = gl;
      }}
      style={{ position: 'absolute', inset: 0 }}
    >
      <SimulationScene engine={engine} onAction={onAction} />
    </Canvas>
    </div>
  );
}

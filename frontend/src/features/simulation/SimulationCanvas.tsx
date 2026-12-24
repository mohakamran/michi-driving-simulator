import { useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { SimulationEngine } from '../../simulation/engine/SimulationEngine';
import { QUALITY_PROFILES, useSettings } from '../../stores/settingsStore';
import { SimulationScene } from './SimulationScene';
import type { WheelAction } from '../../simulation/controls/GamepadControls';
import { HEAD_LOOK } from '../../simulation/controls/headLook';
import { useSimStore } from '../../stores/simStore';
import { useRealVehicleProgress } from '../../simulation/vehicles/realVehicles';
import { realIdOf } from '../../simulation/vehicles/vehicleModel';
import { VEHICLES_BY_ID } from '../../simulation/vehicles/catalog';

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

/**
 * Keeps the drive smooth on any computer: when frames get slow the picture is drawn at a lower
 * resolution, and sharper again once there is time to spare.
 */
function AutoResolution({ max }: { max: number }) {
  const setDpr = useThree((s) => s.setDpr);
  const top = Math.min(max, Math.max(1, window.devicePixelRatio));
  const st = useRef({ dpr: top, frames: 0, time: 0, hold: 3 });
  useFrame((_, dt) => {
    const s = st.current;
    if (dt > 0.5) return; // tab was in the background
    s.frames++;
    s.time += dt;
    if (s.time < 1.5) return;
    const fps = s.frames / s.time;
    s.frames = s.time = 0;
    if (s.hold > 0) s.hold--;
    let next = s.dpr;
    if (fps < 42 && !(s.hold > 0 && fps > 25)) next = Math.max(0.7, s.dpr * (fps < 28 ? 0.75 : 0.87));
    else if (fps > 57 && s.hold === 0) next = Math.min(top, s.dpr * 1.1);
    if (Math.abs(next - s.dpr) < 0.02) return;
    // After going down, stay there a while, so the picture does not keep changing.
    s.hold = next < s.dpr ? 12 : 4;
    s.dpr = next;
    setDpr(next);
  });
  return null;
}

export function SimulationCanvas({ engine, onAction }: { engine: SimulationEngine; onAction?: (a: WheelAction) => void }) {
  const quality = useSettings((s) => s.quality);
  const profile = QUALITY_PROFILES[quality];
  // The vehicle models load first (about 3 MB, plus the detailed copy of your own vehicle), so every car is built with them.
  const model = VEHICLES_BY_ID[engine.scenario.vehicleId];
  const progress = useRealVehicleProgress(model && realIdOf(model));
  if (progress < 1)
    return (
      <div className="absolute inset-0 grid place-items-center bg-slate-950 text-sm text-slate-300" role="status">
        <div className="w-64 text-center">
          Loading vehicles… / 車両を読み込み中…
          <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-800">
            <div className="h-full rounded-full bg-brand-400 transition-[width]" style={{ width: `${Math.round(progress * 100)}%` }} />
          </div>
          <div className="mt-1 text-xs tabular-nums text-slate-400">{Math.round(progress * 100)}%</div>
        </div>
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
      <AutoResolution max={profile.maxDpr} />
      <SimulationScene engine={engine} onAction={onAction} />
    </Canvas>
    </div>
  );
}

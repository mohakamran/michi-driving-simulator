import { Canvas } from '@react-three/fiber';
import * as THREE from 'three';
import type { SimulationEngine } from '../../simulation/engine/SimulationEngine';
import { QUALITY_PROFILES, useSettings } from '../../stores/settingsStore';
import { SimulationScene } from './SimulationScene';

export function SimulationCanvas({ engine }: { engine: SimulationEngine }) {
  const quality = useSettings((s) => s.quality);
  const profile = QUALITY_PROFILES[quality];
  return (
    <Canvas
      key={quality /* recreate the GL context when antialias/shadow settings change */}
      shadows={profile.shadows ? { type: THREE.PCFShadowMap } : false}
      dpr={[1, profile.maxDpr]}
      gl={{ antialias: profile.antialias, powerPreference: 'high-performance' }}
      camera={{ fov: 62, near: 0.1, far: 1500, position: [0, 5, -10] }}
      onCreated={({ gl }) => {
        gl.toneMapping = THREE.ACESFilmicToneMapping;
        gl.toneMappingExposure = 1.0;
        if (import.meta.env.DEV) (window as unknown as { __gl?: THREE.WebGLRenderer }).__gl = gl;
      }}
      style={{ position: 'absolute', inset: 0 }}
    >
      <SimulationScene engine={engine} />
    </Canvas>
  );
}

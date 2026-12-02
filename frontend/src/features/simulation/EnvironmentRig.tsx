import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Environment, Lightformer, Sky, Stars } from '@react-three/drei';
import * as THREE from 'three';
import type { EnvironmentConfig } from '../../simulation/scenarios/types';

export interface LightingPreset {
  sky: boolean;
  sunDir: THREE.Vector3;
  sun: number;
  sunColor: string;
  hemi: number;
  hemiSky: string;
  hemiGround: string;
  fog: string;
  fogNear: number;
  fogFar: number;
  background: string;
  stars: boolean;
  turbidity: number;
  rayleigh: number;
  exposure: number;
  headlights: boolean;
  /** 0 = full daylight, 1 = full night (drives street lamps, windows). */
  night: number;
}

/** Visual lighting preset for a time of day × weather combination. */
export function lightingFor(env: EnvironmentConfig, drawDistance: number): LightingPreset {
  const base: Record<EnvironmentConfig['timeOfDay'], LightingPreset> = {
    day: {
      sky: true,
      sunDir: new THREE.Vector3(-0.45, 0.8, -0.35).normalize(),
      sun: 2.4,
      sunColor: '#fff4e0',
      hemi: 1.05,
      hemiSky: '#e3ecf7',
      hemiGround: '#6f6656',
      fog: '#d4dde6',
      fogNear: 140,
      fogFar: drawDistance * 0.75,
      background: '#cfdbe6',
      stars: false,
      turbidity: 5,
      rayleigh: 1.2,
      exposure: 1.0,
      headlights: false,
      night: 0,
    },
    dusk: {
      sky: true,
      sunDir: new THREE.Vector3(-0.92, 0.09, -0.38).normalize(),
      sun: 1.5,
      sunColor: '#ffad6b',
      hemi: 0.55,
      hemiSky: '#f1b48d',
      hemiGround: '#3b3040',
      fog: '#c99a86',
      fogNear: 110,
      fogFar: drawDistance * 0.7,
      background: '#c99a86',
      stars: false,
      turbidity: 9,
      rayleigh: 3,
      exposure: 1.05,
      headlights: true,
      night: 0.55,
    },
    night: {
      sky: false,
      sunDir: new THREE.Vector3(0.35, 0.85, 0.25).normalize(),
      sun: 0.3,
      sunColor: '#9fb4ff',
      hemi: 0.28,
      hemiSky: '#40507e',
      hemiGround: '#131318',
      fog: '#0b101c',
      fogNear: 70,
      fogFar: Math.min(drawDistance * 0.6, 520),
      background: '#070b16',
      stars: true,
      turbidity: 0,
      rayleigh: 0,
      exposure: 1.2,
      headlights: true,
      night: 1,
    },
  };
  const p = { ...base[env.timeOfDay] };
  if (env.weather === 'rain') {
    p.sky = false;
    p.stars = false;
    p.sun *= 0.22;
    p.hemi *= 0.8;
    p.hemiSky = env.timeOfDay === 'night' ? '#2c3442' : '#aeb6bf';
    p.fog = env.timeOfDay === 'night' ? '#0d1118' : env.timeOfDay === 'dusk' ? '#6e6a6c' : '#98a1a9';
    p.background = p.fog;
    p.fogNear = 30;
    p.fogFar = 300;
    p.headlights = true;
  } else if (env.weather === 'fog') {
    p.sky = false;
    p.stars = false;
    p.sun *= 0.35;
    p.fog = env.timeOfDay === 'night' ? '#1a1e26' : env.timeOfDay === 'dusk' ? '#a89a95' : '#c9cdd1';
    p.background = p.fog;
    p.fogNear = 4;
    p.fogFar = 85;
    p.headlights = true;
  }
  return p;
}

/** Sky, lights, fog, rain and the participant's headlights. */
export function EnvironmentRig(props: {
  preset: LightingPreset;
  weather: EnvironmentConfig['weather'];
  shadows: boolean;
  sunRef: React.RefObject<THREE.DirectionalLight | null>;
}) {
  const { preset, weather, shadows, sunRef } = props;
  const scene = useThree((s) => s.scene);
  const gl = useThree((s) => s.gl);
  const hemiRef = useRef<THREE.HemisphereLight>(null);

  useEffect(() => {
    scene.fog = new THREE.Fog(preset.fog, preset.fogNear, preset.fogFar);
    scene.background = preset.sky ? null : new THREE.Color(preset.background);
    gl.toneMappingExposure = preset.exposure;
    return () => {
      scene.fog = null;
      scene.background = null;
    };
  }, [scene, gl, preset]);

  useEffect(() => {
    const h = hemiRef.current;
    if (!h) return;
    h.color.set(preset.hemiSky);
    h.groundColor.set(preset.hemiGround);
    h.intensity = preset.hemi;
    const s = sunRef.current;
    if (s) {
      s.color.set(preset.sunColor);
      s.intensity = preset.sun;
    }
  }, [preset, sunRef]);

  const sunPos: [number, number, number] = [preset.sunDir.x * 100, preset.sunDir.y * 100, preset.sunDir.z * 100];
  const envIntensity = preset.night >= 1 ? 0.12 : preset.night > 0.3 ? 0.4 : 0.75;
  useEffect(() => {
    scene.environmentIntensity = envIntensity;
  }, [scene, envIntensity]);
  return (
    <>
      {/* Locally generated reflection environment (no downloaded HDRI): sky dome, sun strip and street-level fill. */}
      <Environment resolution={128} frames={1} background={false}>
        <mesh scale={100}>
          <sphereGeometry args={[1, 32, 16]} />
          <meshBasicMaterial color={preset.sky ? '#a9c4e0' : preset.background} side={THREE.BackSide} />
        </mesh>
        <Lightformer form="rect" intensity={preset.night >= 1 ? 0.3 : 3} color={preset.sunColor} position={[preset.sunDir.x * 50, Math.max(preset.sunDir.y, 0.2) * 50, preset.sunDir.z * 50]} scale={[30, 8, 1]} target={[0, 0, 0]} />
        <Lightformer form="rect" intensity={1.2} color={preset.hemiSky} position={[0, 40, 0]} rotation-x={Math.PI / 2} scale={[80, 80, 1]} />
        <Lightformer form="rect" intensity={0.5} color="#8a8478" position={[0, -10, 0]} rotation-x={-Math.PI / 2} scale={[80, 80, 1]} />
        <Lightformer form="ring" intensity={0.8} color="#d9dde2" position={[40, 6, 0]} rotation-y={-Math.PI / 2} scale={[12, 12, 1]} />
      </Environment>
      {preset.sky && (
        <Sky distance={4500} sunPosition={sunPos} turbidity={preset.turbidity} rayleigh={preset.rayleigh} mieCoefficient={0.004} mieDirectionalG={0.85} />
      )}
      {preset.stars && <Stars radius={700} depth={80} count={2500} factor={5} saturation={0} fade speed={0} />}
      <hemisphereLight ref={hemiRef} args={[preset.hemiSky, preset.hemiGround, preset.hemi]} />
      <directionalLight
        ref={sunRef}
        intensity={preset.sun}
        color={preset.sunColor}
        castShadow={shadows}
        shadow-camera-left={-55}
        shadow-camera-right={55}
        shadow-camera-top={55}
        shadow-camera-bottom={-55}
        shadow-camera-near={10}
        shadow-camera-far={260}
        shadow-bias={-0.0004}
        shadow-normalBias={0.04}
      />
      {weather === 'rain' && <Rain />}
    </>
  );
}

/** Falling rain streaks in a box that follows the camera. */
function Rain({ count = 2600, box = 60, height = 28 }) {
  const camera = useThree((s) => s.camera);
  const { geometry, base } = useMemo(() => {
    const base = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      base[i * 3] = Math.random() * box;
      base[i * 3 + 1] = Math.random() * height;
      base[i * 3 + 2] = Math.random() * box;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 6), 3));
    return { geometry, base };
  }, [count, box, height]);
  const material = useMemo(() => new THREE.LineBasicMaterial({ color: '#b9c6d3', transparent: true, opacity: 0.45, depthWrite: false }), []);
  useEffect(() => () => geometry.dispose(), [geometry]);

  useFrame((_, dt) => {
    const pos = geometry.attributes.position as THREE.BufferAttribute;
    const arr = pos.array as Float32Array;
    const cx = camera.position.x;
    const cz = camera.position.z;
    const fall = Math.min(dt, 0.05) * 16;
    const wrap = (v: number, c: number) => ((((v - c) % box) + box) % box) + c - box / 2;
    for (let i = 0; i < count; i++) {
      let y = base[i * 3 + 1] - fall;
      if (y < 0) y += height;
      base[i * 3 + 1] = y;
      const x = wrap(base[i * 3], cx);
      const z = wrap(base[i * 3 + 2], cz);
      arr[i * 6] = x;
      arr[i * 6 + 1] = y;
      arr[i * 6 + 2] = z;
      arr[i * 6 + 3] = x + 0.05;
      arr[i * 6 + 4] = y - 0.55;
      arr[i * 6 + 5] = z + 0.02;
    }
    pos.needsUpdate = true;
  });
  return <lineSegments geometry={geometry} material={material} frustumCulled={false} />;
}

import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Environment, Lightformer, Sky, Stars } from '@react-three/drei';
import * as THREE from 'three';
import { envDarkness, envIntensity, envStreetLights, isDaylight, type EnvironmentConfig } from '../../simulation/scenarios/types';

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
  /** Street-lamp output multiplier (0 = off, 1 = standard, 2 = bright). */
  lamps: number;
  /** Fewer, dimmer stars (evening twilight). */
  starsFaint?: boolean;
  /** Daylight gradient sky: zenith and horizon colours (replaces the physical sky shader by day). */
  zenith?: string;
  horizon?: string;
}

/** Visual lighting preset for a time of day × weather combination. */
export function lightingFor(env: EnvironmentConfig, drawDistance: number): LightingPreset {
  const base: Record<EnvironmentConfig['timeOfDay'], LightingPreset> = {
    morning: {
      // Low sun in the east (+X): long shadows, crisp pale-blue sky.
      sky: true,
      sunDir: new THREE.Vector3(0.86, 0.3, -0.25).normalize(),
      sun: 2.0,
      sunColor: '#ffe6c4',
      hemi: 0.9,
      hemiSky: '#d8e6f6',
      hemiGround: '#64604f',
      fog: '#e6e4dc',
      fogNear: 150,
      fogFar: drawDistance * 0.8,
      background: '#cfe0f0',
      zenith: '#3f7fc6',
      horizon: '#f0e6d8',
      stars: false,
      turbidity: 2.6,
      rayleigh: 1.5,
      exposure: 1.0,
      headlights: false,
      night: 0,
      lamps: 0,
    },
    day: {
      // Midday under a clear blue sky.
      sky: true,
      sunDir: new THREE.Vector3(-0.42, 0.72, -0.55).normalize(),
      sun: 2.4,
      sunColor: '#fff6e6',
      hemi: 1.05,
      hemiSky: '#dce9f8',
      hemiGround: '#6f6656',
      fog: '#c9dcef',
      fogNear: 160,
      fogFar: drawDistance * 0.8,
      background: '#bcd4ec',
      zenith: '#2563b8',
      horizon: '#cfe2f4',
      stars: false,
      turbidity: 2.2,
      rayleigh: 0.9,
      exposure: 1.0,
      headlights: false,
      night: 0,
      lamps: 0,
    },
    afternoon: {
      // Lower, warmer sun in the west-southwest.
      sky: true,
      sunDir: new THREE.Vector3(-0.8, 0.4, 0.42).normalize(),
      sun: 2.2,
      sunColor: '#ffe0b0',
      hemi: 0.95,
      hemiSky: '#e2e6ef',
      hemiGround: '#6e6250',
      fog: '#e2dccd',
      fogNear: 140,
      fogFar: drawDistance * 0.75,
      background: '#d6d9df',
      zenith: '#336fba',
      horizon: '#eadfcc',
      stars: false,
      turbidity: 4,
      rayleigh: 1.4,
      exposure: 1.0,
      headlights: false,
      night: 0,
      lamps: 0,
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
      lamps: 0,
    },
    night: {
      // Moonlight and sky glow only: the street is lit by its lamps, windows and headlights.
      sky: false,
      sunDir: new THREE.Vector3(0.35, 0.85, 0.25).normalize(),
      sun: 0.1,
      sunColor: '#9fb4ff',
      hemi: 0.085,
      hemiSky: '#34406a',
      hemiGround: '#0c0c10',
      fog: '#0b101c',
      fogNear: 70,
      fogFar: Math.min(drawDistance * 0.6, 520),
      background: '#070b16',
      stars: true,
      turbidity: 0,
      rayleigh: 0,
      exposure: 1.05,
      headlights: true,
      night: 1,
      lamps: 0,
    },
  };
  const p = { ...base[env.timeOfDay] };
  const k = envIntensity(env);
  p.lamps = isDaylight(env.timeOfDay) ? 0 : 2 * envStreetLights(env);
  // ── Darkness (dusk / night): 0 = light (bright moon, late twilight), 1 = pitch dark. 0.5 is the original look.
  if (!isDaylight(env.timeOfDay)) {
    const d = envDarkness(env);
    const f = nightLight(d); // light multiplier: 1.45 .. 0.35 (1.0 at 0.5)
    p.hemi *= f;
    p.sun *= f;
    p.exposure *= 0.85 + 0.3 * (1 - d);
    p.fog = shade(p.fog, f);
    p.background = shade(p.background, f);
    p.hemiSky = shade(p.hemiSky, Math.sqrt(f));
    p.fogFar *= 0.75 + 0.5 * (1 - d);
    if (env.timeOfDay === 'dusk') {
      p.night = 0.3 + 0.5 * d;
      p.sky = d < 0.8;
      // Evening: the first stars come out above the afterglow.
      p.stars = d >= 0.25;
      p.starsFaint = true;
    } else p.stars = d > 0.25;
  }
  if (env.weather === 'rain') {
    p.sky = false;
    p.stars = false;
    p.sun *= 0.35 - 0.25 * k;
    p.hemi *= 0.9 - 0.2 * k;
    p.hemiSky = env.timeOfDay === 'night' ? '#2c3442' : '#aeb6bf';
    const fog = env.timeOfDay === 'night' ? '#0d1118' : env.timeOfDay === 'dusk' ? '#6e6a6c' : '#98a1a9';
    p.fog = isDaylight(env.timeOfDay) ? fog : shade(fog, nightLight(envDarkness(env)));
    p.background = p.fog;
    p.fogNear = 50 - 40 * k;
    p.fogFar = 480 - 360 * k; // 480 m in drizzle .. 120 m in a downpour (300 m at the default)
    p.headlights = true;
  } else if (env.weather === 'snow') {
    p.sky = false;
    p.stars = false;
    p.sun *= 0.4 - 0.25 * k;
    p.hemi *= isDaylight(env.timeOfDay) ? 1.15 : 1.05;
    p.hemiSky = env.timeOfDay === 'night' ? '#3a4458' : '#e8edf3';
    p.hemiGround = env.timeOfDay === 'night' ? '#2a2e36' : '#d9dee6';
    const fog = env.timeOfDay === 'night' ? '#1b2029' : env.timeOfDay === 'dusk' ? '#9c9aa3' : '#dfe4ea';
    p.fog = isDaylight(env.timeOfDay) ? fog : shade(fog, nightLight(envDarkness(env)));
    p.background = p.fog;
    p.fogNear = 30 - 25 * k;
    p.fogFar = 360 - 300 * k; // 360 m in light snow .. 60 m in a blizzard
    p.headlights = true;
  } else if (env.weather === 'fog') {
    p.sky = false;
    p.stars = false;
    p.sun *= 0.35;
    const fog = env.timeOfDay === 'night' ? '#1a1e26' : env.timeOfDay === 'dusk' ? '#a89a95' : '#c9cdd1';
    p.fog = isDaylight(env.timeOfDay) ? fog : shade(fog, nightLight(envDarkness(env)));
    p.background = p.fog;
    p.fogNear = 8 - 7 * k;
    p.fogFar = Math.max(28, 170 - 170 * k); // 170 m thin .. 28 m thick (85 m at the default)
    p.headlights = true;
  }
  return p;
}

/** Light multiplier for a darkness setting: 1.45 (lighter) .. 0.35 (pitch dark), 1.0 at the default 0.5. */
const nightLight = (d: number) => 1.45 - 1.1 * d;

/** Scale a hex colour's brightness (f > 1 lightens, < 1 darkens). */
function shade(hex: string, f: number): string {
  const c = new THREE.Color(hex);
  if (f >= 1) c.lerp(new THREE.Color('#ffffff'), Math.min(0.5, (f - 1) * 0.35));
  else c.multiplyScalar(f);
  return `#${c.getHexString()}`;
}

/** Sky, lights, fog, rain / snow and the participant's headlights. */
export function EnvironmentRig(props: {
  preset: LightingPreset;
  weather: EnvironmentConfig['weather'];
  /** Rain / snow strength 0..1. */
  intensity: number;
  shadows: boolean;
  /** Real street lights are off (low graphics): give the night streets an even lamp glow instead. */
  flatLamps?: boolean;
  sunRef: React.RefObject<THREE.DirectionalLight | null>;
}) {
  const { preset, weather, intensity, shadows, flatLamps, sunRef } = props;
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
    if (flatLamps && preset.night > 0.3) {
      h.color.set('#b9b6b8');
      h.groundColor.set('#6d6456');
      h.intensity += 0.55 * preset.night;
    }
    const s = sunRef.current;
    if (s) {
      s.color.set(preset.sunColor);
      s.intensity = preset.sun;
    }
  }, [preset, sunRef, flatLamps]);

  const sunPos: [number, number, number] = [preset.sunDir.x * 100, preset.sunDir.y * 100, preset.sunDir.z * 100];
  const envIntensity = preset.night >= 1 ? 0.035 : preset.night > 0.3 ? 0.3 : 0.75;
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
      {preset.sky && preset.zenith && <GradientSky zenith={preset.zenith} horizon={preset.horizon ?? preset.fog} />}
      {preset.sky && !preset.zenith && <Sky distance={4500} sunPosition={sunPos} turbidity={preset.turbidity} rayleigh={preset.rayleigh} mieCoefficient={0.004} mieDirectionalG={0.85} />}
      {preset.stars && (preset.starsFaint ? <Stars radius={700} depth={60} count={900} factor={3} saturation={0} fade speed={0} /> : <Stars radius={700} depth={80} count={2500} factor={5} saturation={0} fade speed={0} />)}
      {preset.sky && preset.night < 0.5 && <SunDisc dir={preset.sunDir} color={preset.sunColor} />}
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
      {weather === 'rain' && <Rain key={`r${Math.round(intensity * 20)}`} count={Math.round(700 + 4300 * intensity)} />}
      {weather === 'snow' && <Snow key={`s${Math.round(intensity * 20)}`} count={Math.round(800 + 5200 * intensity)} />}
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

/** Soft round flake sprite, drawn once on a canvas (no image files). */
function flakeTexture(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.45, 'rgba(255,255,255,0.85)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 32, 32);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Falling snowflakes: slow, drifting and swaying, in a box that follows the camera. */
function Snow({ count = 3000, box = 70, height = 26 }) {
  const camera = useThree((s) => s.camera);
  const { geometry, base, phase } = useMemo(() => {
    const base = new Float32Array(count * 3);
    const phase = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      base[i * 3] = Math.random() * box;
      base[i * 3 + 1] = Math.random() * height;
      base[i * 3 + 2] = Math.random() * box;
      phase[i] = Math.random() * Math.PI * 2;
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    return { geometry, base, phase };
  }, [count, box, height]);
  const material = useMemo(
    () =>
      new THREE.PointsMaterial({
        map: flakeTexture(),
        color: '#ffffff',
        size: 0.17,
        sizeAttenuation: true,
        transparent: true,
        opacity: 0.95,
        depthWrite: false,
        fog: true,
      }),
    [],
  );
  useEffect(
    () => () => {
      geometry.dispose();
      material.map?.dispose();
      material.dispose();
    },
    [geometry, material],
  );
  const time = useRef(0);
  useFrame((_, dt) => {
    const step = Math.min(dt, 0.05);
    time.current += step;
    const pos = geometry.attributes.position as THREE.BufferAttribute;
    const arr = pos.array as Float32Array;
    const cx = camera.position.x;
    const cz = camera.position.z;
    const wrap = (v: number, c: number) => ((((v - c) % box) + box) % box) + c - box / 2;
    const tt = time.current;
    for (let i = 0; i < count; i++) {
      let y = base[i * 3 + 1] - step * (1.0 + (i % 7) * 0.08);
      if (y < 0) y += height;
      base[i * 3 + 1] = y;
      base[i * 3] += step * 0.35; // light breeze
      const sway = Math.sin(tt * 1.3 + phase[i]) * 0.35;
      arr[i * 3] = wrap(base[i * 3] + sway, cx);
      arr[i * 3 + 1] = y;
      arr[i * 3 + 2] = wrap(base[i * 3 + 2] + Math.cos(tt * 0.9 + phase[i]) * 0.25, cz);
    }
    pos.needsUpdate = true;
  });
  return <points geometry={geometry} material={material} frustumCulled={false} />;
}

/** A bright sun disc with a soft glow, far along the sun direction (clear skies only). */
function SunDisc({ dir, color }: { dir: THREE.Vector3; color: string }) {
  const camera = useThree((s) => s.camera);
  const ref = useRef<THREE.Sprite>(null);
  const material = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d')!;
    const grad = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.12, 'rgba(255,255,250,1)');
    grad.addColorStop(0.18, 'rgba(255,245,220,0.55)');
    grad.addColorStop(0.45, 'rgba(255,235,200,0.12)');
    grad.addColorStop(1, 'rgba(255,230,190,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 256, 256);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return new THREE.SpriteMaterial({ map: tex, color, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, toneMapped: false, transparent: true });
  }, [color]);
  useEffect(() => () => material.dispose(), [material]);
  useFrame(() => {
    const s = ref.current;
    if (!s) return;
    // Stay at a fixed distance from the camera so the sun never gets closer as you drive.
    s.position.copy(camera.position).addScaledVector(dir, 1100);
  });
  return <sprite ref={ref} material={material} scale={[200, 200, 1]} renderOrder={-1} />;
}

/** Clear daylight sky: deep blue overhead fading to a pale horizon, centred on the camera. */
function GradientSky({ zenith, horizon }: { zenith: string; horizon: string }) {
  const camera = useThree((s) => s.camera);
  const ref = useRef<THREE.Mesh>(null);
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        side: THREE.BackSide,
        depthWrite: false,
        fog: false,
        toneMapped: false,
        uniforms: { top: { value: new THREE.Color(zenith) }, bottom: { value: new THREE.Color(horizon) } },
        vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
        fragmentShader:
          'uniform vec3 top; uniform vec3 bottom; varying vec3 vDir; void main(){ float h = clamp(vDir.y, 0.0, 1.0); float t = pow(h, 0.35); gl_FragColor = vec4(mix(bottom, top, t), 1.0);\n#include <colorspace_fragment>\n}',
      }),
    [zenith, horizon],
  );
  useEffect(() => () => material.dispose(), [material]);
  useFrame(() => ref.current?.position.copy(camera.position));
  return (
    <mesh ref={ref} material={material} renderOrder={-2} frustumCulled={false}>
      <sphereGeometry args={[1200, 32, 16]} />
    </mesh>
  );
}

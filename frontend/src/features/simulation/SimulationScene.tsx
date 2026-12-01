import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Sky } from '@react-three/drei';
import * as THREE from 'three';
import type { SimulationEngine } from '../../simulation/engine/SimulationEngine';
import { buildWorld } from '../../simulation/world/buildWorld';
import { buildCarModel } from '../../simulation/vehicles/carModel';
import { CameraRig } from '../../simulation/cameras/CameraRig';
import { speedOf } from '../../simulation/physics/vehicleDynamics';
import { useSimStore } from '../../stores/simStore';
import { QUALITY_PROFILES, useSettings } from '../../stores/settingsStore';
import { MS_TO_KMH, lerp, wrapAngle } from '../../utils/math';

const SUN_DIR = new THREE.Vector3(-0.45, 0.8, -0.35).normalize();

/**
 * Bridges the headless SimulationEngine to Three.js. Each frame it advances the
 * engine by the real elapsed time, interpolates the vehicle pose between fixed
 * steps, and updates the car model, signals, camera and shadow light. React
 * state is touched only at ~10 Hz for the HUD.
 */
export function SimulationScene({ engine }: { engine: SimulationEngine }) {
  const quality = useSettings((s) => s.quality);
  const profile = QUALITY_PROFILES[quality];
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const scene = useThree((s) => s.scene);

  const world = useMemo(() => buildWorld(engine, { shadows: profile.shadows }), [engine, profile.shadows]);
  useEffect(() => () => world.dispose(), [world]);

  const car = useMemo(() => buildCarModel(engine.params, '#c9d6e3', { interior: true, lights: true }), [engine]);
  const rig = useMemo(() => new CameraRig(engine.params), [engine]);
  const sunRef = useRef<THREE.DirectionalLight>(null);
  const hudTimer = useRef(0);
  const fpsAcc = useRef({ frames: 0, time: 0, fps: 0 });

  useEffect(() => {
    scene.fog = new THREE.Fog('#d4dde6', 140, profile.drawDistance * 0.75);
    camera.far = profile.drawDistance + 400;
    camera.updateProjectionMatrix();
    return () => {
      scene.fog = null;
    };
  }, [scene, camera, profile.drawDistance]);

  useEffect(() => {
    const sun = sunRef.current;
    if (!sun) return;
    sun.shadow.mapSize.set(profile.shadowMapSize, profile.shadowMapSize);
    sun.shadow.map?.dispose();
    sun.shadow.map = null;
  }, [profile.shadowMapSize]);

  useEffect(() => {
    const unsub = engine.events.subscribe((e) => useSimStore.getState().pushEvent(e));
    return unsub;
  }, [engine]);

  useFrame((_, delta) => {
    const ui = useSimStore.getState();
    engine.setPaused(ui.phase !== 'driving');
    const alpha = engine.advance(delta);
    const v = engine.vehicle;
    const pp = engine.prevPose;
    const x = lerp(pp.x, v.pos.x, alpha);
    const z = lerp(pp.z, v.pos.z, alpha);
    const yaw = pp.yaw + wrapAngle(v.yaw - pp.yaw) * alpha;

    // Car model.
    car.root.position.set(x, v.height, z);
    car.root.rotation.y = yaw;
    car.body.rotation.set(-v.pitch, 0, v.roll);
    for (const w of car.wheels) w.mesh.rotation.x = w.front ? v.wheelSpinFront : v.wheelSpinRear;
    for (const p of car.frontWheelPivots) p.rotation.y = v.steerAngle;
    if (car.steeringWheel) car.steeringWheel.rotation.z = -v.steerAngle * 14;
    if (car.brakeLights) car.brakeLights.emissiveIntensity = v.appliedBrake > 0.05 ? 2.2 : 0.25;
    if (car.reverseLights) car.reverseLights.emissiveIntensity = v.gear === 'R' ? 2 : 0;

    world.update(engine.simTime);

    // Camera.
    if (rig.mode !== ui.cameraMode) {
      rig.mode = ui.cameraMode;
      rig.snap();
    }
    rig.update(camera, { x, y: v.height, z, yaw, pitch: v.pitch, roll: v.roll, speed: speedOf(v), direction: v.gear === 'D' ? 1 : -1 }, delta);

    // Shadow light follows the car so a small shadow frustum covers the view.
    const sun = sunRef.current;
    if (sun) {
      sun.position.set(x + SUN_DIR.x * 120, SUN_DIR.y * 120, z + SUN_DIR.z * 120);
      sun.target.position.set(x, 0, z);
      sun.target.updateMatrixWorld();
    }

    // FPS + HUD at ~10 Hz.
    const f = fpsAcc.current;
    f.frames++;
    f.time += delta;
    if (f.time >= 0.5) {
      f.fps = f.frames / f.time;
      f.frames = 0;
      f.time = 0;
    }
    hudTimer.current += delta;
    if (hudTimer.current >= 0.1) {
      hudTimer.current = 0;
      const loc = engine.location;
      const road = loc.roadId ? engine.network.road(loc.roadId).def.name : null;
      const latest = engine.telemetry.latest;
      ui.setHud({
        speedKmh: speedOf(v) * MS_TO_KMH,
        limitKmh: loc.speedLimitKmh,
        gear: v.gear,
        simTime: engine.simTime,
        distanceM: v.odometer,
        damagePct: engine.damage,
        collisions: engine.collisionCount,
        sinceCollisionS: engine.simTime - engine.lastCollisionTime,
        locationLabel:
          loc.kind === 'intersection'
            ? `Intersection ${loc.intersectionId}`
            : loc.kind === 'road'
              ? road ?? ''
              : loc.kind === 'sidewalk'
                ? `Sidewalk — ${road}`
                : loc.kind === 'parking_lot'
                  ? 'Car park'
                  : 'Off road',
        lane: loc.lane,
        control: engine.upcomingControl(),
        fps: f.fps,
        steer: engine.shaper.out.steer,
        throttle: engine.shaper.out.throttle,
        brake: engine.shaper.out.brake,
        handbrake: engine.shaper.out.handbrake,
        pos: { x: v.pos.x, z: v.pos.z },
        headingDeg: latest?.heading_deg ?? 0,
        samples: engine.telemetry.samples.length,
      });
    }
  });

  return (
    <>
      <Sky distance={4500} sunPosition={[SUN_DIR.x * 100, SUN_DIR.y * 100, SUN_DIR.z * 100]} turbidity={5} rayleigh={1.2} mieCoefficient={0.004} mieDirectionalG={0.85} />
      <hemisphereLight args={['#e3ecf7', '#6f6656', 1.05]} />
      <directionalLight
        ref={sunRef}
        intensity={2.4}
        color="#fff4e0"
        castShadow={profile.shadows}
        shadow-camera-left={-55}
        shadow-camera-right={55}
        shadow-camera-top={55}
        shadow-camera-bottom={-55}
        shadow-camera-near={10}
        shadow-camera-far={260}
        shadow-bias={-0.0004}
        shadow-normalBias={0.04}
      />
      <primitive object={world.root} />
      <primitive object={car.root} />
    </>
  );
}

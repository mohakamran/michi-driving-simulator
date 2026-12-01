import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Bloom, EffectComposer, ToneMapping } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';
import * as THREE from 'three';
import type { SimulationEngine } from '../../simulation/engine/SimulationEngine';
import { buildWorld } from '../../simulation/world/buildWorld';
import { buildCarModel } from '../../simulation/vehicles/carModel';
import { TrafficRenderer } from '../../simulation/world/TrafficRenderer';
import { PedestrianRenderer } from '../../simulation/world/PedestrianRenderer';
import { CameraRig } from '../../simulation/cameras/CameraRig';
import { speedOf } from '../../simulation/physics/vehicleDynamics';
import { useSimStore } from '../../stores/simStore';
import { QUALITY_PROFILES, useSettings } from '../../stores/settingsStore';
import { MS_TO_KMH, lerp, wrapAngle } from '../../utils/math';
import { EnvironmentRig, lightingFor } from './EnvironmentRig';

/**
 * Bridges the headless SimulationEngine to Three.js. Each frame it advances the
 * engine by the real elapsed time, interpolates poses between fixed steps, and
 * updates the car, traffic, pedestrians, signals, camera and lights. React
 * state is touched only at ~10 Hz for the HUD.
 */
export function SimulationScene({ engine }: { engine: SimulationEngine }) {
  const quality = useSettings((s) => s.quality);
  const profile = QUALITY_PROFILES[quality];
  const environment = useSimStore((s) => s.environment);
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const preset = useMemo(() => lightingFor(environment, profile.drawDistance), [environment, profile.drawDistance]);

  const world = useMemo(() => buildWorld(engine, { shadows: profile.shadows }), [engine, profile.shadows]);
  useEffect(() => () => world.dispose(), [world]);
  useEffect(() => world.setEnvironment(environment), [world, environment]);

  const traffic = useMemo(() => new TrafficRenderer(engine.traffic, profile.shadows), [engine, profile.shadows]);
  const peds = useMemo(() => new PedestrianRenderer(engine.pedestrians, profile.shadows), [engine, profile.shadows]);

  const car = useMemo(
    () => buildCarModel(engine.params, '#c9d6e3', { interior: true, lights: true, driverEye: engine.params.driverEye }),
    [engine],
  );
  // Headlight beam (a real spot light, only at night / in poor weather).
  const headlight = useMemo(() => {
    const l = new THREE.SpotLight('#fff3d6', 0, 90, 0.55, 0.6, 1);
    l.position.set(0, 0.8, engine.params.bodyCentreOffset + engine.params.length / 2);
    l.target.position.set(0, 0, 30);
    car.root.add(l);
    car.root.add(l.target);
    return l;
  }, [car, engine]);

  const rig = useMemo(() => new CameraRig(engine.params), [engine]);
  const sunRef = useRef<THREE.DirectionalLight>(null);
  const hudTimer = useRef(0);
  const fpsAcc = useRef({ frames: 0, time: 0, fps: 0 });

  useEffect(() => {
    camera.far = profile.drawDistance + 400;
    camera.updateProjectionMatrix();
  }, [camera, profile.drawDistance]);

  useEffect(() => {
    const sun = sunRef.current;
    if (!sun) return;
    sun.shadow.mapSize.set(profile.shadowMapSize, profile.shadowMapSize);
    sun.shadow.map?.dispose();
    sun.shadow.map = null;
  }, [profile.shadowMapSize]);

  useEffect(() => {
    return engine.events.subscribe((e) => {
      const ui = useSimStore.getState();
      ui.pushEvent(e);
      if (e.type === 'penalty' && engine.scenario.rules.feedback === 'notice') {
        ui.pushNotice({
          ruleJa: String(e.data.rule_ja),
          ruleEn: String(e.data.rule_en),
          points: Number(e.data.points),
          fineJpy: e.data.fine_jpy === null ? null : Number(e.data.fine_jpy),
          detail: String(e.data.detail ?? ''),
        });
      }
    });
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
    const blink = Math.floor(engine.simTime * 2.5) % 2 === 0;

    // Participant car.
    car.root.position.set(x, v.height, z);
    car.root.rotation.y = yaw;
    car.body.rotation.set(-v.pitch, 0, v.roll);
    for (const w of car.wheels) w.mesh.rotation.x = w.front ? v.wheelSpinFront : v.wheelSpinRear;
    for (const p of car.frontWheelPivots) p.rotation.y = v.steerAngle;
    if (car.steeringWheel) car.steeringWheel.rotation.z = -v.steerAngle * 14;
    if (car.brakeLights) car.brakeLights.emissiveIntensity = v.appliedBrake > 0.05 ? 3 : preset.night > 0.3 ? 1.2 : 0.25;
    if (car.reverseLights) car.reverseLights.emissiveIntensity = v.gear === 'R' ? 2 : 0;
    car.blinkers.left.emissiveIntensity = engine.indicator === 'left' && blink ? 3 : 0;
    car.blinkers.right.emissiveIntensity = engine.indicator === 'right' && blink ? 3 : 0;
    car.headLights.emissiveIntensity = preset.headlights ? 3 : 0.25;
    headlight.intensity = preset.headlights ? 26 : 0;

    world.update(engine.simTime);
    traffic.update(alpha, engine.simTime, preset.night);
    peds.rain = ui.environment.weather === 'rain';
    peds.update(alpha);

    // Camera.
    if (rig.mode !== ui.cameraMode) {
      rig.mode = ui.cameraMode;
      rig.snap();
    }
    rig.update(camera, { x, y: v.height, z, yaw, pitch: v.pitch, roll: v.roll, speed: speedOf(v), direction: v.gear === 'D' ? 1 : -1 }, delta);

    // Shadow light follows the car so a small shadow frustum covers the view.
    const sun = sunRef.current;
    if (sun) {
      const d = preset.sunDir;
      sun.position.set(x + d.x * 120, d.y * 120, z + d.z * 120);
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
      const route = engine.route;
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
              ? (road ?? '')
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
        indicator: engine.indicator,
        penaltyPoints: engine.penalties.points,
        finesJpy: engine.penalties.fines,
        nav:
          route && engine.destination
            ? {
                manoeuvre: route.next.manoeuvre,
                distanceM: route.next.distanceM,
                roadName: route.next.roadName,
                remainingM: route.remainingM,
                destination: engine.destination.name,
              }
            : null,
      });
      if (!engine.destination && ui.destinationId) ui.setDestinationId(null);
    }
  });

  return (
    <>
      <EnvironmentRig preset={preset} weather={environment.weather} shadows={profile.shadows} sunRef={sunRef} />
      <primitive object={world.root} />
      <primitive object={traffic.root} />
      <primitive object={peds.root} />
      <primitive object={car.root} />
      {quality !== 'low' && (
        <EffectComposer multisampling={profile.antialias ? 4 : 0}>
          <Bloom mipmapBlur luminanceThreshold={1.0} luminanceSmoothing={0.2} intensity={preset.night > 0.3 ? 0.9 : 0.45} />
          <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
        </EffectComposer>
      )}
    </>
  );
}

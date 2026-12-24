import { guideGap } from '../../simulation/telemetry/monitors';
import { computeReward } from '../../simulation/missions/missions';
import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { Bloom, EffectComposer, ToneMapping } from '@react-three/postprocessing';
import { ToneMappingMode } from 'postprocessing';
import * as THREE from 'three';
import { tr } from '../../i18n';
import { placeName } from '../../i18n/placeNames';
import type { SimulationEngine } from '../../simulation/engine/SimulationEngine';
import { addMissingCabin, driverEyeOf, windowBounds } from '../../simulation/vehicles/lightCabin';
import { driverSpec, instructorSpec, motoristSpec, RiderRenderer, type RiderPose } from '../../simulation/world/RiderRenderer';
import { TREE_WIND } from '../../simulation/world/trees';
import { buildWorld } from '../../simulation/world/buildWorld';
import { buildVehicleModel } from '../../simulation/vehicles/vehicleModel';
import { showExterior } from '../../simulation/vehicles/carModel';
import { speak, stopSpeaking } from './voice';
import { buildRiderView } from '../../simulation/vehicles/riderView';
import { pedal, type BikeKind } from '../../simulation/vehicles/bikeModel';
import { drawNavMap } from './Minimap';
import { CarInterior } from '../../simulation/vehicles/interior';
import { VEHICLES_BY_ID } from '../../simulation/vehicles/catalog';
import { TrafficRenderer } from '../../simulation/world/TrafficRenderer';
import { FootRenderer } from '../../simulation/world/FootRenderer';
import { CrowdRenderer, loadOwnBody } from '../../simulation/world/PeopleRenderer';
import { PoliceRenderer } from '../../simulation/world/PoliceRenderer';
import { ENGINE_OF, engineOfStyle } from './engineVoice';
import { SoundSystem, type SoundFrame } from './sound';
import { WheelInput, type WheelAction } from '../../simulation/controls/GamepadControls';
import { CameraRig } from '../../simulation/cameras/CameraRig';
import { hornHeld } from '../../simulation/controls/horn';
import { HEAD_LOOK, headTarget } from '../../simulation/controls/headLook';
import { speedOf } from '../../simulation/physics/vehicleDynamics';
import { useSimStore } from '../../stores/simStore';
import { QUALITY_PROFILES, useSettings } from '../../stores/settingsStore';
import { MS_TO_KMH, lerp, wrapAngle } from '../../utils/math';
import { EnvironmentRig, lightingFor } from './EnvironmentRig';
import { SkidMarks } from './SkidMarks';
import { BACK_H, BACK_W, backMonitor, computeGuides, makeBackCamera } from './BackMonitor';
import { SituationRenderer } from '../../simulation/world/SituationRenderer';
import { playNote } from './uiSound';
import { Coach, type Line } from '../../simulation/lessons/coach';
import { promptForConditions, promptForEvent } from './drivePrompts';
import { envIntensity } from '../../simulation/scenarios/types';

/**
 * Bridges the headless SimulationEngine to Three.js. Each frame it advances the
 * engine by the real elapsed time, interpolates poses between fixed steps, and
 * updates the car, traffic, pedestrians, signals, camera and lights. React
 * state is touched only at ~10 Hz for the HUD.
 */
/** How far other vehicles are drawn (m); people half as far. */
const VIEW_RANGE = { low: 160, medium: 240, high: 320 };
const viewDir = new THREE.Vector3();
/** An extra view (mirror, reversing camera): the shadow map of the main view is reused, not drawn again. */
function renderExtra(gl: THREE.WebGLRenderer, scene: THREE.Object3D, cam: THREE.Camera): void {
  gl.shadowMap.autoUpdate = false;
  gl.render(scene, cam);
  gl.shadowMap.autoUpdate = true;
}
const NAV_GLYPH: Record<string, string> = { left: '↰', right: '↱', straight: '↑', arrive: '◎', u_turn: '⤺' };
const formatSimClock = (t: number) => `${String(Math.floor(t / 60)).padStart(2, '0')}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

/**
 * Hide or show the mouse pointer. Browsers look at the pointer's style only when the mouse moves or the
 * element under it changes, so a sheet is laid over the page for a moment to make them look at once; the
 * Mac app hides the pointer itself.
 */
function hidePointer(hide: boolean): void {
  document.documentElement.classList.toggle('michi-hide-cursor', hide);
  (window as unknown as { webkit?: { messageHandlers?: { cursor?: { postMessage(v: boolean): void } } } }).webkit?.messageHandlers?.cursor?.postMessage(hide);
  if (!hide) return;
  const sheet = document.createElement('div');
  sheet.style.cssText = 'position:fixed;inset:0;z-index:2147483647';
  document.documentElement.append(sheet);
  setTimeout(() => sheet.remove(), 150);
}

export function SimulationScene({ engine, onAction }: { engine: SimulationEngine; onAction?: (a: WheelAction) => void }) {
  const quality = useSettings((s) => s.quality);
  const profile = QUALITY_PROFILES[quality];
  const environment = useSimStore((s) => s.environment);
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const root = useThree((s) => s.scene);
  const preset = useMemo(() => lightingFor(environment, profile.drawDistance), [environment, profile.drawDistance]);

  const world = useMemo(() => buildWorld(engine, { shadows: profile.shadows, grass: profile.grass }), [engine, profile.shadows, profile.grass]);
  useEffect(() => () => world.dispose(), [world]);
  useEffect(() => world.setEnvironment(environment), [world, environment]);

  const traffic = useMemo(() => new TrafficRenderer(engine.traffic, profile.shadows), [engine, profile.shadows]);
  const peds = useMemo(() => new CrowdRenderer(engine.pedestrians, profile.shadows), [engine, profile.shadows]);
  const foot = useMemo(() => new FootRenderer(profile.shadows), [profile.shadows]);
  const police = useMemo(() => new PoliceRenderer(engine.police), [engine]);
  const situations = useMemo(() => (engine.situations ? new SituationRenderer(engine.situations, profile.shadows) : null), [engine, profile.shadows]);
  useEffect(() => () => situations?.dispose(), [situations]);
  const sound = useMemo(() => new SoundSystem(), []);
  useEffect(() => () => sound.dispose(), [sound]);
  useEffect(() => {
    if (import.meta.env.DEV) (window as unknown as { __sound?: SoundSystem }).__sound = sound;
  }, [sound]);
  const soundFrame = useMemo<SoundFrame>(
    () => ({ active: false, engineOn: true, inCar: false, listener: { x: 0, z: 0 }, speed: 0, throttle: 0, reverse: false, blink: null, rain: false, walk: [], peds: [], cars: [], siren: 0, impacts: [] }),
    [],
  );
  // Signalised crossings and their accessible-signal tone (by walking direction).
  const walkLinks = useMemo(
    () =>
      engine.pedestrians.links
        .filter((l) => l.signal)
        .map((l) => ({ link: l, x: l.crosswalk.center.x, z: l.crosswalk.center.z, tone: (Math.abs(l.crosswalk.roadDir.x) > 0.7 ? 'piyo' : 'cuckoo') as 'piyo' | 'cuckoo' })),
    [engine],
  );
  const eventIdx = useRef(0);
  const lastSpeeds = useRef(new Map<number, { v: number; accel: number }>());
  const crankAngle = useRef(0.6);

  const model = VEHICLES_BY_ID[engine.scenario.vehicleId];
  const car = useMemo(
    () => buildVehicleModel(model, engine.scenario.vehicleColor ?? model.colors[0].hex, { lights: true }),
    [engine, model],
  );
  // Live mirror views: rear-view mirror plus one camera per door mirror, each looking
  // back from the mirror's own position (so the left and right mirrors differ).
  const mirror = useMemo(() => {
    const res = quality === 'low' ? 0.5 : 1;
    const mk = (w: number, h: number) => {
      const rt = new THREE.WebGLRenderTarget(Math.round(w * res), Math.round(h * res), { samples: 0 });
      rt.texture.colorSpace = THREE.SRGBColorSpace;
      return rt;
    };
    const pr = car.profile;
    const rear = { rt: mk(448, 128), cam: new THREE.PerspectiveCamera(30, 3.5, 0.3, 220) };
    rear.cam.position.set(0, pr.roof - 0.1, pr.zc - pr.length / 2 - 0.15);
    rear.cam.lookAt(new THREE.Vector3(0, pr.roof - 0.55, pr.zc - pr.length / 2 - 30));
    const sides = car.mirrors.map((m) => {
      const s = { rt: mk(256, 160), cam: new THREE.PerspectiveCamera(24, 1.6, 0.2, 200) };
      s.cam.position.set(m.x, m.y, m.z - 0.08);
      // Aimed back and a little outward, like a correctly adjusted door mirror (own flank just visible).
      s.cam.lookAt(new THREE.Vector3(m.x + Math.sign(m.x) * 3.2, m.y - 0.55, m.z - 25));
      return { ...s, base: s.cam.quaternion.clone(), left: m.x > 0 };
    });
    return { rear, sides, all: [rear, ...sides] };
  }, [car, quality]);
  // Door-mirror adjustment from the menu: turn each mirror's camera from its default aim, like the
  // electric mirror switch in a real car (outward / inward, up / down).
  const mirrorAdjust = useSettings((st) => st.mirrors);
  useEffect(() => {
    for (const m of mirror.sides) {
      const a = m.left ? mirrorAdjust.left : mirrorAdjust.right;
      // The camera looks back, so its local +X is the car's left: outward on the left mirror is −yaw.
      const out = THREE.MathUtils.degToRad(a.yaw) * (m.left ? -1 : 1);
      const up = THREE.MathUtils.degToRad(a.pitch);
      m.cam.quaternion.copy(m.base).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(up, out, 0, 'YXZ')));
    }
  }, [mirror, mirrorAdjust]);
  useEffect(() => {
    for (const m of mirror.all) car.body.add(m.cam);
    return () => {
      for (const m of mirror.all) {
        car.body.remove(m.cam);
        m.rt.dispose();
      }
    };
  }, [car, mirror]);
  // Back monitor: wide rear camera on the bumper (reverse gear and parking challenges).
  const back = useMemo(() => {
    const pr = car.profile;
    const rearZ = pr.zc - pr.length / 2;
    return { ...makeBackCamera(rearZ, Math.max(0.65, pr.bumperTop + 0.25)), rearZ };
  }, [car]);
  // Parking challenges start with the rear camera switched on; elsewhere the driver turns it on (O).
  useEffect(() => {
    useSimStore.getState().setRearCam(!!engine.lesson?.def.parking);
  }, [engine]);
  useEffect(() => {
    car.body.add(back.cam);
    return () => {
      car.body.remove(back.cam);
      back.rt.dispose();
      backMonitor.active = false;
    };
  }, [car, back]);
  const backFrame = useRef(0);
  // Live reflection for the nearest curve mirror (カーブミラー).
  // Live curve mirror (カーブミラー): the nearest one ahead shows a real reflection on both faces,
  // each rendered from the face itself along the driver's line of sight bounced off it.
  const curve = useMemo(() => {
    const res = quality === 'low' ? 128 : 256;
    const faceRts = [0, 1].map(() => {
      const r = new THREE.WebGLRenderTarget(res, res, { samples: 0 });
      r.texture.colorSpace = THREE.SRGBColorSpace;
      return r;
    });
    // Convex mirror: a wide view squeezed onto a small face.
    const faceCam = new THREE.PerspectiveCamera(78, 1, 0.3, 160);
    const mats = faceRts.map((r) => new THREE.MeshBasicMaterial({ map: r.texture, color: '#dfe6ea' }));
    return {
      faceRts,
      faceCam,
      mats,
      active: null as null | { faces: THREE.Mesh[]; saved: THREE.Material[] },
      near: null as null | THREE.Mesh[],
    };
  }, [quality]);
  useEffect(() => () => {
    curve.faceRts.forEach((r) => r.dispose());
    curve.mats.forEach((m) => m.dispose());
  }, [curve]);
  const interior = useMemo(() => {
    return new CarInterior(engine.params, car, { rear: mirror.rear.rt.texture, side: mirror.sides.map((m) => m.rt.texture) });
  }, [engine, car, mirror]);
  const sceneRef = useThree((s) => s.scene);
  // Door-mirror panels at the screen edges: when the screen is too narrow for a door mirror to be seen
  // whole in the driver's view (tablets, portrait windows), its live picture is shown at that edge,
  // so the driver always has both door mirrors as well as the rear-view mirror.
  const mirrorPanels = useMemo(() => {
    const group = new THREE.Group();
    group.renderOrder = 20;
    const panels = mirror.sides.map((m, i) => {
      const geo = new THREE.PlaneGeometry(1, 0.62);
      const uv = geo.attributes.uv as THREE.BufferAttribute;
      for (let k = 0; k < uv.count; k++) uv.setX(k, 1 - uv.getX(k)); // a mirror image, like the glass
      const glass = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map: m.rt.texture, color: '#dde3ea', toneMapped: false, depthTest: false, depthWrite: false }));
      const frame = new THREE.Mesh(new THREE.PlaneGeometry(1.08, 0.7), new THREE.MeshBasicMaterial({ color: '#16181b', depthTest: false, depthWrite: false }));
      frame.position.z = -0.0005;
      glass.renderOrder = 21;
      frame.renderOrder = 20;
      const panel = new THREE.Group();
      panel.add(frame, glass);
      panel.visible = false;
      group.add(panel);
      return { panel, left: car.mirrors[i].x > 0 };
    });
    return { group, panels };
  }, [mirror, car]);
  useEffect(() => {
    camera.add(mirrorPanels.group);
    if (!camera.parent) sceneRef.add(camera); // children of the camera are only drawn when it is in the scene
    return () => {
      camera.remove(mirrorPanels.group);
    };
  }, [camera, mirrorPanels, sceneRef]);
  // Two-wheelers have no cabin: the rider sits in the open.
  const bike = (engine.params.kind ?? 'car') !== 'car';
  // Motorbike bar mirrors: one rear-facing camera each, drawn live in the rider's view.
  const barMirrors = useMemo(() => {
    if (!bike) return [];
    const res = quality === 'low' ? 0.5 : 1;
    return ((car.root.userData.barMirrors as THREE.Vector3[] | undefined) ?? []).map((m) => {
      const rt = new THREE.WebGLRenderTarget(Math.round(200 * res), Math.round(120 * res), { samples: 0 });
      rt.texture.colorSpace = THREE.SRGBColorSpace;
      const cam = new THREE.PerspectiveCamera(28, 1.67, 0.3, 300);
      cam.position.set(m.x, m.y, m.z - 0.05);
      // Aimed back and a little outward, past the rider's shoulder.
      cam.lookAt(new THREE.Vector3(m.x + Math.sign(m.x) * 2.2, m.y - 0.7, m.z - 25));
      return { rt, cam };
    });
  }, [bike, car, quality]);
  useEffect(() => {
    for (const m of barMirrors) car.body.add(m.cam);
    return () => {
      for (const m of barMirrors) {
        car.body.remove(m.cam);
        m.rt.dispose();
      }
    };
  }, [car, barMirrors]);
  // The people on board: on a bike the rider seen from outside, in a driving-school lesson the instructor in
  // the left seat, and in every vehicle your own arms, hands and legs as you see them from your eyes.
  const ownRider = useRef<RiderRenderer | null>(null);
  const ownView = useRef<RiderRenderer | null>(null);
  const instructor = useRef<RiderRenderer | null>(null);
  const instructorOutside = useRef<RiderRenderer | null>(null);
  const teacherLook = useRef(0);
  const withInstructor = !bike && !!engine.lesson;
  useEffect(() => {
    let off = false;
    const made: RiderRenderer[] = [];
    void loadOwnBody()
      .then((a) => {
        if (off) return;
        const make = (ref: { current: RiderRenderer | null }, spec: ConstructorParameters<typeof RiderRenderer>[0][number], shadows: boolean) => {
          const r = new RiderRenderer([spec], shadows, a);
          r.root.visible = false;
          root.add(r.root);
          made.push(r);
          ref.current = r;
        };
        if (bike) {
          const kind = car.root.userData.bikeKind as BikeKind;
          const pose = car.root.userData.riderPose as RiderPose;
          const e = engine.params;
          make(ownRider, { kind, pose, look: 1 }, profile.shadows);
          make(ownView, { kind, pose, look: 0, person: 'Driver', gloves: kind !== 'bicycle' && kind !== 'ebike', eye: new THREE.Vector3(-e.driverEye.right, e.cgHeight + e.driverEye.up, e.driverEye.forward) }, false);
        } else {
          make(ownView, driverSpec(interior), false);
          // Seen from outside, people sit where the windows of the downloaded body are.
          const { cgToFront, cgToRear } = engine.params;
          const windows = windowBounds(car);
          const eye = driverEyeOf(car.style, cgToFront, -cgToRear, windows);
          addMissingCabin(car, eye, windows);
          const seat = motoristSpec(eye, 0);
          make(ownRider, { ...seat, person: 'Male_Adult_02' }, false);
          if (withInstructor) {
            make(instructor, instructorSpec(interior), false);
            make(instructorOutside, instructorSpec({ eye, feet: seat.pose.feet }), false);
          }
        }
      })
      .catch(() => undefined);
    return () => {
      off = true;
      ownRider.current = ownView.current = instructor.current = instructorOutside.current = null;
      for (const r of made) root.remove(r.root);
    };
  }, [bike, car, engine, interior, withInstructor, profile.shadows, root]);
  // The bike's bar instrument and live mirrors for the first-person view on a bike.
  const riderView = useMemo(() => {
    if (!bike) return null;
    return buildRiderView(car, barMirrors.map((m) => m.rt.texture));
  }, [bike, car, barMirrors]);
  useEffect(() => {
    if (bike) return;
    car.body.add(interior.group);
    if (import.meta.env.DEV) (window as unknown as { __interior?: CarInterior }).__interior = interior;
    return () => {
      car.body.remove(interior.group);
    };
  }, [car, interior]);
  const mirrorFrame = useRef(0);
  const mirrorTurn = useRef(0);
  const curveFrame = useRef(0);
  const curveTraffic = useRef({ left: false, right: false });
  // Destination beacon: a soft light column and ground ring at the target.
  const beacon = useMemo(() => {
    const g = new THREE.Group();
    const colMat = new THREE.MeshBasicMaterial({ color: '#39b6ff', transparent: true, opacity: 0.28, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
    const col = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.6, 40, 24, 1, true), colMat);
    col.position.y = 20;
    g.add(col);
    const ring = new THREE.Mesh(new THREE.RingGeometry(1.8, 2.4, 40), new THREE.MeshBasicMaterial({ color: '#39b6ff', transparent: true, opacity: 0.8, toneMapped: false, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.05;
    g.add(ring);
    g.visible = false;
    return { g, colMat, ring };
  }, []);
  // The ball a child runs after (reaction test).
  const ball = useMemo(() => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.13, 16, 12), new THREE.MeshStandardMaterial({ color: '#e23b2e', roughness: 0.5 }));
    m.castShadow = true;
    m.visible = false;
    return m;
  }, []);
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera3 = useThree((s) => s.camera);
  useEffect(() => {
    if (!import.meta.env.DEV) return;
    Object.assign(window as unknown as object, { __scene: scene, __camera: camera3 });
    void import('../../dev/contactSheet').then((m) => m.exposeContactSheet(gl, scene));
  }, [gl, scene, camera3]);
  // Headlight beam (a real spot light, only at night / in poor weather).
  const headlight = useMemo(() => {
    const l = new THREE.SpotLight('#fff3d6', 0, 80, 0.5, 0.55, 1.4);
    l.position.set(0, 0.8, engine.params.bodyCentreOffset + engine.params.length / 2);
    l.target.position.set(0, 0, 30);
    return l;
  }, [engine]);
  useEffect(() => {
    car.root.add(headlight, headlight.target);
    return () => {
      car.root.remove(headlight, headlight.target);
    };
  }, [car, headlight]);

  // Street-light pool: a fixed number of real point lights moved to the lamps nearest the
  // camera (the shader count never changes), on top of the cheap glow decals for far lamps.
  const lightCount = quality === 'high' ? 12 : quality === 'medium' ? 8 : 0;
  const lampLights = useMemo(
    () => Array.from({ length: lightCount }, () => new THREE.PointLight('#ffe6c4', 0, 24, 2)), // inverse-square falloff
    [lightCount],
  );
  const skids = useMemo(() => new SkidMarks(), []);
  useEffect(() => () => skids.dispose(), [skids]);
  const lampTick = useRef(0);
  const lessonEndTicks = useRef(0);
  const rig = useMemo(() => {
    const r = new CameraRig(engine.params);
    // Two-wheelers: look down just enough that the grips sit about 26° below the centre of view
    // (as on the 250 cc), whatever the bike's riding position.
    const grips = car.root.userData.grips as [THREE.Vector3, THREE.Vector3] | undefined;
    if (grips) {
      const e = engine.params.driverEye;
      const below = Math.atan2(engine.params.cgHeight + e.up - grips[0].y, grips[0].z - e.forward);
      r.riderTilt = Math.max(engine.params.kind === 'bicycle' ? 0.3 : 0.11, below - 0.45);
    }
    return r;
  }, [engine, car]);
  useEffect(() => {
    const p = engine.params;
    rig.setDriverFrame(new THREE.Vector3(-p.driverEye.right, p.cgHeight + p.driverEye.up, p.driverEye.forward), car.mirrors);
  }, [rig, car, engine]);
  // Steering wheel & pedals (Gamepad API), when enabled in the garage.
  const wheelCfg = useSettings((s) => s.wheel);
  const wheel = useMemo(() => new WheelInput(wheelCfg), [wheelCfg]);
  const onActionRef = useRef(onAction);
  onActionRef.current = onAction;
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

  const wasOnFoot = useRef(false);
  const shopSky = useRef<{ light: THREE.HemisphereLight; intensity: number; sky: THREE.Color; ground: THREE.Color } | null>(null);
  const lastSorry = useRef(-Infinity);
  const cursorHidden = useRef(false);
  const mouseMoved = useRef(0);
  useEffect(() => {
    const onMove = () => (mouseMoved.current = performance.now());
    window.addEventListener('pointermove', onMove);
    const unsub = useSimStore.subscribe((st) => {
      if (st.phase !== 'driving' && cursorHidden.current) {
        cursorHidden.current = false;
        hidePointer(false);
      }
    });
    return () => {
      unsub();
      window.removeEventListener('pointermove', onMove);
      hidePointer(false);
    };
  }, []);
  // The instructor: teaches when a rule is broken and warns before it is. Silent in tests and in studies
  // that hide the feedback, where it would change the result.
  const coach = useMemo(() => new Coach(engine), [engine]);
  const coachOn = (level: 'lessons' | 'always') => {
    const { sound } = useSettings.getState();
    const measured = engine.skillTest || engine.hazardTest || engine.lesson?.def.stage === '検定' || engine.scenario.rules.feedback !== 'notice';
    return !measured && (sound.coach === 'always' || sound.coach === level);
  };
  const teach = (say: Line, show = true) => {
    engine.instructorQueue.push({ say, kind: 'warning' });
    if (show) useSimStore.getState().pushPrompt({ key: 'coach', icon: '🧑‍🏫', tone: 'warn', ...say, durationMs: 6500 });
  };
  if (engine.lesson) engine.lesson.teach = useSettings.getState().sound.coach !== 'off';
  const nextBeep = useRef(0);
  useEffect(() => {
    return engine.events.subscribe((e) => {
      const ui = useSimStore.getState();
      ui.pushEvent(e);
      // Electric bicycle out of charge: stop and offer to swap the battery.
      if (e.type === 'battery_empty' && ui.phase === 'driving') ui.setPhase('battery_empty');
      // The pedestrian you bump into calls out 「すみません！」 (in their own voice: child, elderly,
      // woman or man). Hitting a pole, wall or building makes no voice at all.
      if (e.type === 'collision' && e.data.obstacle_type === 'pedestrian' && engine.simTime - lastSorry.current > 4) {
        lastSorry.current = engine.simTime;
        ui.pushPrompt({
          key: 'sorry',
          icon: '🚶',
          tone: 'warn',
          en: 'The pedestrian: “Sumimasen!” — stop and check the person is all right.',
          ja: '歩行者「すみません！」 止まって、相手にけががないか確認しましょう。',
          durationMs: 5000,
        });
        if (useSettings.getState().sound.enabled) {
          const kind = String(e.data.pedestrian_kind ?? 'adult');
          const woman = e.data.pedestrian_gender === 'female';
          stopSpeaking();
          speak('すみません！', 'ja', {
            voice: woman || kind === 'child' ? 'female' : 'male',
            who: Math.round(engine.simTime),
            pitch: kind === 'child' ? 1.7 : kind === 'teen' ? 1.25 : kind === 'elderly' ? 0.8 : woman ? 1.15 : 0.85,
            rate: kind === 'elderly' ? 0.85 : 1.15,
          });
        }
      }
      const line = coachOn('always') && !engine.lesson ? coach.advise(e.type, e.data) : null;
      const pr = promptForEvent(e);
      if (line) teach(line, !pr);
      // Bicycles have no indicators and no following-distance rule (hand signals are not simulated).
      const carOnly = engine.params.kind === 'bicycle' && pr && (pr.key === 'signal' || pr.key === 'following');
      if (pr && !carOnly) ui.pushPrompt(pr);
      if (e.type === 'environment_change') {
        const c = promptForConditions(engine.environment, engine.headlightsOn);
        if (c) ui.pushPrompt(c);
      }
      if (e.type === 'penalty' && engine.scenario.rules.feedback === 'notice') {
        ui.pushNotice({
          ruleJa: String(e.data.rule_ja),
          ruleEn: String(e.data.rule_en),
          points: Number(e.data.points),
          fineJpy: e.data.fine_jpy === null ? null : Number(e.data.fine_jpy),
          detail: String(e.data.detail ?? ''),
          severity: (e.data.severity as 'minor' | 'standard' | 'serious') ?? undefined,
        });
      }
    });
  }, [engine]);

  // Advice for the conditions once the drive starts.
  const phase = useSimStore((st) => st.phase);
  const advised = useRef(false);
  useEffect(() => {
    if (phase !== 'driving' || advised.current) return;
    advised.current = true;
    const c = promptForConditions(engine.environment, engine.headlightsOn);
    if (c) useSimStore.getState().pushPrompt(c);
    const k = engine.params.kind ?? 'car';
    const intro: Record<string, { en: string; ja: string; icon: string }> = {
      bicycle: {
        icon: '🚲',
        en: 'Bicycle rules: ride on the LEFT of the road, obey signals and 止まれ. The pavement is allowed only slowly, pedestrians first. Lights on at night. Breaking these is a blue ticket (fine, no points).',
        ja: '自転車のルール：車道の左側を走行、信号と止まれを守る。歩道は徐行・歩行者優先のときのみ。夜はライト点灯。違反は青切符（反則金・点数なし）。',
      },
      scooter: {
        icon: '🛵',
        en: '原付 (50 cc): your legal maximum is 30 km/h on every road. Keep left, no riding on the pavement, use your indicators. Helmet on.',
        ja: '原付（50cc）：法定最高速度はどの道路でも 30 km/h。左側を走行、歩道は走行禁止、ウインカーを使う。ヘルメット着用。',
      },
      motorcycle: {
        icon: '🏍',
        en: 'Motorcycle: same speed limits and rules as cars. Keep your distance, indicate, and watch for cars turning across you.',
        ja: 'オートバイ：制限速度とルールは自動車と同じ。車間距離を保ち、合図を出し、右折車・左折車の巻き込みに注意。',
      },
    };
    const it = intro[k];
    if (it && engine.params.batteryWh) {
      it.en += ' Electric assist: strong up to 10 km/h, none from 24 km/h. Watch the 🔋 gauge — stop and press J to swap the battery.';
      it.ja += ' 電動アシストは10 km/hまで強く、24 km/hでゼロ。🔋の残量に注意し、止まって J でバッテリー交換。';
    }
    if (it) useSimStore.getState().pushPrompt({ key: 'vehicle_rules', icon: it.icon, tone: 'info', en: it.en, ja: it.ja, durationMs: 12000 });
  }, [phase, engine]);

  const panelTmp = useMemo(() => ({ v: new THREE.Vector3(), box: new THREE.Box3() }), []);
  /** Show a door mirror's edge panel only while that mirror's glass is not wholly on screen. */
  const updateMirrorPanels = (active: boolean) => {
    mirrorPanels.group.visible = active;
    if (!active) return;
    camera.updateMatrixWorld();
    const planes = interior.mirrorPlanes.slice(1);
    const halfH = Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2);
    const halfW = halfH * camera.aspect;
    const d = 0.2; // panel distance in front of the eye (beyond the near plane)
    // Panel width: 17 % of the screen on a landscape screen, more on a narrow one.
    const w = 2 * halfW * d * (camera.aspect >= 1.2 ? 0.17 : 0.28);
    mirrorPanels.panels.forEach((pn, i) => {
      const g = planes[i];
      // Off screen if a third or more of the glass (sampled on a 3 × 3 grid) is outside the view.
      let outside = 9;
      if (g) {
        g.geometry.computeBoundingBox();
        const bb = g.geometry.boundingBox!;
        outside = 0;
        for (const fx of [0.15, 0.5, 0.85])
          for (const fy of [0.15, 0.5, 0.85]) {
            const v = g.localToWorld(panelTmp.v.set(bb.min.x + (bb.max.x - bb.min.x) * fx, bb.min.y + (bb.max.y - bb.min.y) * fy, 0)).project(camera);
            if (v.z > 1 || Math.abs(v.x) > 1 || Math.abs(v.y) > 1) outside++;
          }
      }
      const cut = outside >= 3;
      pn.panel.visible = cut;
      if (!cut) return;
      pn.panel.scale.setScalar(w);
      // At the matching screen edge, just above the middle (clear of the map and the top HUD).
      const x = (pn.left ? -1 : 1) * (halfW * d - w * 0.58);
      pn.panel.position.set(x, halfH * d * 0.02, -d);
    });
  };
  useFrame((_, delta) => {
    const ui = useSimStore.getState();
    engine.setPaused(ui.phase !== 'driving');
    engine.setAnalog(wheel.read((a) => onActionRef.current?.(a), { manual: engine.vehicle.transmission === 'MT', gear: engine.vehicle.mtGear }));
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
    if (bike) {
      // Pedal while pushing (cadence ≈ wheel speed / 2.2 gear ratio); coast with the cranks still.
      if (engine.lastInput.throttle > 0.05 && v.vx > 0.2) crankAngle.current += (v.vx / engine.params.wheelRadius / 2.2) * delta;
      else if (engine.lastInput.throttle > 0.05) crankAngle.current += 3 * delta;
      pedal(car, crankAngle.current);
      // Lean into the turn: tan(lean) = v·r / g (bikes lean, cars roll outward).
      const lean = Math.max(-0.65, Math.min(0.65, Math.atan((v.vx * v.yawRate) / 9.81)));
      car.body.rotation.set(-v.pitch, 0, -lean);
    } else car.body.rotation.set(-v.pitch, 0, v.roll);
    for (const w of car.wheels) w.mesh.rotation.x = w.front ? v.wheelSpinFront : v.wheelSpinRear;
    for (const p of car.frontWheelPivots) p.rotation.y = v.steerAngle;
    // Tail lamps follow the light switch; brake lamps are always live.
    const lightsOn = engine.headlightsOn;
    const high = engine.lights === 'high';
    // Bicycles have a plain rear lamp (no brake light); motor vehicles light up when braking.
    const brakeLit = v.appliedBrake > 0.05 && engine.params.kind !== 'bicycle';
    if (car.brakeLights) car.brakeLights.emissiveIntensity = brakeLit ? 3 : lightsOn ? 1.2 : 0.25;
    if (car.reverseLights) car.reverseLights.emissiveIntensity = v.gear === 'R' ? 2 : 0;
    car.blinkers.left.emissiveIntensity = engine.indicator === 'left' && blink ? 6 : 0;
    car.blinkers.right.emissiveIntensity = engine.indicator === 'right' && blink ? 6 : 0;
    car.headLights.emissiveIntensity = lightsOn ? (high ? 4 : 3) : 0.25;
    // Low beam: aimed down at the road ~30 m ahead. High beam: longer, flatter, brighter (~100 m+).
    // A bicycle lamp is much weaker than a car's; a scooter's a little weaker.
    const lampK = engine.params.kind === 'bicycle' ? 0.35 : engine.params.kind === 'scooter' ? 0.7 : 1;
    headlight.intensity = lightsOn ? (high ? 60 : 26) * lampK : 0;
    headlight.distance = high ? 160 : 80;
    headlight.angle = high ? 0.42 : 0.5;
    headlight.target.position.set(0, high ? 0.9 : 0, high ? 70 : 30);

    world.update(engine.simTime);
    TREE_WIND.value = engine.simTime;
    world.follow(camera.position.x, camera.position.z);
    if (lampLights.length && ++lampTick.current % 15 === 0) {
      const cx = camera.position.x;
      const cz = camera.position.z;
      const fx = Math.sin(yaw);
      const fz = Math.cos(yaw);
      // Prefer lamps ahead of the car: weight distance by direction.
      const ranked = world.lamps
        .map((l) => {
          const dx = l.x - cx;
          const dz = l.z - cz;
          const d = Math.hypot(dx, dz);
          const ahead = (dx * fx + dz * fz) / (d || 1);
          return { l, score: d * (ahead > -0.2 ? 1 : 2.5) };
        })
        .sort((a, b) => a.score - b.score);
      lampLights.forEach((pl, i) => {
        const r = ranked[i];
        if (!r) return;
        pl.position.set(r.l.x, r.l.h - 0.3, r.l.z);
        // Road lamps (8 m poles) vs. dim 防犯灯 security lights on utility poles; scaled by the lighting level.
        pl.intensity = preset.night * preset.lamps * (r.l.h > 7 ? 38 : 12);
        pl.color.set(r.l.h > 7 ? '#ffe2b8' : '#f4f6ff'); // warm road lamps, cool white LED security lights
      });
    }
    const lessonTarget = engine.lesson?.status === 'active' ? engine.lesson.target() : null;
    const testTarget = engine.testGoalBeacon();
    const walkTo = engine.footTarget();
    const dest = walkTo ? { position: walkTo } : engine.walker ? null : lessonTarget ? { position: lessonTarget } : testTarget ? { position: testTarget } : engine.skillTest ? null : engine.destination;
    beacon.g.visible = !!dest;
    beacon.g.scale.setScalar(walkTo ? 0.4 : 1);
    if (dest) {
      beacon.g.position.set(dest.position.x, engine.groundHeight(dest.position), dest.position.z);
      const pulse = 0.5 + 0.5 * Math.sin(performance.now() / 300);
      beacon.colMat.opacity = 0.16 + pulse * 0.16;
      beacon.ring.scale.setScalar(1 + pulse * 0.15);
    }
    const bp = engine.hazardTest?.ball ?? engine.situations?.ball;
    ball.visible = !!bp;
    if (bp) {
      const y = engine.groundHeight(bp) + 0.13;
      if (!ball.userData.on) ball.position.set(bp.x, y, bp.z);
      const k = 1 - Math.exp(-delta * 3);
      ball.position.set(ball.position.x + (bp.x - ball.position.x) * k, y, ball.position.z + (bp.z - ball.position.z) * k);
      ball.rotation.x += delta * 5;
    }
    ball.userData.on = !!bp;
    skids.update(engine);
    camera.getWorldDirection(viewDir);
    const flat = Math.hypot(viewDir.x, viewDir.z) || 1;
    const view = { x: camera.position.x, z: camera.position.z, dx: viewDir.x / flat, dz: viewDir.z / flat, range: VIEW_RANGE[quality] };
    traffic.update(alpha, engine.simTime, preset.night, view);
    peds.rain = ui.environment.weather === 'rain' || ui.environment.weather === 'snow';
    peds.update(alpha, delta, { ...view, range: view.range / 2 });
    police.update(alpha, engine.simTime, preset.night);
    situations?.update(alpha, engine.simTime, preset.night);
    const am = engine.situations?.ambulance;
    const pu = engine.police.unit;
    const sirenVol = pu && engine.police.sirenOn ? Math.max(0, 1 - Math.hypot(pu.pose.x - x, pu.pose.z - z) / 160) : 0;

    // Sound.
    const sf = soundFrame;
    sf.active = ui.phase === 'driving';
    sf.inCar = rig.inside && !engine.walker;
    sf.engineOn = engine.engineOn && engine.params.kind !== 'bicycle';
    sf.engine = ENGINE_OF[engine.scenario.vehicleId];
    sf.listener.x = x;
    sf.listener.z = z;
    sf.listener.yaw = v.yaw;
    sf.speed = speedOf(v);
    sf.throttle = engine.lastInput.throttle;
    sf.reverse = v.gear === 'R';
    sf.rpm = v.rpm;
    sf.brake = v.appliedBrake;
    sf.grip = v.gripUsed;
    sf.blink = engine.indicator ? blink : null;
    sf.rain = ui.environment.weather === 'rain';
    sf.siren = sirenVol;
    sf.ambulance = am ? Math.max(0, 1 - Math.hypot(am.pose.x - x, am.pose.z - z) / 190) : 0;
    sf.walk.length = 0;
    for (const w of walkLinks) {
      if (Math.abs(w.x - x) > 75 || Math.abs(w.z - z) > 75) continue;
      if (engine.pedestrians.signalFor(w.link, engine.signals, engine.simTime) === 'walk') sf.walk.push(w);
    }
    sf.peds.length = 0;
    for (const p of engine.pedestrians.peds) {
      if (Math.abs(p.pose.x - x) < 32 && Math.abs(p.pose.z - z) < 32) sf.peds.push({ x: p.pose.x, z: p.pose.z, moving: p.mode === 'walk' || p.mode === 'cross' || p.mode === 'return' || p.mode === 'bridge' });
    }
    sf.cars.length = 0;
    for (const a of engine.traffic.agents) {
      if (a.style !== 'bicycle' && Math.abs(a.pose.x - x) < 46 && Math.abs(a.pose.z - z) < 46) {
        const was = lastSpeeds.current.get(a.id) ?? { v: a.v, accel: 0 };
        const accel = was.accel + ((a.v - was.v) / Math.max(delta, 0.008) - was.accel) * Math.min(1, delta * 4);
        sf.cars.push({ id: a.id, x: a.pose.x, z: a.pose.z, v: a.v, vx: Math.sin(a.pose.yaw) * a.v, vz: Math.cos(a.pose.yaw) * a.v, accel, engine: engineOfStyle(a.style) });
        lastSpeeds.current.set(a.id, { v: a.v, accel });
      }
    }
    sf.impacts.length = 0;
    const evs = engine.events.events;
    if (eventIdx.current > evs.length) eventIdx.current = 0;
    for (; eventIdx.current < evs.length; eventIdx.current++) {
      const e = evs[eventIdx.current];
      if (e.type === 'collision') sf.impacts.push(Number(e.data.impact_speed_mps));
    }
    // Horn (警音器): two-tone on a car, lighter on a motorbike, a bell on a bicycle.
    const honk = hornHeld() && useSimStore.getState().phase === 'driving';
    const kind = engine.params.kind ?? 'car';
    sf.horn = honk ? (kind === 'bicycle' ? 'bell' : kind === 'car' ? 'car' : 'moto') : null;
    engine.setHorn(honk);
    sound.update(sf, useSettings.getState().sound);

    // Camera.
    if (!HEAD_LOOK.dragging) {
      const decay = Math.exp(-delta * 2.5);
      HEAD_LOOK.mouseYaw *= decay;
      HEAD_LOOK.mousePitch *= decay;
    }
    rig.lookTarget = headTarget();
    const onFoot = engine.walker;
    if (wasOnFoot.current && !onFoot) rig.snap();
    // Getting out of a view from inside, look through one's own eyes; from outside, watch from behind.
    if (!wasOnFoot.current && onFoot) useSimStore.getState().setFootEyes(rig.inside);
    wasOnFoot.current = !!onFoot;
    if (rig.mode !== ui.cameraMode) {
      rig.mode = ui.cameraMode;
      rig.snap();
    }
    if (!onFoot) rig.update(camera, { x, y: v.height, z, yaw, pitch: v.pitch, roll: v.roll, speed: speedOf(v), direction: v.gear === 'D' ? 1 : -1, axLong: v.axLong, ayLat: v.ayLat }, delta);
    const shopLight = foot.update(engine, camera, wasOnFoot.current && useSimStore.getState().footEyes, alpha, delta, rig.lookTarget);
    if (shopLight)
      lampLights.slice(0, 2).forEach((l, i) => {
        l.position.set(shopLight.x, shopLight.y, shopLight.z + (i ? 2.4 : -2.4));
        l.intensity = 14;
        l.color.set('#ffffff');
      });
    // Low quality has no lamps to borrow: brighten the general light while inside instead.
    if (!lampLights.length && !!shopLight !== !!shopSky.current) {
      const sky = shopSky.current?.light ?? (scene.getObjectByProperty('isHemisphereLight', true) as THREE.HemisphereLight | undefined);
      if (shopSky.current) {
        shopSky.current.light.intensity = shopSky.current.intensity;
        shopSky.current.light.color.copy(shopSky.current.sky);
        shopSky.current.light.groundColor.copy(shopSky.current.ground);
        shopSky.current = null;
      } else if (sky) {
        shopSky.current = { light: sky, intensity: sky.intensity, sky: sky.color.clone(), ground: sky.groundColor.clone() };
        sky.intensity = 2.6;
        sky.color.set('#ffffff');
        sky.groundColor.set('#c9c6c0');
      }
    }

    // Cockpit: glass nearly clear from inside, instruments live.
    const inCar = rig.inside && !onFoot;
    car.glass.opacity = inCar ? 0.06 : 0.45;
    // Outside: the downloaded body (cabin hidden, it would poke through the lower roof); from the
    // driver's seat: the open shell built round the interior.
    const cabinShown = inCar || !car.exterior;
    if (car.root.userData.shellInside !== inCar) {
      car.root.userData.shellInside = inCar;
      showExterior(car, inCar);
      interior.group.visible = cabinShown;
    }
    if (car.root.userData.inCar !== inCar) {
      // From inside, the car body must not darken the cabin with its own shadow.
      car.root.userData.inCar = inCar;
      car.body.traverse((o) => {
        if ((o as THREE.Mesh).isMesh && !interior.group.getObjectById(o.id)) o.castShadow = !inCar;
      });
    }
    // First person on a bike: hide the rider's body, keep the handlebars in view.
    if (bike) car.body.traverse((o) => {
      if (o.userData.rider) o.visible = !inCar && !ownRider.current;
    });
    const own = ownRider.current;
    if (own) {
      own.root.visible = !inCar && !onFoot;
      own.begin();
      car.root.updateMatrixWorld(true);
      const steering = engine.lastInput.steer;
      own.draw(0, { matrix: car.body.matrixWorld, speed: speedOf(v), crank: crankAngle.current, steer: bike ? v.steerAngle : 0, look: steering * 0.5 }, delta);
      own.end();
    }
    if (riderView) {
      riderView.setVisible(inCar);
      const b = engine.battery;
      riderView.update(speedOf(v) * MS_TO_KMH, b ? (100 * b.wh) / b.capWh : null, !!b && b.wh > 0 && speedOf(v) * MS_TO_KMH < 24);
    }
    updateMirrorPanels(!bike && !onFoot && rig.mode === 'driver' && Math.abs(rig.lookTarget.yaw) < 0.05);
    // Hide the mouse pointer while the vehicle is moving (it distracts from the road); it comes
    // back when you pause or leave the drive, and at a stop as soon as the mouse is moved.
    const hideCursor = useSimStore.getState().phase === 'driving' && (speedOf(v) * MS_TO_KMH > 1 || performance.now() - mouseMoved.current > 1500);
    if (hideCursor !== cursorHidden.current) {
      cursorHidden.current = hideCursor;
      hidePointer(hideCursor);
    }
    if (inCar && !bike) {
      const route = engine.route;
      const m = ui.mission;
      interior.update(
        {
          speedKmh: speedOf(v) * MS_TO_KMH,
          throttle: engine.lastInput.throttle,
          steerInput: engine.lastInput.steer,
          gear: engine.gearShown,
          rpm: engine.engineOn ? v.rpm : 0,
          handbrake: engine.lastInput.handbrake,
          indicator: engine.indicator,
          blinkOn: blink,
          headlights: engine.headlightsOn,
          highBeam: engine.lights === 'high',
          dark: preset.headlights,
          limitKmh: engine.location.speedLimitKmh,
          clock: m ? m.clock : formatSimClock(engine.simTime),
          navLine1: engine.lesson
            ? `${tr('Lesson', '教習')}: ${tr(engine.lesson.def.title, engine.lesson.def.titleJa)}`
            : route
              ? `${NAV_GLYPH[route.next.manoeuvre]} ${Math.round(route.next.distanceM)} m`
              : '',
          navLine2: engine.lesson
            ? tr(engine.lesson.message.en, engine.lesson.message.ja)
            : route
              ? route.next.manoeuvre === 'arrive'
                ? tr(route.destination.name, route.destination.nameJa)
                : placeName(route.next.roadName)
              : tr('No destination set', '目的地なし'),
          missionLine: engine.lesson ? `${tr('Score', '得点')} ${engine.lesson.score} / 100` : m ? `${tr(m.title, m.titleJa)} · ${m.timeLeft}` : '',
        },
        performance.now(),
        (g, w, h) => drawNavMap(engine, g, w, h),
      );
    }
    // Your own body, and the instructor beside you (seen through the glass from outside as well).
    const mine = ownView.current;
    const teacher = inCar ? instructor.current : instructorOutside.current;
    const absent = inCar ? instructorOutside.current : instructor.current;
    if (absent) absent.root.visible = false;
    if (mine) mine.root.visible = rig.mode === 'driver' && !onFoot;
    if (teacher) teacher.root.visible = true;
    if (mine?.root.visible || teacher) {
      car.root.updateMatrixWorld(true);
      const sp = speedOf(v);
      const turn = engine.lastInput.steer;
      if (mine?.root.visible) {
        mine.begin();
        mine.draw(0, { matrix: car.body.matrixWorld, speed: sp, crank: crankAngle.current, steer: bike ? v.steerAngle : 0, hands: bike ? undefined : interior.hands() }, delta);
        mine.end();
      }
      if (teacher) {
        // Eyes on the road, on the junction being turned into, and now and then on the student (to their right).
        const t = engine.simTime % 11;
        const glance = turn ? turn * 0.6 : t > 9 ? -0.9 : t > 5 && t < 6 ? 0.5 : 0;
        teacherLook.current += (glance - teacherLook.current) * Math.min(1, delta * 4);
        teacher.begin();
        teacher.draw(0, { matrix: car.body.matrixWorld, speed: sp, crank: 0, look: teacherLook.current }, delta);
        teacher.end();
      }
    }
    // Back monitor: in reverse, or slow in a parking challenge; ~15 Hz.
    // Only when the driver has switched it on (O), and then while reversing; parking challenges switch it
    // on at the start and also show it when creeping forward into position.
    const rearCam = useSimStore.getState().rearCam;
    const wantBack = rearCam && (v.gear === 'R' || (!!engine.lesson?.def.parking && speedOf(v) < 4));
    backMonitor.active = wantBack;
    if (wantBack && ++backFrame.current % 4 === 0) {
      interior.group.visible = false;
      const prev = gl.getRenderTarget();
      gl.setRenderTarget(back.rt);
      gl.clear(); // the post-processing turns autoClear off: without this the old depth freezes the picture
      renderExtra(gl, scene, back.cam);
      gl.readRenderTargetPixels(back.rt, 0, 0, BACK_W, BACK_H, backMonitor.pixels);
      gl.setRenderTarget(prev);
      interior.group.visible = cabinShown;
      backMonitor.guides = computeGuides({
        cam: back.cam,
        body: car.body,
        rearZ: back.rearZ,
        rearAxleZ: -engine.params.cgToRear,
        halfWidth: engine.params.width / 2,
        wheelbase: engine.params.cgToFront + engine.params.cgToRear,
        steerAngle: v.steerAngle,
      });
      backMonitor.version++;
    }
    // Live mirrors, redrawn every frame so they move smoothly with the car (on Low quality, every
    // other frame). The door-mirror glass is visible from outside too, so they update in every
    // camera view; the rear-view mirror only matters from the driver's seat.
    if (bike && inCar && riderView && barMirrors.length && (quality !== 'low' || mirrorFrame.current++ % 2 === 0)) {
      // Hide the rider's own arms and mirror glass while the mirror cameras draw (no feedback loop).
      riderView.setVisible(false);
      const mineShown = !!mine?.root.visible;
      if (mine) mine.root.visible = false;
      car.root.updateMatrixWorld(true);
      const prevTarget = gl.getRenderTarget();
      for (const [i, mm] of barMirrors.entries()) {
        if (i !== mirrorTurn.current % barMirrors.length) continue; // one mirror per frame, in turn
        gl.setRenderTarget(mm.rt);
        gl.clear(); // autoClear is off (post-processing): clear colour and depth or the mirror image freezes
        renderExtra(gl, scene, mm.cam);
      }
      mirrorTurn.current++;
      gl.setRenderTarget(prevTarget);
      riderView.setVisible(true);
      if (mine) mine.root.visible = mineShown;
    }
    // From outside the mirror glass is tiny, so there it is redrawn only every sixth frame.
    if (!bike && (inCar ? quality !== 'low' || mirrorFrame.current++ % 2 === 0 : mirrorFrame.current++ % 6 === 0)) {
      const every = inCar ? mirror.all : mirror.sides;
      const list = [every[mirrorTurn.current++ % every.length]];
      // Hide the cabin (and the mirror glass itself, to avoid a texture feedback loop); door mirrors still see the car's flank.
      interior.group.visible = false;
      const mineShown = !!mine?.root.visible;
      if (mine) mine.root.visible = false;
      if (teacher) teacher.root.visible = false;
      const panelsShown = mirrorPanels.group.visible;
      mirrorPanels.group.visible = false;
      car.root.updateMatrixWorld(true); // this frame's pose, not last frame's
      const prevTarget = gl.getRenderTarget();
      for (const mm of list) {
        gl.setRenderTarget(mm.rt);
        gl.clear(); // autoClear is off (post-processing): clear colour and depth or the mirror image freezes
        renderExtra(gl, scene, mm.cam);
      }
      gl.setRenderTarget(prevTarget);
      interior.group.visible = cabinShown;
      mirrorPanels.group.visible = panelsShown;
      if (mine) mine.root.visible = mineShown;
      if (teacher) teacher.root.visible = true;
    }

    // Curve mirror: the nearest one ahead (within 60 m) reflects the live scene on its faces.
    const fwdX = Math.sin(yaw);
    const fwdZ = Math.cos(yaw);
    const cf = ++curveFrame.current;
    {
      let best: (typeof world.curveMirrors)[number] | null = null;
      let bd = 60;
      for (const cm of world.curveMirrors) {
        const dx = cm.pos.x - x;
        const dz = cm.pos.z - z;
        const d = Math.hypot(dx, dz);
        // Ahead of the car (within ±50°), or right beside it while waiting at the line.
        if (d < bd && (dx * fwdX + dz * fwdZ > d * 0.64 || d < 6)) {
          bd = d;
          best = cm;
        }
      }
      if (curve.active && (!best || curve.active.faces !== best.faces)) {
        curve.active.faces.forEach((f, i) => (f.material = curve.active!.saved[i]));
        curve.active = null;
      }
      if (best) {
        if (!curve.active) {
          curve.active = { faces: best.faces, saved: best.faces.map((f) => f.material as THREE.Material) };
          best.faces.forEach((f, k) => (f.material = curve.mats[k % 2]));
        }
        // One face per frame (alternating): each face refreshes at half the frame rate.
        const k = cf % 2;
        const f = best.faces[k];
        if (f) {
          const eye = camera.position;
          const P = new THREE.Vector3();
          const N = new THREE.Vector3();
          f.getWorldPosition(P);
          (f.parent ?? f).getWorldDirection(N); // the face looks along its head's +Z
          const d = P.clone().sub(eye).normalize();
          const r = d.clone().addScaledVector(N, -2 * d.dot(N)).normalize();
          curve.faceCam.position.copy(P).addScaledVector(N, 0.12);
          curve.faceCam.up.set(0, 1, 0);
          curve.faceCam.lookAt(P.clone().addScaledVector(r, 20));
          const heads = best.faces.map((m) => m.parent as THREE.Object3D | null);
          heads.forEach((h) => h && (h.visible = false));
          const prev = gl.getRenderTarget();
          gl.setRenderTarget(curve.faceRts[k]);
          gl.clear();
          renderExtra(gl, scene, curve.faceCam);
          gl.setRenderTarget(prev);
          heads.forEach((h) => h && (h.visible = true));
        }
      }
      // Prompts: approaching a junction with a curve mirror, and crossing traffic it would show.
      if (cf % 6 === 0) {
        const near = !!best && bd < 38 && speedOf(v) < 14;
        const tr = { left: false, right: false };
        if (near && best) {
          for (const a of engine.traffic.agents) {
            const ax = a.pose.x - best.pos.x;
            const az = a.pose.z - best.pos.z;
            if (Math.hypot(ax, az) > 42 || a.v < 1.5) continue;
            const hx = Math.sin(a.pose.yaw);
            const hz = Math.cos(a.pose.yaw);
            if (Math.abs(hx * fwdX + hz * fwdZ) > 0.5) continue; // same or opposite direction: not crossing
            if (hx * -ax + hz * -az <= 0) continue; // moving away from the junction
            const rx = a.pose.x - x;
            const rz = a.pose.z - z;
            if (rx * fwdZ - rz * fwdX > 0) tr.left = true;
            else tr.right = true;
          }
          if (curve.near !== best.faces) {
            curve.near = best.faces;
            useSimStore.getState().pushPrompt({
              key: 'curve_mirror',
              icon: '🪞',
              tone: 'info',
              en: 'Curve mirror ahead (カーブミラー): stop at the line and look in it for cars and bikes coming from the sides.',
              ja: 'カーブミラーがあります：停止線で止まり、左右から来る車や自転車をミラーで確認しましょう。',
            });
          }
        } else if (!best || bd > 50) curve.near = null;
        const was = curveTraffic.current;
        if ((tr.left && !was.left) || (tr.right && !was.right)) {
          const both = tr.left && tr.right;
          useSimStore.getState().pushPrompt({
            key: 'curve_mirror_car',
            icon: '🪞',
            tone: 'warn',
            en: `In the curve mirror: a car is coming from the ${both ? 'left and right' : tr.left ? 'left' : 'right'}. Wait at the line until it has passed.`,
            ja: `カーブミラーに${both ? '左右' : tr.left ? '左' : '右'}から来る車が映っています。通過するまで停止線で待ちましょう。`,
          });
        }
        curveTraffic.current = tr;
      }
    }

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
        onFoot: !!engine.walker,
        speedKmh: speedOf(v) * MS_TO_KMH,
        limitKmh: loc.speedLimitKmh,
        gear: engine.gearShown,
        manual: v.transmission === 'MT',
        rpm: engine.engineOn ? v.rpm : 0,
        simTime: engine.simTime,
        distanceM: v.odometer,
        damagePct: engine.damage,
        battery: engine.battery
          ? { pct: Math.round((100 * engine.battery.wh) / engine.battery.capWh), charging: Math.ceil(engine.battery.charging), assist: engine.battery.wh > 0 && v.vx * 3.6 < 24 }
          : null,
        leadGapM: engine.lead && v.vx > 20 / 3.6 && engine.lead.gap < guideGap(v.vx * 3.6, engine.environment.weather === 'clear' ? 1 : 2) * 1.6 ? engine.lead.gap : null,
        guideGapM: guideGap(Math.max(v.vx, 0) * 3.6, engine.environment.weather === 'clear' ? 1 : 2),
        collisions: engine.collisionCount,
        sinceCollisionS: engine.simTime - engine.lastCollisionTime,
        locationLabel:
          loc.kind === 'intersection'
            ? tr('Intersection', '交差点')
            : loc.kind === 'road'
              ? placeName(road ?? '')
              : loc.kind === 'sidewalk'
                ? `${tr('Sidewalk', '歩道')} — ${placeName(road ?? '')}`
                : loc.kind === 'parking_lot'
                  ? engine.map.kind === 'school' ? tr('Practice area', '練習場') : tr('Car park', '駐車場')
                  : loc.kind === 'course'
                    ? (() => {
                        const c = engine.map.coursePieces?.find((p) => p.id === loc.courseId);
                        return c ? tr(c.name, c.nameJa) : tr('Course', 'コース');
                      })()
                    : tr('Off road', '道路外'),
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
        violations: engine.penalties.penalties.length,
        police: engine.police.state === 'idle' ? null : engine.police.state,
        slip: engine.slipState,
        slippery: engine.slipperyRoad,
        weather: engine.environment.weather,
        lights: engine.lights,
        nav:
          route && engine.destination
            ? {
                manoeuvre: route.next.manoeuvre,
                distanceM: route.next.distanceM,
                roadName: route.next.roadName,
                remainingM: route.remainingM,
                destination: tr(engine.destination.name, engine.destination.nameJa),
              }
            : null,
      });
      if (!engine.destination && ui.destinationId) ui.setDestinationId(null);
      const m = engine.mission;
      if (m) {
        const r = m.result(engine.penalties.points);
        const rules: string[] = [];
        if (m.def.rules.maxPenaltyPoints !== undefined)
          rules.push(tr(`Max ${m.def.rules.maxPenaltyPoints} points (now ${engine.penalties.points})`, `違反点数 ${m.def.rules.maxPenaltyPoints} 点まで（現在 ${engine.penalties.points} 点）`));
        if (m.def.rules.failOnCollision) rules.push(tr('No collisions', '衝突禁止'));
        if (m.def.rules.failOnPedestrianCollision) rules.push(tr('Never hit a pedestrian', '歩行者との接触禁止'));
        if (m.def.rules.failOnRedLight) rules.push(tr('No red lights', '信号無視禁止'));
        const left = m.timeLeft();
        ui.setMission({
          title: m.def.title,
          titleJa: m.def.titleJa,
          clock: m.clock(),
          deadline: m.deadlineClock,
          timeLeft: `${Math.floor(left / 60)}:${String(Math.floor(left % 60)).padStart(2, '0')}`,
          timeLeftS: left,
          destination: (() => {
            const p = engine.map.places.find((x) => x.id === (m.stage === 'return' ? m.def.errand!.returnTo : m.def.destinationId));
            return p ? tr(p.name, p.nameJa) : '';
          })(),
          rules,
          status: m.status,
          reason: m.reason,
          stars: r.stars,
          reward: r.reward,
          potential: computeReward(m.def, true, left, m.violations, m.collisions).total,
          violations: m.violations,
          collisions: m.collisions,
        });
        if (m.status !== 'active' && ui.phase === 'driving') ui.setPhase('mission_result');
      }
      if (ui.phase === 'driving') {
        const warning = coachOn(engine.lesson ? 'lessons' : 'always') ? coach.look() : null;
        if (warning) teach(warning);
        const kmh = speedOf(engine.vehicle) * MS_TO_KMH;
        const limit = engine.locate(engine.vehicle.pos).speedLimitKmh ?? Infinity;
        const { chime } = useSettings.getState().sound;
        // Still over the limit: say it again from time to time, and beep until the car slows down.
        const over = !engine.walker && kmh > limit + 1;
        if (over && kmh > limit + 5 && !engine.lesson && coachOn('always')) {
          const line = coach.advise('speeding_start', { speed_limit_kmh: limit });
          if (line) teach(line);
        }
        const now = performance.now();
        if (!over || !chime || engine.params.kind === 'bicycle' || engine.scenario.rules.feedback !== 'notice') nextBeep.current = now + 400;
        else if (now > nextBeep.current) {
          nextBeep.current = now + 1300;
          playNote('overspeed');
        }
      }
      if (engine.lesson && engine.lesson.status !== 'active' && ui.phase === 'driving' && engine.instructorQueue.length === 0) {
        if (++lessonEndTicks.current > 25) ui.setPhase('lesson_result');
      }
      // Test my driving: time up, or the test ends early when the vehicle is wrecked.
      if (engine.skillTest && ui.phase === 'driving') {
        if (engine.wrecked && speedOf(engine.vehicle) < 0.5) engine.endSkillTest('wrecked');
        if (engine.skillTest.status === 'done') ui.setPhase('test_result');
      }
      if (engine.hazardTest && ui.phase === 'driving') {
        if (engine.wrecked && speedOf(engine.vehicle) < 0.5) engine.hazardTest.end();
        if (engine.hazardTest.status === 'done') ui.setPhase('hazard_result');
      }
      // Game over when the car is wrecked (damage 100 %).
      if (engine.wrecked && !engine.hazardTest && ui.phase === 'driving' && speedOf(engine.vehicle) < 0.5) ui.setPhase('wrecked');
      // Game over when the police catch the participant.
      const ar = engine.police.arrest;
      if (ar && ar !== ui.arrest && ui.phase === 'driving') {
        ui.setArrest(ar);
        engine.endSkillTest('arrested');
        ui.setPhase(engine.skillTest ? 'test_result' : 'arrested');
      }
    }
  });

  return (
    <>
      <EnvironmentRig preset={preset} weather={environment.weather} intensity={envIntensity(environment)} shadows={profile.shadows} flatLamps={!lightCount} sunRef={sunRef} />
      <primitive object={world.root} />
      <primitive object={ball} />
      <primitive object={traffic.root} />
      <primitive object={peds.root} />
      <primitive object={foot.root} />
      <primitive object={police.root} />
      {situations && <primitive object={situations.root} />}
      <primitive object={car.root} />
      <primitive object={beacon.g} />
      <primitive object={skids.mesh} />
      {lampLights.map((l, i) => (
        <primitive key={i} object={l} />
      ))}
      {quality !== 'low' && (
        <EffectComposer multisampling={profile.antialias ? 4 : 0}>
          <Bloom mipmapBlur luminanceThreshold={1.0} luminanceSmoothing={0.2} intensity={preset.night > 0.3 ? 0.9 : 0.45} />
          <ToneMapping mode={ToneMappingMode.ACES_FILMIC} />
        </EffectComposer>
      )}
    </>
  );
}

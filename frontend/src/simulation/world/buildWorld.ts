import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { SimulationEngine } from '../engine/SimulationEngine';
import { CURB_HEIGHT, leftOf } from '../maps/RoadNetwork';
import type { Prop, WorldLayout } from './layout';
import {
  QuadBatch,
  buildAsphalt,
  buildBlocks,
  buildBuildings,
  buildLinearProps,
  buildMarkings,
} from './geometryBuilders';
import {
  asphaltTexture,
  busStopSignTexture,
  crosswalkSignTexture,
  facadeTexture,
  grassTexture,
  konbiniFrontTexture,
  konbiniSignTexture,
  lotTexture,
  parkingSignTexture,
  pavingTexture,
  roadSymbolTexture,
  roadTextTexture,
  shopSignTexture,
  shopfrontTexture,
  speedSignTexture,
  stopSignTexture,
  vendingFrontTexture,
} from './textures';
import { buildCarModel } from '../vehicles/carModel';
import type { SignalAspect, SignalController } from '../traffic-lights/SignalController';
import { yawFromDir } from '../../utils/math';

export interface WorldScene {
  root: THREE.Group;
  /** Update time-varying visuals (signal lamps). Cheap; call every frame. */
  update(simTime: number): void;
  dispose(): void;
}

const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ roughness: 0.85, ...o });

/** Build the static 3-D world from the engine's road network and layout. */
export function buildWorld(engine: SimulationEngine, opts: { shadows: boolean }): WorldScene {
  const root = new THREE.Group();
  root.name = 'world';
  const net = engine.network;
  const layout = engine.layout;
  const disposables: { dispose(): void }[] = [];
  const track = <T extends { dispose(): void }>(x: T): T => {
    disposables.push(x);
    return x;
  };
  const mesh = (g: THREE.BufferGeometry, m: THREE.Material, receive = true, cast = false) => {
    const me = new THREE.Mesh(track(g), m);
    me.receiveShadow = receive && opts.shadows;
    me.castShadow = cast && opts.shadows;
    root.add(me);
    return me;
  };

  // ── Ground & surfaces ──────────────────────────────────────────────────
  const groundTex = lotTexture().clone();
  groundTex.repeat.set(160, 160);
  groundTex.needsUpdate = true;
  const ground = new THREE.Mesh(
    track(new THREE.PlaneGeometry(1600, 1600)),
    track(std({ map: groundTex, color: '#8c9a72' })),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.03;
  ground.receiveShadow = opts.shadows;
  root.add(ground);

  const asphaltMat = track(std({ map: asphaltTexture(), roughness: 0.95 }));
  mesh(buildAsphalt(net, layout), asphaltMat);
  const blocks = buildBlocks(net);
  mesh(blocks.paving, track(std({ map: pavingTexture() })));
  mesh(blocks.lots, track(std({ map: lotTexture(), color: '#b5ad9a' })));
  mesh(blocks.kerbs, track(std({ color: '#a8a49c' })));
  const grass = new QuadBatch();
  for (const a of layout.groundAreas) if (a.kind === 'park_grass') grass.rect(a, CURB_HEIGHT + 0.004, 4);
  if (!grass.empty) mesh(grass.build(), track(std({ map: grassTexture() })));

  // ── Markings ───────────────────────────────────────────────────────────
  const marks = buildMarkings(net, layout.lotMarkings);
  const markMat = (color: string) =>
    track(std({ color, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  mesh(marks.white, markMat('#f2f2ee'));
  mesh(marks.yellow, markMat('#e8b220'));
  const decalGeo = track(new THREE.PlaneGeometry(1, 1));
  decalGeo.rotateX(-Math.PI / 2);
  const decalMats = new Map<string, THREE.Material>();
  for (const d of marks.decals) {
    let mat = decalMats.get(d.texture);
    if (!mat) {
      const tex =
        d.kind === 'text'
          ? roadTextTexture(d.texture)
          : roadSymbolTexture(d.texture as 'straight_left' | 'straight_right' | 'diamond');
      mat = track(
        std({ map: tex, transparent: true, alphaTest: 0.3, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 }),
      );
      decalMats.set(d.texture, mat);
    }
    const m = new THREE.Mesh(decalGeo, mat);
    m.scale.set(d.width, 1, d.length);
    m.position.set(d.center.x, 0.014, d.center.z);
    m.rotation.y = yawFromDir(d.dir) + Math.PI;
    m.receiveShadow = opts.shadows;
    root.add(m);
  }

  // ── Buildings ──────────────────────────────────────────────────────────
  const bg = buildBuildings(layout.buildings);
  for (const kind of ['house', 'apartment', 'office', 'shopUpper'] as const) {
    const g = bg.walls[kind];
    if (!g) continue;
    mesh(g, track(std({ map: facadeTexture(kind), vertexColors: true, side: THREE.DoubleSide })), true, true);
  }
  if (bg.roofs) mesh(bg.roofs, track(std({ vertexColors: true, roughness: 0.7, side: THREE.DoubleSide })), true, true);
  if (bg.details) mesh(bg.details, track(std({ vertexColors: true })), true, true);
  const unitPlane = track(new THREE.PlaneGeometry(1, 1));
  for (const sf of bg.shopfronts) {
    const m = new THREE.Mesh(unitPlane, std({ map: shopfrontTexture(sf.variant), roughness: 0.4 }));
    m.scale.set(sf.width, sf.height, 1);
    m.position.copy(sf.center);
    m.rotation.y = sf.yaw;
    root.add(m);
  }
  for (const s of bg.signs) {
    const m = new THREE.Mesh(
      unitPlane,
      std({ map: shopSignTexture(s.building.signText ?? '', s.building.signColor ?? '#333'), emissive: '#222', roughness: 0.5 }),
    );
    m.scale.set(s.width, s.height, 1);
    m.position.copy(s.center);
    m.rotation.y = s.yaw;
    root.add(m);
  }
  for (const b of layout.buildings.filter((x) => x.type === 'konbini')) root.add(buildKonbini(b, opts.shadows));

  // ── Linear props (guard fences, walls) ─────────────────────────────────
  const lin = buildLinearProps(layout);
  if (lin.rails) mesh(lin.rails, track(std({ color: '#f1f1ef', metalness: 0.3, roughness: 0.5 })), false, true);
  if (lin.walls) mesh(lin.walls, track(std({ color: '#9c9890' })), true, true);

  // ── Instanced point props ──────────────────────────────────────────────
  const groups = new Map<string, Prop[]>();
  for (const p of layout.props) {
    const key = `${p.kind}:${p.variant ?? 0}:${p.value ?? ''}`;
    (groups.get(key) ?? groups.set(key, []).get(key)!).push(p);
  }
  const tmp = new THREE.Matrix4();
  const tmpQ = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const propMatrix = (p: Prop, scale = 1) =>
    new THREE.Matrix4().compose(
      new THREE.Vector3(p.pos.x, CURB_HEIGHT, p.pos.z),
      tmpQ.setFromAxisAngle(up, p.yaw).clone(),
      new THREE.Vector3(scale, scale, scale),
    );
  const instanced = (parts: Part[], props: Prop[], scaleOf?: (p: Prop) => number, colorOf?: (p: Prop) => string | undefined) => {
    for (const part of parts) {
      const im = new THREE.InstancedMesh(part.geometry, part.material, props.length);
      props.forEach((p, i) => {
        tmp.multiplyMatrices(propMatrix(p, scaleOf?.(p) ?? 1), part.local);
        im.setMatrixAt(i, tmp);
        const c = part.tintable ? colorOf?.(p) : undefined;
        if (c) im.setColorAt(i, new THREE.Color(c));
      });
      im.castShadow = opts.shadows && part.cast !== false;
      im.receiveShadow = opts.shadows;
      im.computeBoundingSphere();
      root.add(im);
    }
  };

  const templates = makeTemplates();
  const parkedCars: Prop[] = [];
  for (const [key, props] of groups) {
    const [kind, variantStr, value] = key.split(':');
    const variant = Number(variantStr);
    switch (kind) {
      case 'utility_pole':
        instanced(templates.utilityPole(variant === 1), props);
        break;
      case 'streetlight':
        instanced(templates.streetlight, props);
        break;
      case 'street_tree':
      case 'garden_tree':
        instanced(templates.tree(variant, kind === 'street_tree'), props, (p) => 0.85 + ((p.pos.x * 7.13 + p.pos.z * 3.7) % 1 + 1) % 1 * 0.35);
        break;
      case 'vending_machine':
        instanced(templates.vending(variant), props);
        break;
      case 'recycle_bin':
        instanced(templates.recycleBin, props);
        break;
      case 'speed_sign':
        instanced(templates.roundSign(speedSignTexture(Number(value))), props);
        break;
      case 'stop_sign':
        instanced(templates.stopSign, props);
        break;
      case 'crosswalk_sign':
        instanced(templates.squareSign(crosswalkSignTexture()), props);
        break;
      case 'parking_sign':
        instanced(templates.parkingSign, props);
        break;
      case 'bench':
        instanced(templates.bench, props);
        break;
      case 'parked_car':
        parkedCars.push(...props);
        break;
      case 'bicycle_rack':
        for (const p of props) root.add(buildBicycleRack(p, templates));
        break;
      case 'bus_stop':
        for (const p of props) root.add(buildBusStop(p, templates));
        break;
      case 'konbini_pole_sign':
        for (const p of props) root.add(buildKonbiniPoleSign(p));
        break;
    }
  }

  // Parked cars: one merged geometry per material, instanced across all cars.
  if (parkedCars.length) {
    for (const part of flattenCar(engine)) {
      instanced([part], parkedCars, undefined, (p) => p.color);
    }
  }

  // ── Overhead cables ────────────────────────────────────────────────────
  const cablePts: number[] = [];
  for (const run of layout.cableRuns) {
    for (let i = 0; i < run.points.length - 1; i++) {
      const a = run.points[i];
      const b = run.points[i + 1];
      const d = { x: b.x - a.x, z: b.z - a.z };
      const len = Math.hypot(d.x, d.z);
      const n = leftOf({ x: d.x / len, z: d.z / len });
      const wires: [number, number][] = [
        [9.2, -0.7],
        [9.2, 0.7],
        [8.6, 0],
        [7.4, 0.35],
        [5.8, 0.25],
        [5.5, -0.2],
      ];
      for (const [h, o] of wires) {
        const sag = 0.35 + 0.15 * Math.abs(o) + (h < 7 ? 0.25 : 0);
        const N = 10;
        for (let k = 0; k < N; k++) {
          for (const t of [k / N, (k + 1) / N]) {
            cablePts.push(a.x + d.x * t + n.x * o, CURB_HEIGHT + h - sag * 4 * t * (1 - t), a.z + d.z * t + n.z * o);
          }
        }
      }
    }
  }
  if (cablePts.length) {
    const g = track(new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.Float32BufferAttribute(cablePts, 3));
    root.add(new THREE.LineSegments(g, track(new THREE.LineBasicMaterial({ color: '#1d1f22' }))));
  }

  // ── Distant hills (horizon) ────────────────────────────────────────────
  const hillMat = track(std({ color: '#55704a', roughness: 1, flatShading: true }));
  const hillGeo = track(new THREE.ConeGeometry(1, 1, 7));
  for (let i = 0; i < 28; i++) {
    const a = (i / 28) * Math.PI * 2;
    const r = 520 + ((i * 37) % 9) * 22;
    const h = 40 + ((i * 53) % 7) * 14;
    const m = new THREE.Mesh(hillGeo, hillMat);
    m.scale.set(150 + ((i * 29) % 5) * 30, h, 150);
    m.position.set(Math.cos(a) * r, h / 2 - 5, Math.sin(a) * r);
    root.add(m);
  }

  // ── Traffic signals ────────────────────────────────────────────────────
  const lampSets: { ctrl: SignalController; group: 'A' | 'B'; mats: Record<SignalAspect, THREE.MeshStandardMaterial> }[] = [];
  const lampMats = new Map<string, Record<SignalAspect, THREE.MeshStandardMaterial>>();
  for (const p of layout.props.filter((x) => x.kind === 'traffic_signal')) {
    const ctrl = engine.signals.get(p.intersectionId!);
    if (!ctrl || !p.signalGroup) continue;
    const key = `${p.intersectionId}:${p.signalGroup}`;
    let mats = lampMats.get(key);
    if (!mats) {
      mats = {
        green: track(std({ color: '#0d2a22', emissive: '#00d39a', emissiveIntensity: 0 })),
        yellow: track(std({ color: '#2d2508', emissive: '#ffb300', emissiveIntensity: 0 })),
        red: track(std({ color: '#2d0b0b', emissive: '#ff2a1a', emissiveIntensity: 0 })),
      };
      lampMats.set(key, mats);
      lampSets.push({ ctrl, group: p.signalGroup, mats });
    }
    root.add(buildTrafficSignal(p, mats, opts.shadows));
  }

  return {
    root,
    update(simTime: number) {
      for (const s of lampSets) {
        const aspect = s.ctrl.aspect(s.group, simTime);
        for (const k of ['green', 'yellow', 'red'] as const) s.mats[k].emissiveIntensity = k === aspect ? 2.4 : 0.02;
      }
    },
    dispose() {
      for (const d of disposables) d.dispose();
      root.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh && !disposables.includes(m.geometry)) {
          /* shared templates are cached for the page lifetime */
        }
      });
    },
  };
}

/**
 * Bake the procedural car model into one merged geometry per material so a
 * whole car costs a handful of draw calls. The paint part is tintable.
 */
function flattenCar(engine: SimulationEngine): Part[] {
  const car = buildCarModel(engine.params, '#ffffff', { interior: false, lights: false });
  car.root.updateMatrixWorld(true);
  const byMat = new Map<THREE.Material, THREE.BufferGeometry[]>();
  car.root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh || Array.isArray(m.material)) return;
    const g = m.geometry.clone().applyMatrix4(m.matrixWorld);
    const ni = g.index ? g.toNonIndexed() : g;
    for (const name of Object.keys(ni.attributes)) if (name !== 'position' && name !== 'normal') ni.deleteAttribute(name);
    (byMat.get(m.material) ?? byMat.set(m.material, []).get(m.material)!).push(ni);
  });
  const parts: Part[] = [];
  for (const [material, geoms] of byMat) {
    const merged = mergeGeometries(geoms);
    if (!merged) continue;
    const mat = material as THREE.MeshStandardMaterial;
    const tintable = mat.color?.getHexString() === 'ffffff' && !mat.map && mat.metalness > 0.3 && mat.metalness < 0.4;
    parts.push({ geometry: merged, material: mat.map ? new THREE.MeshStandardMaterial({ color: '#f2f2f2' }) : mat, local: new THREE.Matrix4(), tintable });
  }
  return parts;
}

// ── Templates ────────────────────────────────────────────────────────────

interface Part {
  geometry: THREE.BufferGeometry;
  material: THREE.Material | THREE.Material[];
  local: THREE.Matrix4;
  tintable?: boolean;
  cast?: boolean;
}

const at = (x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) =>
  new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z),
    new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz)),
    new THREE.Vector3(1, 1, 1),
  );

let templateCache: ReturnType<typeof createTemplates> | null = null;
function makeTemplates() {
  return (templateCache ??= createTemplates());
}

function createTemplates() {
  const concrete = std({ color: '#a7a8a6' });
  const metal = std({ color: '#8d9196', metalness: 0.5, roughness: 0.45 });
  const darkMetal = std({ color: '#3c4044', metalness: 0.4, roughness: 0.5 });
  const lampMat = std({ color: '#f5f3e8', emissive: '#fff6d8', emissiveIntensity: 0.6 });
  const signBack = std({ color: '#9aa0a6', metalness: 0.4 });
  const trunk = std({ color: '#5b4636' });
  const leaves = [std({ color: '#3f6b35', flatShading: true }), std({ color: '#4d7a3a', flatShading: true }), std({ color: '#2f5a33', flatShading: true })];

  const poleGeo = new THREE.CylinderGeometry(0.13, 0.17, 10, 10);
  const armGeo = new THREE.BoxGeometry(0.1, 0.1, 1.6);
  const smallArm = new THREE.BoxGeometry(0.05, 0.05, 1.0);
  const lampHead = new THREE.BoxGeometry(0.22, 0.1, 0.4);
  const transformer = new THREE.CylinderGeometry(0.28, 0.28, 0.95, 10);
  const slimPole = new THREE.CylinderGeometry(0.04, 0.04, 2.9, 6);

  const utilityPole = (withTransformer: boolean): Part[] => {
    const parts: Part[] = [
      { geometry: poleGeo, material: concrete, local: at(0, 5, 0) },
      { geometry: armGeo, material: darkMetal, local: at(0, 9.2, 0) },
      { geometry: smallArm, material: darkMetal, local: at(0, 6.1, 0.55) },
      { geometry: lampHead, material: lampMat, local: at(0, 6.05, 1.05), cast: false },
    ];
    if (withTransformer) parts.push({ geometry: transformer, material: metal, local: at(0, 7.3, -0.45) });
    return parts;
  };

  const streetlight: Part[] = [
    { geometry: new THREE.CylinderGeometry(0.08, 0.11, 8, 8), material: metal, local: at(0, 4, 0) },
    { geometry: new THREE.BoxGeometry(0.07, 0.07, 1.9), material: metal, local: at(0, 7.95, 0.92, -0.1) },
    { geometry: new THREE.BoxGeometry(0.34, 0.12, 0.7), material: lampMat, local: at(0, 7.95, 1.85), cast: false },
  ];

  const foliageGeo = new THREE.IcosahedronGeometry(1, 0);
  const tree = (variant: number, street: boolean): Part[] => {
    const tH = street ? 2.6 : 1.8;
    const trunkGeo = new THREE.CylinderGeometry(0.11, 0.16, tH, 6);
    const scaleM = (s: number, x: number, y: number, z: number) =>
      new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion(), new THREE.Vector3(s, s * 0.85, s));
    return [
      { geometry: trunkGeo, material: trunk, local: at(0, tH / 2, 0) },
      { geometry: foliageGeo, material: leaves[variant % 3], local: scaleM(street ? 1.7 : 1.3, 0, tH + 0.9, 0) },
      { geometry: foliageGeo, material: leaves[(variant + 1) % 3], local: scaleM(street ? 1.2 : 0.95, 0.4, tH + 1.9, 0.2) },
      { geometry: foliageGeo, material: leaves[(variant + 2) % 3], local: scaleM(street ? 1.0 : 0.8, -0.6, tH + 1.3, -0.3) },
    ];
  };

  const vendingGeo = new THREE.BoxGeometry(1.0, 1.83, 0.8);
  const vendingMats = new Map<number, THREE.Material[]>();
  const vending = (variant: number): Part[] => {
    let mats = vendingMats.get(variant);
    if (!mats) {
      const body = std({ color: ['#f4f4f4', '#1f5fb4', '#c8202a'][variant % 3], roughness: 0.5 });
      const front = std({ map: vendingFrontTexture(variant), emissive: '#ffffff', emissiveMap: vendingFrontTexture(variant), emissiveIntensity: 0.18, roughness: 0.35 });
      mats = [body, body, body, body, front, body];
      vendingMats.set(variant, mats);
    }
    return [{ geometry: vendingGeo, material: mats, local: at(0, 0.915, 0) }];
  };

  const recycleBin: Part[] = [
    { geometry: new THREE.BoxGeometry(0.5, 0.9, 0.45), material: std({ color: '#2c6fb5' }), local: at(0, 0.45, 0) },
    { geometry: new THREE.BoxGeometry(0.52, 0.06, 0.47), material: std({ color: '#e9e9e9' }), local: at(0, 0.92, 0) },
  ];

  const roundSign = (tex: THREE.Texture): Part[] => [
    { geometry: slimPole, material: metal, local: at(0, 1.45, 0) },
    { geometry: new THREE.CircleGeometry(0.3, 28), material: std({ map: tex, roughness: 0.4 }), local: at(0, 2.55, 0.05), cast: false },
    { geometry: new THREE.CircleGeometry(0.3, 28), material: signBack, local: at(0, 2.55, 0.045, 0, Math.PI) },
  ];

  const triGeo = new THREE.CircleGeometry(0.46, 3, -Math.PI / 2);
  const stopSign: Part[] = [
    { geometry: slimPole, material: metal, local: at(0, 1.45, 0) },
    { geometry: triGeo, material: std({ map: stopSignTexture(), roughness: 0.4 }), local: at(0, 2.4, 0.05), cast: false },
    { geometry: triGeo, material: signBack, local: at(0, 2.4, 0.045, 0, Math.PI) },
  ];

  const squareSign = (tex: THREE.Texture): Part[] => [
    { geometry: slimPole, material: metal, local: at(0, 1.45, 0) },
    { geometry: new THREE.PlaneGeometry(0.6, 0.6), material: std({ map: tex, roughness: 0.4 }), local: at(0, 2.55, 0.05), cast: false },
    { geometry: new THREE.PlaneGeometry(0.6, 0.6), material: signBack, local: at(0, 2.55, 0.045, 0, Math.PI) },
  ];

  const parkingSign: Part[] = [
    { geometry: new THREE.CylinderGeometry(0.05, 0.05, 3.2, 6), material: metal, local: at(-0.4, 1.6, 0) },
    { geometry: new THREE.CylinderGeometry(0.05, 0.05, 3.2, 6), material: metal, local: at(0.4, 1.6, 0) },
    { geometry: new THREE.PlaneGeometry(0.9, 1.35), material: std({ map: parkingSignTexture(), emissive: '#111' }), local: at(0, 2.45, 0.06), cast: false },
    { geometry: new THREE.BoxGeometry(0.9, 1.35, 0.06), material: signBack, local: at(0, 2.45, 0) },
    // Fare machine.
    { geometry: new THREE.BoxGeometry(0.5, 1.3, 0.4), material: std({ color: '#e8e4d8' }), local: at(1.2, 0.65, 0) },
  ];

  const bench: Part[] = [
    { geometry: new THREE.BoxGeometry(1.8, 0.06, 0.45), material: std({ color: '#8b5a2b' }), local: at(0, 0.45, 0, 0, Math.PI / 2) },
    { geometry: new THREE.BoxGeometry(1.8, 0.4, 0.05), material: std({ color: '#8b5a2b' }), local: at(-0.22, 0.75, 0, 0, Math.PI / 2) },
    { geometry: new THREE.BoxGeometry(0.06, 0.45, 0.4), material: darkMetal, local: at(0, 0.22, 0.75) },
    { geometry: new THREE.BoxGeometry(0.06, 0.45, 0.4), material: darkMetal, local: at(0, 0.22, -0.75) },
  ];

  // Bicycle: merged wheels + frame.
  const bikeParts: THREE.BufferGeometry[] = [];
  for (const z of [-0.52, 0.52]) {
    const w = new THREE.TorusGeometry(0.33, 0.025, 6, 18);
    w.rotateY(Math.PI / 2);
    w.translate(0, 0.35, z);
    bikeParts.push(w.toNonIndexed());
  }
  for (const [len, x, y, z, rx] of [
    [0.75, 0, 0.62, 0.05, Math.PI / 2 - 0.2],
    [0.62, 0, 0.5, -0.26, 0.7],
    [0.5, 0, 0.5, 0.36, -0.5],
    [0.32, 0, 0.82, -0.3, 0],
  ] as number[][]) {
    const b = new THREE.BoxGeometry(0.04, len, 0.04);
    b.rotateX(rx);
    b.translate(x, y, z);
    bikeParts.push(b.toNonIndexed());
  }
  const handle = new THREE.BoxGeometry(0.5, 0.035, 0.035);
  handle.translate(0, 0.98, 0.42);
  bikeParts.push(handle.toNonIndexed());
  const basket = new THREE.BoxGeometry(0.35, 0.22, 0.3);
  basket.translate(0, 0.9, 0.7);
  bikeParts.push(basket.toNonIndexed());
  for (const g of bikeParts) g.deleteAttribute('uv');
  const bicycleGeo = mergeGeometries(bikeParts)!;
  const bicycleMat = std({ color: '#ffffff', metalness: 0.3, roughness: 0.5 });

  return {
    utilityPole,
    streetlight,
    tree,
    vending,
    recycleBin,
    roundSign,
    stopSign,
    squareSign,
    parkingSign,
    bench,
    bicycleGeo,
    bicycleMat,
    metal,
    darkMetal,
    signBack,
  };
}

function buildBicycleRack(p: Prop, t: ReturnType<typeof createTemplates>): THREE.Group {
  const g = new THREE.Group();
  g.position.set(p.pos.x, CURB_HEIGHT, p.pos.z);
  g.rotation.y = p.yaw;
  const L = p.length ?? 3;
  const rail = new THREE.Mesh(new THREE.BoxGeometry(L, 0.05, 0.05), t.metal);
  rail.position.set(0, 0.35, 0.6);
  g.add(rail);
  const n = Math.floor(L / 0.75);
  const colors = ['#c0392b', '#ecf0f1', '#2c3e50', '#7f8c8d', '#16a085', '#f1c40f', '#8e44ad'];
  const im = new THREE.InstancedMesh(t.bicycleGeo, t.bicycleMat, n);
  for (let i = 0; i < n; i++) {
    const m = new THREE.Matrix4().makeTranslation(-L / 2 + 0.4 + i * 0.75, 0, 0);
    im.setMatrixAt(i, m);
    im.setColorAt(i, new THREE.Color(colors[(i * 3 + Math.round(p.pos.x)) % colors.length]));
  }
  im.castShadow = true;
  g.add(im);
  return g;
}

function buildBusStop(p: Prop, t: ReturnType<typeof createTemplates>): THREE.Group {
  const g = new THREE.Group();
  g.position.set(p.pos.x, CURB_HEIGHT, p.pos.z);
  g.rotation.y = p.yaw; // +Z faces the carriageway
  const glass = std({ color: '#9fb8c4', transparent: true, opacity: 0.45, roughness: 0.1 });
  const roof = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.08, 1.5), t.metal);
  roof.position.set(0, 2.45, 0);
  g.add(roof);
  const back = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.6, 0.04), glass);
  back.position.set(0, 1.4, -0.65);
  g.add(back);
  for (const x of [-1.6, 1.6]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.45, 0.08), t.metal);
    post.position.set(x, 1.22, -0.6);
    g.add(post);
  }
  const bench = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.06, 0.4), std({ color: '#7b5130' }));
  bench.position.set(0, 0.45, -0.35);
  g.add(bench);
  // Bus-stop sign pole at the kerb end.
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.6, 6), t.metal);
  pole.position.set(2.2, 1.3, 0.55);
  g.add(pole);
  for (const [ry, tex] of [
    [0, busStopSignTexture()],
    [Math.PI, busStopSignTexture()],
  ] as [number, THREE.Texture][]) {
    const s = new THREE.Mesh(new THREE.CircleGeometry(0.3, 24), std({ map: tex }));
    s.position.set(2.2, 2.5, 0.55 + (ry ? -0.01 : 0.01));
    s.rotation.y = ry + Math.PI / 2;
    g.add(s);
  }
  g.traverse((o) => (o.castShadow = true));
  return g;
}

function buildKonbiniPoleSign(p: Prop): THREE.Group {
  const g = new THREE.Group();
  g.position.set(p.pos.x, CURB_HEIGHT, p.pos.z);
  g.rotation.y = p.yaw;
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 6, 10), std({ color: '#d9d9d6' }));
  pole.position.y = 3;
  g.add(pole);
  const signMat = std({ map: konbiniSignTexture(), emissive: '#ffffff', emissiveMap: konbiniSignTexture(), emissiveIntensity: 0.25 });
  const box = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.0, 0.4), [
    std({ color: '#0f8f86' }),
    std({ color: '#0f8f86' }),
    std({ color: '#0f8f86' }),
    std({ color: '#0f8f86' }),
    signMat,
    signMat,
  ]);
  box.position.y = 6.3;
  g.add(box);
  g.traverse((o) => (o.castShadow = true));
  return g;
}

function buildKonbini(b: { minX: number; maxX: number; minZ: number; maxZ: number; height: number }, shadows: boolean): THREE.Group {
  const g = new THREE.Group();
  const w = b.maxX - b.minX;
  const d = b.maxZ - b.minZ;
  const h = b.height;
  g.position.set((b.minX + b.maxX) / 2, CURB_HEIGHT, (b.minZ + b.maxZ) / 2);
  const white = std({ color: '#f3f3f0' });
  const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), white);
  body.position.y = h / 2;
  body.castShadow = shadows;
  body.receiveShadow = shadows;
  g.add(body);
  // Front faces −Z (toward Main Road).
  const front = new THREE.Mesh(
    new THREE.PlaneGeometry(w - 1, 2.9),
    std({ map: konbiniFrontTexture(), emissive: '#ffffff', emissiveMap: konbiniFrontTexture(), emissiveIntensity: 0.35, roughness: 0.2 }),
  );
  front.position.set(0, 1.5, -d / 2 - 0.02);
  front.rotation.y = Math.PI;
  g.add(front);
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(w, 1.3),
    std({ map: konbiniSignTexture(), emissive: '#ffffff', emissiveMap: konbiniSignTexture(), emissiveIntensity: 0.3 }),
  );
  sign.position.set(0, h - 0.8, -d / 2 - 0.03);
  sign.rotation.y = Math.PI;
  g.add(sign);
  // Brand stripes around the other three sides.
  for (const [sx, sz, ry, len] of [
    [w / 2 + 0.02, 0, Math.PI / 2, d],
    [-w / 2 - 0.02, 0, -Math.PI / 2, d],
    [0, d / 2 + 0.02, 0, w],
  ] as number[][]) {
    const teal = new THREE.Mesh(new THREE.PlaneGeometry(len, 0.35), std({ color: '#0f8f86' }));
    teal.position.set(sx, h - 0.6, sz);
    teal.rotation.y = ry;
    g.add(teal);
    const orange = new THREE.Mesh(new THREE.PlaneGeometry(len, 0.18), std({ color: '#f39a1e' }));
    orange.position.set(sx, h - 0.92, sz);
    orange.rotation.y = ry;
    g.add(orange);
  }
  // Entrance canopy.
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(w - 2, 0.12, 1.4), white);
  canopy.position.set(0, 3.05, -d / 2 - 0.7);
  canopy.castShadow = shadows;
  g.add(canopy);
  // Rooftop units.
  const unit = new THREE.Mesh(new THREE.BoxGeometry(3, 1.1, 2), std({ color: '#a2a4a6' }));
  unit.position.set(w / 4, h + 0.55, d / 5);
  g.add(unit);
  return g;
}

function buildTrafficSignal(p: Prop, mats: Record<SignalAspect, THREE.MeshStandardMaterial>, shadows: boolean): THREE.Group {
  // Local frame: +Z = toward the carriageway (arm direction), +X = inbound
  // travel direction, so lamps face −X (toward approaching drivers).
  const g = new THREE.Group();
  g.position.set(p.pos.x, CURB_HEIGHT, p.pos.z);
  g.rotation.y = p.yaw;
  const arm = p.armLength ?? 4;
  const grey = std({ color: '#7d8287', metalness: 0.4, roughness: 0.5 });
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.16, 6.2, 10), grey);
  pole.position.y = 3.1;
  g.add(pole);
  const armMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, arm + 0.3, 8), grey);
  armMesh.rotation.x = Math.PI / 2;
  armMesh.position.set(0, 5.8, (arm + 0.3) / 2);
  g.add(armMesh);
  const housingMat = std({ color: '#8b9095', metalness: 0.3, roughness: 0.6 });
  const housing = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.48, 1.32), housingMat);
  housing.position.set(0, 5.45, arm);
  g.add(housing);
  // Japanese order seen by the driver: green (left) – yellow – red (right).
  // Driver's right is local +Z here.
  const lampGeo = new THREE.CircleGeometry(0.15, 20);
  const visorGeo = new THREE.CylinderGeometry(0.19, 0.19, 0.22, 16, 1, true, 0, Math.PI);
  const order: [SignalAspect, number][] = [
    ['green', -0.42],
    ['yellow', 0],
    ['red', 0.42],
  ];
  for (const [aspect, dz] of order) {
    const lamp = new THREE.Mesh(lampGeo, mats[aspect]);
    lamp.position.set(-0.165, 5.45, arm + dz);
    lamp.rotation.y = -Math.PI / 2;
    g.add(lamp);
    const visor = new THREE.Mesh(visorGeo, housingMat);
    visor.rotation.z = Math.PI / 2;
    visor.rotation.y = Math.PI / 2;
    visor.position.set(-0.27, 5.45, arm + dz);
    g.add(visor);
  }
  // Back plate (sun shield) behind the lamps.
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.62, 1.5), std({ color: '#2a2c2e' }));
  plate.position.set(0.17, 5.45, arm);
  g.add(plate);
  g.traverse((o) => {
    o.castShadow = shadows;
  });
  return g;
}

export type { WorldLayout };

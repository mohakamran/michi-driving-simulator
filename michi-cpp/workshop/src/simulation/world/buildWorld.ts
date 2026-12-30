import { RAMP, FUEL_BRANDS, FUEL_SITE, facingYaw, konbiniDoor, konbiniPlan } from './services';
import { junctionNames } from '../maps/junctionNames';
import { ROAD_SIGNS, SIGN_NAMES, buildDirectionBoard, junctionPlateTexture, pathPlateTexture, roadSignTexture, type RoadSign } from './roadSigns';
import { buildBikeShelter, buildBillboard, buildStreetBuildings } from './streetBuildings';
import { fuelSignTexture, pumpTexture, shelfTexture } from './textures';
import { allRails } from './railway';
import { buildFlyover } from './flyover';
import { animalSign, bigScreen, buildMountains, buildRailway, citySkyline, greenhouse, scarecrow, skyTower, tunnelHill } from './mapProps';
import { Walkways } from '../pedestrians/Walkways';
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Town } from '../town';
import { CURB_HEIGHT, leftOf, WORLD_REACH } from '../maps/RoadNetwork';
import type { Prop, Rect, WorldLayout } from './layout';
import {
  QuadBatch,
  buildAsphalt,
  buildBlocks,
  buildBuildings,
  buildLinearProps,
  buildMarkings,
  buildRivers,
  cutRects,
} from './geometryBuilders';
import {
  asphaltTexture,
  busStopSignTexture,
  crosswalkSignTexture,
  facadeTexture,
  grassTexture,
  paddyTexture,
  fieldTexture,
  concreteTexture,
  konbiniBrand,
  konbiniFrontTexture,
  konbiniSignTexture,
  verticalSignTexture,
  norenTexture,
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
  facadeNightTexture,
  glowTexture,
  pedLampTexture,
  pushButtonSignTexture,
  arrowLampTexture,
  signalLampTexture,
  pushButtonTallTexture,
  plateTexture,
  schoolZoneSignTexture,
} from './textures';
import { aiSpec } from '../vehicles/carModel';
import { carParts, LIGHT_COLORS, parkedBikeParts } from '../vehicles/carInstancing';
import type { RealId } from '../vehicles/realVehicles';
import type { HeavyStyle } from '../vehicles/heavyVehicles';
import { CAR_STYLE_DIMS, type CarStyle, type TwoWheelStyle } from '../traffic/styles';
import { envDarkness, envIntensity, envStreetLights, isDaylight, type EnvironmentConfig } from '../scenarios/types';
import { buildGrass, type GrassField } from './grassField';
import { buildHomes, realProp, type PropId } from './realProps';
import { hedgeGeometry, hedgeLeafTexture, treeGeometry, treeMaterials, type TreeKind } from './trees';
import { buildCourse } from './courseRender';
import {
  buildCurveMirror,
  buildFootbridge,
  buildGuideSign,
  buildPostBox,
  buildShrine,
  buildStoneLantern,
  buildTorii,
  buildPhoneBooth,
} from './japaneseProps';
import { batchStatic } from './staticBatch';
import { FlashingSignal, type SignalAspect, type SignalController } from '../traffic-lights/SignalController';
import { yawFromDir } from '../../utils/math';

/** Lawns and plots lie just under the yards, lanes and fields drawn on them: always behind, or they flicker through from afar. */
const BEHIND = { polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 8 };

export interface WorldScene {
  root: THREE.Group;
  /** Keeps the grass around the viewer. */
  follow(x: number, z: number): void;
  /** Update time-varying visuals (signal lamps). Cheap; call every frame. */
  update(simTime: number): void;
  /** Lamp heads (x, z, height) for real-time light pooling near the camera. */
  lamps: { x: number; z: number; h: number }[];
  /** Convex road mirrors (カーブミラー): world position of the pair of heads and their mirror faces. */
  curveMirrors: { pos: THREE.Vector3; faces: THREE.Mesh[] }[];
  /** Apply time-of-day / weather to emissive lamps, windows and road wetness. */
  setEnvironment(env: EnvironmentConfig): void;
  dispose(): void;
}

const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ roughness: 0.85, ...o });

/** Build the static 3-D world from the engine's road network and layout. */
export function buildWorld(town: Town, opts: { shadows: boolean; /** Tufts of real grass around the viewer (0 = none). */ grass?: number }): WorldScene {
  const root = new THREE.Group();
  root.name = 'world';
  const net = town.network;
  const layout = town.layout;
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
  groundTex.repeat.set(WORLD_REACH / 5, WORLD_REACH / 5);
  groundTex.needsUpdate = true;
  /** Ground materials that turn white under snow: [material, its texture, its colour]. */
  const snowMats: [THREE.MeshStandardMaterial, THREE.Texture | null, THREE.Color][] = [];
  const snowy = <M extends THREE.MeshStandardMaterial>(m: M): M => {
    snowMats.push([m, m.map, m.color.clone()]);
    return m;
  };
  const ground = new THREE.Mesh(track(groundAround(net.rivers)), snowy(track(std({ map: groundTex, color: '#8c9a72', polygonOffset: true, polygonOffsetFactor: 4, polygonOffsetUnits: 40 }))));
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.03;
  ground.receiveShadow = opts.shadows;
  root.add(ground);

  /** Materials whose emissive intensity follows the night factor: [material, day, night]. */
  const nightMats: [THREE.MeshStandardMaterial, number, number][] = [];
  const glowMeshes: THREE.Object3D[] = [];
  const asphaltMat = track(std({ map: asphaltTexture(), roughness: 0.95 }));
  mesh(buildAsphalt(net, layout), asphaltMat);
  // 高架: the roads that pass over others.
  const overs = net.roads.filter((r) => r.def.over).map((r) => buildFlyover(net, r));
  if (overs.length) {
    const stone = track(std({ color: '#b9b5ab', roughness: 0.9 }));
    const rail = track(std({ color: '#d9dcdc', metalness: 0.5, roughness: 0.45 }));
    const ground2 = track(std({ map: concreteTexture() }));
    for (const f of overs) {
      mesh(f.asphalt, asphaltMat, true, true);
      mesh(f.concrete, stone, true, true);
      mesh(f.paving, ground2);
      mesh(f.rail, rail);
    }
  }
  const blocks = buildBlocks(net);
  const isSchool = town.map.kind === 'school';
  const style = isSchool ? 'school' : (town.map.style ?? 'town');
  const rural = isSchool || style === 'country';
  if (rural) {
    // 教習所: plain concrete footpaths and mown lawns inside the course, farmland around it.
    ground.material = snowy(track(std({ map: groundTex, color: '#7f9a62', polygonOffset: true, polygonOffsetFactor: 4, polygonOffsetUnits: 40 })));
    // Country roads have a trodden grass verge instead of a paved footway.
    mesh(blocks.paving, snowy(track(std(style === 'country' ? { map: lotTexture(), color: '#8d9a62' } : { map: concreteTexture() }))));
    const lawnTex = grassTexture().clone();
    lawnTex.needsUpdate = true;
    mesh(blocks.lots, snowy(track(std({ ...BEHIND, map: lawnTex, color: '#e2efc8' }))));
    mesh(blocks.kerbs, track(std({ color: style === 'country' ? '#7d8060' : '#c9c7c0' })));
    const paddy = new QuadBatch();
    const field = new QuadBatch();
    for (const a of layout.groundAreas) {
      if (a.kind === 'paddy') paddy.rect(a, CURB_HEIGHT + 0.006, 4);
      if (a.kind === 'field') field.rect(a, CURB_HEIGHT + 0.006, 5);
    }
    if (!paddy.empty) mesh(paddy.build(), snowy(track(std({ map: paddyTexture(), roughness: 0.55 }))));
    if (!field.empty) mesh(field.build(), snowy(track(std({ map: fieldTexture() }))));
  } else {
    mesh(blocks.paving, snowy(track(std({ map: pavingTexture() }))));
    // 砂利: grey gravel between the buildings.
    mesh(blocks.lots, snowy(track(std({ ...BEHIND, map: lotTexture(), color: '#d3d6d8' }))));
    mesh(blocks.kerbs, track(std({ color: '#a8a49c' })));
  }
  // 石畳: strips of stone slabs along both edges of the old streets.
  const slabs = new QuadBatch();
  for (const r of net.roads) if (r.def.stone) for (const t of [-1, 1]) {
    const [a, b] = [r.start, r.end];
    const [c0, c1] = [r.halfWidth - 1.05, r.halfWidth - 0.02].map((q) => q * t);
    const xs = [a.x + r.left.x * c0, b.x + r.left.x * c1, a.x + r.left.x * c1, b.x + r.left.x * c0];
    const zs = [a.z + r.left.z * c0, b.z + r.left.z * c1, a.z + r.left.z * c1, b.z + r.left.z * c0];
    slabs.rect({ minX: Math.min(...xs), maxX: Math.max(...xs), minZ: Math.min(...zs), maxZ: Math.max(...zs) }, 0.006, 1.6);
  }
  if (!slabs.empty) mesh(slabs.build(), track(std({ map: concreteTexture(), color: '#b9b2a6', polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })));
  // 側溝: the open gutter in front of the old houses, with a slab at every door.
  const [ditch, lids] = [new QuadBatch(), new QuadBatch()];
  for (const r of net.roads) if (r.def.stone && !r.def.over) for (const t of [-1, 1]) {
    const c = (r.halfWidth + r.def.sidewalkWidth - 0.24) * t;
    const at = (q: number) => ({ x: r.start.x + r.dir.x * q + r.left.x * c, z: r.start.z + r.dir.z * q + r.left.z * c });
    for (let q = 5; q < r.length - 5; q += 3.4) {
      const e = Math.min(q + 3.4, r.length - 5);
      if ([q, (q + e) / 2, e].some((k) => net.locate(at(k)).kind !== 'sidewalk')) continue;
      ditch.strip(at(q), at(e), 0.34, CURB_HEIGHT + 0.005);
      lids.strip(at(q + 0.9), at(Math.min(q + 2.2, e)), 0.46, CURB_HEIGHT + 0.012);
    }
  }
  if (!ditch.empty) mesh(ditch.build(), track(std({ color: '#22261f', roughness: 0.5 }))), mesh(lids.build(), track(std({ map: concreteTexture(), color: '#a9a294' })));
  // 川: the river (town) or canal (school course), its stone embankments and the bridge decks.
  const river = buildRivers(net);
  if (river) {
    const water = mesh(river.water, track(std({ color: '#3f6266', roughness: 0.08, metalness: 0.35, envMapIntensity: 1.4 })));
    water.receiveShadow = false;
    mesh(river.banks, track(std({ color: '#8f8a7e', roughness: 0.95 })));
    if (river.decks) mesh(river.decks, track(std({ color: '#b3afa5', roughness: 0.85 })), true, opts.shadows);
  }
  const grass = new QuadBatch();
  for (const a of layout.groundAreas) if (a.kind === 'park_grass') grass.rect(a, CURB_HEIGHT + 0.004, 4);
  const yard = new QuadBatch();
  for (const a of layout.groundAreas) if (a.kind === 'schoolyard') yard.rect(a, CURB_HEIGHT + 0.004, 6);
  if (!yard.empty) mesh(yard.build(), snowy(track(std({ map: concreteTexture(), color: '#d9bd92' }))));
  if (!grass.empty) mesh(grass.build(), snowy(track(std({ map: grassTexture() }))));

  // Blades of grass around the viewer, on lawns and verges (not on bare plots, beds, courts or parked cars' lots).
  let lawn: GrassField | undefined;
  if (opts.grass) {
    const lawns = rural
      ? net.blocks.map((b) => ({ minX: b.min.x + b.sidewalk.minX, maxX: b.max.x - b.sidewalk.maxX, minZ: b.min.z + b.sidewalk.minZ, maxZ: b.max.z - b.sidewalk.maxZ }))
      : layout.groundAreas.filter((a) => a.kind === 'park_grass');
    if (lawns.length) {
      // Rounded corners and the course elements: the only paved shapes that are not rectangles along a block.
      const around = (pts: { x: number; z: number }[], m: number): Rect => ({ minX: Math.min(...pts.map((q) => q.x)) - m, maxX: Math.max(...pts.map((q) => q.x)) + m, minZ: Math.min(...pts.map((q) => q.z)) - m, maxZ: Math.max(...pts.map((q) => q.z)) + m });
      const odd = [...net.corners.map((c) => around([c.centre], (c.outer ? Math.max(c.outer.x, c.outer.z) : c.r) + c.walk)), ...(town.map.coursePieces ?? []).map((c) => around(c.points, c.width + 4))];
      const hills = layout.props.filter((q) => q.kind === 'tunnel').map((q): Rect => {
        const [hx, hz] = Math.abs(Math.sin(q.yaw)) > 0.5 ? [q.length! / 2, 45] : [45, q.length! / 2];
        return { minX: q.pos.x - hx, maxX: q.pos.x + hx, minZ: q.pos.z - hz, maxZ: q.pos.z + hz };
      });
      const bare: Rect[] = [...net.rivers, ...hills, ...layout.groundAreas.filter((a) => a.kind !== 'park_grass'), ...layout.buildings.map((b) => ({ minX: b.minX - 0.3, maxX: b.maxX + 0.3, minZ: b.minZ - 0.3, maxZ: b.maxZ + 0.3 }))];
      lawn = buildGrass(net, lawns, bare, odd, (x, z) => !!town.course.locate({ x, z })?.paved || net.locate({ x, z }).kind !== 'offroad', opts.grass, rural ? '#7f9f52' : '#7c9a55');
      root.add(lawn.mesh);
      disposables.push(lawn);
    }
  }

  // ── Markings ───────────────────────────────────────────────────────────
  const marks = buildMarkings(net, layout.lotMarkings);
  const markMat = (color: string) =>
    track(std({ color, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  const [whiteMat, yellowMat] = [markMat('#f2f2ee'), markMat('#e8b220')];
  mesh(marks.white, whiteMat);
  mesh(marks.yellow, yellowMat);
  for (const f of overs) mesh(f.white, whiteMat), mesh(f.yellow, yellowMat);
  mesh(marks.green, markMat('#3f9a4e'));
  const decalGeo = track(new THREE.PlaneGeometry(1, 1));
  decalGeo.rotateX(-Math.PI / 2);
  const decalMats = new Map<string, THREE.Material>();
  for (const d of marks.decals) {
    let mat = decalMats.get(d.texture);
    if (!mat) {
      const tex =
        d.kind === 'text'
          ? roadTextTexture(d.texture)
          : roadSymbolTexture(d.texture as 'straight_left' | 'straight_right' | 'diamond' | 'no_uturn');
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
  // Homes are real models; the rest, and homes whose model is missing, are drawn in code.
  const homes = buildHomes(layout.buildings, style === 'country', CURB_HEIGHT, opts.shadows);
  root.add(homes.group);
  for (const m of homes.windows) nightMats.push([m, 0, 0.55]);
  const street = buildStreetBuildings(layout.buildings, opts.shadows);
  root.add(street.group);
  nightMats.push(...street.night);
  const bg = buildBuildings(layout.buildings, homes.placed);
  for (const kind of ['house', 'apartment', 'office', 'shopUpper', 'glass'] as const) {
    const g = bg.walls[kind];
    if (!g) continue;
    const m = track(
      std({
        map: facadeTexture(kind),
        vertexColors: true,
        side: THREE.DoubleSide,
        emissive: '#ffffff',
        emissiveMap: facadeNightTexture(kind),
        emissiveIntensity: 0,
        ...(kind === 'glass' ? { roughness: 0.22, metalness: 0.2, envMapIntensity: 1.1 } : {}),
      }),
    );
    nightMats.push([m, 0, 0.75]);
    mesh(g, m, true, true);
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
  for (const v of bg.vsigns) {
    const tex = verticalSignTexture(v.building.signText ?? '', v.building.signColor ?? '#333');
    const m = std({ map: tex, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.08, roughness: 0.5 });
    nightMats.push([m, 0.08, 0.9]);
    // Two back-to-back planes so the text reads correctly from both directions.
    for (const flip of [0, Math.PI]) {
      const pl = new THREE.Mesh(unitPlane, m);
      pl.scale.set(v.width, v.height, 1);
      pl.position.copy(v.center);
      pl.rotation.y = v.yaw + flip;
      pl.translateZ(0.03);
      root.add(pl);
    }
    const box = new THREE.Mesh(new THREE.BoxGeometry(v.width + 0.06, v.height + 0.06, 0.05), track(std({ color: '#d8d8d4' })));
    box.position.copy(v.center);
    box.rotation.y = v.yaw;
    root.add(box);
  }
  for (const n of bg.noren) {
    const m = new THREE.Mesh(unitPlane, std({ map: norenTexture(n.word, n.color), transparent: true, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.9 }));
    m.scale.set(n.width, n.height, 1);
    m.position.copy(n.center);
    m.rotation.y = n.yaw;
    root.add(m);
  }
  for (const b of layout.buildings.filter((x) => x.type === 'konbini')) {
    const k = buildKonbini(b, opts.shadows);
    k.traverse((o) => {
      const mm = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
      if (mm && mm.emissiveMap) nightMats.push([mm, mm.emissiveIntensity, 1.1]);
    });
    root.add(k);
  }
  if (bg.lanterns.length) {
    const lanternMat = track(std({ color: '#c42a1e', emissive: '#ff5a2a', emissiveIntensity: 0.15, roughness: 0.6 }));
    nightMats.push([lanternMat, 0.15, 2.2]);
    const lg = track(new THREE.CylinderGeometry(0.22, 0.22, 0.5, 10));
    const im = new THREE.InstancedMesh(lg, lanternMat, bg.lanterns.length);
    bg.lanterns.forEach((v, i) => im.setMatrixAt(i, new THREE.Matrix4().makeTranslation(v.x, v.y + CURB_HEIGHT, v.z)));
    root.add(im);
  }

  // ── Linear props (guard fences, walls) ─────────────────────────────────
  const lin = buildLinearProps(layout);
  if (lin.rails) mesh(lin.rails, track(std({ color: '#f1f1ef', metalness: 0.3, roughness: 0.5 })), false, true);
  if (lin.walls) mesh(lin.walls, track(std({ color: '#9c9890' })), true, true);
  if (lin.nets) mesh(lin.nets, track(std({ color: '#2f6b3f', transparent: true, opacity: 0.35, depthWrite: false })), false, false);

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
      if (part.depth) im.customDepthMaterial = part.depth;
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
        instanced(variant === 2 ? templates.oldLight : templates.streetlight, props);
        break;
      case 'street_tree':
      case 'garden_tree':
      case 'sakura_tree':
        instanced(
          templates.tree(variant, kind === 'street_tree', kind === 'sakura_tree', style),
          props,
          (p) => 0.85 + ((((p.pos.x * 7.13 + p.pos.z * 3.7) % 1) + 1) % 1) * 0.35,
          (p) => {
            // Subtle per-tree colour variation of the foliage.
            const h = (((p.pos.x * 12.9898 + p.pos.z * 78.233) % 1) + 1) % 1;
            const c = new THREE.Color().setHSL(0, 0, 0.82 + h * 0.3);
            return '#' + c.getHexString();
          },
        );
        break;
      case 'torii':
        for (const p of props) root.add(buildTorii(p));
        break;
      case 'shrine':
        for (const p of props) root.add(buildShrine(p));
        break;
      case 'stone_lantern':
        for (const p of props) root.add(buildStoneLantern(p));
        break;
      case 'curve_mirror':
        for (const p of props) root.add(buildCurveMirror(p));
        break;
      case 'post_box':
        for (const p of props) root.add(buildPostBox(p));
        break;
      case 'phone_booth':
        for (const p of props) {
          const b = buildPhoneBooth(p);
          b.traverse((o) => {
            const mm = (o as THREE.Mesh).material;
            for (const m of Array.isArray(mm) ? mm : mm ? [mm] : []) if ((m as THREE.MeshStandardMaterial).emissiveMap) nightMats.push([m as THREE.MeshStandardMaterial, 0.35, 1.2]);
          });
          root.add(b);
        }
        break;
      case 'fuel_canopy':
      case 'fuel_sign':
        for (const p of props) {
          const b = kind === 'fuel_sign' ? buildFuelSign(p) : buildFuelCanopy(p, opts.shadows);
          b.traverse((o) => {
            const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
            if (m?.emissiveMap || m?.name === 'lamp') nightMats.push([m, m.emissiveIntensity, 1.5]);
          });
          root.add(b);
        }
        break;
      case 'footbridge':
        for (const p of props) root.add(buildFootbridge(p));
        break;
      case 'guide_sign':
        for (const p of props) root.add(buildGuideSign(p));
        break;
      case 'school_zone_sign':
        instanced(templates.schoolSign(Number(value)), props);
        break;
      case 'koban_lamp':
        for (const p of props) {
          const lampM = track(std({ color: '#7a0b0b', emissive: '#ff2a1a', emissiveIntensity: 1.2 }));
          nightMats.push([lampM, 1.2, 3.5]);
          const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.22, 16, 12), lampM);
          lamp.position.set(p.pos.x, CURB_HEIGHT + 3.0, p.pos.z);
          root.add(lamp);
        }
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
      case 'hedge':
        instanced(templates.hedge(variant === 1), props);
        break;
      case 'planter':
        instanced(templates.planter, props, undefined, (p) => ['#b5643c', '#3e5f86', '#8f8a80'][(p.variant ?? 0) % 3]);
        break;
      case 'a_sign':
        instanced(templates.aSign(variant), props);
        break;
      case 'tobidashi':
        instanced(templates.tobidashi, props);
        break;
      case 'slogan_board':
        for (const p of props) root.add(buildSloganBoard(p, templates));
        break;
      case 'parked_car':
        parkedCars.push(...props);
        break;
      case 'bicycle_rack':
        for (const p of props) root.add(buildBicycleRack(p, templates));
        break;
      case 'parked_bike':
        root.add(buildParkedBikes(props, variant));
        break;
      case 'bus_stop':
        for (const p of props) root.add(buildBusStop(p, templates));
        break;
      case 'atm_booth':
        for (const p of props) {
          const g = buildAtmBooth(p, templates);
          root.add(g);
          g.traverse((o) => {
            const mm = (o as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined;
            if (mm?.userData.nightGlow) nightMats.push([mm, 0.15, 1.2]);
          });
        }
        break;
      case 'tunnel':
        for (const p of props) {
          const { group, light } = tunnelHill(p, opts.shadows);
          nightMats.push([light, 2.2, 2.6]);
          root.add(group);
        }
        break;
      case 'gatepost':
        instanced([{ geometry: track(new THREE.BoxGeometry(0.8, 1.9, 0.8).translate(0, 0.95, 0)), material: track(std({ color: '#8d8678', roughness: 0.9 })), local: new THREE.Matrix4() }], props);
        break;
      case 'greenhouse':
        for (const p of props) root.add(greenhouse(p, opts.shadows));
        break;
      case 'scarecrow':
        for (const p of props) root.add(scarecrow(p));
        break;
      case 'animal_sign':
        for (const p of props) root.add(animalSign(p));
        break;
      case 'big_screen':
        for (const p of props) {
          const { group, screen } = bigScreen(p);
          nightMats.push([screen, 0.55, 1.5]);
          root.add(group);
        }
        break;
      case 'road_sign':
        instanced(templates.roadSign(SIGN_NAMES[variant]), props);
        break;
      case 'direction_board':
        for (const p of props) root.add(buildDirectionBoard(JSON.parse(p.text![0]), p.pos.x, CURB_HEIGHT, p.pos.z, p.yaw));
        break;
      case 'billboard':
        for (const p of props) {
          const { group, glow } = buildBillboard(p);
          nightMats.push([glow, 0.08, 1.2]);
          root.add(group);
        }
        break;
      case 'bike_shelter':
        for (const p of props) root.add(buildBikeShelter(p));
        break;
      case 'sky_tower':
        for (const p of props) {
          const { group, light } = skyTower(p, opts.shadows);
          nightMats.push([light, 0.1, 2.2]);
          root.add(group);
        }
        break;
      case 'konbini_pole_sign':
        for (const p of props) root.add(buildKonbiniPoleSign(p));
        break;
    }
  }

  // Parked cars: merged per-material geometry, instanced per body style.
  const parkedStyles: Exclude<CarStyle, TwoWheelStyle | HeavyStyle>[] = ['hatch', 'kei', 'sedan', 'minivan', 'kei', 'suv', 'kei_van', 'liftback', 'wagon', 'hatch', 'sports'];
  const byStyle = new Map<Exclude<CarStyle, TwoWheelStyle | HeavyStyle>, Prop[]>();
  parkedCars.forEach((p, i) => {
    const st = parkedStyles[i % parkedStyles.length];
    (byStyle.get(st) ?? byStyle.set(st, []).get(st)!).push(p);
  });
  for (const [style, list] of byStyle) {
    const dims = CAR_STYLE_DIMS[style];
    for (const part of carParts(aiSpec(style, dims.length, dims.width))) {
      const colorOf = (p: Prop) =>
        part.role === 'paint'
          ? p.color
          : part.role === 'head'
            ? '#' + LIGHT_COLORS.headDay.getHexString()
            : part.role === 'tail'
              ? '#' + LIGHT_COLORS.tailOff.getHexString()
              : part.role === 'static'
                ? undefined
                : '#' + LIGHT_COLORS.blinkOff.getHexString();
      instanced([{ geometry: part.geometry, material: part.material, local: new THREE.Matrix4(), tintable: part.role !== 'static' }], list, undefined, colorOf);
    }
  }

  // ── Street-light pools (visible at night) ──────────────────────────────
  const lampSpots: { x: number; z: number; r: number; h: number }[] = [];
  for (const p of layout.props) {
    const f = { x: Math.sin(p.yaw), z: Math.cos(p.yaw) };
    if (p.kind === 'streetlight' && p.variant === 2) lampSpots.push({ x: p.pos.x + f.x * 0.2, z: p.pos.z + f.z * 0.2, r: 7, h: 3 });
    else if (p.kind === 'streetlight') lampSpots.push({ x: p.pos.x + f.x * 1.85, z: p.pos.z + f.z * 1.85, r: 10, h: 8.1 });
    if (p.kind === 'utility_pole') lampSpots.push({ x: p.pos.x + f.x * 1.05, z: p.pos.z + f.z * 1.05, r: 7, h: 6.2 });
  }
  const poolMat = track(
    new THREE.MeshBasicMaterial({
      map: glowTexture(),
      color: '#ffe2b8',
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    }),
  );
  const poolGeo = track(new THREE.PlaneGeometry(2, 2));
  poolGeo.rotateX(-Math.PI / 2);
  const pools = new THREE.InstancedMesh(poolGeo, poolMat, lampSpots.length);
  lampSpots.forEach((l, i) =>
    pools.setMatrixAt(i, new THREE.Matrix4().compose(new THREE.Vector3(l.x, 0.03, l.z), new THREE.Quaternion(), new THREE.Vector3(l.r, 1, l.r))),
  );
  pools.visible = false;
  pools.renderOrder = 2;
  root.add(pools);

  // Kerb ramps at the entrances of stations and stores
  if (layout.entrances.length) {
    const rubber = track(std({ color: '#3a3d40', roughness: 0.9, side: THREE.DoubleSide }));
    const yellow = track(std({ color: '#d9b32a', roughness: 0.8, side: THREE.DoubleSide }));
    const [black, bright]: number[][] = [[], []];
    for (const e of layout.entrances) {
      const n = Math.max(2, Math.round((e.half * 2) / 0.6));
      const P = (u: number, v: number, y: number) => [e.c.x + e.along.x * u - e.out.x * v, y, e.c.z + e.along.z * u - e.out.z * v];
      for (let i = 0; i < n; i++) {
        const [u0, u1] = [-e.half + (2 * e.half * i) / n, -e.half + (2 * e.half * (i + 1)) / n - 0.015];
        const [a, b, c, d] = [P(u0, 0, CURB_HEIGHT + 0.004), P(u1, 0, CURB_HEIGHT + 0.004), P(u1, RAMP, 0.008), P(u0, RAMP, 0.008)];
        const up = (b[0] - a[0]) * (d[2] - a[2]) - (b[2] - a[2]) * (d[0] - a[0]) < 0;
        (i % 5 === 2 ? bright : black).push(...(up ? [a, b, c, a, c, d] : [a, c, b, a, d, c]).flat());
      }
    }
    for (const [list, m] of [[black, rubber], [bright, yellow]] as const) {
      const geo = track(new THREE.BufferGeometry());
      geo.setAttribute('position', new THREE.Float32BufferAttribute(list, 3));
      geo.computeVertexNormals();
      root.add(new THREE.Mesh(geo, m));
    }
  }

  // ── Driving-school course elements ─────────────────────────────────────
  for (const r of allRails(town.map)) root.add(buildRailway(town.map, r, net, opts.shadows));
  if (town.map.kind === 'school' || town.map.railCrossings?.length) root.add(buildCourse(town.map, net, layout.props, opts.shadows));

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
  // 航空障害灯: red obstacle lights on every building over 60 m.
  const high = layout.buildings.filter((b) => b.height > 60);
  if (high.length) {
    const red = track(std({ color: '#5a0a08', emissive: '#ff2414', emissiveIntensity: 0.4 }));
    nightMats.push([red, 0.4, 5]);
    const im = new THREE.InstancedMesh(track(new THREE.SphereGeometry(0.55, 8, 6)), red, high.length);
    high.forEach((b, i) => im.setMatrixAt(i, new THREE.Matrix4().makeTranslation((b.minX + b.maxX) / 2, b.height + 16, (b.minZ + b.maxZ) / 2)));
    root.add(im);
  }
  if (style === 'city') root.add(citySkyline(town.map));
  // 山: wooded mountains round every map (behind the towers in the city).
  root.add(buildMountains(town.map));

  // ── Traffic signals ────────────────────────────────────────────────────
  const lampSets: {
    key: string;
    ctrl: SignalController | FlashingSignal;
    group: 'A' | 'B';
    mats: Record<SignalAspect, THREE.MeshStandardMaterial>;
  }[] = [];
  const halos = new Map<string, THREE.MeshBasicMaterial>();
  const haloMats = (key: string): Record<SignalAspect, THREE.MeshBasicMaterial> => {
    const mk = (k: SignalAspect, color: string) => {
      const id = `${key}:${k}`;
      let m = halos.get(id);
      if (!m) {
        m = track(new THREE.MeshBasicMaterial({ map: glowTexture(), color, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
        halos.set(id, m);
      }
      return m;
    };
    return { green: mk('green', '#00e0a8'), yellow: mk('yellow', '#ffb300'), red: mk('red', '#ff3020') };
  };
  const lampMats = new Map<string, Record<SignalAspect, THREE.MeshStandardMaterial>>();
  // 矢印: green arrow lamps under the head, one material per arrow and junction group.
  const arrowMats = new Map<string, THREE.MeshStandardMaterial>();
  const arrowSets: { ctrl: SignalController | FlashingSignal; group: 'A' | 'B'; way: ArrowWay; mat: THREE.MeshStandardMaterial }[] = [];
  const scrambleSign = track(std({ map: plateTexture('歩車分離式'), roughness: 0.6 }));
  const crossingNames = junctionNames(net.map);
  const plates = new Map<string, THREE.MeshStandardMaterial>();
  const plateOf = (id: string) => {
    const n = crossingNames.get(id);
    if (n && !plates.has(id)) plates.set(id, track(std({ map: junctionPlateTexture(n, net.map.style === 'country'), roughness: 0.5 })));
    return plates.get(id);
  };
  for (const p of layout.props.filter((x) => x.kind === 'traffic_signal')) {
    const ctrl = town.signals.get(p.intersectionId!) ?? (net.map.intersections.some((i) => i.id === p.intersectionId && i.flashing) ? new FlashingSignal() : undefined);
    if (!ctrl || !p.signalGroup) continue;
    const key = `${p.intersectionId}:${p.signalGroup}`;
    let mats = lampMats.get(key);
    if (!mats) {
      const led = (color: string, emissive: string) => {
        const m = track(std({ color, emissive, emissiveMap: signalLampTexture(), emissiveIntensity: 0 }));
        m.userData.round = true;
        return m;
      };
      mats = {
        green: led('#0d2a22', '#00d39a'),
        yellow: led('#2d2508', '#ffb300'),
        red: led('#2d0b0b', '#ff1608'),
      };
      lampMats.set(key, mats);
      lampSets.push({ key, ctrl, group: p.signalGroup, mats });
    }
    // Only arrows that lead somewhere: at a T-junction two of the three.
    const ix = net.intersections.find((i) => i.def.id === p.intersectionId);
    const inbound = { x: Math.cos(p.yaw), z: -Math.sin(p.yaw) };
    const leads = (d: { x: number; z: number }) => !!ix?.arms.has(Math.abs(d.x) > 0.5 ? (d.x > 0 ? '+x' : '-x') : d.z > 0 ? '+z' : '-z');
    const l = leftOf(inbound);
    const ways = (ctrl.allArrows ? (['left', 'up', 'right'] as const) : ctrl.hasArrow ? (['right'] as const) : []).filter((w) => leads(w === 'up' ? inbound : w === 'left' ? l : { x: -l.x, z: -l.z }));
    const arrows = ways.map((way) => {
      const k = `${key}:${way}`;
      let mat = arrowMats.get(k);
      if (!mat) {
        mat = track(std({ color: '#10241f', map: arrowLampTexture(way), emissive: '#00d39a', emissiveMap: arrowLampTexture(way), emissiveIntensity: 0 }));
        arrowMats.set(k, mat);
        arrowSets.push({ ctrl, group: p.signalGroup!, way, mat });
      }
      return mat;
    });
    root.add(buildTrafficSignal(p, mats, opts.shadows, haloMats(key), arrows, 'scramble' in ctrl && ctrl.scramble ? scrambleSign : undefined, plateOf(p.intersectionId!), net.map.style === 'country'));
  }

  // ── Pedestrian signals at signalised crossings ─────────────────────────
  const pedHeads: {
    link: (typeof town.walkways.links)[number];
    stop: THREE.MeshStandardMaterial;
    walk: THREE.MeshStandardMaterial;
  }[] = [];
  const pushBoxMat = track(std({ color: '#f2c21b', roughness: 0.5 }));
  // Two kinds: the newer dark one with a plate in two languages, and the older pale one with a narrow plate and an arm below too.
  const newer = ['jp-urban-01', 'jp-city-01'].includes(net.map.id);
  const pushSignMat = track(std({ map: newer ? pushButtonSignTexture() : pushButtonTallTexture(), roughness: 0.6 }));
  const pedHousingMat = track(std({ color: newer ? '#3a3532' : '#c9c8cc', roughness: 0.6 }));
  const pedPoleGeo = track(new THREE.CylinderGeometry(0.075, 0.085, 3.8, 10));
  const pedArmGeo = track(new THREE.BoxGeometry(newer ? 1.3 : 0.88, 0.07, 0.07));
  const pedTieGeo = track(new THREE.CylinderGeometry(0.008, 0.008, 0.96, 4));
  const pedHangerGeo = track(new THREE.BoxGeometry(0.1, 0.16, 0.1));
  const pedHousingGeo = track(new THREE.BoxGeometry(0.42, 0.98, 0.22));
  const pedHoodGeo = track(new THREE.BoxGeometry(0.36, 0.025, 0.12));
  const pedPlateGeo = track(new THREE.PlaneGeometry(newer ? 0.33 : 0.26, newer ? 0.763 : 0.87));
  const pushPlateMat = track(new THREE.MeshStandardMaterial({ map: pushButtonPlateTexture(), roughness: 0.6 }));
  // In Japan the pedestrian heads (and the 押ボタン box) are usually fixed to the same pole as the
  // vehicle signals at the corner. Use that pole when one stands close to where the head belongs.
  const signalPoles = layout.props.filter((x) => x.kind === 'traffic_signal').map((x) => x.pos);
  for (const link of town.walkways.links) {
    if (!link.signal) continue;
    const stop = track(std({ color: '#3a1c1c', map: pedLampTexture('stop'), emissive: '#ff3322', emissiveMap: pedLampTexture('stop'), emissiveIntensity: 0 }));
    const walk = track(std({ color: '#163430', map: pedLampTexture('walk'), emissive: '#19e0c0', emissiveMap: pedLampTexture('walk'), emissiveIntensity: 0 }));
    pedHeads.push({ link, stop, walk });
    for (let e = 0; e < 2; e++) {
      const here = link.ends[e].kerb;
      const there = link.ends[1 - e].kerb;
      const dir = { x: there.x - here.x, z: there.z - here.z };
      // Head stands just behind the kerb at the FAR end, facing pedestrians waiting at this end.
      const own = Walkways.signalPolePos(link, e);
      let shared: { x: number; z: number } | null = null;
      let best = 6.5;
      for (const sp of signalPoles) {
        const d = Math.hypot(sp.x - own.x, sp.z - own.z);
        if (d < best) {
          best = d;
          shared = sp;
        }
      }
      const pos = shared ?? own;
      const g = new THREE.Group();
      g.position.set(pos.x, CURB_HEIGHT, pos.z);
      g.rotation.y = Math.atan2(-dir.x, -dir.z);
      // The head hangs from a side arm so it sits beside the pole, toward the crossing (local +Z
      // faces the people waiting at the other end).
      const toward = { x: there.x - pos.x, z: there.z - pos.z };
      const ry = g.rotation.y;
      const sgn = toward.x * Math.cos(ry) - toward.z * Math.sin(ry) >= 0 ? 1 : -1;
      const reach = 0.78;
      if (!shared) {
        const pole = new THREE.Mesh(pedPoleGeo, templates.metal);
        pole.position.y = 1.9;
        g.add(pole);
      }
      const arm = new THREE.Mesh(pedArmGeo, templates.metal);
      arm.position.set((sgn * (reach + (newer ? 0.52 : 0.1))) / 2, 3.08, 0);
      g.add(arm);
      if (!newer) {
        const low = new THREE.Mesh(pedArmGeo, templates.metal);
        low.position.set((sgn * (reach + 0.1)) / 2, 1.88, 0);
        g.add(low);
      }
      // Tie rod from higher up the pole to the arm end, as on real pedestrian-signal brackets.
      const tie = new THREE.Mesh(pedTieGeo, templates.metal);
      tie.position.set((sgn * reach) / 2, 3.36, 0);
      tie.rotation.z = sgn * Math.atan2(reach, 0.56);
      g.add(tie);
      const hanger = new THREE.Mesh(pedHangerGeo, templates.darkMetal);
      hanger.position.set(sgn * reach, 2.98, 0);
      g.add(hanger);
      const head = new THREE.Group();
      head.position.set(sgn * reach, 2.45, 0);
      g.add(head);
      head.add(new THREE.Mesh(pedHousingGeo, pedHousingMat));
      for (const [mat, y] of [
        [stop, 0.23],
        [walk, -0.23],
      ] as [THREE.MeshStandardMaterial, number][]) {
        const lamp = new THREE.Mesh(templates.pedLampGeo, mat);
        lamp.position.set(0, y, 0.116);
        head.add(lamp);
        const hood = new THREE.Mesh(pedHoodGeo, templates.darkMetal);
        hood.position.set(0, y + 0.19, 0.17);
        head.add(hood);
      }
      if (link.crosswalk.pushButton) {
        const plate = new THREE.Mesh(pedPlateGeo, pushSignMat);
        plate.position.set(sgn * (newer ? reach + 0.42 : reach - 0.38), 2.45, 0.02);
        g.add(plate);
      }
      // 押ボタン箱: the yellow push-button box at hand height on the pole, with its
      // 「おしてください」 plate, on the road side where people wait at this corner.
      const pz = (shared ? 0.17 : 0.07) + 0.06;
      const btn = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.32, 0.12), pushBoxMat);
      btn.position.set(0, 1.15, pz);
      g.add(btn);
      const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.19, 0.27), pushPlateMat);
      plate.position.set(0, 1.15, pz + 0.061);
      g.add(plate);
      const press = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.04, 12), templates.metal);
      press.rotation.x = Math.PI / 2;
      press.position.set(0, 1.09, pz + 0.07);
      g.add(press);
      root.add(g);
    }
  }

  const streetLamp = templates.lampMat;
  root.updateMatrixWorld(true);
  const curveMirrors: { pos: THREE.Vector3; faces: THREE.Mesh[] }[] = [];
  root.traverse((o) => {
    if (!o.userData.curveMirror) return;
    const pole = o.parent?.parent;
    if (!pole) return;
    let cm = curveMirrors.find((c) => c.faces[0].parent?.parent === pole);
    if (!cm) {
      cm = { pos: new THREE.Vector3(), faces: [] };
      curveMirrors.push(cm);
    }
    cm.faces.push(o as THREE.Mesh);
  });
  for (const cm of curveMirrors) {
    const a = new THREE.Vector3();
    for (const f of cm.faces) cm.pos.add(f.getWorldPosition(a));
    cm.pos.divideScalar(cm.faces.length);
  }
  const keep = new Set<THREE.Object3D>([...(lawn ? [lawn.mesh] : []), ...glowMeshes, pools, ...curveMirrors.flatMap((c) => c.faces)]);
  const changing = new Set<THREE.Material>([...nightMats.map((n) => n[0]), ...snowMats.map((n) => n[0]), ...templates.vendingFronts, streetLamp, asphaltMat, ...lampSets.flatMap((l) => Object.values(l.mats)), ...arrowSets.map((a) => a.mat), ...pedHeads.flatMap((h) => [h.stop, h.walk])]);
  track(batchStatic(root, keep, changing));
  return {
    root,
    curveMirrors,
    lamps: lampSpots.map((l) => ({ x: l.x, z: l.z, h: l.h })),
    update(simTime: number) {
      for (const s of lampSets) {
        const aspect = s.ctrl.aspect(s.group, simTime);
        for (const k of ['green', 'yellow', 'red'] as const) {
          const on = k === aspect;
          s.mats[k].emissiveIntensity = on ? 4.5 : 0.04;
          const h = halos.get(`${s.key}:${k}`);
          if (h) {
            h.opacity = on ? 1 : 0;
            h.visible = on;
          }
        }
      }
      for (const s of arrowSets) s.mat.emissiveIntensity = (s.way === 'right' ? s.ctrl.rightArrow(s.group, simTime) : s.ctrl.aheadArrow(s.group, simTime)) ? 4.5 : 0.03;
      for (const h of pedHeads) {
        const st = town.walkways.signalFor(h.link, town.signals, simTime);
        const blinkOn = Math.floor(simTime * 2) % 2 === 0;
        h.stop.emissiveIntensity = st === 'dont_walk' ? 2.6 : 0.03;
        h.walk.emissiveIntensity = st === 'walk' || (st === 'flash' && blinkOn) ? 2.6 : 0.03;
      }
    },
    follow(x, z) {
      lawn?.follow(x, z);
    },
    setEnvironment(env: EnvironmentConfig) {
      const night = env.timeOfDay === 'night' ? 1 : env.timeOfDay === 'dusk' ? 0.3 + 0.5 * envDarkness(env) : 0;
      for (const [m, day, nightValue] of nightMats) m.emissiveIntensity = day + (nightValue - day) * night;
      streetLamp.emissiveIntensity = 0.3 + night * 3.2 * Math.min(1.3, 2 * envStreetLights(env));
      const lamps = isDaylight(env.timeOfDay) ? 0 : 2 * envStreetLights(env);
      for (const g of glowMeshes) g.visible = night > 0 && lamps > 0;
      pools.visible = night > 0 && lamps > 0;
      poolMat.opacity = 0.32 * night * Math.min(lamps, 1.6);
      for (const v of templates.vendingFronts) v.emissiveIntensity = v.emissiveMap === v.map && v.roughness === 0.45 ? 0.05 + night * 0.7 : 0.18 + night * 0.9;
      const k = envIntensity(env);
      const wet = env.weather === 'rain';
      const snow = env.weather === 'snow';
      if (lawn) lawn.mesh.visible = !(snow && k >= 0.3);
      // Wet asphalt darkens and shines more as the rain gets heavier; snow leaves grey slush on the road.
      asphaltMat.roughness = wet ? 0.45 - 0.2 * k : snow ? 0.55 : 0.95;
      asphaltMat.metalness = wet ? 0.08 + 0.12 * k : 0;
      asphaltMat.color.set(wet ? '#8a8d92' : snow ? (k > 0.66 ? '#e2e6ea' : k > 0.33 ? '#c9ced4' : '#b4b8bd') : '#ffffff');
      // Snow settles on grass, fields, pavements and lots: white, with a little texture left in light snow.
      const white = new THREE.Color('#f3f6f9');
      for (const [m, map, color] of snowMats) {
        const covered = snow && k >= 0.3;
        const nextMap = covered ? null : map;
        if (m.map !== nextMap) {
          m.map = nextMap;
          m.needsUpdate = true;
        }
        if (!snow) m.color.copy(color);
        else if (covered) m.color.copy(white).multiplyScalar(0.9 + 0.1 * k);
        else m.color.copy(color).lerp(white, 0.55);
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

// ── Templates ────────────────────────────────────────────────────────────

interface Part {
  geometry: THREE.BufferGeometry;
  material: THREE.Material | THREE.Material[];
  local: THREE.Matrix4;
  tintable?: boolean;
  cast?: boolean;
  /** Custom shadow-depth material (alpha-tested foliage). */
  depth?: THREE.Material;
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

  // 街路灯, old style: a dark post with a square lantern under a little roof.
  const oldLight: Part[] = [
    { geometry: new THREE.CylinderGeometry(0.05, 0.08, 2.8, 8), material: darkMetal, local: at(0, 1.4, 0) },
    { geometry: new THREE.BoxGeometry(0.3, 0.42, 0.3), material: lampMat, local: at(0, 3.02, 0), cast: false },
    { geometry: new THREE.ConeGeometry(0.34, 0.22, 4, 1, false, Math.PI / 4), material: darkMetal, local: at(0, 3.34, 0) },
    { geometry: new THREE.BoxGeometry(0.36, 0.04, 0.36), material: darkMetal, local: at(0, 2.8, 0) },
  ];

  const tree = (variant: number, street: boolean, blossom = false, style = 'town'): Part[] => {
    const real = blossom && realProp(variant === 2 ? 'weeping' : 'sakura');
    if (real) return real.parts.map((q) => ({ geometry: q.geometry, material: q.material, local: new THREE.Matrix4().makeRotationY(variant * 2.1), depth: q.depth }));
    const kind: TreeKind = blossom ? 'sakura' : street ? (style === 'city' && variant > 0 ? 'ginkgo' : 'street') : style === 'country' && variant > 0 ? 'cedar' : variant === 2 ? 'pine' : 'garden';
    const g = treeGeometry(kind, variant);
    const m = treeMaterials(kind);
    return [
      { geometry: g.wood, material: m.wood, local: new THREE.Matrix4() },
      { geometry: g.leaves, material: m.leaves, local: new THREE.Matrix4(), tintable: true, depth: m.depth },
    ];
  };

  const vendingFronts: THREE.MeshStandardMaterial[] = [];
  const vendingGeo = new THREE.BoxGeometry(1.0, 1.83, 0.8);
  const vendingMats = new Map<number, THREE.Material[]>();
  const vending = (variant: number): Part[] => {
    const real = realProp((['drinks-a', 'drinks-c', 'drinks-b'] as PropId[])[variant % 3]);
    if (real) {
      for (const q of real.parts) if (!vendingFronts.includes(q.material)) vendingFronts.push(q.material);
      return real.parts.map((q) => ({ geometry: q.geometry, material: q.material, local: new THREE.Matrix4() }));
    }
    let mats = vendingMats.get(variant);
    if (!mats) {
      const body = std({ color: ['#f4f4f4', '#1f5fb4', '#c8202a'][variant % 3], roughness: 0.5 });
      const front = std({ map: vendingFrontTexture(variant), emissive: '#ffffff', emissiveMap: vendingFrontTexture(variant), emissiveIntensity: 0.18, roughness: 0.35 });
      vendingFronts.push(front);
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

  const roadSign = (name: RoadSign): Part[] => {
    const { shape, size } = ROAD_SIGNS[name];
    const plate = shape === 'round' ? new THREE.CircleGeometry(size / 2, 28) : new THREE.PlaneGeometry(size, size);
    const front = std({ map: roadSignTexture(name), roughness: 0.4, ...(shape === 'diamond' || shape === 'free' ? { transparent: true, alphaTest: 0.5, side: THREE.DoubleSide } : {}) });
    return [
      { geometry: slimPole, material: metal, local: at(0, 1.45, 0) },
      { geometry: plate, material: front, local: at(0, 2.5, 0.05), cast: false },
      ...(shape === 'diamond' || shape === 'free' ? [] : [{ geometry: plate, material: signBack, local: at(0, 2.5, 0.045, 0, Math.PI) }]),
      // Which side is for whom, in two languages
      ...(name === 'shared' ? [
        { geometry: new THREE.PlaneGeometry(0.96, 0.21), material: std({ map: pathPlateTexture(), roughness: 0.4 }), local: at(0, 2.04, 0.055), cast: false },
        { geometry: new THREE.PlaneGeometry(0.96, 0.21), material: signBack, local: at(0, 2.04, 0.045, 0, Math.PI) },
      ] : []),
    ];
  };
  const schoolSign = (kmh: number): Part[] => [
    { geometry: new THREE.CylinderGeometry(0.04, 0.04, 3.2, 6), material: metal, local: at(0, 1.6, 0) },
    {
      geometry: new THREE.PlaneGeometry(0.8, 1.2),
      material: std({ map: schoolZoneSignTexture(kmh), transparent: true, alphaTest: 0.4, roughness: 0.4, side: THREE.DoubleSide }),
      local: at(0, 2.55, 0.05),
      cast: false,
    },
  ];

  const parkingSign: Part[] = [
    { geometry: new THREE.CylinderGeometry(0.05, 0.05, 3.2, 6), material: metal, local: at(-0.4, 1.6, 0) },
    { geometry: new THREE.CylinderGeometry(0.05, 0.05, 3.2, 6), material: metal, local: at(0.4, 1.6, 0) },
    { geometry: new THREE.PlaneGeometry(0.9, 1.35), material: std({ map: parkingSignTexture(), emissive: '#111' }), local: at(0, 2.45, 0.06), cast: false },
    { geometry: new THREE.BoxGeometry(0.9, 1.35, 0.06), material: signBack, local: at(0, 2.45, 0) },
    // Fare machine.
    { geometry: new THREE.BoxGeometry(0.5, 1.3, 0.4), material: std({ color: '#e8e4d8' }), local: at(1.2, 0.65, 0) },
  ];

  // 植え込み: a trimmed hedge segment (2 m), azalea-topped on some (variant 1).
  // A clipped block of leaves: rounded shoulders, a slightly uneven surface, stray shoots on top.
  const hedgeGeo = hedgeGeometry();
  const hedgeCore = std({ map: hedgeLeafTexture(), roughness: 0.95 });
  const hedgeFlowers = std({ map: hedgeLeafTexture(true), roughness: 0.9 });
  const hedge = (flowers: boolean): Part[] => [{ geometry: hedgeGeo, material: flowers ? hedgeFlowers : hedgeCore, local: at(0, 0, 0) }];
  // Shop-front planter: a pot (tinted per prop) with a rounded shrub.
  const planter: Part[] = [
    { geometry: new THREE.CylinderGeometry(0.24, 0.18, 0.42, 14), material: std({ color: '#ffffff', roughness: 0.7 }), local: at(0, 0.21, 0), tintable: true },
    { geometry: new THREE.SphereGeometry(0.3, 12, 9), material: std({ color: '#4c7d3a', roughness: 0.95 }), local: at(0, 0.62, 0) },
  ];
  // Standing A-board (chalkboard menu) leaning both ways from a top hinge.
  const aBoardGeo = new THREE.BoxGeometry(0.55, 0.85, 0.025);
  const aBoardFrame = std({ color: '#6b4a2b' });
  const aSignMats = [0, 1, 2].map((v) => std({ map: chalkboardTexture(v), roughness: 0.9 }));
  const aSign = (v: number): Part[] => [
    { geometry: aBoardGeo, material: [aBoardFrame, aBoardFrame, aBoardFrame, aBoardFrame, aSignMats[v % 3], aBoardFrame], local: at(0, 0.42, 0.15, -0.2, 0) },
    { geometry: aBoardGeo, material: [aBoardFrame, aBoardFrame, aBoardFrame, aBoardFrame, aBoardFrame, aSignMats[(v + 1) % 3]], local: at(0, 0.42, -0.15, 0.2, 0) },
  ];
  // 飛び出し注意: a flat cut-out child warning figure on a short post, printed both sides.
  const tobiTex = tobidashiTexture();
  const tobidashi: Part[] = [
    { geometry: new THREE.CylinderGeometry(0.03, 0.03, 0.5, 6), material: metal, local: at(0, 0.25, 0) },
    { geometry: new THREE.PlaneGeometry(0.62, 1.1), material: std({ map: tobiTex, transparent: true, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.6 }), local: at(0, 1.05, 0), cast: false },
  ];

  const bench: Part[] = [
    { geometry: new THREE.BoxGeometry(1.8, 0.06, 0.45), material: std({ color: '#8b5a2b' }), local: at(0, 0.45, 0, 0, Math.PI / 2) },
    { geometry: new THREE.BoxGeometry(1.8, 0.4, 0.05), material: std({ color: '#8b5a2b' }), local: at(-0.22, 0.75, 0, 0, Math.PI / 2) },
    { geometry: new THREE.BoxGeometry(0.06, 0.45, 0.4), material: darkMetal, local: at(0, 0.22, 0.75) },
    { geometry: new THREE.BoxGeometry(0.06, 0.45, 0.4), material: darkMetal, local: at(0, 0.22, -0.75) },
  ];


  return {
    utilityPole,
    streetlight,
    oldLight,
    tree,
    vending,
    recycleBin,
    roundSign,
    roadSign,
    stopSign,
    squareSign,
    parkingSign,
    schoolSign,
    bench,
    hedge,
    planter,
    aSign,
    tobidashi,
    lampMat,
    vendingFronts,
    pedPoleGeo: new THREE.CylinderGeometry(0.06, 0.06, 3.0, 8),
    pedBoxGeo: new THREE.BoxGeometry(0.42, 1.05, 0.25),
    pedLampGeo: new THREE.PlaneGeometry(0.34, 0.34),
    metal,
    darkMetal,
    signBack,
  };
}

/** Bicycle parking (駐輪場): a front-wheel rack with city bikes parked side by side in a neat row. */
/**
 * Two-wheelers parked in car parks, all of one kind (variant 0 city bike, 1 e-bike, 2 scooter,
 * 3 motorcycle), on their stands: instanced copies of the same models the riders use, tinted per bike.
 */
function buildParkedBikes(props: Prop[], variant: number): THREE.Group {
  const g = new THREE.Group();
  const kinds = [
    ['bicycle', 'citybike'],
    ['ebike', 'ebike'],
    ['scooter', undefined],
    ['motorcycle', undefined],
  ] as const;
  const [kind, real] = kinds[Math.max(0, Math.min(3, variant))];
  // Motorbikes lean on the side stand; bicycles stand nearly upright on the kickstand.
  const lean = variant >= 2 ? 0.12 : 0.03;
  const parts = parkedBikeParts(kind, real);
  for (const part of parts) {
    const im = new THREE.InstancedMesh(part.geometry, part.material, props.length);
    props.forEach((p, i) => {
      im.setMatrixAt(i, new THREE.Matrix4().compose(new THREE.Vector3(p.pos.x, CURB_HEIGHT, p.pos.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, p.yaw, lean, 'YXZ')), new THREE.Vector3(1, 1, 1)));
      if (part.role !== 'static')
        im.setColorAt(i, part.role === 'paint' ? new THREE.Color(p.color ?? '#c8282d') : part.role === 'head' ? LIGHT_COLORS.headDay : part.role === 'tail' ? LIGHT_COLORS.tailOff : LIGHT_COLORS.blinkOff);
    });
    im.castShadow = true;
    im.receiveShadow = true;
    g.add(im);
  }
  return g;
}

function buildBicycleRack(p: Prop, t: ReturnType<typeof createTemplates>): THREE.Group {
  const g = new THREE.Group();
  g.position.set(p.pos.x, CURB_HEIGHT, p.pos.z);
  g.rotation.y = p.yaw;
  const L = p.length ?? 3;
  const gap = 0.62;
  const n = Math.max(1, Math.floor((L - 0.2) / gap));
  const x0 = -((n - 1) * gap) / 2;
  // The rack: a low steel rail with a wheel slot (two hoops) for each front wheel.
  const rail = new THREE.Mesh(new THREE.BoxGeometry(n * gap + 0.2, 0.05, 0.05), t.metal);
  rail.position.set(0, 0.12, 0.62);
  g.add(rail);
  const rail2 = rail.clone();
  rail2.position.set(0, 0.12, 0.38);
  g.add(rail2);
  const hoopGeo = new THREE.TorusGeometry(0.2, 0.012, 4, 12, Math.PI);
  const hoops: THREE.Matrix4[] = [];
  const hoopSlots = n >= 5 ? n - 2 : n;
  for (let i = 0; i < hoopSlots; i++) {
    for (const dx of [-0.07, 0.07]) {
      const m = new THREE.Matrix4().compose(new THREE.Vector3(x0 + i * gap + dx, 0.12, 0.5), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI / 2, 0)), new THREE.Vector3(1, 1, 1));
      hoops.push(m);
    }
  }
  const hoopMesh = new THREE.InstancedMesh(hoopGeo, t.metal, hoops.length);
  hoops.forEach((m, i) => hoopMesh.setMatrixAt(i, m));
  g.add(hoopMesh);
  // The bicycles, all facing the rack, with a little natural variety (lean on the stand, bars turned):
  // the realistic city bike and bike-share e-bike, and on longer racks a motorbike bay at the end
  // (a 50 cc scooter and a motorcycle), as at a real 駐輪場. The game's own city bike fills in until
  // the models have loaded.
  const colors = ['#c0392b', '#f2f2ee', '#2c3e50', '#8a8f94', '#16a085', '#e3c341', '#7d4a9e', '#d97a9a', '#3d6fb6'];
  const seed = Math.round(p.pos.x * 7 + p.pos.z * 13);
  const rand = (k: number) => {
    const v = Math.sin((seed + k) * 12.9898) * 43758.5453;
    return v - Math.floor(v);
  };
  const motorBay = n >= 5 ? 2 : 0;
  type Slot = { kind: 'bicycle' | 'ebike' | 'scooter' | 'motorcycle'; real?: RealId; m: THREE.Matrix4; color: string };
  const slots: Slot[] = [];
  for (let i = 0; i < n - motorBay; i++) {
    const lean = (rand(i) - 0.5) * 0.06;
    const yaw = (rand(i + 50) - 0.5) * 0.05;
    const ebike = rand(i + 200) < 0.3;
    slots.push({
      kind: ebike ? 'ebike' : 'bicycle',
      real: ebike ? 'ebike' : 'citybike',
      m: new THREE.Matrix4().compose(new THREE.Vector3(x0 + i * gap, 0, -0.02), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, yaw, lean)), new THREE.Vector3(1, 1, 1)),
      color: colors[Math.floor(rand(i + 100) * colors.length)],
    });
  }
  // Motorbike bay: two bikes on their side stands, backed in with a little more room each.
  for (let j = 0; j < motorBay; j++) {
    const x = x0 + (n - motorBay) * gap + 0.25 + j * ((motorBay * gap - 0.25) / motorBay) + 0.3;
    slots.push({
      kind: j === 0 ? 'scooter' : 'motorcycle',
      m: new THREE.Matrix4().compose(new THREE.Vector3(x, 0, -0.35), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, (rand(j + 300) - 0.5) * 0.1, 0.12)), new THREE.Vector3(1, 1, 1)),
      color: ['#c8282d', '#1f2a44', '#eeeeea', '#2e7d4f'][Math.floor(rand(j + 400) * 4)],
    });
  }
  const groups = new Map<string, Slot[]>();
  for (const sl of slots) (groups.get(sl.kind + (sl.real ?? '')) ?? groups.set(sl.kind + (sl.real ?? ''), []).get(sl.kind + (sl.real ?? ''))!).push(sl);
  for (const list of groups.values()) {
    for (const part of parkedBikeParts(list[0].kind, list[0].real)) {
      const im = new THREE.InstancedMesh(part.geometry, part.material, list.length);
      list.forEach((sl, i) => {
        im.setMatrixAt(i, sl.m);
        if (part.role !== 'static')
          im.setColorAt(
            i,
            part.role === 'paint' ? new THREE.Color(sl.color) : part.role === 'head' ? LIGHT_COLORS.headDay : part.role === 'tail' ? LIGHT_COLORS.tailOff : LIGHT_COLORS.blinkOff,
          );
      });
      im.castShadow = true;
      im.receiveShadow = true;
      g.add(im);
    }
  }
  return g;
}

/** ATMコーナー: a small kiosk with a blue lit ATM band in front of the bank. */
function buildAtmBooth(p: Prop, t: ReturnType<typeof createTemplates>): THREE.Group {
  const g = new THREE.Group();
  g.position.set(p.pos.x, CURB_HEIGHT, p.pos.z);
  g.rotation.y = p.yaw;
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.6, 2.5, 1.3), std({ color: '#e8ebee', roughness: 0.5 }));
  body.position.y = 1.25;
  g.add(body);
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 1.7), std({ color: '#2d3e4c', roughness: 0.1, metalness: 0.3 }));
  glass.position.set(0, 1.05, 0.651);
  g.add(glass);
  const tex = shopSignTexture('ATM 24h', '#1f4fa0');
  const band = std({ map: tex, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.15 });
  band.userData.nightGlow = true;
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.4), band);
  sign.position.set(0, 2.2, 0.652);
  g.add(sign);
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.08, 0.6), t.metal);
  canopy.position.set(0, 2.5, 0.85);
  g.add(canopy);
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

/** 給油所: the roof on its two rows of posts, the islands and the pumps. Local X runs along the road, +Z towards it. */
function buildFuelCanopy(p: Prop, shadows: boolean): THREE.Group {
  const g = new THREE.Group();
  g.position.set(p.pos.x, CURB_HEIGHT, p.pos.z);
  g.rotation.y = p.yaw;
  const b = FUEL_BRANDS[p.variant ?? 0];
  const white = std({ color: '#f2f2ef', roughness: 0.5 });
  const colour = std({ color: b.colour, roughness: 0.45 });
  const box = (x: number, y: number, z: number, w: number, h: number, d: number, m: THREE.Material | THREE.Material[], cast = true) => {
    const q = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    q.position.set(x, y, z);
    q.castShadow = cast && shadows;
    q.receiveShadow = shadows;
    g.add(q);
  };
  box(0, 5.05, 0, 18, 0.5, 11, white);
  for (const z of [-5.52, 5.52]) box(0, 5.05, z, 18.1, 0.56, 0.06, colour, false);
  for (const x of [-9.02, 9.02]) box(x, 5.05, 0, 0.06, 0.56, 11.1, colour, false);
  const lamp = std({ color: '#ffffff', emissive: '#ffffff', emissiveIntensity: 0.7 });
  lamp.name = 'lamp';
  for (const x of [-6, 0, 6]) for (const z of [-3.4, 3.4]) box(x, 4.78, z, 1.3, 0.05, 0.5, lamp, false);
  const face = std({ map: pumpTexture(p.variant ?? 0), emissive: '#ffffff', emissiveMap: pumpTexture(p.variant ?? 0), emissiveIntensity: 0.18, roughness: 0.4 });
  const dark = std({ color: '#23272b', roughness: 0.7 });
  for (const x of FUEL_SITE.pumps) {
    box(x, 0.07, 0, 3.8, 0.16, 1, std({ color: '#b9bab6', roughness: 0.9 }), false);
    for (const o of [-1.55, 1.55]) box(x + o, 2.45, 0, 0.3, 4.8, 0.3, white);
    box(x, 1.05, 0, 1.0, 1.8, 0.56, [colour, colour, white, white, face, face]);
    for (const z of [-0.32, 0.32]) for (const [n, c] of ['#d8322a', '#e8c21a', '#2f8f4a'].entries()) { // red regular, yellow high-octane, green diesel
      box(x + 0.62, 1.15, z * 0.55 + (n - 1) * 0.0, 0.1, 0.1, 0.1, dark, false);
      box(x - 0.28 + n * 0.28, 0.62, z, 0.09, 0.26, 0.1, std({ color: c, roughness: 0.5 }), false);
    }
    // Hoses hang in a loop from the top of the pump.
    const curve = new THREE.CatmullRomCurve3([new THREE.Vector3(x + 0.5, 1.75, 0), new THREE.Vector3(x + 0.86, 1.5, 0), new THREE.Vector3(x + 0.8, 0.55, 0.1), new THREE.Vector3(x + 0.55, 0.95, 0.3)]);
    const hose = new THREE.Mesh(new THREE.TubeGeometry(curve, 14, 0.028, 6), dark);
    g.add(hose);
  }
  return g;
}

/** The tall sign at the entrance with the brand and today's prices. */
function buildFuelSign(p: Prop): THREE.Group {
  const g = new THREE.Group();
  g.position.set(p.pos.x, CURB_HEIGHT, p.pos.z);
  g.rotation.y = p.yaw + Math.PI / 2; // it faces the traffic, along the road
  const tex = fuelSignTexture(p.variant ?? 0);
  const face = std({ map: tex, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.4 });
  const edge = std({ color: FUEL_BRANDS[p.variant ?? 0].colour });
  const pole = new THREE.Mesh(new THREE.BoxGeometry(0.3, 6.6, 0.3), std({ color: '#d9d9d6' }));
  pole.position.y = 3.3;
  const board = new THREE.Mesh(new THREE.BoxGeometry(1.9, 3.6, 0.36), [edge, edge, edge, edge, face, face]);
  board.position.y = 4.9;
  g.add(pole, board);
  g.traverse((o) => (o.castShadow = true));
  return g;
}

function buildKonbini(
  b: {
    minX: number;
    maxX: number;
    minZ: number;
    maxZ: number;
    height: number;
    facing: '+x' | '-x' | '+z' | '-z';
    signText?: string;
  },
  shadows: boolean,
): THREE.Group {
  const g = new THREE.Group();
  const brand = konbiniBrand(b.signText);
  // Work in a local frame whose front faces −Z, then rotate to the building's facing.
  const sideways = b.facing === '+x' || b.facing === '-x';
  const w = sideways ? b.maxZ - b.minZ : b.maxX - b.minX;
  const d = sideways ? b.maxX - b.minX : b.maxZ - b.minZ;
  const h = b.height;
  g.position.set((b.minX + b.maxX) / 2, CURB_HEIGHT, (b.minZ + b.maxZ) / 2);
  g.rotation.y = facingYaw(b.facing);
  const white = std({ color: '#f3f3f0' });
  // Open inside (店内): walls round a sales floor with a till, shelves and fridges, and a door that stands open.
  const box = (x: number, y: number, z: number, bw: number, bh: number, bd: number, m: THREE.Material | THREE.Material[], cast = false) => {
    const q = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bd), m);
    q.position.set(x, y, z);
    q.castShadow = cast && shadows;
    q.receiveShadow = shadows;
    g.add(q);
    return q;
  };
  const goods = std({ map: shelfTexture(brand.name.length), emissive: '#ffffff', emissiveMap: shelfTexture(brand.name.length), emissiveIntensity: 0.3, roughness: 0.6 });
  const cold = std({ map: shelfTexture(brand.name.length + 9, true), emissive: '#ffffff', emissiveMap: shelfTexture(brand.name.length + 9, true), emissiveIntensity: 0.45, roughness: 0.25 });
  const grey = std({ color: '#c9ccce', roughness: 0.6 });
  for (const q of konbiniPlan(w, d)) {
    const [bw, bd] = [q.hx * 2, q.hz * 2];
    if (q.kind === 'wall') box(q.x, q.h / 2, q.z, bw, q.h, bd, white, true);
    else if (q.kind === 'shelf') box(q.x, q.h / 2, q.z, bw, q.h, bd, [goods, goods, white, white, goods, goods]);
    else if (q.kind === 'fridge') box(q.x, q.h / 2, q.z, bw, q.h, bd, [grey, grey, white, grey, cold, cold]);
    else {
      box(q.x, q.h / 2, q.z, bw, q.h, bd, std({ color: brand.primary, roughness: 0.5 }));
      box(q.x, q.h + 0.02, q.z, bw + 0.08, 0.05, bd + 0.08, white);
      for (const o of [-1.1, 0.7]) box(q.x, q.h + 0.22, q.z + o, 0.34, 0.34, 0.42, std({ color: '#2c3138', roughness: 0.4 })), box(q.x + 0.18, q.h + 0.27, q.z + o, 0.02, 0.2, 0.3, cold);
      box(-w / 2 + 0.42, 1.6, q.z, 0.3, 1.3, bd, [goods, goods, white, white, goods, goods]); // cigarettes and coffee behind the till
    }
  }
  box(0, (h + 3.1) / 2, 0, w, h - 3.1, d, white, true); // ceiling and roof
  box(0, 0.012, 0, w - 0.3, 0.03, d - 0.3, std({ color: '#dcdcd6', roughness: 0.35 }));
  const lit = std({ color: '#f4f4f0', emissive: '#ffffff', emissiveIntensity: 0.22, roughness: 0.8 }); // the room is bright by itself
  box(0, 3.095, 0, w - 0.5, 0.02, d - 0.5, lit);
  for (const q of konbiniPlan(w, d)) if (q.kind === 'wall') box(q.x - Math.sign(Math.round(q.x * 10 / w)) * (q.hx < 0.2 ? 0.13 : 0), 1.55, q.z - Math.sign(q.z) * (q.hz < 0.2 ? 0.13 : 0), q.hx < 0.2 ? 0.02 : q.hx * 2 - 0.02, 3.06, q.hz < 0.2 ? 0.02 : q.hz * 2 - 0.3, lit);
  const tube = std({ color: '#ffffff', emissive: '#ffffff', emissiveIntensity: 1.1 });
  for (let x = -w / 2 + 2.5; x < w / 2 - 1; x += 2.8) box(x, 3.08, 0, 0.3, 0.05, d - 2.4, tube);
  // The shop front on both sides of the door: the picture goes on from one pane to the other.
  const door = konbiniDoor(w);
  const paneMat = std({ map: konbiniFrontTexture(brand.name), emissive: '#ffffff', emissiveMap: konbiniFrontTexture(brand.name), emissiveIntensity: 0.35, roughness: 0.2 });
  const half = (w - 1) / 2;
  for (const [x0, x1] of [[-half, door.x - door.w / 2], [door.x + door.w / 2, half]]) {
    const geo = new THREE.PlaneGeometry(x1 - x0, 2.9);
    const uv = geo.getAttribute('uv') as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) {
      const x = uv.getX(i) ? x0 : x1; // seen from the street, left and right change places
      uv.setX(i, 0.5 - x / (w - 1));
    }
    const pane = new THREE.Mesh(geo, paneMat);
    pane.position.set((x0 + x1) / 2, 1.5, -d / 2 - 0.02);
    pane.rotation.y = Math.PI;
    g.add(pane);
  }
  for (const o of [-1, 1]) box(door.x + (o * door.w) / 2, 1.5, -d / 2 - 0.02, 0.08, 3, 0.12, grey);
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(w, 1.3),
    std({ map: konbiniSignTexture(brand.name), emissive: '#ffffff', emissiveMap: konbiniSignTexture(brand.name), emissiveIntensity: 0.3 }),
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
    const band = new THREE.Mesh(new THREE.PlaneGeometry(len, 0.35), std({ color: brand.primary }));
    band.position.set(sx, h - 0.6, sz);
    band.rotation.y = ry;
    g.add(band);
    const accent = new THREE.Mesh(new THREE.PlaneGeometry(len, 0.18), std({ color: brand.accent }));
    accent.position.set(sx, h - 0.92, sz);
    accent.rotation.y = ry;
    g.add(accent);
  }
  // Entrance canopy, rooftop units and a little roof-edge parapet.
  const canopy = new THREE.Mesh(new THREE.BoxGeometry(w - 2, 0.12, 1.4), white);
  canopy.position.set(0, 3.05, -d / 2 - 0.7);
  canopy.castShadow = shadows;
  g.add(canopy);
  const unit = new THREE.Mesh(new THREE.BoxGeometry(3, 1.1, 2), std({ color: '#a2a4a6' }));
  unit.position.set(w / 4, h + 0.55, d / 5);
  g.add(unit);
  return g;
}

/** Face plate of a Japanese pedestrian push-button box: 「おしてください」 and 押ボタン. */
let pushPlateTex: THREE.CanvasTexture | null = null;
function pushButtonPlateTexture(): THREE.Texture {
  if (pushPlateTex) return pushPlateTex;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 180;
  const x = c.getContext('2d')!;
  x.fillStyle = '#f2c21b';
  x.fillRect(0, 0, 128, 180);
  x.fillStyle = '#1b1b1b';
  x.font = 'bold 26px sans-serif';
  x.textAlign = 'center';
  x.fillText('押ボタン', 64, 36);
  x.font = '18px sans-serif';
  x.fillText('おしてください', 64, 64);
  // The button ring and the "wait" lamp (おまちください).
  x.fillStyle = '#d0d0d0';
  x.beginPath();
  x.arc(64, 112, 26, 0, Math.PI * 2);
  x.fill();
  x.fillStyle = '#b3261e';
  x.fillRect(30, 150, 68, 18);
  x.fillStyle = '#ffffff';
  x.font = '13px sans-serif';
  x.fillText('おまちください', 64, 164);
  pushPlateTex = new THREE.CanvasTexture(c);
  pushPlateTex.colorSpace = THREE.SRGBColorSpace;
  return pushPlateTex;
}

type ArrowWay = 'left' | 'up' | 'right';
function buildTrafficSignal(
  p: Prop,
  mats: Record<SignalAspect, THREE.MeshStandardMaterial>,
  shadows: boolean,
  halos: Record<SignalAspect, THREE.MeshBasicMaterial>,
  arrows: THREE.MeshStandardMaterial[],
  sign?: THREE.MeshStandardMaterial,
  name?: THREE.MeshStandardMaterial,
  /** 縦型: red on top and the arrows beside it, as in regions with much snow. */
  upright = false,
): THREE.Group {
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
  const housingMat = std({ color: '#7d8389', metalness: 0.3, roughness: 0.6 });
  // Hoods (庇) are open half-shells: draw both faces so the inside shows from below.
  const hoodMat = std({ color: '#6c7278', metalness: 0.3, roughness: 0.7, side: THREE.DoubleSide });
  const lampGeo = new THREE.CircleGeometry(0.26, 28);
  const turnedLamp = lampGeo.clone().rotateZ(-Math.PI / 2); // keeps the arrows the right way up in a unit that stands on end
  const haloGeo = new THREE.PlaneGeometry(1.7, 1.7);
  const visorGeo = new THREE.CylinderGeometry(0.29, 0.29, 0.32, 18, 1, true, 0, Math.PI);
  const backGeo = new THREE.BoxGeometry(0.02, 0.8, 2.0);
  // Japanese order seen by the driver: green (left) – yellow – red (right).
  // Driver's right is local +Z here.
  const order: [SignalAspect, number][] = [
    ['green', -0.62],
    ['yellow', 0],
    ['red', 0.62],
  ];
  const head = (y: number, zc: number, scale: number) => {
    const h = new THREE.Group();
    h.position.set(0, y, zc);
    h.scale.setScalar(scale);
    const [high, wide0] = upright ? [1.95, 0.7] : [0.7, 1.95];
    const housing = new THREE.Mesh(new THREE.BoxGeometry(0.36, high, wide0), housingMat);
    h.add(housing);
    // Black back plate (sun shield) makes the lit lamp stand out against the sky.
    const plate = new THREE.Mesh(backGeo, std({ color: '#1d1f21' }));
    if (upright) plate.rotation.x = Math.PI / 2;
    plate.position.set(0.19, 0, 0);
    h.add(plate);
    for (const [aspect, step] of order) {
      const [dy, dz] = upright ? [step, 0] : [0, step];
      const lamp = new THREE.Mesh(lampGeo, mats[aspect]);
      lamp.position.set(-0.185, dy, dz);
      lamp.rotation.y = -Math.PI / 2;
      h.add(lamp);
      const halo = new THREE.Mesh(haloGeo, halos[aspect]);
      halo.position.set(-0.21, dy, dz);
      halo.rotation.y = -Math.PI / 2;
      halo.renderOrder = 3;
      h.add(halo);
      const visor = new THREE.Mesh(visorGeo, hoodMat);
      // Hood axis points at the driver; the half-shell covers the top of the lamp (庇).
      visor.rotation.z = Math.PI / 2;
      visor.position.set(-0.35, dy + 0.02, dz);
      h.add(visor);
    }
    // 矢印信号: the arrows ← ↑ → hang under the lamps, → under the red one.
    if (arrows.length) {
      const unit = new THREE.Group();
      const wide = arrows.length * 0.62;
      if (upright) unit.position.set(0, -0.93 + wide / 2, 0.71), unit.rotation.x = -Math.PI / 2; // the first arrow comes to the bottom
      else unit.position.set(0, -0.72, 0.93 - wide / 2);
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.62, wide + 0.08), housingMat);
      unit.add(box);
      for (const [mat, dz] of arrows.map((m, i): [THREE.MeshStandardMaterial, number] => [m, (i + 0.5) * 0.62 - wide / 2])) {
        const lamp = new THREE.Mesh(lampGeo, mat);
        lamp.position.set(-0.175, 0, dz);
        lamp.rotation.y = -Math.PI / 2;
        if (upright) lamp.rotation.set(0, -Math.PI / 2, 0), lamp.geometry = turnedLamp;
        unit.add(lamp);
        const visor = new THREE.Mesh(visorGeo, hoodMat);
        visor.rotation.z = Math.PI / 2;
        visor.position.set(-0.34, 0.02, dz);
        if (!upright) unit.add(visor);
      }
      h.add(unit);
    }
    g.add(h);
  };
  // One overhead head above the lanes (Japanese signals have no pole-mounted repeater).
  head(5.45, arm, 1);
  if (sign) {
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.34, 1.3), sign);
    plate.position.set(-0.05, 6.15, arm);
    g.add(plate);
  }
  if (name) { // 交差点名
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.46, 1.47), name);
    plate.position.set(-0.1, 6.44, Math.max(0.85, arm * 0.42));
    const stay = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.7, 0.05), grey);
    stay.position.set(0, 6.1, plate.position.z);
    g.add(plate, stay);
  }
  // Lamps, glows and hoods are too small for their shadow to be seen, and there are hundreds of them.
  g.traverse((o) => {
    const geo = (o as THREE.Mesh).geometry;
    o.castShadow = shadows && !!geo && geo !== lampGeo && geo !== turnedLamp && geo !== haloGeo && geo !== visorGeo && geo !== backGeo;
  });
  return g;
}

export type { WorldLayout };

/** 安全標語: a white board on two posts with a driving-school safety slogan. */
const SLOGANS = [
  ['安全確認', 'CHECK BEFORE YOU GO'],
  ['一時停止・左右確認', 'STOP · LOOK BOTH WAYS'],
  ['スピード控えめ', 'KEEP YOUR SPEED DOWN'],
  ['思いやり運転', 'DRIVE WITH CONSIDERATION'],
];
function buildSloganBoard(p: Prop, t: ReturnType<typeof createTemplates>): THREE.Group {
  const g = new THREE.Group();
  g.position.set(p.pos.x, CURB_HEIGHT, p.pos.z);
  g.rotation.y = p.yaw;
  for (const x of [-1.3, 1.3]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.2, 8), t.metal);
    post.position.set(x, 1.1, -0.04);
    g.add(post);
  }
  const [ja, en] = SLOGANS[(p.variant ?? 0) % SLOGANS.length];
  const c = document.createElement('canvas');
  c.width = 768;
  c.height = 240;
  const x = c.getContext('2d')!;
  x.fillStyle = '#ffffff';
  x.fillRect(0, 0, 768, 240);
  x.strokeStyle = '#1f4fa3';
  x.lineWidth = 14;
  x.strokeRect(7, 7, 754, 226);
  x.fillStyle = '#c62828';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.font = 'bold 96px "Hiragino Sans", "Yu Gothic", "Noto Sans JP", sans-serif';
  x.fillText(ja, 384, 100, 720);
  x.fillStyle = '#1f4fa3';
  x.font = 'bold 36px Arial, sans-serif';
  x.fillText(en, 384, 190, 720);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const board = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 0.94), std({ map: tex, roughness: 0.5 }));
  board.position.set(0, 1.75, 0);
  g.add(board);
  const back = new THREE.Mesh(new THREE.BoxGeometry(3.04, 0.98, 0.04), std({ color: '#d9dcdf' }));
  back.position.set(0, 1.75, -0.03);
  g.add(back);
  return g;
}

/** Chalkboard menu for shop A-boards (three original designs). */
function chalkboardTexture(v: number): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 192;
  const x = c.getContext('2d')!;
  x.fillStyle = '#1e2b24';
  x.fillRect(0, 0, 128, 192);
  x.textAlign = 'center';
  x.fillStyle = '#f3efe2';
  x.font = 'bold 26px "Hiragino Sans", "Yu Gothic", sans-serif';
  const lines = [
    ['本日の', 'おすすめ', '¥580'],
    ['営業中', 'OPEN', '10–20'],
    ['ランチ', 'セット', '¥780'],
  ][v % 3];
  lines.forEach((l, i) => {
    x.fillStyle = i === 2 ? '#ffd36b' : '#f3efe2';
    x.fillText(l, 64, 50 + i * 52);
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Original cut-out child figure warning drivers that children may run out (飛び出し注意). */
function tobidashiTexture(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = 160;
  c.height = 280;
  const x = c.getContext('2d')!;
  x.clearRect(0, 0, 160, 280);
  x.lineJoin = 'round';
  // Body: yellow cap, round face, red shirt, blue shorts, running pose.
  x.fillStyle = '#ffffff';
  x.strokeStyle = '#1a1a1a';
  x.lineWidth = 6;
  x.beginPath();
  x.arc(82, 52, 30, 0, Math.PI * 2);
  x.fill();
  x.stroke();
  x.fillStyle = '#f2c31b';
  x.beginPath();
  x.arc(82, 46, 31, Math.PI, 0);
  x.lineTo(122, 46);
  x.closePath();
  x.fill();
  x.stroke();
  x.fillStyle = '#1a1a1a';
  x.beginPath();
  x.arc(92, 58, 4, 0, Math.PI * 2);
  x.fill();
  x.fillStyle = '#d32f2f';
  x.beginPath();
  x.moveTo(56, 86);
  x.lineTo(110, 86);
  x.lineTo(116, 158);
  x.lineTo(52, 158);
  x.closePath();
  x.fill();
  x.stroke();
  // Arms out, running.
  x.lineWidth = 14;
  x.strokeStyle = '#d32f2f';
  x.beginPath();
  x.moveTo(60, 96);
  x.lineTo(24, 132);
  x.moveTo(106, 96);
  x.lineTo(142, 74);
  x.stroke();
  x.fillStyle = '#1f4fa3';
  x.fillRect(52, 156, 64, 34);
  x.strokeStyle = '#1a1a1a';
  x.lineWidth = 6;
  x.strokeRect(52, 156, 64, 34);
  x.lineWidth = 16;
  x.strokeStyle = '#f4d5b5';
  x.beginPath();
  x.moveTo(66, 190);
  x.lineTo(40, 250);
  x.moveTo(102, 190);
  x.lineTo(124, 248);
  x.stroke();
  x.fillStyle = '#c62828';
  x.font = 'bold 24px "Hiragino Sans", "Yu Gothic", sans-serif';
  x.textAlign = 'center';
  x.fillText('とびだし注意', 80, 276);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** The ground beyond and beneath everything, open where a river runs (UVs as for one plane). */
function groundAround(rivers: Rect[]): THREE.BufferGeometry {
  const R = WORLD_REACH;
  return mergeGeometries(
    cutRects({ minX: -R, maxX: R, minZ: -R, maxZ: R }, rivers).map((r) => {
      const g = new THREE.PlaneGeometry(r.maxX - r.minX, r.maxZ - r.minZ);
      g.translate((r.minX + r.maxX) / 2, -(r.minZ + r.maxZ) / 2, 0);
      const pos = g.attributes.position;
      for (let i = 0; i < pos.count; i++) g.attributes.uv.setXY(i, (pos.getX(i) + R) / (2 * R), (pos.getY(i) + R) / (2 * R));
      return g;
    }),
  )!;
}

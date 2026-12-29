import { KONBINI_BRANDS } from './textures';
import { landHeight } from '../maps/land';
import { FUEL_BRANDS, FUEL_SITE, SHOP_SITE, facingYaw, konbiniPlan, konbiniTill, turned, type Mouth, type Service } from './services';
import { groundRailways, openFor, railHeight, railPath, railCuts, railFence, railHalf, railPieces, railPiers, railRects, railwayAt, toRail, viaducts } from './railway';
import { roadsUnder } from './flyover';
import { footbridgeSolids } from './footbridge';
import { RoadNetwork, leftOf, type Block, type RoadGeometry } from '../maps/RoadNetwork';
import type { RoadKind } from '../maps/types';
import { SpatialHash, boundingRadius, closestPointOnOBB, type ObstacleTag, type Shape } from '../physics/collision';
import { SeededRandom } from '../../utils/rng';
import { CourseGeometry, MOUTH_R } from '../course/CourseGeometry';
import { type Vec2, add, scale, sub, yawFromDir } from '../../utils/math';

/**
 * Deterministic world dressing generated from the road network and a seed.
 * The same layout feeds the renderer (what you see) and the collision world
 * (what you hit), so visuals and physics can never disagree.
 */
export type BuildingType = 'house' | 'apartment' | 'shop' | 'office' | 'konbini' | 'school' | 'koban';
export type Facing = '+x' | '-x' | '+z' | '-z';

export interface Rect {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export interface Building extends Rect {
  id: number;
  type: BuildingType;
  height: number;
  floors: number;
  facing: Facing;
  wallColor: string;
  roofColor: string;
  roof: 'gable' | 'flat';
  signText?: string;
  signColor?: string;
  /** Curtain-wall glass tower. */
  glass?: boolean;
}

export type PropKind =
  | 'vending_machine'
  | 'utility_pole'
  | 'streetlight'
  | 'street_tree'
  | 'garden_tree'
  | 'guardrail'
  | 'speed_sign'
  | 'stop_sign'
  | 'crosswalk_sign'
  | 'bus_stop'
  | 'atm_booth'
  | 'bench'
  | 'bicycle_rack'
  | 'parked_car'
  /** A parked two-wheeler. variant: 0 city bike, 1 e-bike, 2 scooter, 3 motorcycle. */
  | 'parked_bike'
  | 'traffic_signal'
  | 'recycle_bin'
  | 'parking_sign'
  | 'konbini_pole_sign'
  | 'wall'
  | 'fence'
  | 'sakura_tree'
  | 'torii'
  | 'shrine'
  | 'stone_lantern'
  | 'curve_mirror'
  | 'post_box'
  | 'footbridge'
  | 'guide_sign'
  | 'school_zone_sign'
  | 'koban_lamp'
  | 'net_fence'
  | 'gatepost'
  /** Hill with a road tunnel: `length` along the road, `span` between its walls. */
  | 'tunnel'
  | 'bay_pole'
  | 'rail_gate'
  | 'school_sign_board'
  | 'flag_pole'
  | 'course_number'
  | 'control_tower'
  | 'traffic_cone'
  | 'farmhouse_shed'
  | 'phone_booth'
  /** 給油所: canopy with its row of pumps (along = local X), and the sign with the prices. */
  | 'fuel_canopy'
  | 'fuel_sign'
  | 'hedge'
  | 'planter'
  | 'a_sign'
  | 'tobidashi'
  | 'slogan_board'
  /** ビニールハウス, かかし, 動物注意 sign (countryside). */
  | 'greenhouse'
  | 'scarecrow'
  | 'animal_sign'
  /** LED screen on a building front (length = width, span = height above ground) and the broadcast tower (city). */
  | 'big_screen'
  | 'sky_tower';

export interface Prop {
  kind: PropKind;
  pos: Vec2;
  /** Local +Z of the model faces forward(yaw). */
  yaw: number;
  length?: number;
  value?: number;
  color?: string;
  /** Traffic signals: which controller/group the head shows. */
  intersectionId?: string;
  signalGroup?: 'A' | 'B';
  armLength?: number;
  variant?: number;
  /** Guide signs: lines of text. Footbridge: span across the road (m). */
  text?: string[];
  span?: number;
}

export interface GroundArea extends Rect {
  kind: 'asphalt_lot' | 'park_grass' | 'schoolyard' | 'paddy' | 'field';
}

export interface LineMark {
  a: Vec2;
  b: Vec2;
  width: number;
  color: 'white' | 'yellow';
}

export interface WorldLayout {
  buildings: Building[];
  props: Prop[];
  groundAreas: GroundArea[];
  /** Painted lines in parking lots (on top of kerb-level lots). */
  lotMarkings: LineMark[];
  /** Overhead cable runs: ordered pole-top anchor points. */
  cableRuns: { points: Vec2[]; heights: number[] }[];
  obstacles: SpatialHash;
  /**
   * Car-park bays that AI drivers use: they turn in, park for a while and drive off again.
   * `gate` is where the car park meets the road (the lot entrance).
   */
  parkingBays: ParkingBay[];
  /** Where money can be spent. */
  services: Service[];
  /** Entrances over the pavement. */
  entrances: Mouth[];
}

export interface ParkingBay {
  x: number;
  z: number;
  /** Heading of a car parked nose-in. */
  yaw: number;
  gate: Vec2;
  /** z of the aisle between the two rows of bays. */
  aisle: number;
  site: string;
}

const WALLS_HOUSE = ['#f1eee7', '#e8dfcc', '#d9d8d3', '#d6c4a4', '#c9d0d6', '#efe6d6', '#bfb6a8'];
const ROOFS_HOUSE = ['#3b4045', '#2d3d55', '#5a4134', '#3f4c3f', '#45403c', '#6b3a2e'];
const WALLS_APT = ['#e5e1d8', '#cfc8bc', '#bab4aa', '#a88d70', '#d8d2c4', '#c4b7a3'];
const WALLS_SHOP = ['#ece8e0', '#d8d0c2', '#c7c2b9', '#e0d6c0', '#b8a58b'];
const SHOP_NAMES = [
  'さくら食堂',
  '田中酒店',
  'クリーニング白鳥',
  'ひまわり薬局',
  '理容 カワイ',
  '居酒屋 まる',
  '喫茶 ミドリ',
  'ラーメン 一番',
  '花屋 はるか',
  'やまびこ書店',
  'ベーカリー 小麦',
  '不動産 アオバ',
  'さかい歯科',
  'コインランドリー',
  '和菓子 つきみ',
  '自転車 スズラン',
  'ドラッグ ミナト',
  'ゲームセンター ポップ',
  '100円ショップ ニコ',
  'たばこ 塩田',
  'ラーメン 龍',
  'そば処 やまと',
];
const SIGN_COLORS = ['#7a1f1f', '#1f3f7a', '#2f5d3a', '#6b4f1d', '#3d3d3d', '#8a3b12'];
const CAR_COLORS = ['#f4f4f2', '#1d1f22', '#9aa1a8', '#8b1e24', '#27466e', '#d9d4c5', '#4f5b4a'];

const rectsOverlap = (a: Rect, b: Rect, margin = 0): boolean =>
  a.minX < b.maxX + margin && a.maxX > b.minX - margin && a.minZ < b.maxZ + margin && a.maxZ > b.minZ - margin;

const rectInside = (a: Rect, outer: Rect): boolean =>
  a.minX >= outer.minX && a.maxX <= outer.maxX && a.minZ >= outer.minZ && a.maxZ <= outer.maxZ;

export function generateLayout(network: RoadNetwork, seed: number): WorldLayout {
  const rng = new SeededRandom(seed);
  const map = network.map;
  const obstacles = new SpatialHash(16);
  const buildings: Building[] = [];
  const props: Prop[] = [];
  const groundAreas: GroundArea[] = [];
  const parkingBays: ParkingBay[] = [];
  const lotMarkings: LineMark[] = [];
  const cableRuns: WorldLayout['cableRuns'] = [];
  const reserved: Rect[] = map.reserved.map((r) => ({ minX: r.min.x, maxX: r.max.x, minZ: r.min.z, maxZ: r.max.z }));
  // 川: nothing is built in the river or on its banks.
  const rivers = network.rivers;
  for (const v of rivers) reserved.push({ minX: v.minX - 1.5, maxX: v.maxX + 1.5, minZ: v.minZ - 1.5, maxZ: v.maxZ + 1.5 });
  // 線路: the railways keep their strips clear, on the ground and under the viaducts.
  const ground = groundRailways(map);
  const high = viaducts(map);
  /** Closer than `m` metres to the outer tracks of one of these lines? */
  const nearRail = (rails: typeof ground, p: Vec2, m: number) => rails.some((v) => toRail([v], p) < railHalf(v) + m);
  reserved.push(...railRects(ground, 4));
  let onGround = reserved.length; // fields go on under a viaduct
  reserved.push(...railRects(high, 3.6));
  const inRiver = (p: Vec2) => rivers.some((v) => pointInRect(p, v, 0.3)) && network.locate(p).kind === 'offroad';
  let nextBuildingId = 1;
  // Separate stream for street dressing added later, so the base town keeps its layout.
  const dress = new SeededRandom(seed * 31 + 7);
  const style = map.kind === 'school' ? 'school' : (map.style ?? 'town');
  const inVillage = (x: number, z: number) => (map.villages ?? []).some((v) => Math.hypot(x - v.x, z - v.z) < v.r);
  // Landmarks in town: one general hospital, two bank branches (with ATM corners), a few office
  // towers on the main roads, and public phone booths (公衆電話) along the shopping streets.
  let hospitalBudget = style === 'town' ? 1 : 0;
  let bankBudget = style === 'country' ? 0 : style === 'school' ? 1 : 2;
  let phoneBudget = map.kind === 'school' ? 4 : style === 'country' ? 4 : 14;
  const services: Service[] = [];
  /** Mouths of petrol stations and stores: road, from, to and side (1 left of the road's direction). */
  const mouths: { road: string; s0: number; s1: number; side: number }[] = [];
  const nameCount = new Map<string, number>();

  const addObstacle = (tag: ObstacleTag, shape: Shape) => obstacles.insert(tag, shape);
  /** True when a circle at p of radius r touches any obstacle placed so far. */
  const blocked = (p: Vec2, r: number): boolean =>
    obstacles.query(p, r + 12).some((o) => {
      const sh = o.shape;
      if (sh.kind === 'circle') return Math.hypot(sh.center.x - p.x, sh.center.z - p.z) < sh.radius + r;
      if (Math.hypot(sh.center.x - p.x, sh.center.z - p.z) > boundingRadius(sh) + r) return false;
      const q = closestPointOnOBB(p, sh);
      return Math.hypot(q.x - p.x, q.z - p.z) < r;
    });
  const addBox = (tag: ObstacleTag, center: Vec2, halfU: number, halfV: number, yaw: number) =>
    addObstacle(tag, { kind: 'obb', center, halfU, halfV, yaw });
  const addCircle = (tag: ObstacleTag, center: Vec2, radius: number) =>
    addObstacle(tag, { kind: 'circle', center, radius });

  // Driving-school course pieces (S-curve, crank, wide curve, hill…): nothing may stand on them or
  // overhang them except the course's own markers (entry cones, course numbers).
  const coursePieces = map.coursePieces ?? [];
  const onCourse = (q: Vec2, margin: number): boolean =>
    coursePieces.some((c) => {
      for (let i = 1; i < c.points.length; i++) {
        const a = c.points[i - 1];
        const b = c.points[i];
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const l2 = dx * dx + dz * dz || 1;
        const t = Math.max(0, Math.min(1, ((q.x - a.x) * dx + (q.z - a.z) * dz) / l2));
        if (Math.hypot(a.x + dx * t - q.x, a.z + dz * t - q.z) < c.width / 2 + margin) return true;
      }
      return false;
    });
  const COURSE_MARKERS = new Set<Prop['kind']>(['traffic_cone']);
  const entrances: Mouth[] = [];
  const addProp = (p: Prop): Prop => {
    if (inRiver(p.pos)) return p; // would stand in the water
    for (const e of entrances) { // the way into a station or a store stays free
      const d = { x: p.pos.x - e.c.x, z: p.pos.z - e.c.z };
      const out = d.x * e.out.x + d.z * e.out.z;
      if (out > -1 && out < e.deep + 1.2 && Math.abs(d.x * e.along.x + d.z * e.along.z) < e.half + (p.length ?? 0) / 2) return p;
    }
    if (p.kind !== 'rail_gate') {
      const line = p.length ? Array.from({ length: Math.ceil(p.length) + 1 }, (_, i) => (i / Math.ceil(p.length!) - 0.5) * p.length!) : [];
      if (line.some((o) => nearRail(ground, { x: p.pos.x + Math.sin(p.yaw) * o, z: p.pos.z + Math.cos(p.yaw) * o }, 1.6))) return p; // across the railway
      if (!p.length && nearRail(ground, p.pos, /tree/.test(p.kind) ? 5 : 3.3)) return p; // or on it
      if (p.kind !== 'fence' && p.kind !== 'wall' && nearRail(high, p.pos, /tree/.test(p.kind) ? 6 : 3.3)) return p; // or under a viaduct
    }
    if (!COURSE_MARKERS.has(p.kind) && onCourse(p.pos, /tree/.test(p.kind) ? 1.8 : 1.0)) return p;
    props.push(p);
    switch (p.kind) {
      case 'utility_pole':
      case 'traffic_signal':
        addCircle(p.kind === 'traffic_signal' ? 'signal_pole' : 'pole', p.pos, 0.2);
        break;
      case 'streetlight':
        addCircle('pole', p.pos, 0.14);
        break;
      case 'street_tree':
      case 'garden_tree':
      case 'sakura_tree':
        addCircle('tree', p.pos, 0.3);
        break;
      case 'school_sign_board': {
        // Two posts 2.6 m either side of the centre, under the 6 m board.
        const l = { x: Math.cos(p.yaw), z: -Math.sin(p.yaw) };
        for (const side of [1, -1]) addCircle('sign', { x: p.pos.x + l.x * side * 2.6, z: p.pos.z + l.z * side * 2.6 }, 0.15);
        break;
      }
      case 'school_zone_sign':
      case 'flag_pole':
        addCircle('sign', p.pos, 0.1);
        break;
      case 'bay_pole':
        addCircle('pole', p.pos, 0.08);
        break;
      case 'course_number':
        addCircle('sign', p.pos, 0.08);
        break;
      case 'traffic_cone':
        addCircle('street_furniture', p.pos, 0.18);
        break;
      case 'control_tower':
        addBox('building', p.pos, 2.6, 2.6, p.yaw);
        break;
      case 'greenhouse':
        addBox('building', p.pos, (p.length ?? 24) / 2, 3.2, p.yaw);
        break;
      case 'scarecrow':
      case 'animal_sign':
        addCircle('sign', p.pos, 0.1);
        break;
      case 'sky_tower':
        // Four legs around the base.
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) addBox('building', { x: p.pos.x + sx * 9, z: p.pos.z + sz * 9 }, 1.6, 1.6, 0);
        break;
      case 'farmhouse_shed':
        addBox('building', p.pos, 2.5, 2.0, p.yaw);
        break;
      case 'rail_gate':
        addCircle('signal_pole', p.pos, 0.18);
        break;
      case 'net_fence':
        addBox('guardrail', p.pos, (p.length ?? 2) / 2, 0.06, p.yaw);
        break;
      case 'gatepost':
        addBox('wall', p.pos, 0.4, 0.4, p.yaw);
        break;
      case 'phone_booth':
        addBox('street_furniture', p.pos, 0.55, 0.55, p.yaw);
        break;
      case 'curve_mirror':
      case 'post_box':
        addCircle('street_furniture', p.pos, 0.3);
        break;
      case 'stone_lantern':
        addCircle('street_furniture', p.pos, 0.35);
        break;
      case 'torii': {
        // Two pillars 3.2 m apart across the local X axis.
        const l = { x: Math.cos(p.yaw), z: -Math.sin(p.yaw) };
        addCircle('street_furniture', { x: p.pos.x + l.x * 1.6, z: p.pos.z + l.z * 1.6 }, 0.25);
        addCircle('street_furniture', { x: p.pos.x - l.x * 1.6, z: p.pos.z - l.z * 1.6 }, 0.25);
        break;
      }
      case 'shrine':
        addBox('building', p.pos, 3.2, 2.8, p.yaw);
        break;
      case 'guide_sign': {
        const l = { x: Math.cos(p.yaw), z: -Math.sin(p.yaw) };
        const half = (p.span ?? 16) / 2;
        addCircle('sign', { x: p.pos.x + l.x * half, z: p.pos.z + l.z * half }, 0.2);
        addCircle('sign', { x: p.pos.x - l.x * half, z: p.pos.z - l.z * half }, 0.2);
        break;
      }
      case 'footbridge': {
        // Stairs + columns on both pavements (shared with the model and the walkers' route); the deck is overhead.
        for (const s of footbridgeSolids(p)) addBox('street_furniture', s.center, s.halfU, s.halfV, s.yaw);
        break;
      }
      case 'speed_sign':
      case 'stop_sign':
      case 'crosswalk_sign':
      case 'parking_sign':
        addCircle('sign', p.pos, 0.08);
        break;
      case 'konbini_pole_sign':
        addCircle('sign', p.pos, 0.25);
        break;
      case 'vending_machine':
        addBox('vending_machine', p.pos, 0.4, 0.5, p.yaw);
        break;
      case 'atm_booth':
        addBox('street_furniture', p.pos, 0.8, 0.7, p.yaw);
        break;
      case 'recycle_bin':
        addBox('street_furniture', p.pos, 0.3, 0.25, p.yaw);
        break;
      case 'guardrail':
      case 'fence':
        addBox('guardrail', p.pos, (p.length ?? 2) / 2, 0.06, p.yaw);
        break;
      case 'wall':
        addBox('wall', p.pos, (p.length ?? 2) / 2, 0.1, p.yaw);
        break;
      case 'parked_car':
        addBox('parked_vehicle', p.pos, 2.0, 0.85, p.yaw);
        break;
      case 'parked_bike':
        addBox('parked_vehicle', p.pos, 0.95, 0.3, p.yaw);
        break;
      case 'bench':
        addBox('street_furniture', p.pos, 0.9, 0.3, p.yaw);
        break;
      case 'hedge':
        // 2 m trimmed hedge segment along its local X (U axis is forward(yaw), so swap extents).
        addBox('street_furniture', p.pos, 0.45, 1.0, p.yaw);
        break;
      case 'planter':
      case 'a_sign':
        addCircle('street_furniture', p.pos, 0.3);
        break;
      case 'tobidashi':
        addCircle('sign', p.pos, 0.12);
        break;
      case 'slogan_board': {
        const l = { x: Math.cos(p.yaw), z: -Math.sin(p.yaw) };
        for (const side of [1, -1]) addCircle('sign', { x: p.pos.x + l.x * side * 1.3, z: p.pos.z + l.z * side * 1.3 }, 0.12);
        break;
      }
      case 'bicycle_rack':
        addBox('street_furniture', p.pos, 1.0, (p.length ?? 3) / 2, p.yaw);
        break;
      case 'bus_stop': {
        addBox('street_furniture', p.pos, 0.8, 1.6, p.yaw);
        // Sign pole at the kerb end: local (2.2, 0.55) with +Z = forward(yaw), +X = (cos yaw, −sin yaw).
        const c = Math.cos(p.yaw);
        const sn = Math.sin(p.yaw);
        addCircle('pole', { x: p.pos.x + 2.2 * c + 0.55 * sn, z: p.pos.z - 2.2 * sn + 0.55 * c }, 0.1);
        break;
      }
    }
    return p;
  };

  const addBuilding = (b: Omit<Building, 'id'>): Building => {
    const bb: Building = { ...b, id: nextBuildingId++ };
    buildings.push(bb);
    if (b.type === 'konbini') { // you can walk in: its walls and shelves are in the way, not the whole of it
      const side = b.facing === '+x' || b.facing === '-x';
      const [w, d] = side ? [b.maxZ - b.minZ, b.maxX - b.minX] : [b.maxX - b.minX, b.maxZ - b.minZ];
      const c = { x: (b.minX + b.maxX) / 2, z: (b.minZ + b.maxZ) / 2 };
      const yaw = facingYaw(b.facing);
      for (const q of konbiniPlan(w, d)) addBox('building', turned(q, yaw, c), side ? q.hx : q.hz, side ? q.hz : q.hx, 0);
      services.push({ kind: 'konbini', pos: turned(konbiniTill(w), yaw, c), yaw, name: b.signText, nameJa: KONBINI_BRANDS[b.signText ?? '']?.ja });
      return bb;
    }
    addBox(
      'building',
      { x: (b.minX + b.maxX) / 2, z: (b.minZ + b.maxZ) / 2 },
      (b.maxZ - b.minZ) / 2,
      (b.maxX - b.minX) / 2,
      0,
    );
    return bb;
  };

  /** Road point at full-length coordinate s (from the `from` intersection centre) and lateral offset t. */
  const roadPoint = (r: RoadGeometry, s: number, t: number): Vec2 =>
    add(add(r.fullStart, scale(r.dir, s)), scale(r.left, t));
  const trimStart = (r: RoadGeometry) => r.fullLength - r.length - trimEnd(r);
  const trimEnd = (r: RoadGeometry) => {
    const ix = network.intersection(r.def.to);
    return Math.abs(r.dir.x) > 0.5 ? ix.halfX : ix.halfZ;
  };
  const crosswalkRanges = (r: RoadGeometry): [number, number][] =>
    network.crosswalks
      .filter((c) => c.roadId === r.def.id)
      .map((c) => {
        const s = (c.center.x - r.fullStart.x) * r.dir.x + (c.center.z - r.fullStart.z) * r.dir.z;
        return [s - c.width / 2 - 1.5, s + c.width / 2 + 1.5] as [number, number];
      });
  const inRanges = (s: number, ranges: [number, number][]) => ranges.some(([a, b]) => s >= a && s <= b);

  const isSchool = map.kind === 'school';
  const campus = map.campus;
  /** Inside the driving school's fence. */
  const onCampus = (p: Vec2, margin = 0) => !!campus && pointInRect(p, { minX: campus.min.x, maxX: campus.max.x, minZ: campus.min.z, maxZ: campus.max.z }, margin);

  // ── Feature sites ──────────────────────────────────────────────────────
  if (isSchool) {
    buildDrivingSchool();
  } else if (style === 'city') {
    buildCitySites();
    addCurveMirrors();
  } else if (style === 'country') {
    buildCountrySites();
    addCurveMirrors();
  } else {
    buildKonbini();
    buildCoinParking();
    buildVendingCorner();
    buildPark();
    buildBusStop();
    buildExtras();
    buildOffice();
    buildSchoolKobanClinic();
    buildTownSites();
  }

  placeServices();
  // The old store of the town has its car park on the road too.
  for (const b of buildings) if (b.type === 'konbini') for (const g of groundAreas) {
    if (g.kind !== 'asphalt_lot' || !rectsOverlap(g, b, 3)) continue;
    for (const r of network.roads) for (const side of [1, -1]) {
      const c = { x: (g.minX + g.maxX) / 2, z: (g.minZ + g.maxZ) / 2 };
      const s = (c.x - r.fullStart.x) * r.dir.x + (c.z - r.fullStart.z) * r.dir.z;
      const t = ((c.x - r.fullStart.x) * r.left.x + (c.z - r.fullStart.z) * r.left.z) * side;
      const [half, deep] = Math.abs(r.dir.x) > 0.5 ? [(g.maxX - g.minX) / 2, (g.maxZ - g.minZ) / 2] : [(g.maxZ - g.minZ) / 2, (g.maxX - g.minX) / 2];
      if (Math.abs(t - deep - r.halfWidth - r.def.sidewalkWidth) > 0.8) continue;
      const [from, to] = [Math.max(s - half, trimStart(r) + 9), Math.min(s + half, r.fullLength - trimEnd(r) - 9)];
      if (to - from < 9) continue;
      if (!mouths.some((m) => m.road === r.def.id && Math.abs((m.s0 + m.s1) / 2 - s) < half)) openMouth(r, (from + to) / 2, (to - from) / 2, side);
    }
  }

  // ── Road-side furniture ────────────────────────────────────────────────
  for (const r of network.roads) {
    const s0 = trimStart(r);
    const s1 = r.fullLength - trimEnd(r);
    const xw = crosswalkRanges(r);
    // Nothing stands beside a flyover's ramps, or under its deck.
    if (r.def.over) xw.push([r.def.over.up0 - 2, r.def.over.down1 + 2]);
    for (const q of network.roads) if (q.def.over) for (const u of roadsUnder(network, q)) if (u.road === r) {
      const c = q.fullStart, k = (Math.abs(r.dir.x) > 0.5 ? c.x - r.fullStart.x : c.z - r.fullStart.z) * (Math.abs(r.dir.x) > 0.5 ? r.dir.x : r.dir.z);
      xw.push([k - q.halfWidth - 3, k + q.halfWidth + 3]);
    }
    for (const m of mouths) if (m.road === r.def.id) xw.push([m.s0 - 1, m.s1 + 1]);
    const curb = r.halfWidth;
    const sw = r.def.sidewalkWidth;

    // Speed-limit signs for both directions (left kerb, facing oncoming driver). Lanes without a centre
    // line have none: the legal limit of 30 km/h applies there.
    const beside = (s: number, side: number, step: number) => { // past an entrance, not in it
      for (const m of mouths) if (m.road === r.def.id && m.side === side && s > m.s0 - 1 && s < m.s1 + 1) return step > 0 ? m.s1 + 1.5 : m.s0 - 1.5;
      return s;
    };
    if (r.def.centreLine !== 'none' && r.length > 40) addProp({
      kind: 'speed_sign',
      pos: roadPoint(r, beside(s0 + 18, 1, 1), curb + 0.5),
      yaw: yawFromDir(scale(r.dir, -1)),
      value: r.def.speedLimitKmh,
    });
    if (r.def.centreLine !== 'none' && r.length > 40) addProp({
      kind: 'speed_sign',
      pos: roadPoint(r, beside(s1 - 18, -1, -1), -(curb + 0.5)),
      yaw: yawFromDir(r.dir),
      value: r.def.speedLimitKmh,
    });

    if (isSchool && onCampus(r.start, 1) && onCampus(r.end, 1)) {
      // Course roads: a light every ~60 m, alternating kerbs, nothing else at the roadside.
      for (let s = s0 + 8, k = 0; s < s1 - 6; s += 30, k++) {
        for (const side of [k % 2 ? 1 : -1]) {
          if (inRanges(s, xw)) continue;
          const p = roadPoint(r, s, side * (curb + 0.7));
          if (network.locate(p).kind === 'road') continue;
          addProp({ kind: 'streetlight', pos: p, yaw: yawFromDir(scale(r.left, -side)) });
        }
      }
    } else if (r.def.kind === 'arterial') {
      // Streetlights both sides; street trees in between; pedestrian guard fence.
      for (let s = s0 + 10; s < s1 - 6; s += 24) {
        for (const side of [1, -1]) {
          if (inRanges(s, xw)) continue;
          const p = roadPoint(r, s, side * (curb + 0.45));
          if (reserved.some((rr) => pointInRect(p, rr, 0.5)) && side < 0) continue;
          addProp({ kind: 'streetlight', pos: p, yaw: yawFromDir(scale(r.left, -side)) });
        }
      }
      // Street trees stand behind the pavement (the pavement is kept clear for people and bicycles).
      for (let s = s0 + 27; s < s1 - 10; s += 30) {
        for (const side of [1, -1]) {
          if (inRanges(s, xw)) continue;
          const p = roadPoint(r, s, side * (curb + sw + 1.1));
          if (reserved.some((rr) => pointInRect(p, rr, 1))) continue;
          if (network.locate(p).kind !== 'offroad' || blocked(p, 1.0)) continue;
          addProp({ kind: 'street_tree', pos: p, yaw: rng.range(0, Math.PI * 2), variant: rng.int(0, 2) });
        }
      }
      for (const side of [1, -1]) {
        const blocked: [number, number][] = [...xw];
        for (const rr of reserved) {
          // Driveways and bus stops on this side of the road interrupt the fence.
          const probe = (s: number) => pointInRect(roadPoint(r, s, side * (curb + sw + 0.5)), rr, 0.2);
          let a: number | null = null;
          for (let s = s0; s <= s1; s += 1) {
            if (probe(s) && a === null) a = s;
            if (!probe(s) && a !== null) {
              blocked.push([a - 1, s + 1]);
              a = null;
            }
          }
          if (a !== null) blocked.push([a - 1, s1]);
        }
        // Gaps every ~40 m so pedestrians can reach the kerb, as on real roads.
        let segStart: number | null = null;
        for (let s = s0 + 3; s <= s1 - 3; s += 1) {
          const ok = !inRanges(s, blocked) && (s - s0) % 40 < 34;
          if (ok && segStart === null) segStart = s;
          if ((!ok || s + 1 > s1 - 3) && segStart !== null) {
            const end = ok ? s : s - 1;
            if (end - segStart >= 2) {
              const mid = (segStart + end) / 2;
              addProp({
                kind: 'guardrail',
                pos: roadPoint(r, mid, side * (curb + 0.25)),
                yaw: yawFromDir(r.dir),
                length: end - segStart,
              });
            }
            segStart = null;
          }
        }
      }
    } else {
      // Utility poles on the 'with' side at the property line, with overhead cables.
      const run: Vec2[] = [];
      for (let s = s0 + 8; s < s1 - 4; s += 31) {
        if (inRanges(s, xw)) continue;
        // At the kerb edge, in line with the street lights, leaving the pavement behind clear to walk.
        const p = roadPoint(r, s, curb + 0.45);
        const last = run[run.length - 1];
        const under = last && [0, 0.25, 0.5, 0.75, 1].some((k) => nearRail(high, { x: last.x + (p.x - last.x) * k, z: last.z + (p.z - last.z) * k }, 7)); // no cables through a viaduct
        if (under || reserved.some((rr) => pointInRect(p, rr, 0.3))) {
          if (run.length > 1) cableRuns.push({ points: [...run], heights: [9.2, 8.6, 7.6, 5.8] });
          run.length = 0;
          continue;
        }
        addProp({ kind: 'utility_pole', pos: p, yaw: yawFromDir(scale(r.left, -1)), variant: rng.chance(0.3) ? 1 : 0 });
        run.push(p);
      }
      if (run.length > 1) cableRuns.push({ points: run, heights: [9.2, 8.6, 7.6, 5.8] });
      // Street lights on the opposite kerb, staggered between the pole lamps.
      for (let s = s0 + 22; s < s1 - 8; s += 31) {
        if (inRanges(s, xw)) continue;
        const p = roadPoint(r, s, -(curb + 0.45));
        if (style === 'country' && !inVillage(p.x, p.z)) continue; // dark country roads
        if (reserved.some((rr) => pointInRect(p, rr, 0.5))) continue;
        addProp({ kind: 'streetlight', pos: p, yaw: yawFromDir(r.left), variant: 1 });
      }
    }
  }

  // ── Intersection control hardware ─────────────────────────────────────
  const signalHead = (ix: RoadNetwork['intersections'][number], road: RoadGeometry, inbound: Vec2, crossing: boolean, group: 'A' | 'B') => {
    const left = leftOf(inbound);
    const boxHalf = Math.abs(inbound.x) > 0.5 ? ix.halfX : ix.halfZ;
    // At a crossroads on the far side; at a plain corner (nothing beyond) just past the crossing.
    const along = ix.arms.size === 2 ? -boxHalf + (crossing ? 0.5 : -1) : boxHalf + 1.8;
    addProp({
      kind: 'traffic_signal',
      // Left kerb (left-hand traffic), arm reaching over the inbound lanes.
      pos: add(add(ix.def.position, scale(inbound, along)), scale(left, road.halfWidth + 1.0)),
      yaw: yawFromDir(scale(left, -1)),
      armLength: road.halfWidth / 2 + 1.6,
      intersectionId: ix.def.id,
      signalGroup: group,
    });
  };
  for (const a of network.approaches) {
    const road = network.road(a.roadId);
    const left = leftOf(a.inboundDir);
    const roadCentreAtLine = add(a.stopLineCenter, scale(left, -a.stopLineHalfSpan));
    if (a.control === 'stop') {
      addProp({
        kind: 'stop_sign',
        pos: add(add(roadCentreAtLine, scale(left, road.halfWidth + 0.6)), scale(a.inboundDir, -0.3)),
        yaw: yawFromDir(scale(a.inboundDir, -1)),
      });
    } else if (a.control === 'signal') signalHead(network.intersection(a.intersectionId), road, a.inboundDir, true, a.signalGroup!);
  }
  // 点滅信号: group B (the arms with 止まれ) flashes red, group A yellow.
  for (const ix of network.intersections) {
    if (!ix.def.flashing) continue;
    for (const r of ix.roads) signalHead(ix, r, r.def.to === ix.def.id ? r.dir : scale(r.dir, -1), false, ix.def.stopRoads?.includes(r.def.id) ? 'B' : 'A');
  }
  // 押しボタン式信号: a vehicle signal head just beyond the crossing, over each direction's lanes.
  for (const a of network.crossingApproaches) {
    const c = network.crosswalks.find((x) => x.id === a.intersectionId)!;
    const road = network.road(a.roadId);
    const left = leftOf(a.inboundDir);
    addProp({
      kind: 'traffic_signal',
      pos: add(add(c.center, scale(a.inboundDir, c.width / 2 + 1.5)), scale(left, road.halfWidth + 1.0)),
      yaw: yawFromDir(scale(left, -1)),
      armLength: road.halfWidth / 2 + 1.6,
      intersectionId: a.intersectionId,
      signalGroup: a.signalGroup,
    });
  }
  for (const c of network.crosswalks.filter((x) => x.midblock)) {
    const l = leftOf(c.roadDir);
    for (const side of [1, -1]) {
      addProp({
        kind: 'crosswalk_sign',
        pos: add(add(c.center, scale(l, side * (c.halfSpan + 0.6))), scale(c.roadDir, -side * (c.width / 2 + 0.6))),
        yaw: yawFromDir(scale(c.roadDir, -side)),
      });
    }
  }

  // ── Buildings along every road-facing block edge, then interior fill ──
  for (const b of network.blocks) {
    if (!isSchool) {
      fillBlock(b);
      continue;
    }
    // The school keeps its lawns inside the fence; the little town starts outside it.
    const t = outsideCampus(b);
    if (t) fillBlock(t);
  }

  if (isSchool) dressSchoolInfield();
  dressStreetFronts();
  if (style === 'city') cityScreens();

  // ── Rivers: railings along both banks, concrete parapets on the bridges ──
  for (const v of rivers) {
    const ns = v.def.axis === 'z';
    const others = rivers.filter((o) => o !== v);
    for (const b of network.blocks) {
      const inner = { minX: b.min.x + b.sidewalk.minX, maxX: b.max.x - b.sidewalk.maxX, minZ: b.min.z + b.sidewalk.minZ, maxZ: b.max.z - b.sidewalk.maxZ };
      for (const q of ns ? [v.minX - 0.35, v.maxX + 0.35] : [v.minZ - 0.35, v.maxZ + 0.35]) {
        if (ns ? q < b.min.x || q > b.max.x : q < b.min.z || q > b.max.z) continue;
        // One railing per stretch between the mouths of other rivers.
        const stops = others.filter((o) => (ns ? q > o.minX - 1 && q < o.maxX + 1 : q > o.minZ - 1 && q < o.maxZ + 1)).map((o) => (ns ? [o.minZ, o.maxZ] : [o.minX, o.maxX]));
        for (const { q: z, def } of railCuts(ground, v.def.axis, q)) stops.push([z - railHalf(def) - 2.6, z + railHalf(def) + 2.6]); // open where the railway crosses
        stops.sort((x, y) => x[0] - y[0]);
        let from = ns ? Math.max(inner.minZ, v.minZ) : Math.max(inner.minX, v.minX);
        const end = ns ? Math.min(inner.maxZ, v.maxZ) : Math.min(inner.maxX, v.maxX);
        for (const [a, z] of [...stops, [end, end]]) {
          const to = Math.min(a, end);
          if (to - from >= 1) addProp({ kind: 'fence', pos: ns ? { x: q, z: (from + to) / 2 } : { x: (from + to) / 2, z: q }, yaw: ns ? 0 : Math.PI / 2, length: to - from });
          from = Math.max(from, z);
        }
      }
    }
    for (const { q, def } of railCuts(ground, v.def.axis, v.def.at).filter(({ q }) => (ns ? q > v.minZ && q < v.maxZ : q > v.minX && q < v.maxX)))
      for (const o of [-1, 1]) addBox('guardrail', ns ? { x: v.def.at, z: q + o * railFence(def) } : { x: q + o * railFence(def), z: v.def.at }, v.def.width / 2 + 1, 0.1, ns ? Math.PI / 2 : 0);
    for (const r of network.bridges(v)) {
      const off = r.halfWidth + r.def.sidewalkWidth - 0.15;
      for (const side of [1, -1]) {
        addProp({
          kind: 'wall', variant: 2, length: v.def.width + 1.4, yaw: ns ? Math.PI / 2 : 0,
          pos: ns ? { x: v.def.at, z: r.fullStart.z + side * off } : { x: r.fullStart.x + side * off, z: v.def.at },
        });
      }
    }
  }

  // ── トンネル: solid walls behind the footways; the hill itself is drawn by mapProps ──
  for (const t of map.tunnels ?? []) {
    const r = network.road(t.roadId);
    const mid = (t.s0 + t.s1) / 2;
    addProp({ kind: 'tunnel', pos: roadPoint(r, mid, 0), yaw: yawFromDir(r.dir), length: t.s1 - t.s0, span: 2 * (r.halfWidth + r.def.sidewalkWidth), text: [t.nameJa] });
    for (const side of [1, -1]) addBox('wall', roadPoint(r, mid, side * (r.halfWidth + r.def.sidewalkWidth)), (t.s1 - t.s0) / 2, 0.3, yawFromDir(r.dir));
  }

  // ── Map boundary walls ─────────────────────────────────────────────────
  const { min, max } = map.bounds;
  const W = max.x - min.x;
  const edge: PropKind = style === 'country' ? 'fence' : 'wall';
  addProp({ kind: edge, pos: { x: (min.x + max.x) / 2, z: min.z }, yaw: Math.PI / 2, length: W });
  addProp({ kind: edge, pos: { x: (min.x + max.x) / 2, z: max.z }, yaw: Math.PI / 2, length: W });
  // On the west and the east side it opens where the railway leaves the map.
  for (const x of [min.x, max.x]) {
    let z0 = min.z;
    for (const { q, m } of [...railCuts(ground, 'z', x).map(({ q, def }) => ({ q, m: railHalf(def) + 3.2 })).sort((a, b) => a.q - b.q), { q: max.z, m: 0 }]) {
      addProp({ kind: edge, pos: { x, z: (z0 + q - m) / 2 }, yaw: 0, length: q - m - z0 });
      z0 = q + m;
    }
  }

  // 踏切: posts with the bell, the red lamps and the barrier, on the left going in (and, on the real line, on the right as well).
  for (const rc of map.railCrossings ?? []) {
    const r = network.road(rc.roadId);
    const centre = add(r.fullStart, scale(r.dir, rc.s));
    const real = !!railwayAt(map, r, rc.s);
    for (const side of [1, -1]) {
      const travel = scale(r.dir, side);
      const post = (k: number, variant: number) => addProp({ kind: 'rail_gate', pos: add(sub(centre, scale(travel, rc.width / 2 + 1.5)), scale(leftOf(travel), k * (r.halfWidth + 0.6))), yaw: yawFromDir(scale(travel, -1)), variant });
      post(1, real ? 1 : 0);
      if (real) post(-1, 2);
    }
  }
  // 線路の柵: a fence keeps people off the track, except in the country.
  // Outside the map it stands on every line, so nobody gets lost in the hills.
  for (const w of ground)
    for (const f of [-railFence(w), railFence(w)])
      for (const p of railPieces(map, network, w, f).flatMap((q) => openFor(map, w, q, 2.4)))
        for (let i = 1; i < p.length; i++) {
          const d = sub(p[i], p[i - 1]);
          const n = Math.ceil(Math.hypot(d.x, d.z) / 12);
          for (let k = 0; k < n; k++) {
            const at = add(p[i - 1], scale(d, (k + 0.5) / n));
            if (!w.rural || at.x < min.x || at.x > max.x) addBox('guardrail', at, Math.hypot(d.x, d.z) / n / 2 + 0.03, 0.06, yawFromDir(d));
          }
        }
  // 高架橋: only the pillars are in anybody's way.
  for (const w of high) for (const p of railPiers(network, w)) addBox('wall', p.pos, 0.9, 1.1, p.yaw);
  // Where a ramp comes near the ground its walls are.
  for (const w of high) if (w.ramp) for (const f of [-2.8, 2.8]) for (const line of openFor(map, w, railPath(w, f), 2.7)) for (let i = 1; i < line.length; i++) {
    const [a, b] = [line[i - 1], line[i]];
    const d = sub(b, a);
    const n = Math.ceil(Math.hypot(d.x, d.z) / 8);
    for (let k = 0; k < n; k++) {
      const at = add(a, scale(d, (k + 0.5) / n));
      if (railHeight(w, at) < 4) addBox('wall', at, Math.hypot(d.x, d.z) / n / 2 + 0.03, 0.1, yawFromDir(d));
    }
  }
  for (const p of props) if (p.kind === 'vending_machine' || p.kind === 'phone_booth') services.push({ kind: p.kind === 'phone_booth' ? 'phone' : 'vending', pos: p.pos, yaw: p.yaw });
  return { buildings, props, groundAreas, lotMarkings, cableRuns, obstacles, parkingBays, services, entrances };

  // ────────────────────────────────────────────────────────────────────────
  /** The part of a block that lies outside the driving school's fence (null: none). */
  function outsideCampus(b: Block): Block | null {
    const c = { minX: campus!.min.x - 2, maxX: campus!.max.x + 2, minZ: campus!.min.z - 2, maxZ: campus!.max.z + 2 };
    const t: Block = { ...b, min: { ...b.min }, max: { ...b.max }, sidewalk: { ...b.sidewalk }, edgeKind: { ...b.edgeKind } };
    const cut = (side: keyof Block['edgeKind']) => {
      t.sidewalk[side] = 0;
      t.edgeKind[side] = null;
    };
    if (b.max.x <= c.minX || b.min.x >= c.maxX || b.max.z <= c.minZ || b.min.z >= c.maxZ) return t;
    if (b.min.x < c.minX) (t.max.x = c.minX), cut('maxX');
    else if (b.max.x > c.maxX) (t.min.x = c.maxX), cut('minX');
    else if (b.min.z < c.minZ) (t.max.z = c.minZ), cut('maxZ');
    else if (b.max.z > c.maxZ) (t.min.z = c.maxZ), cut('minZ');
    else return null;
    return t;
  }

  function fillBlock(b: Block): void {
    const inner: Rect = {
      minX: b.min.x + b.sidewalk.minX,
      maxX: b.max.x - b.sidewalk.maxX,
      minZ: b.min.z + b.sidewalk.minZ,
      maxZ: b.max.z - b.sidewalk.maxZ,
    };
    if (inner.maxX - inner.minX < 8 || inner.maxZ - inner.minZ < 8) return;
    /** On the edge of the map: a row of houses along the road, open country behind. */
    const outskirts = style !== 'city' && style !== 'country' && (b.min.x <= map.bounds.min.x || b.max.x >= map.bounds.max.x || b.min.z <= map.bounds.min.z || b.max.z >= map.bounds.max.z);
    const edges: { facing: Facing; kind: RoadKind | null }[] = [
      { facing: '-z', kind: b.edgeKind.minZ },
      { facing: '+z', kind: b.edgeKind.maxZ },
      { facing: '-x', kind: b.edgeKind.minX },
      { facing: '+x', kind: b.edgeKind.maxX },
    ];
    for (const e of edges) {
      if (!e.kind) continue;
      const alongX = e.facing === '-z' || e.facing === '+z';
      const lo = alongX ? inner.minX : inner.minZ;
      const hi = alongX ? inner.maxX : inner.maxZ;
      let cursor = lo + 1.5;
      while (cursor < hi - 6) {
        if (style === 'country') {
          const mid = cursor + 6;
          const p = alongX ? { x: mid, z: e.facing === '-z' ? inner.minZ : inner.maxZ } : { x: e.facing === '-x' ? inner.minX : inner.maxX, z: mid };
          if (!inVillage(p.x, p.z)) {
            cursor += 6;
            continue;
          }
        }
        let spec = pickBuilding(e.kind);
        if (hospitalBudget > 0 && e.kind === 'arterial' && dress.chance(0.18)) spec = { type: 'office', width: 30, depth: 20, setback: 6, floors: 6, special: 'hospital' };
        else if (bankBudget > 0 && e.kind !== 'residential' && dress.chance(0.1)) spec = { type: 'office', width: 15, depth: 13, setback: 3, floors: 3, special: 'bank' };
        const width = spec.width;
        const depth = spec.depth;
        const setback = spec.setback;
        let rect: Rect;
        if (e.facing === '-z') rect = { minX: cursor, maxX: cursor + width, minZ: inner.minZ + setback, maxZ: inner.minZ + setback + depth };
        else if (e.facing === '+z') rect = { minX: cursor, maxX: cursor + width, minZ: inner.maxZ - setback - depth, maxZ: inner.maxZ - setback };
        else if (e.facing === '-x') rect = { minZ: cursor, maxZ: cursor + width, minX: inner.minX + setback, maxX: inner.minX + setback + depth };
        else rect = { minZ: cursor, maxZ: cursor + width, minX: inner.maxX - setback - depth, maxX: inner.maxX - setback };
        if (tryPlace(rect, inner, spec, e.facing)) {
          if (spec.type === 'house' && rng.chance(0.35)) gardenTree(rect, e.facing, inner);
          streetDressing(rect, spec.type, e.facing, inner);
          cursor += width + rng.range(1.0, 2.5);
        } else {
          cursor += 3;
        }
      }
    }
    // Interior fill: detached houses and small apartments behind the frontage.
    const margin = 16;
    for (let x = inner.minX + margin; x < inner.maxX - margin; x += 13) {
      for (let z = inner.minZ + margin; z < inner.maxZ - margin; z += 13) {
        if (!rng.chance(style === 'country' ? 0.4 : outskirts ? 0.6 : 0.85)) continue;
        if (style === 'country' && !inVillage(x, z)) continue;
        const spec = pickBuilding(style === 'city' ? 'collector' : 'residential');
        const w = style === 'city' ? spec.width : Math.min(spec.width, 11);
        const d = style === 'city' ? spec.depth : Math.min(spec.depth, 10);
        const cx = x + rng.range(-1.5, 1.5);
        const cz = z + rng.range(-1.5, 1.5);
        const rect: Rect = { minX: cx - w / 2, maxX: cx + w / 2, minZ: cz - d / 2, maxZ: cz + d / 2 };
        const facing = nearestFacing(rect, inner, b);
        if (tryPlace(rect, inner, spec, facing) && style !== 'city' && rng.chance(0.3)) gardenTree(rect, facing, inner);
      }
    }
    if (style === 'country' || outskirts) farmland(inner);
  }

  function openMouth(r: RoadGeometry, s: number, half: number, side: number): void {
    mouths.push({ road: r.def.id, s0: s - half, s1: s + half, side });
    entrances.push({ c: roadPoint(r, s, side * r.halfWidth), along: r.dir, out: scale(r.left, side), half: half - 2, deep: r.def.sidewalkWidth });
  }
  /** Petrol stations (ガソリンスタンド) and convenience stores: on level ground beside a straight road, well apart from each other. */
  function placeServices(): void {
    const style0 = map.kind === 'school' ? 'school' : (map.style ?? 'town');
    const [stations, stores] = { school: [2, 2], town: [3, 4], country: [3, 2], city: [4, 6] }[style0] ?? [2, 2];
    const taken: { p: Vec2; kind: string }[] = buildings.filter((b) => b.type === 'konbini').map((b) => ({ p: { x: (b.minX + b.maxX) / 2, z: (b.minZ + b.maxZ) / 2 }, kind: 'konbini' }));
    const spawn = map.spawn.position;
    const options = (along: number, deep: number) => {
      const out: { r: RoadGeometry; s: number; side: 1 | -1; rect: Rect; c: Vec2 }[] = [];
      for (const r of network.roads) {
        if (r.def.over || r.def.sidewalkWidth < 1) continue;
        const [a, b] = [trimStart(r) + 9 + along / 2, r.fullLength - trimEnd(r) - 9 - along / 2];
        const no = crosswalkRanges(r);
        for (const side of [1, -1] as const) for (let s = a; s <= b; s += 4) {
          if (no.some(([x, y]) => x < s + along / 2 && y > s - along / 2)) continue;
          if ([-1, -0.5, 0, 0.5, 1].some((k) => nearRail(ground, roadPoint(r, s + k * (along / 2 + 12), 0), 9))) continue; // nobody turns in at a level crossing
          const e = r.halfWidth + r.def.sidewalkWidth;
          const [p, q] = [roadPoint(r, s - along / 2, side * e), roadPoint(r, s + along / 2, side * (e + deep))];
          const rect: Rect = { minX: Math.min(p.x, q.x), maxX: Math.max(p.x, q.x), minZ: Math.min(p.z, q.z), maxZ: Math.max(p.z, q.z) };
          if (rect.minX < map.bounds.min.x + 2 || rect.maxX > map.bounds.max.x - 2 || rect.minZ < map.bounds.min.z + 2 || rect.maxZ > map.bounds.max.z - 2) continue;
          if (reserved.some((o) => rectsOverlap(rect, o, 1)) || buildings.some((o) => rectsOverlap(rect, o, 2)) || groundAreas.some((o) => rectsOverlap(rect, o, 1))) continue;
          let good = true;
          const h = landHeight(map, p.x, p.z);
          for (let i = 0; i <= 7 && good; i++) for (let j = 0; j <= 6 && good; j++) {
            const t = { x: rect.minX + ((rect.maxX - rect.minX) * i) / 7, z: rect.minZ + ((rect.maxZ - rect.minZ) * j) / 6 };
            const u = { x: t.x + (rect.minX + rect.maxX) * 0.0005, z: t.z };
            good = Math.abs(landHeight(map, t.x, t.z) - h) < 0.02 && !onCampus(t, 3) && !blocked(t, 1.2) && (i === 0 || i === 7 || j === 0 || j === 6 || network.locate(u).kind === 'offroad');
          }
          if (good) out.push({ r, s, side, rect, c: { x: (rect.minX + rect.maxX) / 2, z: (rect.minZ + rect.maxZ) / 2 } });
        }
      }
      return out;
    };
    const next = (kind: string, along: number, deep: number) => {
      let best: ReturnType<typeof options>[number] | undefined;
      let most = -1;
      for (const o of options(along, deep)) {
        const same = taken.filter((t) => t.kind === kind).map((t) => Math.hypot(t.p.x - o.c.x, t.p.z - o.c.z));
        const any = taken.map((t) => Math.hypot(t.p.x - o.c.x, t.p.z - o.c.z));
        const start = Math.hypot(spawn.x - o.c.x, spawn.z - o.c.z);
        if (Math.min(...any, 999) < 45 || Math.min(...same, 999) < 110) continue;
        // The first one is easy to find from the start; the others fill the gaps. Busy roads first.
        const v = (same.length ? Math.min(...same, 260) : 400 - Math.abs(start - 110)) + (o.r.def.kind === 'residential' ? 0 : 50);
        if (v > most) [most, best] = [v, o];
      }
      if (!best) return undefined;
      taken.push({ p: best.c, kind });
      reserved.splice(onGround++, 0, best.rect);
      openMouth(best.r, best.s, along / 2, best.side);
      groundAreas.push({ kind: 'asphalt_lot', ...best.rect });
      const { r, s, side } = best;
      const e = r.halfWidth + r.def.sidewalkWidth;
      const out = scale(r.left, side);
      const at = (u: number, v: number) => roadPoint(r, s + u, side * (e + v));
      const facing: Facing = Math.abs(out.x) > 0.5 ? (out.x > 0 ? '-x' : '+x') : out.z > 0 ? '-z' : '+z';
      const box = (u0: number, u1: number, v0: number, v1: number): Rect => {
        const [p, q] = [at(u0, v0), at(u1, v1)];
        return { minX: Math.min(p.x, q.x), maxX: Math.max(p.x, q.x), minZ: Math.min(p.z, q.z), maxZ: Math.max(p.z, q.z) };
      };
      return { at, out, facing, box, yaw: yawFromDir(scale(out, -1)) }; // yaw: towards the road
    };
    for (let i = 0; i < stations; i++) {
      const g = next('fuel', FUEL_SITE.along, FUEL_SITE.deep);
      if (!g) break;
      const brand = (i + style0.length) % FUEL_BRANDS.length;
      const b = FUEL_BRANDS[brand];
      addProp({ kind: 'fuel_canopy', pos: g.at(0, FUEL_SITE.row), yaw: g.yaw, variant: brand });
      const along = yawFromDir({ x: g.out.z, z: -g.out.x });
      for (const u of FUEL_SITE.pumps) {
        addBox('pole', g.at(u, FUEL_SITE.row), 1.9, 0.5, along);
        services.push({ kind: 'fuel', pos: g.at(u, FUEL_SITE.row), yaw: g.yaw, name: b.name, nameJa: b.ja, price: b.price });
      }
      addProp({ kind: 'fuel_sign', pos: g.at(-FUEL_SITE.along / 2 + 1, 0.9), yaw: g.yaw, variant: brand });
      addCircle('pole', g.at(-FUEL_SITE.along / 2 + 1, 0.9), 0.35);
      addBuilding({ ...g.box(-6, 6, 15.4, 20.4), type: 'shop', floors: 1, height: 3.7, facing: g.facing, wallColor: '#f1f1ee', roofColor: '#8b8b88', roof: 'flat', signText: `${b.ja} ${b.name}`, signColor: b.colour });
      addProp({ kind: 'vending_machine', pos: g.at(8, 16.4), yaw: g.yaw, variant: i % 3 });
      addProp({ kind: 'phone_booth', pos: g.at(10.4, 16.6), yaw: g.yaw });
    }
    const names = style0 === 'town' ? ['AOZORA STATION', 'MINORI 24', 'HIKARI MART'] : ['HIKARI MART', 'AOZORA STATION', 'MINORI 24'];
    for (let i = 0; i < stores; i++) {
      const g = next('konbini', SHOP_SITE.along, SHOP_SITE.deep);
      if (!g) break;
      const [w, d] = [SHOP_SITE.width, SHOP_SITE.depth];
      addBuilding({ ...g.box(-w / 2, w / 2, SHOP_SITE.deep - d - 0.4, SHOP_SITE.deep - 0.4), type: 'konbini', floors: 1, height: 4.6, facing: g.facing, wallColor: '#f4f4f1', roofColor: '#8b8b88', roof: 'flat', signText: names[i % 3] });
      const right = g.at(1, 0).x - g.at(0, 0).x || g.at(1, 0).z - g.at(0, 0).z; // which way u runs along the axis
      const doorAt = turned({ x: -1, z: 0 }, facingYaw(g.facing), { x: 0, z: 0 }); // the door's side of the store
      const k = Math.sign((Math.abs(doorAt.x) > 0.5 ? doorAt.x : doorAt.z) * right); // +1: the door is where u is large
      for (const [n, u] of [9.0, 10.1].entries()) addProp({ kind: 'vending_machine', pos: g.at(-k * u, 9.4), yaw: g.yaw, variant: (i + n) % 3 });
      addProp({ kind: 'recycle_bin', pos: g.at(-k * 11.1, 9.4), yaw: g.yaw });
      addProp({ kind: 'phone_booth', pos: g.at(k * 9.6, 9.6), yaw: g.yaw });
      addProp({ kind: 'post_box', pos: g.at(k * 11.1, 9.4), yaw: g.yaw });
      for (let n = 0; n <= 4; n++) { // parking bays, away from the door
        const u = -k * (0.6 + n * 2.6);
        lotMarkings.push({ a: g.at(u, 2.2), b: g.at(u, 7), width: 0.12, color: 'white' });
      }
    }
  }

  function nearestFacing(r: Rect, inner: Rect, b: Block): Facing {
    const c = { x: (r.minX + r.maxX) / 2, z: (r.minZ + r.maxZ) / 2 };
    const options: [Facing, number][] = [];
    if (b.edgeKind.minZ) options.push(['-z', c.z - inner.minZ]);
    if (b.edgeKind.maxZ) options.push(['+z', inner.maxZ - c.z]);
    if (b.edgeKind.minX) options.push(['-x', c.x - inner.minX]);
    if (b.edgeKind.maxX) options.push(['+x', inner.maxX - c.x]);
    if (!options.length) return '+z';
    options.sort((a, b2) => a[1] - b2[1]);
    return options[0][0];
  }

  interface Spec {
    type: BuildingType;
    width: number;
    depth: number;
    setback: number;
    floors: number;
    special?: 'hospital' | 'bank' | 'tower';
  }

  function pickBuilding(kind: RoadKind): Spec {
    const r = rng.next();
    if (style === 'country') return { type: 'house', width: rng.range(10, 13), depth: rng.range(8, 10), setback: rng.range(3, 6), floors: rng.chance(0.6) ? 2 : 1 };
    if (style === 'city') {
      // Skyscrapers on the avenues, mid-rise blocks and shops on the streets between them.
      if (kind === 'arterial') {
        if (r < 0.72) return { type: 'office', width: rng.range(24, 36), depth: rng.range(24, 32), setback: 3, floors: 18 + rng.int(0, 34), special: 'tower' };
        return { type: 'office', width: rng.range(16, 24), depth: rng.range(18, 24), setback: 2, floors: 9 + rng.int(0, 8), special: 'tower' };
      }
      if (r < 0.4) return { type: 'office', width: rng.range(16, 24), depth: rng.range(16, 24), setback: 1.5, floors: 8 + rng.int(0, 14), special: 'tower' };
      if (r < 0.75) return { type: 'shop', width: rng.range(8, 13), depth: rng.range(10, 14), setback: 0.4, floors: rng.int(4, 8) };
      return { type: 'apartment', width: rng.range(14, 20), depth: rng.range(12, 15), setback: 1.5, floors: rng.int(8, 14) };
    }
    if (kind === 'arterial') {
      // オフィスビル: glass-fronted towers on the main roads (10–32 floors).
      if (dress.chance(0.36)) return { type: 'office', width: rng.range(16, 24), depth: rng.range(16, 22), setback: 2.5, floors: 10 + dress.int(0, 22), special: 'tower' };
      if (r < 0.4) return { type: 'shop', width: rng.range(8, 13), depth: rng.range(10, 14), setback: 0.4, floors: rng.int(2, 4) };
      if (r < 0.75) return { type: 'apartment', width: rng.range(14, 22), depth: rng.range(11, 15), setback: 1.5, floors: rng.int(4, 7) };
      return { type: 'office', width: rng.range(12, 18), depth: rng.range(12, 16), setback: 1.0, floors: rng.int(3, 6) };
    }
    if (kind === 'collector') {
      if (r < 0.55) return { type: 'house', width: rng.range(8, 11), depth: rng.range(8, 10), setback: rng.range(1.5, 3), floors: 2 };
      if (r < 0.8) return { type: 'apartment', width: rng.range(12, 18), depth: rng.range(10, 12), setback: 1.5, floors: rng.int(2, 4) };
      return { type: 'shop', width: rng.range(7, 11), depth: rng.range(9, 12), setback: 0.4, floors: rng.int(2, 3) };
    }
    if (r < 0.82) return { type: 'house', width: rng.range(8, 11), depth: rng.range(8, 10), setback: rng.range(1.5, 3), floors: rng.chance(0.85) ? 2 : 1 };
    return { type: 'apartment', width: rng.range(12, 16), depth: rng.range(9, 11), setback: 1.5, floors: rng.int(2, 3) };
  }

  function tryPlace(rect: Rect, inner: Rect, spec: Spec, facing: Facing): boolean {
    if (!rectInside(rect, inner)) return false;
    if (reserved.some((rr) => rectsOverlap(rect, rr, 1.0))) return false;
    if (buildings.some((bb) => rectsOverlap(rect, bb, 1.2))) return false;
    // A wide bend cuts the corner off a block.
    if (map.bendRadius && [rect.minX, rect.maxX].some((x) => [rect.minZ, rect.maxZ].some((z) => network.locate({ x, z }).kind !== 'offroad'))) return false;
    const glass = style === 'city' && spec.special === 'tower' && rng.chance(0.75);
    const floorH = glass ? 3.6 : spec.type === 'house' ? 2.9 : spec.type === 'shop' ? 3.2 : 3.0;
    let wall: string;
    let roofColor: string;
    let roof: 'gable' | 'flat' = 'flat';
    let signText: string | undefined;
    let signColor: string | undefined;
    if (spec.special === 'bank' || spec.special === 'hospital') {
      // Keep the branches apart: no two of the same landmark within 100 m.
      const c = { x: (rect.minX + rect.maxX) / 2, z: (rect.minZ + rect.maxZ) / 2 };
      const tag = spec.special === 'bank' ? 'BANK' : 'HOSPITAL';
      if (buildings.some((o) => (o.signText ?? '').includes(tag) && Math.hypot((o.minX + o.maxX) / 2 - c.x, (o.minZ + o.maxZ) / 2 - c.z) < 100)) return false;
    }
    switch (spec.type) {
      case 'house':
        wall = rng.pick(WALLS_HOUSE);
        roofColor = rng.pick(ROOFS_HOUSE);
        roof = 'gable';
        break;
      case 'apartment':
        wall = rng.pick(WALLS_APT);
        roofColor = '#8d8b86';
        break;
      case 'office':
        wall = rng.pick(['#c9ccd0', '#b7bcc2', '#d6d3cc', '#9fa6ad']);
        roofColor = '#7d7d7a';
        if (spec.special === 'tower') {
          wall = dress.pick(['#7f97ab', '#8ea3b3', '#6f8597', '#a7b4bd', '#5f7488']);
          roofColor = '#5d6166';
          if (dress.chance(0.5)) {
            signText = dress.pick(['MICHI TOWER', 'SAKURA BLDG.', '桜ヶ丘センタービル', 'HIKARI PLAZA', 'AOI 21']);
            signColor = '#1d2a38';
          }
        } else if (spec.special === 'hospital') {
          wall = '#f1f2ef';
          roofColor = '#8a8d8c';
          signText = '桜ヶ丘総合病院 HOSPITAL';
          signColor = '#1b6e8f';
        } else if (spec.special === 'bank') {
          wall = '#dfe3e8';
          roofColor = '#7d8186';
          signText = 'みち銀行 MICHI BANK';
          signColor = '#1f4fa0';
        }
        break;
      default:
        wall = rng.pick(WALLS_SHOP);
        roofColor = '#7f7c77';
        signText = rng.pick(SHOP_NAMES);
        // Keep the high street varied: no name more than twice.
        for (let k = 0; k < 6 && (nameCount.get(signText) ?? 0) >= 2; k++) signText = dress.pick(SHOP_NAMES);
        nameCount.set(signText, (nameCount.get(signText) ?? 0) + 1);
        signColor = rng.pick(SIGN_COLORS);
    }
    if (spec.type === 'house' && rng.chance(0.7)) frontWall(rect, facing, inner);
    addBuilding({
      ...rect,
      type: spec.type,
      floors: spec.floors,
      height: spec.floors * floorH + (roof === 'flat' ? 0.6 : 0),
      facing,
      wallColor: wall,
      roofColor,
      roof,
      signText,
      signColor,
      glass,
    });
    if (spec.special === 'hospital') {
      hospitalBudget--;
      // Paved forecourt with a public phone by the entrance.
      landmarkFront(rect, facing, inner, 'hospital');
    } else if (spec.special === 'bank') {
      bankBudget--;
      landmarkFront(rect, facing, inner, 'bank');
    }
    return true;
  }

  /**
   * Small things in front of a building: vending machines (自販機) by shops,
   * konbini and some houses, the odd post box. Uses the dressing stream.
   */
  /** Forecourt for the hospital / bank: paved apron, and an ATM corner (bank) or emergency sign (hospital). */
  function landmarkFront(rect: Rect, facing: Facing, inner: Rect, what: 'hospital' | 'bank'): void {
    const fc: Rect =
      facing === '-z' ? { minX: rect.minX, maxX: rect.maxX, minZ: inner.minZ, maxZ: rect.minZ }
      : facing === '+z' ? { minX: rect.minX, maxX: rect.maxX, minZ: rect.maxZ, maxZ: inner.maxZ }
      : facing === '-x' ? { minX: inner.minX, maxX: rect.minX, minZ: rect.minZ, maxZ: rect.maxZ }
      : { minX: rect.maxX, maxX: inner.maxX, minZ: rect.minZ, maxZ: rect.maxZ };
    groundAreas.push({ kind: 'asphalt_lot', ...fc });
    const fwd: Vec2 = facing === '-z' ? { x: 0, z: -1 } : facing === '+z' ? { x: 0, z: 1 } : facing === '-x' ? { x: -1, z: 0 } : { x: 1, z: 0 };
    const yaw = yawFromDir(fwd);
    const alongX = facing === '-z' || facing === '+z';
    const faceLine = facing === '-z' ? rect.minZ : facing === '+z' ? rect.maxZ : facing === '-x' ? rect.minX : rect.maxX;
    const u = alongX ? rect.maxX - 2.2 : rect.maxZ - 2.2;
    const n = faceLine + (alongX ? fwd.z : fwd.x) * 1.3;
    const pos = alongX ? { x: u, z: n } : { x: n, z: u };
    if (!blocked(pos, 0.9)) addProp({ kind: what === 'bank' ? 'atm_booth' : 'phone_booth', pos, yaw, variant: what === 'hospital' ? 1 : 0 });
  }

  function streetDressing(rect: Rect, type: BuildingType, facing: Facing, inner: Rect): void {
    const alongX = facing === '-z' || facing === '+z';
    const fwd: Vec2 = facing === '-z' ? { x: 0, z: -1 } : facing === '+z' ? { x: 0, z: 1 } : facing === '-x' ? { x: -1, z: 0 } : { x: 1, z: 0 };
    const yaw = yawFromDir(fwd);
    const faceLine = facing === '-z' ? rect.minZ : facing === '+z' ? rect.maxZ : facing === '-x' ? rect.minX : rect.maxX;
    const lo = alongX ? rect.minX : rect.minZ;
    const hi = alongX ? rect.maxX : rect.maxZ;
    const at = (u: number, out: number): Vec2 => {
      const n = faceLine + (alongX ? fwd.z : fwd.x) * out;
      return alongX ? { x: u, z: n } : { x: n, z: u };
    };
    const free = (p: Vec2, r: number) =>
      pointInRect(p, inner, 0.2) && network.locate(p).kind !== 'road' && network.locate(p).kind !== 'intersection' && !blocked(p, r);
    const end = dress.chance(0.5);
    const u0 = end ? hi - 0.7 : lo + 0.7;
    const step = end ? -1.08 : 1.08;
    let want = 0;
    if (type === 'shop') want = dress.chance(0.7) ? (dress.chance(0.4) ? 2 : 1) : 0;
    else if (type === 'house' || type === 'apartment') want = dress.chance(type === 'house' ? 0.16 : 0.4) ? 1 : 0;
    for (let i = 0; i < want; i++) {
      const p = at(u0 + step * i, 0.48);
      if (!free(p, 0.32)) break;
      addProp({ kind: 'vending_machine', pos: p, yaw, variant: dress.int(0, 2) });
    }
    if (want > 0 && dress.chance(0.6)) {
      const p = at(u0 + step * want + step * 0.2, 0.4);
      if (free(p, 0.25)) addProp({ kind: 'recycle_bin', pos: p, yaw });
    }
    // 公衆電話: a green-and-grey public phone booth by some shops and every konbini.
    if (phoneBudget > 0 && type === 'shop' && dress.chance(0.2)) {
      const p = at(end ? lo + 1.6 : hi - 1.6, 0.9);
      if (free(p, 0.6)) {
        addProp({ kind: 'phone_booth', pos: p, yaw });
        phoneBudget--;
      }
    }
    if ((type === 'shop' || type === 'konbini') && dress.chance(type === 'konbini' ? 1 : 0.06)) {
      const p = at(end ? lo + 0.6 : hi - 0.6, 0.6);
      if (free(p, 0.3)) addProp({ kind: 'post_box', pos: p, yaw });
    }
  }

  /** Low concrete-block wall (ブロック塀) on the property line with a gap for the gate. */
  function frontWall(rect: Rect, facing: Facing, inner: Rect): void {
    const alongX = facing === '-z' || facing === '+z';
    const w = alongX ? rect.maxX - rect.minX : rect.maxZ - rect.minZ;
    const len = w - 2.2;
    if (len < 2) return;
    const start = (alongX ? rect.minX : rect.minZ) + (rng.chance(0.5) ? 0 : 2.2);
    const mid = start + len / 2;
    let pos: Vec2;
    if (facing === '-z') pos = { x: mid, z: inner.minZ + 0.25 };
    else if (facing === '+z') pos = { x: mid, z: inner.maxZ - 0.25 };
    else if (facing === '-x') pos = { x: inner.minX + 0.25, z: mid };
    else pos = { x: inner.maxX - 0.25, z: mid };
    addProp({ kind: 'wall', pos, yaw: alongX ? Math.PI / 2 : 0, length: len, variant: 2 });
  }

  function gardenTree(rect: Rect, facing: Facing, inner: Rect): void {
    // Front-garden tree between building and road.
    const cx = rng.range(rect.minX + 1, rect.maxX - 1);
    const cz = rng.range(rect.minZ + 1, rect.maxZ - 1);
    let p: Vec2;
    if (facing === '-z') p = { x: cx, z: rect.minZ - 1.0 };
    else if (facing === '+z') p = { x: cx, z: rect.maxZ + 1.0 };
    else if (facing === '-x') p = { x: rect.minX - 1.0, z: cz };
    else p = { x: rect.maxX + 1.0, z: cz };
    if (!pointInRect(p, inner, -0.6)) return;
    addProp({ kind: rng.chance(0.25) ? 'sakura_tree' : 'garden_tree', pos: p, yaw: rng.range(0, 6.28), variant: rng.int(0, 2) });
  }

  function buildKonbini(): void {
    // Store "HIKARI MART" (fictional brand) with a car park facing Main Road.
    const lot: Rect = { minX: 14, maxX: 55, minZ: 10.75, maxZ: 30.5 };
    groundAreas.push({ kind: 'asphalt_lot', ...lot });
    addBuilding({
      minX: 25,
      maxX: 47,
      minZ: 31,
      maxZ: 44,
      type: 'konbini',
      floors: 1,
      height: 4.6,
      facing: '-z',
      wallColor: '#f4f4f1',
      roofColor: '#8b8b88',
      roof: 'flat',
      signText: 'HIKARI MART',
    });
    // Perpendicular bays facing the shop front.
    for (let i = 0; i <= 12; i++) {
      const x = 19 + i * 2.6;
      lotMarkings.push({ a: { x, z: 24.5 }, b: { x, z: 29.8 }, width: 0.12, color: 'white' });
    }
    const bayCentre = (i: number) => 19 + i * 2.6 + 1.3;
    for (const [i, color] of [
      [1, CAR_COLORS[0]],
      [4, CAR_COLORS[4]],
      [5, CAR_COLORS[2]],
      [9, CAR_COLORS[6]],
    ] as [number, string][]) {
      addProp({ kind: 'parked_car', pos: { x: bayCentre(i), z: 27.3 }, yaw: 0, color });
    }
    // Two-wheelers in a couple of the bays: a scooter and a motorbike, and a delivery scooter.
    parkBikes(bayCentre(7), 27.6, 0, [2, 3], 1.0);
    parkBikes(bayCentre(11), 27.6, 0, [2]);
    addProp({ kind: 'vending_machine', pos: { x: 49.5, z: 33.5 }, yaw: Math.PI, variant: 0 });
    addProp({ kind: 'vending_machine', pos: { x: 50.6, z: 33.5 }, yaw: Math.PI, variant: 1 });
    addProp({ kind: 'recycle_bin', pos: { x: 51.7, z: 33.6 }, yaw: Math.PI });
    addProp({ kind: 'bicycle_rack', pos: { x: 21.5, z: 37.5 }, yaw: 0, length: 5 });
    addProp({ kind: 'konbini_pole_sign', pos: { x: 15.5, z: 12.2 }, yaw: Math.PI });
  }

  /**
   * Parked two-wheelers side by side along x (each one pointing along `yaw`), e.g. in a bay or the strip
   * at the end of a row. kinds: 0 city bike, 1 e-bike, 2 scooter, 3 motorcycle.
   */
  function parkBikes(x: number, z: number, yaw: number, kinds: number[], gap = 0.8): void {
    const cols = ['#c8282d', '#1f2a44', '#eeeeea', '#2e7d4f', '#e3c341', '#8a8f94', '#3d6fb6', '#d97a9a'];
    kinds.forEach((k, i) => {
      const px = x + (i - (kinds.length - 1) / 2) * gap;
      addProp({ kind: 'parked_bike', pos: { x: px, z }, yaw: yaw + (((px * 7 + z * 3) % 1) - 0.5) * 0.08, variant: k, color: cols[Math.abs(Math.round(px * 3 + z * 5 + k)) % cols.length] });
    });
  }

  function buildCoinParking(): void {
    const lot: Rect = { minX: -62, maxX: -30, minZ: 10.75, maxZ: 34 };
    groundAreas.push({ kind: 'asphalt_lot', ...lot });
    for (let i = 0; i <= 11; i++) {
      const x = -60 + i * 2.5;
      lotMarkings.push({ a: { x, z: 16 }, b: { x, z: 21 }, width: 0.12, color: 'yellow' });
      lotMarkings.push({ a: { x, z: 28 }, b: { x, z: 33 }, width: 0.12, color: 'yellow' });
    }
    const cars: [number, number, number, string][] = [
      [1, 18.5, Math.PI, CAR_COLORS[1]],
      [2, 18.5, Math.PI, CAR_COLORS[5]],
      [6, 18.5, Math.PI, CAR_COLORS[3]],
      [3, 30.5, 0, CAR_COLORS[0]],
      [8, 30.5, 0, CAR_COLORS[2]],
      [9, 30.5, 0, CAR_COLORS[4]],
    ];
    for (const [i, z, yaw, color] of cars) addProp({ kind: 'parked_car', pos: { x: -60 + i * 2.5 + 1.25, z }, yaw, color });
    // Motorbikes and bicycles in some of the free bays.
    parkBikes(-60 + 4 * 2.5 + 1.25, 18.5, Math.PI, [3, 2], 1.0);
    parkBikes(-60 + 9 * 2.5 + 1.25, 18.5, Math.PI, [0, 1, 0]);
    parkBikes(-60 + 0 * 2.5 + 1.25, 30.5, 0, [3]);
    parkBikes(-60 + 5 * 2.5 + 1.25, 30.5, 0, [2, 0], 1.0);
    addProp({ kind: 'parking_sign', pos: { x: -31, z: 12 }, yaw: Math.PI });
    // Low wall around the back and sides.
    addProp({ kind: 'wall', pos: { x: -46, z: 34.2 }, yaw: Math.PI / 2, length: 32, variant: 1 });
    addProp({ kind: 'wall', pos: { x: -62.2, z: 22.5 }, yaw: 0, length: 23, variant: 1 });
  }

  function buildVendingCorner(): void {
    const colours = [0, 1, 2];
    colours.forEach((v, i) => {
      addProp({
        kind: 'vending_machine',
        pos: { x: -6.05, z: -58.6 + i * 1.08 },
        yaw: Math.PI / 2,
        variant: v,
      });
    });
    addProp({
      kind: 'recycle_bin',
      pos: { x: -6.1, z: -55.0 },
      yaw: Math.PI / 2,
    });
    addProp({
      kind: 'recycle_bin',
      pos: { x: -6.1, z: -54.3 },
      yaw: Math.PI / 2,
    });
    addProp({
      kind: 'wall',
      pos: { x: -7.2, z: -56.5 },
      yaw: 0,
      length: 8,
      variant: 1,
    });
  }

  function buildPark(): void {
    const p: Rect = { minX: 70, maxX: 130, minZ: -98, maxZ: -60 };
    groundAreas.push({ kind: 'park_grass', ...p });
    // Sakura along the edges, ordinary trees elsewhere.
    for (let x = p.minX + 3; x < p.maxX; x += 7) {
      if (Math.abs(x - 100) < 4) continue; // shrine approach (sandō)
      addProp({ kind: 'sakura_tree', pos: { x: x + rng.range(-1, 1), z: p.minZ + 3 }, yaw: rng.range(0, 6), variant: rng.int(0, 2) });
      addProp({ kind: 'sakura_tree', pos: { x: x + rng.range(-1, 1), z: p.maxZ - 3 }, yaw: rng.range(0, 6), variant: rng.int(0, 2) });
    }
    for (let i = 0; i < 8; i++) {
      const x = rng.chance(0.5) ? rng.range(76, 90) : rng.range(110, 124);
      addProp({ kind: 'garden_tree', pos: { x, z: rng.range(-90, -68) }, yaw: 0, variant: rng.int(0, 2) });
    }
    // Small Shinto shrine facing the north ring road, with torii and stone lanterns.
    addProp({ kind: 'torii', pos: { x: 100, z: -94 }, yaw: Math.PI });
    addProp({ kind: 'stone_lantern', pos: { x: 97.6, z: -88 }, yaw: Math.PI });
    addProp({ kind: 'stone_lantern', pos: { x: 102.4, z: -88 }, yaw: Math.PI });
    addProp({ kind: 'shrine', pos: { x: 100, z: -80 }, yaw: Math.PI });
    addProp({ kind: 'bench', pos: { x: 84, z: -72 }, yaw: 0 });
    addProp({ kind: 'bench', pos: { x: 116, z: -72 }, yaw: 0 });
    addProp({ kind: 'fence', pos: { x: 100, z: p.maxZ }, yaw: Math.PI / 2, length: 60 });
    addProp({ kind: 'fence', pos: { x: 84, z: p.minZ }, yaw: Math.PI / 2, length: 28 });
    addProp({ kind: 'fence', pos: { x: 116, z: p.minZ }, yaw: Math.PI / 2, length: 28 });
    addProp({ kind: 'fence', pos: { x: p.minX, z: -79 }, yaw: 0, length: 38 });
    addProp({ kind: 'fence', pos: { x: p.maxX, z: -79 }, yaw: 0, length: 38 });
  }

  function buildOffice(): void {
    // Five-storey head office facing Minami-dōri, with a forecourt.
    addBuilding({
      minX: -86,
      maxX: -58,
      minZ: 86,
      maxZ: 100,
      type: 'office',
      floors: 5,
      height: 16.6,
      facing: '+z',
      wallColor: '#c6ccd3',
      roofColor: '#7d7d7a',
      roof: 'flat',
      signText: '桜ロジスティクス本社',
      signColor: '#14365f',
    });
  }

  /**
   * 植え込み and 安全標語: trimmed hedges along every lawn edge that faces the course, and a safety
   * slogan board on each lawn, as at a real designated driving school (rather than bare grass).
   */
  function dressSchoolInfield(): void {
    const nearCourse = (p: Vec2, m: number) =>
      (map.coursePieces ?? []).some((cp) => cp.points.some((q, i) => {
        const r = cp.points[i + 1];
        if (!r) return Math.hypot(q.x - p.x, q.z - p.z) < m;
        const dx = r.x - q.x, dz = r.z - q.z;
        const t = Math.max(0, Math.min(1, ((p.x - q.x) * dx + (p.z - q.z) * dz) / (dx * dx + dz * dz || 1)));
        return Math.hypot(q.x + dx * t - p.x, q.z + dz * t - p.z) < m;
      })) || (map.parkingBays ?? []).some((b) => Math.hypot(b.center.x - p.x, b.center.z - p.z) < 12);
    const inReserved = (p: Vec2) => (map.reserved ?? []).some((r) => p.x > r.min.x - 2 && p.x < r.max.x + 2 && p.z > r.min.z - 2 && p.z < r.max.z + 2);
    const nearRail = (p: Vec2) =>
      (map.railCrossings ?? []).some((rc) => {
        const r = network.road(rc.roadId);
        const c = { x: r.fullStart.x + r.dir.x * rc.s, z: r.fullStart.z + r.dir.z * rc.s };
        return Math.abs((p.x - c.x) * r.dir.x + (p.z - c.z) * r.dir.z) < rc.width / 2 + 3;
      });
    const ok = (p: Vec2, r: number) => network.locate(p).kind === 'offroad' && !nearCourse(p, 6) && !inReserved(p) && !nearRail(p) && !blocked(p, r);
    // Practice bus stops beside the longest course roads, just behind the footway.
    const longRoads = [...network.roads].sort((a, b) => b.length - a.length);
    let stops = 0;
    for (const r of longRoads) {
      if (stops >= 2) break;
      let placed = false;
      for (const frac of [0.5, 0.35, 0.65, 0.25, 0.75, 0.15, 0.85]) {
        for (const side of [1, -1]) {
          const n = { x: r.left.x * side, z: r.left.z * side };
          const mid = {
            x: r.start.x + r.dir.x * r.length * frac,
            z: r.start.z + r.dir.z * r.length * frac,
          };
          const pos = {
            x: mid.x + n.x * (r.halfWidth + 2.6),
            z: mid.z + n.z * (r.halfWidth + 2.6),
          };
          if (network.locate(pos).kind !== 'offroad' || nearCourse(pos, 3) || inReserved(pos) || nearRail(pos) || blocked(pos, 2.0)) continue;
          addProp({
            kind: 'bus_stop',
            pos,
            yaw: yawFromDir({ x: -n.x, z: -n.z }),
          });
          placed = true;
          break;
        }
        if (placed) break;
      }
      if (placed) stops++;
    }
    const slogans = 4;
    let board = 0;
    let vendingPairs = 0;
    for (const b of network.blocks) {
      if (!onCampus({ x: (b.min.x + b.max.x) / 2, z: (b.min.z + b.max.z) / 2 })) continue;
      const x0 = b.min.x + b.sidewalk.minX + 1.1;
      const x1 = b.max.x - b.sidewalk.maxX - 1.1;
      const z0 = b.min.z + b.sidewalk.minZ + 1.1;
      const z1 = b.max.z - b.sidewalk.maxZ - 1.1;
      if (x1 - x0 < 16 || z1 - z0 < 16) continue;
      const edges: {
        a: Vec2;
        d: Vec2;
        len: number;
        yaw: number;
        inward: Vec2;
        road: boolean;
      }[] = [
        {
          a: { x: x0, z: z0 },
          d: { x: 1, z: 0 },
          len: x1 - x0,
          yaw: 0,
          inward: { x: 0, z: 1 },
          road: !!b.edgeKind.minZ,
        },
        {
          a: { x: x0, z: z1 },
          d: { x: 1, z: 0 },
          len: x1 - x0,
          yaw: 0,
          inward: { x: 0, z: -1 },
          road: !!b.edgeKind.maxZ,
        },
        {
          a: { x: x0, z: z0 },
          d: { x: 0, z: 1 },
          len: z1 - z0,
          yaw: Math.PI / 2,
          inward: { x: 1, z: 0 },
          road: !!b.edgeKind.minX,
        },
        {
          a: { x: x1, z: z0 },
          d: { x: 0, z: 1 },
          len: z1 - z0,
          yaw: Math.PI / 2,
          inward: { x: -1, z: 0 },
          road: !!b.edgeKind.maxX,
        },
      ];
      let placedOnBlock = false;
      for (const e of edges) {
        if (!e.road) continue;
        for (let s = 7; s + 7 <= e.len; s += 2) {
          const p = { x: e.a.x + e.d.x * (s + 1), z: e.a.z + e.d.z * (s + 1) };
          if (ok(p, 0.45))
            addProp({
              kind: 'hedge',
              pos: p,
              yaw: e.yaw,
              variant: (s / 2) % 5 === 0 ? 1 : 0,
            });
        }
        // A pair of vending machines on a few lawns, behind the hedge, facing the course (教習生の休憩用).
        if (vendingPairs < 4 && e.len > 26) {
          const roadSide = { x: -e.inward.x, z: -e.inward.z };
          const t = e.len * 0.22;
          const p1 = {
            x: e.a.x + e.d.x * t + e.inward.x * 1.6,
            z: e.a.z + e.d.z * t + e.inward.z * 1.6,
          };
          const p2 = { x: p1.x + e.d.x * 1.1, z: p1.z + e.d.z * 1.1 };
          if (ok(p1, 0.9) && ok(p2, 0.9)) {
            addProp({
              kind: 'vending_machine',
              pos: p1,
              yaw: yawFromDir(roadSide),
              variant: vendingPairs % 3,
            });
            addProp({
              kind: 'vending_machine',
              pos: p2,
              yaw: yawFromDir(roadSide),
              variant: (vendingPairs + 1) % 3,
            });
            vendingPairs++;
          }
        }
        // One slogan board per lawn, behind the hedge in the middle of its longest course-facing edge.
        if (!placedOnBlock && e.len > 30) {
          const p = { x: e.a.x + e.d.x * e.len * 0.5 + e.inward.x * 3, z: e.a.z + e.d.z * e.len * 0.5 + e.inward.z * 3 };
          const roadSide = { x: -e.inward.x, z: -e.inward.z };
          if (ok(p, 1.6)) {
            addProp({ kind: 'slogan_board', pos: p, yaw: yawFromDir(roadSide), variant: board++ % slogans });
            placedOnBlock = true;
          }
        }
      }
    }
    // Trees: Japanese driving schools are ringed and dotted with zelkova, camphor and cherry trees.
    // Scatter groves on the infield lawns and a belt round the outside of the outer loop.
    const b = map.bounds;
    let trees = 0;
    const c = campus ?? { min: map.bounds.min, max: map.bounds.max };
    // Cherry avenue just inside the campus fence (where there is room), like many 教習所 entrances.
    for (const zEdge of [c.min.z + 3, c.max.z - 3]) {
      for (let x = c.min.x + 6; x < c.max.x - 6; x += 9) {
        const p = { x: x + rng.range(-1, 1), z: zEdge };
        if (ok(p, 3)) addProp({ kind: 'sakura_tree', pos: p, yaw: rng.range(0, 6.28), variant: rng.int(0, 2) });
      }
    }
    for (const xEdge of [c.min.x + 3, c.max.x - 3]) {
      for (let z = c.min.z + 6; z < c.max.z - 6; z += 9) {
        const p = { x: xEdge, z: z + rng.range(-1, 1) };
        if (ok(p, 3)) addProp({ kind: rng.chance(0.5) ? 'sakura_tree' : 'garden_tree', pos: p, yaw: rng.range(0, 6.28), variant: rng.int(0, 2) });
      }
    }
    // Flower beds (planters) dotted over the infield lawns.
    for (let i = 0, beds = 0; i < 600 && beds < 40; i++) {
      const p = { x: rng.range(c.min.x + 8, c.max.x - 8), z: rng.range(c.min.z + 8, c.max.z - 8) };
      if (!ok(p, 2.2)) continue;
      addProp({ kind: 'planter', pos: p, yaw: rng.range(0, 6.28), variant: rng.int(0, 2) });
      beds++;
    }
    for (let i = 0; i < 3000 && trees < 270; i++) {
      const p = { x: rng.range(b.min.x + 4, b.max.x - 4), z: rng.range(b.min.z + 4, b.max.z - 4) };
      if (!ok(p, 3.2)) continue;
      addProp({ kind: rng.chance(0.3) ? 'sakura_tree' : 'garden_tree', pos: p, yaw: rng.range(0, 6.28), variant: rng.int(0, 2) });
      trees++;
      // Small cluster round it, so they read as groves rather than a polka-dot pattern.
      for (let k = 0; k < 2; k++) {
        const q = { x: p.x + rng.range(-5, 5), z: p.z + rng.range(-5, 5) };
        if (ok(q, 2.8)) {
          addProp({ kind: 'garden_tree', pos: q, yaw: rng.range(0, 6.28), variant: rng.int(0, 2) });
          trees++;
        }
      }
    }
  }

  /** Street fronts: planters and standing A-boards at shops, planters by houses, 飛び出し注意 figures near the school. */
  function dressStreetFronts(): void {
    const outward: Record<Facing, Vec2> = { '+x': { x: 1, z: 0 }, '-x': { x: -1, z: 0 }, '+z': { x: 0, z: 1 }, '-z': { x: 0, z: -1 } };
    // Shop boards and planters stand on the frontage, never out on the pavement.
    const sidewalkFree = (p: Vec2, r: number) => network.locate(p).kind === 'offroad' && !blocked(p, r);
    for (const b of buildings) {
      const o = outward[b.facing];
      const along = { x: Math.abs(o.z), z: Math.abs(o.x) };
      const cx = (b.minX + b.maxX) / 2;
      const cz = (b.minZ + b.maxZ) / 2;
      const halfAlong = along.x ? (b.maxX - b.minX) / 2 : (b.maxZ - b.minZ) / 2;
      const halfOut = o.x ? (b.maxX - b.minX) / 2 : (b.maxZ - b.minZ) / 2;
      const front = (t: number, gap: number): Vec2 => ({ x: cx + o.x * (halfOut + gap) + along.x * t, z: cz + o.z * (halfOut + gap) + along.z * t });
      const yaw = yawFromDir(o);
      const roll = rng.next();
      if (b.type === 'shop' || b.type === 'konbini') {
        const sign = front(-halfAlong * 0.35, 0.7);
        if (sidewalkFree(sign, 0.45)) addProp({ kind: 'a_sign', pos: sign, yaw, variant: rng.int(0, 2) });
        for (const t of [halfAlong - 0.6, -halfAlong + 0.6]) {
          const pl = front(t, 0.45);
          if (sidewalkFree(pl, 0.4)) addProp({ kind: 'planter', pos: pl, yaw, variant: rng.int(0, 2) });
        }
      } else if ((b.type === 'house' || b.type === 'apartment') && roll < 0.45) {
        const pl = front(halfAlong * (roll < 0.22 ? 0.4 : -0.4), 0.4);
        if (sidewalkFree(pl, 0.4)) addProp({ kind: 'planter', pos: pl, yaw, variant: rng.int(0, 2) });
      }
    }
    // 飛び出し注意: a cut-out child figure beside every school-zone sign, facing the same traffic.
    for (const p of props.filter((x) => x.kind === 'school_zone_sign')) {
      const l = { x: Math.cos(p.yaw), z: -Math.sin(p.yaw) };
      for (const side of [1.3, -1.3]) {
        const q = { x: p.pos.x + l.x * side, z: p.pos.z + l.z * side };
        if (network.locate(q).kind === 'sidewalk' && !blocked(q, 0.25)) {
          addProp({ kind: 'tobidashi', pos: q, yaw: p.yaw });
          break;
        }
      }
    }
  }

  function buildDrivingSchool(): void {
    const c = campus!;
    // Raised course sections (the 坂道 hill): solid retaining walls along both edges wherever the deck
    // is higher than a kerb, so a car can only get on and off along the ramps, never through the side.
    for (const piece of map.coursePieces ?? []) {
      if (!piece.hill) continue;
      const pts = piece.points;
      let s0 = 0;
      for (let i = 0; i + 1 < pts.length; i++) {
        const a = pts[i];
        const b = pts[i + 1];
        const seg = Math.hypot(b.x - a.x, b.z - a.z);
        const d = { x: (b.x - a.x) / seg, z: (b.z - a.z) / seg };
        const n = { x: -d.z, z: d.x };
        const yaw = Math.atan2(d.x, d.z); // OBB U axis = forward(yaw) = along the segment
        for (let s = 0; s < seg; s += 1) {
          const len = Math.min(1, seg - s);
          const mid = s0 + s + len / 2;
          if (CourseGeometry.hillHeight(piece, mid) < 0.3) continue;
          const cx = a.x + d.x * (s + len / 2);
          const cz = a.z + d.z * (s + len / 2);
          for (const side of [1, -1]) {
            const off = piece.width / 2 + 0.2;
            addBox('wall', { x: cx + n.x * side * off, z: cz + n.z * side * off }, len / 2 + 0.02, 0.15, yaw);
          }
        }
        s0 += seg;
      }
    }
    // Perimeter fence with the town beyond; it opens where a road leaves through a gate.
    const fenceSide = (alongX: boolean, at: number, lo: number, hi: number) => {
      const gates = network.roads
        .filter((r) => (Math.abs(r.dir.x) > 0.5) !== alongX)
        .filter((r) => {
          const [a, z] = alongX ? [r.fullStart.z, r.fullStart.z + r.dir.z * r.fullLength] : [r.fullStart.x, r.fullStart.x + r.dir.x * r.fullLength];
          return Math.min(a, z) < at && Math.max(a, z) > at;
        })
        .map((r) => ({ u: alongX ? r.fullStart.x : r.fullStart.z, half: r.halfWidth + r.def.sidewalkWidth }))
        .filter((g) => g.u > lo && g.u < hi)
        .sort((p, q) => p.u - q.u);
      let from = lo;
      for (const g of [...gates, { u: hi, half: 0 }]) {
        const to = g.u - g.half;
        const pt = (u: number, v: number): Vec2 => (alongX ? { x: u, z: v } : { x: v, z: u });
        addProp({ kind: 'net_fence', pos: pt((from + to) / 2, at), yaw: alongX ? Math.PI / 2 : 0, length: to - from });
        // 校門: a stone gatepost on either side.
        if (g.half) for (const u of [g.u - g.half - 0.5, g.u + g.half + 0.5]) addProp({ kind: 'gatepost', pos: pt(u, at), yaw: 0 });
        from = g.u + g.half;
      }
    };
    fenceSide(true, c.min.z, c.min.x, c.max.x);
    fenceSide(true, c.max.z, c.min.x, c.max.x);
    fenceSide(false, c.min.x, c.min.z, c.max.z);
    fenceSide(false, c.max.x, c.min.z, c.max.z);

    // 学科教室棟 (lecture hall), 二輪教習・整備棟 (workshop) and 食堂・待合室 (canteen and waiting room).
    const wing = (b: Rect & { floors: number; height: number; facing: Facing; wallColor: string; roofColor: string; signText: string; signColor: string; glass?: boolean }) => addBuilding({ type: 'office', roof: 'flat', ...b });
    wing({ minX: -30, maxX: -10, minZ: 42, maxZ: 56, floors: 3, height: 10.6, facing: '+x', wallColor: '#e9e4d8', roofColor: '#7d8188', signText: '学科教室棟 LECTURE HALL', signColor: '#0d4a8f' });
    wing({ minX: -30, maxX: -12, minZ: 64, maxZ: 80, floors: 4, height: 13.4, facing: '+x', wallColor: '#d9dfe3', roofColor: '#6f757b', signText: '合宿寮 DORMITORY', signColor: '#2f6b3f' });
    wing({ minX: 10, maxX: 24, minZ: -58, maxZ: -30, floors: 1, height: 5.2, facing: '-x', wallColor: '#c4ccd2', roofColor: '#4f5a63', signText: '教習車 整備工場 WORKSHOP', signColor: '#8f3a1d' });
    wing({ minX: 111, maxX: 121, minZ: -68, maxZ: -32, floors: 2, height: 7.4, facing: '+x', wallColor: '#efe6d2', roofColor: '#7a5a46', signText: '食堂・待合室 CANTEEN', signColor: '#a3431f' });
    for (const [x, z, yaw] of [[-8.6, 46, Math.PI / 2], [-8.6, 52, Math.PI / 2], [122.4, -44, Math.PI / 2], [122.4, -56, Math.PI / 2]] as [number, number, number][]) if (!blocked({ x, z }, 0.6) && network.locate({ x, z }).kind === 'offroad') addProp({ kind: 'bench', pos: { x, z }, yaw });
    parkBikes(-9.2, 60, Math.PI / 2, [0, 1, 0, 2, 3]);

    // 校舎 (school building), student car park and entrance plaza.
    addBuilding({
      minX: -117,
      maxX: -79,
      minZ: 52,
      maxZ: 78,
      type: 'school',
      floors: 3,
      height: 11.4,
      facing: '-z',
      wallColor: '#eef0f2',
      roofColor: '#7d8188',
      roof: 'flat',
      signText: map.schoolName?.ja ?? '自動車教習所',
      signColor: '#0d4a8f',
    });
    groundAreas.push({
      kind: 'asphalt_lot',
      minX: -124,
      maxX: -70,
      minZ: 5.2,
      maxZ: 48,
    });
    for (let i = 0; i <= 14; i++) {
      const x = -121 + i * 3.4;
      lotMarkings.push({ a: { x, z: 36 }, b: { x, z: 46 }, width: 0.12, color: 'white' });
      lotMarkings.push({ a: { x, z: 14 }, b: { x, z: 24 }, width: 0.12, color: 'white' });
    }
    const cols = ['#f4f4f2', '#1d1f22', '#9aa1a8', '#27466e', '#8b1e24', '#d9d4c5'];
    for (let i = 0; i < 14; i += 2) addProp({ kind: 'parked_car', pos: { x: -121 + i * 3.4 + 1.7, z: 41 }, yaw: 0, color: cols[i % cols.length] });
    // Students' scooters and motorbikes, and bicycles, in some of the empty bays.
    parkBikes(-121 + 3 * 3.4 + 1.7, 41, 0, [2, 3, 2], 0.95);
    parkBikes(-121 + 7 * 3.4 + 1.7, 41, 0, [0, 1, 0, 0]);
    parkBikes(-121 + 11 * 3.4 + 1.7, 41, 0, [3, 2], 1.1);
    addProp({ kind: 'school_sign_board', pos: { x: -72, z: 50 }, yaw: Math.PI });
    // Entrance plaza: vending machines, benches and the students' bicycle rack.
    addProp({ kind: 'vending_machine', pos: { x: -86.5, z: 50.8 }, yaw: Math.PI, variant: 0 });
    addProp({ kind: 'vending_machine', pos: { x: -88.0, z: 50.8 }, yaw: Math.PI, variant: 1 });
    // 公衆電話 beside the vending machines by the school building.
    if (!blocked({ x: -84.4, z: 50.7 }, 0.6)) addProp({ kind: 'phone_booth', pos: { x: -84.4, z: 50.7 }, yaw: Math.PI });
    addProp({ kind: 'recycle_bin', pos: { x: -89.3, z: 50.8 }, yaw: Math.PI });
    addProp({ kind: 'bench', pos: { x: -95, z: 50.5 }, yaw: Math.PI });
    addProp({ kind: 'bench', pos: { x: -100, z: 50.5 }, yaw: Math.PI });
    addProp({ kind: 'bicycle_rack', pos: { x: -112, z: 50.2 }, yaw: Math.PI });
    addProp({ kind: 'bicycle_rack', pos: { x: -116, z: 50.2 }, yaw: Math.PI });
    addCurveMirrors();
    addProp({ kind: 'flag_pole', pos: { x: -78, z: 50.5 }, yaw: 0 });
    // 送迎バス乗り場: the school's shuttle-bus stop by the entrance (practice stops are added with the infield dressing).
    addProp({ kind: 'bus_stop', pos: { x: -106, z: 50.4 }, yaw: Math.PI });
    for (const [x, z] of [
      [-76, 58],
      [-70, 72],
      [-124, 30],
    ]) if (network.locate({ x, z }).kind === 'offroad') addProp({ kind: 'sakura_tree', pos: { x, z }, yaw: rng.range(0, 6), variant: rng.int(0, 2) });

    // Lawns with trees on the open inner blocks (away from the course elements).
    const treeSpots: Vec2[] = [
      { x: -40, z: -70 }, { x: -20, z: -60 }, { x: -35, z: -30 }, { x: -15, z: -20 },
      { x: -50, z: -25 }, { x: 62, z: -45 }, { x: 115, z: -20 }, { x: 115, z: -70 }, { x: -118, z: -70 },
      { x: -78, z: -20 }, { x: -78, z: -70 }, { x: -40, z: 30 }, { x: -20, z: 60 }, { x: -45, z: 75 },
    ];
    treeSpots.forEach((p, i) => addProp({ kind: i % 3 === 0 ? 'sakura_tree' : 'garden_tree', pos: p, yaw: rng.range(0, 6), variant: i % 3 }));

    // Parking-practice bays: four corner poles each.
    for (const bay of map.parkingBays ?? []) {
      const f = { x: Math.sin(bay.yaw), z: Math.cos(bay.yaw) };
      const l = { x: Math.cos(bay.yaw), z: -Math.sin(bay.yaw) };
      for (const su of [-1, 1]) {
        for (const sv of [-1, 1]) {
          addProp({
            kind: 'bay_pole',
            pos: { x: bay.center.x + f.x * su * (bay.length / 2) + l.x * sv * (bay.width / 2 + 0.15), z: bay.center.z + f.z * su * (bay.length / 2) + l.z * sv * (bay.width / 2 + 0.15) },
            yaw: 0,
          });
        }
      }
      const corners = [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ].map(([su, sv]) => ({ x: bay.center.x + f.x * su * (bay.length / 2) + l.x * sv * (bay.width / 2), z: bay.center.z + f.z * su * (bay.length / 2) + l.z * sv * (bay.width / 2) }));
      for (let i = 0; i < 4; i++) lotMarkings.push({ a: corners[i], b: corners[(i + 1) % 4], width: 0.15, color: 'yellow' });
    }
    // The practice yard ends where the pavements around it begin.
    groundAreas.push({ kind: 'asphalt_lot', minX: 7.05, maxX: 122.95, minZ: 7.05, maxZ: 82.95 });

    // コース管理塔: the instructors' observation tower overlooking the course.
    addProp({ kind: 'control_tower', pos: { x: -24, z: 30 }, yaw: Math.PI / 4 });

    // 番号標識: every junction carries a numbered board (instructors direct students by number).
    network.intersections.forEach((ix, i) => {
      if (!onCampus(ix.def.position)) return;
      for (const a of network.approaches.filter((x) => x.intersectionId === ix.def.id)) {
        const road = network.road(a.roadId);
        const l = leftOf(a.inboundDir);
        const pos = add(add(a.stopLineCenter, scale(l, road.halfWidth - a.stopLineHalfSpan + 0.9)), scale(a.inboundDir, -4.5));
        if (network.locate(pos).kind === 'road') continue;
        addProp({ kind: 'course_number', pos, yaw: yawFromDir(scale(a.inboundDir, -1)), value: i + 1 });
      }
    });

    // Pylons marking the mouths of the S字 and クランク.
    for (const piece of map.coursePieces ?? []) {
      if (piece.kind === 'hill') continue;
      for (const end of [piece.points[0], piece.points[piece.points.length - 1]]) {
        for (const side of [-1, 1]) addProp({ kind: 'traffic_cone', pos: { x: end.x + side * (piece.width / 2 + MOUTH_R + 0.6), z: end.z + (end.z > -40 ? -0.8 : 0.8) }, yaw: 0 });
      }
    }

  }

  /** City centre: station and plaza, the broadcast tower in its park, a public car park, LED screens. */
  function buildCitySites(): void {
    addBuilding({
      minX: 22, maxX: 104, minZ: 46, maxZ: 72,
      type: 'office', floors: 9, height: 34, facing: '-z',
      wallColor: '#a9bccb', roofColor: '#6d747a', roof: 'flat', glass: true,
      signText: 'みなと中央駅 MINATO CHUO STA.', signColor: '#123c7a',
    });
    // Station plaza: bus stops at the kerb, a taxi rank, trees and benches.
    groundAreas.push({ kind: 'asphalt_lot', minX: 40, maxX: 86, minZ: 24, maxZ: 38 });
    for (const x of [30, 96]) addProp({ kind: 'bus_stop', pos: { x, z: 18 }, yaw: Math.PI });
    for (let i = 0; i < 6; i++) addProp({ kind: 'parked_car', pos: { x: 45 + i * 6.6, z: 31 }, yaw: Math.PI / 2, color: ['#1d1f22', '#f2c21a', '#1f3f7a'][i % 3] });
    for (let x = 20; x <= 106; x += 10) if (x < 38 || x > 88) addProp({ kind: 'street_tree', pos: { x, z: 26 }, yaw: x, variant: x % 3 });
    for (const x of [24, 34, 92, 102]) addProp({ kind: 'bench', pos: { x, z: 40 }, yaw: 0 });
    for (const x of [16.5, 17.7]) addProp({ kind: 'vending_machine', pos: { x, z: 42 }, yaw: Math.PI, variant: x > 17 ? 1 : 0 });
    addProp({ kind: 'bicycle_rack', pos: { x: 100, z: 34 }, yaw: 0, length: 8 });

    // みなとスカイタワー in its park.
    groundAreas.push({ kind: 'park_grass', minX: -104, maxX: -16, minZ: -82, maxZ: -18 });
    addProp({ kind: 'sky_tower', pos: { x: -60, z: -50 }, yaw: 0 });
    for (let i = 0; i < 34; i++) {
      const p = { x: rng.range(-101, -19), z: rng.range(-79, -21) };
      if (Math.max(Math.abs(p.x + 60), Math.abs(p.z + 50)) < 15 || blocked(p, 2.5)) continue;
      addProp({ kind: i % 3 ? 'garden_tree' : 'sakura_tree', pos: p, yaw: i, variant: i % 3 });
    }
    for (const x of [-78, -42]) addProp({ kind: 'bench', pos: { x, z: -22 }, yaw: Math.PI });

    carPark('city_parking', 132, 222, 16, 38, [150, 204]);

    addProp({ kind: 'guide_sign', pos: { x: -42, z: 0 }, yaw: Math.PI / 2, span: 22.6, variant: 0, text: ['中央通り Chūō-dōri', 'みなと中央駅 Station', '南通り Minami-dōri'] });
    addProp({ kind: 'guide_sign', pos: { x: 42, z: 0 }, yaw: -Math.PI / 2, span: 22.6, variant: 1, text: ['南通り Minami-dōri', 'スカイタワー Sky Tower', '北通り Kita-dōri'] });
  }

  /** LED advertising screens on the fronts of the tall buildings nearest the centre (all fictional brands). */
  function cityScreens(): void {
    const near = buildings
      .filter((b) => b.type === 'office' && b.height > 26 && b.maxX - b.minX > 14 && b.maxZ - b.minZ > 14)
      .sort((p, q) => Math.hypot(p.minX + p.maxX, p.minZ + p.maxZ) - Math.hypot(q.minX + q.maxX, q.minZ + q.maxZ))
      .slice(0, 14);
    near.forEach((b, i) => {
      const f: Vec2 = b.facing === '-z' ? { x: 0, z: -1 } : b.facing === '+z' ? { x: 0, z: 1 } : b.facing === '-x' ? { x: -1, z: 0 } : { x: 1, z: 0 };
      const pos = { x: (b.minX + b.maxX) / 2 + (f.x * (b.maxX - b.minX)) / 2 + f.x * 0.25, z: (b.minZ + b.maxZ) / 2 + (f.z * (b.maxZ - b.minZ)) / 2 + f.z * 0.25 };
      addProp({ kind: 'big_screen', pos, yaw: yawFromDir(f), variant: i % 6, length: 11, span: 13.5 });
    });
  }

  /** Countryside: roadside station (道の駅), shrine grove, greenhouses, crossings and warning signs. */
  function buildCountrySites(): void {
    carPark('michi_no_eki', 22, 102, 7, 29, [44, 82]);
    addBuilding({
      minX: 36, maxX: 88, minZ: 36, maxZ: 52,
      type: 'office', floors: 1, height: 5.4, facing: '-z',
      wallColor: '#b98d5e', roofColor: '#4a4f52', roof: 'flat',
      signText: '道の駅 みどり里 ROADSIDE STATION', signColor: '#2f6b3f',
    });
    for (const [i, x] of [92, 93.1, 94.2].entries()) addProp({ kind: 'vending_machine', pos: { x, z: 38 }, yaw: Math.PI, variant: i });
    for (const x of [28, 32]) addProp({ kind: 'bench', pos: { x, z: 38 }, yaw: 0 });
    addProp({ kind: 'bus_stop', pos: { x: 108, z: 7.6 }, yaw: Math.PI });
    addProp({ kind: 'bus_stop', pos: { x: -80, z: -7.6 }, yaw: 0 });

    // Shrine in a grove of cedars.
    groundAreas.push({ kind: 'park_grass', minX: -62, maxX: -12, minZ: -60, maxZ: -8 });
    addProp({ kind: 'torii', pos: { x: -37, z: -12 }, yaw: 0 });
    for (const x of [-39.6, -34.4]) addProp({ kind: 'stone_lantern', pos: { x, z: -22 }, yaw: 0 });
    addProp({ kind: 'shrine', pos: { x: -37, z: -44 }, yaw: 0 });
    for (let i = 0; i < 40; i++) {
      const p = { x: rng.range(-60, -14), z: rng.range(-58, -12) };
      if (Math.abs(p.x + 37) < 7 && p.z > -52) continue;
      if (blocked(p, 1.6)) continue;
      addProp({ kind: 'garden_tree', pos: p, yaw: i, variant: 2 });
    }

    // いちごハウス: rows of greenhouses.
    for (let i = 0; i < 6; i++) addProp({ kind: 'greenhouse', pos: { x: -146 + 4 + i * 9, z: 35 }, yaw: 0, length: 40 });

    // 動物注意: wildlife warnings on the long stretches.
    for (const [id, s] of [['r_n1', 60], ['r_n4', 60], ['r_s1', 70], ['r_e1', 90], ['nat_e', 80], ['yama_1', 50], ['yama_2', 60], ['yama_2', 380]] as [string, number][]) {
      const r = network.road(id);
      addProp({ kind: 'animal_sign', pos: roadPoint(r, s, r.halfWidth + 0.5), yaw: yawFromDir(scale(r.dir, -1)) });
    }
  }

  /** Rice paddies, vegetable fields, orchards and woods on everything in a block that is not built on. */
  function farmland(inner: Rect): void {
    const nx = Math.max(1, Math.round((inner.maxX - inner.minX) / 34));
    const nz = Math.max(1, Math.round((inner.maxZ - inner.minZ) / 30));
    const dx = (inner.maxX - inner.minX) / nx;
    const dz = (inner.maxZ - inner.minZ) / nz;
    const bands = railRects(ground, 4);
    for (let i = 0; i < nx; i++) {
      for (let j = 0; j < nz; j++) {
        const plot: Rect = { minX: inner.minX + i * dx + 0.8, maxX: inner.minX + (i + 1) * dx - 0.8, minZ: inner.minZ + j * dz + 0.8, maxZ: inner.minZ + (j + 1) * dz - 0.8 };
        // The railway cuts a plot short rather than removing it.
        for (const railBand of bands) {
          if (!rectsOverlap(plot, railBand)) continue;
          const cuts: Partial<Rect>[] = [{ maxZ: railBand.minZ }, { minZ: railBand.maxZ }, { maxX: railBand.minX }, { minX: railBand.maxX }];
          const area = (c: Partial<Rect>) => { const q = { ...plot, ...c }; return Math.max(0, q.maxX - q.minX) * Math.max(0, q.maxZ - q.minZ); };
          Object.assign(plot, cuts.reduce((a, b) => (area(b) > area(a) ? b : a)));
        }
        if (plot.maxX - plot.minX < 5 || plot.maxZ - plot.minZ < 5) continue;
        if (reserved.slice(0, onGround).some((r) => rectsOverlap(plot, r)) || buildings.some((b) => rectsOverlap(plot, b, 1))) continue;
        const c = { x: (plot.minX + plot.maxX) / 2, z: (plot.minZ + plot.maxZ) / 2 };
        const roll = dress.next();
        if (roll < 0.5) {
          groundAreas.push({ kind: 'paddy', ...plot });
          if (dress.chance(0.3)) addProp({ kind: 'scarecrow', pos: { x: c.x + dress.range(-6, 6), z: c.z + dress.range(-5, 5) }, yaw: dress.range(0, 6) });
        } else if (roll < 0.76) groundAreas.push({ kind: 'field', ...plot });
        else {
          // Wood of cedars, or an orchard in straight rows.
          const orchard = roll > 0.9;
          const step = orchard ? 6 : 7.5;
          for (let x = plot.minX + 3; x < plot.maxX - 2; x += step) {
            for (let z = plot.minZ + 3; z < plot.maxZ - 2; z += step) {
              const p = orchard ? { x, z } : { x: x + dress.range(-1.8, 1.8), z: z + dress.range(-1.8, 1.8) };
              if (!blocked(p, 1)) addProp({ kind: 'garden_tree', pos: p, yaw: dress.range(0, 6), variant: orchard ? 0 : dress.chance(0.7) ? 2 : 1 });
            }
          }
        }
      }
    }
  }

  function buildSchoolKobanClinic(): void {
    // 桜ヶ丘小学校: three-storey school facing its schoolyard, net fence around the yard.
    addBuilding({
      minX: 10,
      maxX: 54,
      minZ: -100,
      maxZ: -86,
      type: 'school',
      floors: 3,
      height: 11.4,
      facing: '+z',
      wallColor: '#ece6d6',
      roofColor: '#8a8a86',
      roof: 'flat',
      signText: '桜ヶ丘小学校',
      signColor: '#2f5d3a',
    });
    groundAreas.push({
      kind: 'schoolyard',
      minX: 10,
      maxX: 54,
      minZ: -82,
      maxZ: -30,
    });
    addProp({
      kind: 'net_fence',
      pos: { x: 32, z: -29.5 },
      yaw: Math.PI / 2,
      length: 44,
    });
    addProp({
      kind: 'net_fence',
      pos: { x: 54.5, z: -56 },
      yaw: 0,
      length: 52,
    });
    // West side towards Hinode-chō Street with a gate gap in the middle.
    addProp({ kind: 'net_fence', pos: { x: 9.5, z: -73 }, yaw: 0, length: 18 });
    addProp({ kind: 'net_fence', pos: { x: 9.5, z: -40 }, yaw: 0, length: 20 });
    for (const x of [18, 46]) addProp({ kind: 'sakura_tree', pos: { x, z: -33 }, yaw: 0, variant: x % 3 });
    // 交番 police box at the junction corner, red lamp over the door.
    addBuilding({
      minX: 8, maxX: 16, minZ: -22, maxZ: -14,
      type: 'koban', floors: 2, height: 6.4, facing: '-x',
      wallColor: '#d9d6cf', roofColor: '#6d6d6a', roof: 'flat',
      signText: '交番 KOBAN', signColor: '#1f3f7a',
    });
    addProp({ kind: 'koban_lamp', pos: { x: 7.6, z: -18 }, yaw: -Math.PI / 2 });
    // Clinic on Main Road east.
    addBuilding({
      minX: 104, maxX: 128, minZ: 30, maxZ: 46,
      type: 'office', floors: 3, height: 10.2, facing: '-z',
      wallColor: '#f2f2ee', roofColor: '#8a8a86', roof: 'flat',
      signText: 'さくら内科クリニック ✚', signColor: '#1f7a4d',
    });
    // School-zone warning signs at the zone entrances, facing incoming drivers.
    for (const z of network.map.zones ?? []) {
      for (const r of network.roads) {
        for (const side of [1, -1] as const) {
          const travel = side === 1 ? r.dir : scale(r.dir, -1);
          // Point where this lane enters the zone.
          for (let s = 0; s <= r.length; s += 2) {
            const sAlong = side === 1 ? s : r.length - s;
            const p = add(r.start, scale(r.dir, sAlong));
            const prev = add(p, scale(travel, -2));
            const inside = (q: Vec2) => q.x >= z.min.x && q.x <= z.max.x && q.z >= z.min.z && q.z <= z.max.z;
            if (inside(p) && !inside(prev)) {
              const pos = add(add(p, scale(travel, 6)), scale(leftOf(travel), r.halfWidth + 0.5));
              const k = network.locate(pos).kind;
              if (k === 'road' || k === 'intersection') break;
              addProp({ kind: 'school_zone_sign', pos, yaw: yawFromDir(scale(travel, -1)), value: z.speedLimitKmh });
              break;
            }
          }
        }
      }
    }
  }

  /**
   * Car park with two rows of bays either side of an aisle that runs parallel to the road.
   * `near`/`far` are the row centre lines (z); bays face away from the aisle (nose-in).
   */
  function carPark(site: string, x0: number, x1: number, zRoadEdge: number, zFar: number, gates: number[]): void {
    const dirZ = Math.sign(zFar - zRoadEdge);
    const lot: Rect = { minX: x0, maxX: x1, minZ: Math.min(zRoadEdge, zFar), maxZ: Math.max(zRoadEdge, zFar) };
    groundAreas.push({ kind: 'asphalt_lot', ...lot });
    const rowNear = zRoadEdge + dirZ * 5.5;
    const rowFar = zFar - dirZ * 3.2;
    const n = Math.floor((x1 - x0 - 4) / 2.6);
    for (const [zc, yaw] of [
      [rowNear, dirZ > 0 ? Math.PI : 0],
      [rowFar, dirZ > 0 ? 0 : Math.PI],
    ] as [number, number][]) {
      for (let i = 0; i <= n; i++) {
        const x = x0 + 2 + i * 2.6;
        lotMarkings.push({ a: { x, z: zc - 2.5 }, b: { x, z: zc + 2.5 }, width: 0.12, color: 'white' });
        if (i === n) break;
        const cx = x + 1.3;
        // Leave the entrance gaps in the near row free so cars can drive in.
        if (zc === rowNear && gates.some((g) => Math.abs(g - cx) < 6.5)) continue;
        const gate = gates.reduce((best, g) => (Math.abs(g - cx) < Math.abs(best - cx) ? g : best), gates[0]);
        parkingBays.push({ x: cx, z: zc, yaw, gate: { x: gate, z: zRoadEdge }, aisle: (rowNear + rowFar) / 2, site });
      }
    }
    // Two-wheeler parking in the narrow strips at both ends of each row (too narrow for a car).
    const lastLine = x0 + 2 + n * 2.6;
    for (const [zc, yaw] of [
      [rowNear, dirZ > 0 ? Math.PI : 0],
      [rowFar, dirZ > 0 ? 0 : Math.PI],
    ] as [number, number][]) {
      parkBikes(x0 + 1.05, zc, yaw, zc === rowNear ? [3, 2] : [0, 1]);
      if (x1 - lastLine >= 1.8) parkBikes((lastLine + x1) / 2, zc, yaw, zc === rowNear ? [0, 0] : [2, 3]);
    }
    for (const g of gates) addProp({ kind: 'parking_sign', pos: { x: g + 4.2, z: zRoadEdge + dirZ * 1.2 }, yaw: dirZ > 0 ? Math.PI : 0 });
  }

  /** Large town sites outside the ring road: a warehouse store, a university and a general hospital. */
  function buildTownSites(): void {
    if (!map.reserved?.some((r) => r.id === 'warehouse')) return;
    // Bus stops on both sides of the outer roads.
    for (const r of network.roads) {
      if (!r.def.id.startsWith('out_') || r.length < 90) continue;
      for (const side of [1, -1]) addProp({ kind: 'bus_stop', pos: roadPoint(r, r.fullLength * (side > 0 ? 0.6 : 0.4), side * (r.halfWidth + 2.75)), yaw: yawFromDir(scale(r.left, -side)) });
    }
    // KURA WAREHOUSE (fictional members-only warehouse store), south-east, off Minami-dōri.
    addBuilding({
      minX: 78, maxX: 138, minZ: 141, maxZ: 165,
      type: 'office', floors: 2, height: 11, facing: '-z',
      wallColor: '#d7dce1', roofColor: '#9aa0a6', roof: 'flat',
      signText: 'KURA WAREHOUSE 倉庫市場', signColor: '#b3261e',
    });
    carPark('warehouse', 70, 146, 117, 139, [96, 124]);
    for (const x of [72, 144]) addProp({ kind: 'street_tree', pos: { x, z: 140 }, yaw: 0, variant: 1 });
    addProp({ kind: 'bicycle_rack', pos: { x: 75, z: 138.5 }, yaw: 0, length: 4 });
    addProp({ kind: 'vending_machine', pos: { x: 139.5, z: 140 }, yaw: Math.PI, variant: 2 });

    // 桜ヶ丘大学 university campus, north-west, off Kita-dōri: main hall, library, lecture hall, lawn.
    addBuilding({
      minX: -72, maxX: -28, minZ: -166, maxZ: -150,
      type: 'office', floors: 4, height: 15, facing: '+z',
      wallColor: '#c9b59a', roofColor: '#6d6258', roof: 'flat',
      signText: '桜ヶ丘大学 SAKURAGAOKA UNIV.', signColor: '#24476b',
    });
    addBuilding({
      minX: -94, maxX: -78, minZ: -166, maxZ: -140,
      type: 'office', floors: 3, height: 11.5, facing: '+x',
      wallColor: '#d9d2c4', roofColor: '#6d6258', roof: 'flat',
      signText: '図書館 LIBRARY', signColor: '#24476b',
    });
    addBuilding({
      minX: -22, maxX: -6, minZ: -166, maxZ: -140,
      type: 'office', floors: 3, height: 11.5, facing: '-x',
      wallColor: '#d9d2c4', roofColor: '#6d6258', roof: 'flat',
      signText: '講義棟 LECTURE HALLS', signColor: '#24476b',
    });
    const lawn: Rect = { minX: -74, maxX: -26, minZ: -148, maxZ: -138 };
    groundAreas.push({ kind: 'park_grass', ...lawn });
    for (let x = -71; x <= -29; x += 7) addProp({ kind: rng.chance(0.4) ? 'sakura_tree' : 'garden_tree', pos: { x, z: -143 + rng.range(-2, 2) }, yaw: rng.range(0, 6), variant: rng.int(0, 2) });
    for (const x of [-60, -40]) addProp({ kind: 'bench', pos: { x, z: -139.5 }, yaw: 0 });
    addProp({ kind: 'bicycle_rack', pos: { x: -76, z: -138 }, yaw: 0, length: 6 });
    carPark('university', -96, -4, -117, -136, [-68, -30]);

    // 桜ヶ丘総合病院 general hospital, south-west, off Minami-dōri.
    addBuilding({
      minX: -82, maxX: -22, minZ: 141, maxZ: 165,
      type: 'office', floors: 6, height: 21, facing: '-z',
      wallColor: '#f3f3ef', roofColor: '#8a8a86', roof: 'flat',
      signText: '桜ヶ丘総合病院 ✚ HOSPITAL', signColor: '#1f7a4d',
    });
    carPark('hospital', -96, -6, 117, 139, [-70, -30]);
    addProp({ kind: 'bus_stop', pos: { x: -50, z: 118 }, yaw: Math.PI });
    for (const x of [-92, -10]) addProp({ kind: 'garden_tree', pos: { x, z: 141 }, yaw: 0, variant: 0 });
  }

  function buildExtras(): void {
    // Pedestrian footbridge (歩道橋) over Main Road east.
    addProp({ kind: 'footbridge', pos: { x: 120.8, z: 0 }, yaw: Math.PI / 2, span: 19.6 });
    // Overhead blue guide signs (案内標識) before the main junction.
    addProp({
      kind: 'guide_sign',
      pos: { x: -52, z: 0 },
      yaw: Math.PI / 2,
      span: 16.2,
      variant: 0,
      text: ['北通り Kita-dōri', '桜ヶ丘駅 Sakuragaoka Sta.', '南通り Minami-dōri'],
    });
    addProp({
      kind: 'guide_sign',
      pos: { x: 25, z: 0 },
      yaw: -Math.PI / 2,
      span: 16.2,
      variant: 1,
      text: ['南通り Minami-dōri', '西通り Nishi-dōri', '北通り Kita-dōri'],
    });
    // Red post box (〒) on the sidewalk by the convenience store.
    addProp({ kind: 'post_box', pos: { x: 11.5, z: 9.8 }, yaw: Math.PI });
    // 公衆電話: green public phone booths at the usual spots (store, bus stop, kōban, shrine).
    for (const [x, z, yaw] of [
      [9.6, 9.9, Math.PI],
      [86.5, 10.0, Math.PI],
      [-6.1, -61.0, Math.PI / 2],
      [95.0, -100.5, 0],
    ] as [number, number, number][]) {
      const pos = { x, z };
      const k = network.locate(pos).kind;
      if (k === 'road' || k === 'intersection' || blocked(pos, 0.8)) continue;
      addProp({ kind: 'phone_booth', pos, yaw });
    }
    for (const [x, z, yaw] of [
      [104.5, -100.5, 0],
      [88.5, 10.0, Math.PI],
    ] as [number, number, number][]) {
      const pos = { x, z };
      const k = network.locate(pos).kind;
      if (k === 'road' || k === 'intersection' || blocked(pos, 0.5)) continue;
      addProp({ kind: 'post_box', pos, yaw });
    }
    addCurveMirrors();
  }

  /** Curve mirrors (カーブミラー) opposite every stop-controlled arm. */
  function addCurveMirrors(): void {
    for (const a of network.approaches.filter((x) => x.control === 'stop')) {
      const ix = network.intersection(a.intersectionId);
      const alongX = Math.abs(a.inboundDir.x) > 0.5;
      const boxHalf = alongX ? ix.halfX : ix.halfZ;
      const road = network.road(a.roadId);
      const pos = add(add(ix.def.position, scale(a.inboundDir, boxHalf + 1.1)), scale(leftOf(a.inboundDir), road.halfWidth + 1.5));
      if (network.locate(pos).kind === 'road') continue;
      addProp({ kind: 'curve_mirror', pos, yaw: yawFromDir(scale(a.inboundDir, -1)) });
    }
  }

  function buildBusStop(): void {
    // Westbound side of Main Road (z > 0), facing the carriageway.
    addProp({ kind: 'bus_stop', pos: { x: 92, z: 10.0 }, yaw: Math.PI });
    addProp({ kind: 'bicycle_rack', pos: { x: 100, z: 9.9 }, yaw: 0, length: 4 });
  }
}

function pointInRect(p: Vec2, r: Rect, margin = 0): boolean {
  return p.x >= r.minX - margin && p.x <= r.maxX + margin && p.z >= r.minZ - margin && p.z <= r.maxZ + margin;
}

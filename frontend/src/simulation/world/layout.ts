import { RoadNetwork, leftOf, type Block, type RoadGeometry } from '../maps/RoadNetwork';
import type { RoadKind } from '../maps/types';
import { SpatialHash, type ObstacleTag, type Shape } from '../physics/collision';
import { SeededRandom } from '../../utils/rng';
import { type Vec2, add, scale, yawFromDir } from '../../utils/math';

/**
 * Deterministic world dressing generated from the road network and a seed.
 * The same layout feeds the renderer (what you see) and the collision world
 * (what you hit), so visuals and physics can never disagree.
 */
export type BuildingType = 'house' | 'apartment' | 'shop' | 'office' | 'konbini';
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
  | 'bench'
  | 'bicycle_rack'
  | 'parked_car'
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
  | 'guide_sign';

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
  kind: 'asphalt_lot' | 'park_grass';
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
  const lotMarkings: LineMark[] = [];
  const cableRuns: WorldLayout['cableRuns'] = [];
  const reserved: Rect[] = map.reserved.map((r) => ({ minX: r.min.x, maxX: r.max.x, minZ: r.min.z, maxZ: r.max.z }));
  let nextBuildingId = 1;

  const addObstacle = (tag: ObstacleTag, shape: Shape) => obstacles.insert(tag, shape);
  const addBox = (tag: ObstacleTag, center: Vec2, halfU: number, halfV: number, yaw: number) =>
    addObstacle(tag, { kind: 'obb', center, halfU, halfV, yaw });
  const addCircle = (tag: ObstacleTag, center: Vec2, radius: number) =>
    addObstacle(tag, { kind: 'circle', center, radius });

  const addProp = (p: Prop): Prop => {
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
        // Stairs + pillars on both sidewalks; the deck is overhead.
        const l = { x: Math.cos(p.yaw), z: -Math.sin(p.yaw) };
        const f = { x: Math.sin(p.yaw), z: Math.cos(p.yaw) };
        const half = (p.span ?? 19) / 2;
        for (const side of [1, -1]) {
          const c = { x: p.pos.x + l.x * side * (half - 0.7), z: p.pos.z + l.z * side * (half - 0.7) };
          addBox('street_furniture', { x: c.x - f.x * 4.5, z: c.z - f.z * 4.5 }, 5.0, 0.75, p.yaw);
          addBox('street_furniture', { x: c.x + f.x * 0.4, z: c.z + f.z * 0.4 }, 0.9, 0.75, p.yaw);
        }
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
      case 'bench':
        addBox('street_furniture', p.pos, 0.9, 0.3, p.yaw);
        break;
      case 'bicycle_rack':
        addBox('street_furniture', p.pos, 1.0, (p.length ?? 3) / 2, p.yaw);
        break;
      case 'bus_stop':
        addBox('street_furniture', p.pos, 0.8, 1.6, p.yaw);
        break;
    }
    return p;
  };

  const addBuilding = (b: Omit<Building, 'id'>): Building => {
    const bb: Building = { ...b, id: nextBuildingId++ };
    buildings.push(bb);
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

  // ── Feature sites ──────────────────────────────────────────────────────
  buildKonbini();
  buildCoinParking();
  buildVendingCorner();
  buildPark();
  buildBusStop();
  buildExtras();

  // ── Road-side furniture ────────────────────────────────────────────────
  for (const r of network.roads) {
    const s0 = trimStart(r);
    const s1 = r.fullLength - trimEnd(r);
    const xw = crosswalkRanges(r);
    const curb = r.halfWidth;
    const sw = r.def.sidewalkWidth;

    // Speed-limit signs for both directions (left kerb, facing oncoming driver).
    addProp({
      kind: 'speed_sign',
      pos: roadPoint(r, s0 + 18, curb + 0.5),
      yaw: yawFromDir(scale(r.dir, -1)),
      value: r.def.speedLimitKmh,
    });
    addProp({
      kind: 'speed_sign',
      pos: roadPoint(r, s1 - 18, -(curb + 0.5)),
      yaw: yawFromDir(r.dir),
      value: r.def.speedLimitKmh,
    });

    if (r.def.kind === 'arterial') {
      // Streetlights both sides; street trees in between; pedestrian guard fence.
      for (let s = s0 + 12; s < s1 - 6; s += 30) {
        for (const side of [1, -1]) {
          if (inRanges(s, xw)) continue;
          const p = roadPoint(r, s, side * (curb + 0.45));
          if (reserved.some((rr) => pointInRect(p, rr, 0.5)) && side < 0) continue;
          addProp({ kind: 'streetlight', pos: p, yaw: yawFromDir(scale(r.left, -side)) });
        }
      }
      for (let s = s0 + 27; s < s1 - 10; s += 30) {
        for (const side of [1, -1]) {
          if (inRanges(s, xw)) continue;
          const p = roadPoint(r, s, side * (curb + 1.4));
          if (reserved.some((rr) => pointInRect(p, rr, 1))) continue;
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
          const ok = !inRanges(s, blocked) && ((s - s0) % 40) < 34;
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
        const p = roadPoint(r, s, curb + sw - 0.3);
        if (reserved.some((rr) => pointInRect(p, rr, 0.3))) {
          if (run.length > 1) cableRuns.push({ points: [...run], heights: [9.2, 8.6, 7.6, 5.8] });
          run.length = 0;
          continue;
        }
        addProp({ kind: 'utility_pole', pos: p, yaw: yawFromDir(scale(r.left, -1)), variant: rng.chance(0.3) ? 1 : 0 });
        run.push(p);
      }
      if (run.length > 1) cableRuns.push({ points: run, heights: [9.2, 8.6, 7.6, 5.8] });
    }
  }

  // ── Intersection control hardware ─────────────────────────────────────
  for (const a of network.approaches) {
    const road = network.road(a.roadId);
    const ix = network.intersection(a.intersectionId);
    const left = leftOf(a.inboundDir);
    const roadCentreAtLine = add(a.stopLineCenter, scale(left, -a.stopLineHalfSpan));
    if (a.control === 'stop') {
      addProp({
        kind: 'stop_sign',
        pos: add(add(roadCentreAtLine, scale(left, road.halfWidth + 0.6)), scale(a.inboundDir, -0.3)),
        yaw: yawFromDir(scale(a.inboundDir, -1)),
      });
    } else if (a.control === 'signal') {
      const alongX = Math.abs(a.inboundDir.x) > 0.5;
      const boxHalf = alongX ? ix.halfX : ix.halfZ;
      // Far-side, left corner (left-hand traffic), arm reaching over the inbound lanes.
      const base = add(
        add(ix.def.position, scale(a.inboundDir, boxHalf + 1.8)),
        scale(left, road.halfWidth + 1.0),
      );
      addProp({
        kind: 'traffic_signal',
        pos: base,
        yaw: yawFromDir(scale(left, -1)),
        armLength: road.halfWidth / 2 + 1.6,
        intersectionId: a.intersectionId,
        signalGroup: a.signalGroup,
      });
    }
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
  for (const b of network.blocks) fillBlock(b);

  // ── Map boundary walls ─────────────────────────────────────────────────
  const { min, max } = map.bounds;
  const W = max.x - min.x;
  const H = max.z - min.z;
  addProp({ kind: 'wall', pos: { x: (min.x + max.x) / 2, z: min.z }, yaw: Math.PI / 2, length: W });
  addProp({ kind: 'wall', pos: { x: (min.x + max.x) / 2, z: max.z }, yaw: Math.PI / 2, length: W });
  addProp({ kind: 'wall', pos: { x: min.x, z: (min.z + max.z) / 2 }, yaw: 0, length: H });
  addProp({ kind: 'wall', pos: { x: max.x, z: (min.z + max.z) / 2 }, yaw: 0, length: H });

  return { buildings, props, groundAreas, lotMarkings, cableRuns, obstacles };

  // ────────────────────────────────────────────────────────────────────────
  function fillBlock(b: Block): void {
    const inner: Rect = {
      minX: b.min.x + b.sidewalk.minX,
      maxX: b.max.x - b.sidewalk.maxX,
      minZ: b.min.z + b.sidewalk.minZ,
      maxZ: b.max.z - b.sidewalk.maxZ,
    };
    if (inner.maxX - inner.minX < 8 || inner.maxZ - inner.minZ < 8) return;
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
        const spec = pickBuilding(e.kind);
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
        if (!rng.chance(0.78)) continue;
        const spec = pickBuilding('residential');
        const w = Math.min(spec.width, 11);
        const d = Math.min(spec.depth, 10);
        const cx = x + rng.range(-1.5, 1.5);
        const cz = z + rng.range(-1.5, 1.5);
        const rect: Rect = { minX: cx - w / 2, maxX: cx + w / 2, minZ: cz - d / 2, maxZ: cz + d / 2 };
        const facing = nearestFacing(rect, inner, b);
        if (tryPlace(rect, inner, spec, facing) && rng.chance(0.3)) gardenTree(rect, facing, inner);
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
  }

  function pickBuilding(kind: RoadKind): Spec {
    const r = rng.next();
    if (kind === 'arterial') {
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
    const floorH = spec.type === 'house' ? 2.9 : spec.type === 'shop' ? 3.2 : 3.0;
    let wall: string;
    let roofColor: string;
    let roof: 'gable' | 'flat' = 'flat';
    let signText: string | undefined;
    let signColor: string | undefined;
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
        break;
      default:
        wall = rng.pick(WALLS_SHOP);
        roofColor = '#7f7c77';
        signText = rng.pick(SHOP_NAMES);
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
    });
    return true;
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
    const lot: Rect = { minX: 14, maxX: 58, minZ: 10.75, maxZ: 30.5 };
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
    addProp({ kind: 'vending_machine', pos: { x: 49.5, z: 33.5 }, yaw: Math.PI, variant: 0 });
    addProp({ kind: 'vending_machine', pos: { x: 50.6, z: 33.5 }, yaw: Math.PI, variant: 1 });
    addProp({ kind: 'recycle_bin', pos: { x: 51.7, z: 33.6 }, yaw: Math.PI });
    addProp({ kind: 'bicycle_rack', pos: { x: 21.5, z: 37.5 }, yaw: 0, length: 5 });
    addProp({ kind: 'konbini_pole_sign', pos: { x: 15.5, z: 12.2 }, yaw: Math.PI });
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
    addProp({ kind: 'parking_sign', pos: { x: -31, z: 12 }, yaw: Math.PI });
    // Low wall around the back and sides.
    addProp({ kind: 'wall', pos: { x: -46, z: 34.2 }, yaw: Math.PI / 2, length: 32, variant: 1 });
    addProp({ kind: 'wall', pos: { x: -62.2, z: 22.5 }, yaw: 0, length: 23, variant: 1 });
  }

  function buildVendingCorner(): void {
    const colours = [0, 1, 2];
    colours.forEach((v, i) => {
      addProp({ kind: 'vending_machine', pos: { x: -6.05, z: -58.6 + i * 1.08 }, yaw: Math.PI / 2, variant: v });
    });
    addProp({ kind: 'recycle_bin', pos: { x: -6.1, z: -55.0 }, yaw: Math.PI / 2 });
    addProp({ kind: 'recycle_bin', pos: { x: -6.1, z: -54.3 }, yaw: Math.PI / 2 });
    addProp({ kind: 'wall', pos: { x: -7.2, z: -56.5 }, yaw: 0, length: 8, variant: 1 });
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
      pos: { x: 66, z: 0 },
      yaw: -Math.PI / 2,
      span: 16.2,
      variant: 1,
      text: ['南通り Minami-dōri', '西通り Nishi-dōri', '北通り Kita-dōri'],
    });
    // Red post box (〒) on the sidewalk by the convenience store.
    addProp({ kind: 'post_box', pos: { x: 60.5, z: 9.6 }, yaw: Math.PI });
    // Curve mirrors (カーブミラー) opposite every stop-controlled arm.
    for (const a of network.approaches.filter((x) => x.control === 'stop')) {
      const ix = network.intersection(a.intersectionId);
      const alongX = Math.abs(a.inboundDir.x) > 0.5;
      const boxHalf = alongX ? ix.halfX : ix.halfZ;
      const road = network.road(a.roadId);
      const pos = add(add(ix.def.position, scale(a.inboundDir, boxHalf + 1.1)), scale(leftOf(a.inboundDir), road.halfWidth + 1.5));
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

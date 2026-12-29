import type { IntersectionControl, IntersectionDef, MapDef, RiverDef, MidblockCrosswalkDef, RoadDef, RoadKind } from './types';
import { type Vec2, add, dot, scale, sub } from '../../utils/math';

/** Left-perpendicular of a direction for LEFT-HAND traffic geometry: left(d) = (d.z, −d.x). */
export const leftOf = (d: Vec2): Vec2 => ({ x: d.z, z: -d.x });

export interface RoadGeometry {
  def: RoadDef;
  /** Unit direction from `from` to `to`. */
  dir: Vec2;
  /** Left normal of `dir`. Traffic travelling along `dir` keeps to this side. */
  left: Vec2;
  /** Trimmed carriageway start / end (at intersection box edges). */
  start: Vec2;
  end: Vec2;
  /** Length of the trimmed carriageway (m). */
  length: number;
  /** Full untrimmed centreline from intersection centre to centre. */
  fullStart: Vec2;
  fullLength: number;
  /** Half-width of carriageway (lanes + shoulder), m. */
  halfWidth: number;
  /** Half-width of lanes only (edge-line position), m. */
  laneHalfWidth: number;
  /** Junction mouths at the start / end (m): carriageway between the kerb line and `start` / `end`. */
  flareStart: number;
  flareEnd: number;
}

export interface IntersectionGeometry {
  def: IntersectionDef;
  /** Half-extent of the intersection box along X and Z. */
  halfX: number;
  halfZ: number;
  /** Box without the junction mouths (half-widths of the crossing roads). */
  coreX: number;
  coreZ: number;
  /** Sides that have a road arm: '+x' | '-x' | '+z' | '-z'. */
  arms: Set<string>;
  roads: RoadGeometry[];
}

/** A rounded kerb where two arms of a junction meet. */
export interface KerbCorner {
  ix: IntersectionGeometry;
  /** Quadrant seen from the junction centre. */
  sx: 1 | -1;
  sz: 1 | -1;
  /** Radius of the kerb and the centre of its arc (on the block). */
  r: number;
  centre: Vec2;
  /** Pavement width behind the kerb. */
  walk: number;
  /** For a plain bend (two arms): the half-axes of the outer kerb about the same centre. */
  outer: { x: number; z: number } | null;
}

/** The junction's paved box: it reaches out only along its road arms. */
export function junctionBox(ix: IntersectionGeometry): { minX: number; maxX: number; minZ: number; maxZ: number } {
  const { x, z } = ix.def.position;
  return {
    minX: x - (ix.arms.has('-x') ? ix.halfX : ix.coreX), maxX: x + (ix.arms.has('+x') ? ix.halfX : ix.coreX),
    minZ: z - (ix.arms.has('-z') ? ix.halfZ : ix.coreZ), maxZ: z + (ix.arms.has('+z') ? ix.halfZ : ix.coreZ),
  };
}

/** Points of a corner's arc of half-axes (rx, rz), from the X-arm side to the Z-arm side. */
export function cornerArc(c: KerbCorner, rx: number, rz = rx, n = 14): Vec2[] {
  return Array.from({ length: n + 1 }, (_, i) => {
    const a = (i / n) * (Math.PI / 2);
    return { x: c.centre.x - c.sx * rx * Math.sin(a), z: c.centre.z - c.sz * rz * Math.cos(a) };
  });
}

export interface River {
  def: RiverDef;
  /** The strip of water. */
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

/** How far the ground reaches in every direction (m). */
export const WORLD_REACH = 1100;

export const riversOf = (map: MapDef): River[] =>
  (map.rivers ?? []).map((def) => {
    const [a, b] = [def.from ?? -WORLD_REACH, def.to ?? WORLD_REACH];
    const [p, q] = [def.at - def.width / 2, def.at + def.width / 2];
    return def.axis === 'z' ? { def, minX: p, maxX: q, minZ: a, maxZ: b } : { def, minX: a, maxX: b, minZ: p, maxZ: q };
  });

export interface Approach {
  id: string;
  intersectionId: string;
  roadId: string;
  control: IntersectionControl;
  /** 'A' | 'B' for signalised intersections. */
  signalGroup?: 'A' | 'B';
  /** Unit direction of travel toward the intersection. */
  inboundDir: Vec2;
  /** Centre of the stop line (middle of inbound lanes). */
  stopLineCenter: Vec2;
  /** Half of the stop-line length (covers inbound lanes + shoulder). */
  stopLineHalfSpan: number;
  /** Road edge point at which the far side crosswalk etc. begin (intersection box edge). */
  boxEdgeCenter: Vec2;
  lanes: number;
  laneWidth: number;
}

export interface CrosswalkGeometry {
  id: string;
  /** Junction the crossing belongs to (null: between junctions). */
  intersectionId: string | null;
  roadId: string;
  center: Vec2;
  /** Direction along the road. Bars of the zebra are parallel to this. */
  roadDir: Vec2;
  /** Width measured along the road (m). */
  width: number;
  /** Half-length across the road (carriageway half-width). */
  halfSpan: number;
  midblock: boolean;
  /** Mid-block crossing with a pedestrian push-button signal (押しボタン式信号). */
  pushButton: boolean;
}

export interface Block {
  id: string;
  min: Vec2;
  max: Vec2;
  /** Sidewalk width on each side (0 when that side does not face a road). */
  sidewalk: { minX: number; maxX: number; minZ: number; maxZ: number };
  /** Road kind along each side (null when that side does not face a road). */
  edgeKind: { minX: RoadKind | null; maxX: RoadKind | null; minZ: RoadKind | null; maxZ: RoadKind | null };
}

export type LocationKind = 'road' | 'intersection' | 'sidewalk' | 'parking_lot' | 'course' | 'offroad';

export interface LocationInfo {
  kind: LocationKind;
  roadId: string | null;
  intersectionId: string | null;
  /** 'with' = travelling from→to side, 'against' = to→from side (left-hand traffic). */
  side: 'with' | 'against' | null;
  /** Lane number counted from the kerb (1 = leftmost lane, Japanese convention). null on shoulder. */
  lane: number | null;
  speedLimitKmh: number | null;
  /** Signed lateral offset from road centreline, positive to the left of from→to. */
  lateral: number;
  /** Special-rules zone the point lies in (e.g. 'school'), if any. */
  zone?: string | null;
  /** Driving-school course element (S字 / クランク / 坂道) the point lies on. */
  courseId?: string | null;
  /** On a plain bend of the road (no junction: no signal needed, nobody to give way to). */
  bend?: boolean;
}

export const CURB_HEIGHT = 0.15;
const STOP_LINE_GAP = 1.5; // m between stop line and crosswalk
const CROSSWALK_GAP = 1.0; // m between intersection box edge and crosswalk
export const CROSSWALK_WIDTH = 4.0;

export class RoadNetwork {
  readonly map: MapDef;
  readonly roads: RoadGeometry[] = [];
  readonly intersections: IntersectionGeometry[] = [];
  readonly corners: KerbCorner[] = [];
  readonly approaches: Approach[] = [];
  readonly crosswalks: CrosswalkGeometry[] = [];
  /**
   * Signal approaches at mid-block push-button crossings. Kept apart from `approaches` (which all
   * belong to intersections); `intersectionId` here is the crosswalk id, which is also the key of
   * its controller in the engine's signal map.
   */
  readonly crossingApproaches: Approach[] = [];
  readonly blocks: Block[] = [];
  readonly rivers: River[];
  private roadById = new Map<string, RoadGeometry>();
  private ixById = new Map<string, IntersectionGeometry>();

  constructor(map: MapDef) {
    this.map = map;
    this.rivers = riversOf(map);
    const ixDefs = new Map(map.intersections.map((i) => [i.id, i]));

    // Intersection box extents: half-width of perpendicular roads.
    for (const def of map.intersections) {
      this.ixById.set(def.id, { def, halfX: 0, halfZ: 0, coreX: 0, coreZ: 0, arms: new Set(), roads: [] });
    }
    for (const r of map.roads) {
      const a = ixDefs.get(r.from);
      const b = ixDefs.get(r.to);
      if (!a || !b) throw new Error(`Road ${r.id} references unknown intersection`);
      const d = sub(b.position, a.position);
      if (Math.abs(d.x) > 1e-6 && Math.abs(d.z) > 1e-6) {
        throw new Error(`Road ${r.id} is not axis-aligned (Phase 1 limitation)`);
      }
      const halfWidth = r.lanesPerDirection * r.laneWidth + r.shoulderWidth;
      for (const id of [r.from, r.to]) {
        const ix = this.ixById.get(id)!;
        // A road along X widens the box in Z, and vice versa.
        if (Math.abs(d.x) > 0) ix.halfZ = Math.max(ix.halfZ, halfWidth);
        else ix.halfX = Math.max(ix.halfX, halfWidth);
        const out = id === r.from ? d : scale(d, -1);
        ix.arms.add(Math.abs(out.x) > 0 ? (out.x > 0 ? '+x' : '-x') : out.z > 0 ? '+z' : '-z');
      }
    }
    // Junction mouths: widen the box along the arms of every real junction (2+ arms).
    const flare = map.junctionFlare ?? 0;
    for (const ix of this.ixById.values()) {
      ix.coreX = ix.halfX;
      ix.coreZ = ix.halfZ;
      this.addCorners(ix);
      const bend = this.corners.find((c) => c.ix === ix && c.outer);
      if (bend) {
        ix.halfX += bend.r;
        ix.halfZ += bend.r;
      } else if (flare > 0 && ix.arms.size >= 2) {
        ix.halfX += flare;
        ix.halfZ += flare;
      }
    }

    for (const r of map.roads) {
      const A = this.ixById.get(r.from)!;
      const B = this.ixById.get(r.to)!;
      const full = sub(B.def.position, A.def.position);
      const fullLength = Math.hypot(full.x, full.z);
      const dir = scale(full, 1 / fullLength);
      const alongX = Math.abs(dir.x) > 0.5;
      const trimA = alongX ? A.halfX : A.halfZ;
      const trimB = alongX ? B.halfX : B.halfZ;
      const geo: RoadGeometry = {
        def: r,
        dir,
        left: leftOf(dir),
        start: add(A.def.position, scale(dir, trimA)),
        end: sub(B.def.position, scale(dir, trimB)),
        length: fullLength - trimA - trimB,
        fullStart: A.def.position,
        fullLength,
        halfWidth: r.lanesPerDirection * r.laneWidth + r.shoulderWidth,
        laneHalfWidth: r.lanesPerDirection * r.laneWidth,
        flareStart: trimA - (alongX ? A.coreX : A.coreZ),
        flareEnd: trimB - (alongX ? B.coreX : B.coreZ),
      };
      this.roads.push(geo);
      this.roadById.set(r.id, geo);
      A.roads.push(geo);
      B.roads.push(geo);
    }

    this.intersections.push(...this.ixById.values());

    this.buildApproachesAndCrosswalks();
    for (const mc of map.midblockCrosswalks) this.addMidblockCrosswalk(mc);
    this.buildBlocks();
  }

  /** Roads that cross a river, on a bridge. */
  bridges(river: River): RoadGeometry[] {
    const across = river.def.axis === 'z' ? 'x' : 'z';
    const [lo, hi] = across === 'x' ? [river.minX, river.maxX] : [river.minZ, river.maxZ];
    const [u0, u1] = across === 'x' ? [river.minZ, river.maxZ] : [river.minX, river.maxX];
    const along = across === 'x' ? 'z' : 'x';
    return this.roads.filter((r) => {
      if (Math.abs(r.dir[across]) < 0.5) return false;
      const a = r.fullStart[across];
      const b = a + r.dir[across] * r.fullLength;
      const u = r.fullStart[along];
      return Math.min(a, b) <= lo && Math.max(a, b) >= hi && u > u0 && u < u1;
    });
  }

  road(id: string): RoadGeometry {
    const r = this.roadById.get(id);
    if (!r) throw new Error(`Unknown road ${id}`);
    return r;
  }

  intersection(id: string): IntersectionGeometry {
    const i = this.ixById.get(id);
    if (!i) throw new Error(`Unknown intersection ${id}`);
    return i;
  }

  private buildApproachesAndCrosswalks(): void {
    for (const ix of this.intersections) {
      const { def } = ix;
      for (const road of ix.roads) {
        const atEnd = road.def.to === def.id;
        // Inbound travel direction toward this intersection.
        const inboundDir = atEnd ? road.dir : scale(road.dir, -1);
        const alongX = Math.abs(road.dir.x) > 0.5;
        const boxHalf = alongX ? ix.halfX : ix.halfZ;
        const boxEdgeCenter = sub(def.position, scale(inboundDir, boxHalf));
        const hasCrosswalk = def.control === 'signal' && def.crosswalks;
        const setback = hasCrosswalk ? CROSSWALK_GAP + CROSSWALK_WIDTH + STOP_LINE_GAP : STOP_LINE_GAP;
        const stopRoadCentre = sub(boxEdgeCenter, scale(inboundDir, setback));
        const inboundHalf = (road.def.lanesPerDirection * road.def.laneWidth) / 2;
        const left = leftOf(inboundDir);
        const stopLineCenter = add(stopRoadCentre, scale(left, inboundHalf));

        let control: IntersectionControl = def.control;
        if (def.control === 'stop' && !(def.stopRoads ?? []).includes(road.def.id)) control = 'none';

        if (control !== 'none') {
          this.approaches.push({
            id: `${def.id}:${road.def.id}`,
            intersectionId: def.id,
            roadId: road.def.id,
            control,
            signalGroup:
              control === 'signal' ? ((def.signalGroupA ?? []).includes(road.def.id) ? 'A' : 'B') : undefined,
            inboundDir,
            stopLineCenter,
            stopLineHalfSpan: inboundHalf,
            boxEdgeCenter,
            lanes: road.def.lanesPerDirection,
            laneWidth: road.def.laneWidth,
          });
        }

        if (hasCrosswalk) {
          this.crosswalks.push({
            id: `xw_${def.id}_${road.def.id}`,
            intersectionId: def.id,
            roadId: road.def.id,
            center: sub(boxEdgeCenter, scale(inboundDir, CROSSWALK_GAP + CROSSWALK_WIDTH / 2)),
            roadDir: road.dir,
            width: CROSSWALK_WIDTH,
            halfSpan: road.halfWidth,
            midblock: false,
            pushButton: false,
          });
        }
      }
    }
  }

  private addMidblockCrosswalk(mc: MidblockCrosswalkDef): void {
    const road = this.road(mc.roadId);
    this.crosswalks.push({
      id: mc.id,
      intersectionId: null,
      roadId: road.def.id,
      center: add(road.fullStart, scale(road.dir, mc.s)),
      roadDir: road.dir,
      width: mc.width,
      halfSpan: road.halfWidth,
      midblock: true,
      pushButton: !!mc.pushButton,
    });
    if (!mc.pushButton) return;
    const center = add(road.fullStart, scale(road.dir, mc.s));
    const inboundHalf = (road.def.lanesPerDirection * road.def.laneWidth) / 2;
    for (const sign of [1, -1]) {
      const inboundDir = scale(road.dir, sign);
      const lineRoad = sub(center, scale(inboundDir, mc.width / 2 + STOP_LINE_GAP + 0.5));
      this.crossingApproaches.push({
        id: `${mc.id}:${sign > 0 ? 'fwd' : 'rev'}`,
        intersectionId: mc.id,
        roadId: road.def.id,
        control: 'signal',
        signalGroup: 'A',
        inboundDir,
        stopLineCenter: add(lineRoad, scale(leftOf(inboundDir), inboundHalf)),
        stopLineHalfSpan: inboundHalf,
        boxEdgeCenter: sub(center, scale(inboundDir, mc.width / 2)),
        lanes: road.def.lanesPerDirection,
        laneWidth: road.def.laneWidth,
      });
    }
  }

  /** Intersection approaches plus mid-block signal approaches (for stop-line checks and the HUD). */
  get controlApproaches(): Approach[] {
    return this.crossingApproaches.length ? [...this.approaches, ...this.crossingApproaches] : this.approaches;
  }

  /**
   * Blocks are the rectangles between road grid lines, inset by carriageway
   * half-width where a road runs along that edge. The outer edge of each block
   * that faces a road gets a sidewalk.
   */
  private buildBlocks(): void {
    const { min, max } = this.map.bounds;
    const xs = new Set<number>([min.x, max.x]);
    const zs = new Set<number>([min.z, max.z]);
    for (const ix of this.intersections) {
      xs.add(ix.def.position.x);
      zs.add(ix.def.position.z);
    }
    const X = [...xs].sort((a, b) => a - b);
    const Z = [...zs].sort((a, b) => a - b);

    const roadAlong = (axis: 'x' | 'z', value: number, lo: number, hi: number): RoadGeometry | null => {
      // Road lying on line axis=value that covers the span [lo, hi] of the other axis.
      for (const r of this.roads) {
        const alongX = Math.abs(r.dir.x) > 0.5;
        if (axis === 'z' && alongX && Math.abs(r.fullStart.z - value) < 1e-6) {
          const a = Math.min(r.fullStart.x, r.fullStart.x + r.dir.x * r.fullLength);
          const b = Math.max(r.fullStart.x, r.fullStart.x + r.dir.x * r.fullLength);
          if (a <= lo + 1e-6 && b >= hi - 1e-6) return r;
        }
        if (axis === 'x' && !alongX && Math.abs(r.fullStart.x - value) < 1e-6) {
          const a = Math.min(r.fullStart.z, r.fullStart.z + r.dir.z * r.fullLength);
          const b = Math.max(r.fullStart.z, r.fullStart.z + r.dir.z * r.fullLength);
          if (a <= lo + 1e-6 && b >= hi - 1e-6) return r;
        }
      }
      return null;
    };

    for (let i = 0; i < X.length - 1; i++) {
      for (let j = 0; j < Z.length - 1; j++) {
        const x0 = X[i], x1 = X[i + 1], z0 = Z[j], z1 = Z[j + 1];
        const rMinX = roadAlong('x', x0, z0, z1);
        const rMaxX = roadAlong('x', x1, z0, z1);
        const rMinZ = roadAlong('z', z0, x0, x1);
        const rMaxZ = roadAlong('z', z1, x0, x1);
        this.blocks.push({
          id: `B${i}${j}`,
          min: { x: x0 + (rMinX?.halfWidth ?? 0), z: z0 + (rMinZ?.halfWidth ?? 0) },
          max: { x: x1 - (rMaxX?.halfWidth ?? 0), z: z1 - (rMaxZ?.halfWidth ?? 0) },
          sidewalk: {
            minX: rMinX?.def.sidewalkWidth ?? 0,
            maxX: rMaxX?.def.sidewalkWidth ?? 0,
            minZ: rMinZ?.def.sidewalkWidth ?? 0,
            maxZ: rMaxZ?.def.sidewalkWidth ?? 0,
          },
          edgeKind: {
            minX: rMinX?.def.kind ?? null,
            maxX: rMaxX?.def.kind ?? null,
            minZ: rMinZ?.def.kind ?? null,
            maxZ: rMaxZ?.def.kind ?? null,
          },
        });
      }
    }
  }

  private addCorners(ix: IntersectionGeometry): void {
    const walks = this.map.roads.filter((r) => r.from === ix.def.id || r.to === ix.def.id).map((r) => r.sidewalkWidth);
    const walk = Math.min(...walks);
    for (const sx of [1, -1] as const)
      for (const sz of [1, -1] as const) {
        if (!ix.arms.has(sx > 0 ? '+x' : '-x') || !ix.arms.has(sz > 0 ? '+z' : '-z')) continue;
        const bend = ix.arms.size === 2;
        // As round as the pavement allows: people still have room to walk behind the kerb.
        const r = bend && this.map.bendRadius ? this.map.bendRadius : Math.min(6, 1.7 * walk);
        this.corners.push({
          ix, sx, sz, r, walk,
          centre: { x: ix.def.position.x + sx * (ix.coreX + r), z: ix.def.position.z + sz * (ix.coreZ + r) },
          outer: bend ? { x: 2 * ix.coreX + r, z: 2 * ix.coreZ + r } : null,
        });
      }
  }

  /** On a rounded kerb corner: carriageway, pavement or behind it; null = not at a corner. */
  private atCorner(p: Vec2): { c: KerbCorner; on: 'road' | 'walk' | 'off' } | null {
    for (const c of this.corners) {
      const du = c.sx * (c.centre.x - p.x);
      const dv = c.sz * (c.centre.z - p.z);
      if (du < 0 || dv < 0) continue;
      const d = Math.hypot(du, dv);
      if (c.outer) {
        if (du > c.outer.x || dv > c.outer.z) continue;
        if (d < c.r) return { c, on: d > c.r - c.walk ? 'walk' : 'off' };
        const e = Math.hypot(du / c.outer.x, dv / c.outer.z);
        return { c, on: e <= 1 ? 'road' : (e - 1) * c.outer.x < c.walk ? 'walk' : 'off' };
      }
      if (du < c.r && dv < c.r && d >= c.r) return { c, on: 'road' };
    }
    return null;
  }

  /** Classify a world point, applying any zone speed limit (e.g. school zone 20 km/h). */
  locate(p: Vec2): LocationInfo {
    const loc = this.locateRaw(p);
    for (const z of this.map.zones ?? []) {
      if (p.x >= z.min.x && p.x <= z.max.x && p.z >= z.min.z && p.z <= z.max.z) {
        return {
          ...loc,
          zone: z.kind,
          speedLimitKmh: loc.speedLimitKmh === null ? null : Math.min(loc.speedLimitKmh, z.speedLimitKmh),
        };
      }
    }
    return loc;
  }

  /** Classify a world point: which road / lane / intersection / sidewalk it lies on. */
  private locateRaw(p: Vec2): LocationInfo {
    const k = this.atCorner(p);
    if (k?.on === 'road')
      return {
        kind: 'intersection',
        roadId: null,
        intersectionId: k.c.ix.def.id,
        side: null,
        lane: null,
        speedLimitKmh: Math.min(...k.c.ix.roads.map((r) => r.def.speedLimitKmh)),
        lateral: 0,
        bend: !!k.c.outer,
      };
    if (k) return { kind: k.on === 'walk' ? 'sidewalk' : 'offroad', roadId: k.on === 'walk' ? k.c.ix.roads[0].def.id : null, intersectionId: null, side: null, lane: null, speedLimitKmh: null, lateral: 0 };
    for (const ix of this.intersections) {
      const dx = Math.abs(p.x - ix.def.position.x);
      const dz = Math.abs(p.z - ix.def.position.z);
      if (dx <= ix.halfX && dz <= ix.halfZ) {
        // The mouths count as junction only along a road arm (kerb corners stay kerb).
        const inCore = dx <= ix.coreX && dz <= ix.coreZ;
        const sx = p.x > ix.def.position.x ? '+x' : '-x';
        const sz = p.z > ix.def.position.z ? '+z' : '-z';
        const inMouth = (dx > ix.coreX && dz <= ix.coreZ && ix.arms.has(sx)) || (dz > ix.coreZ && dx <= ix.coreX && ix.arms.has(sz));
        if (!inCore && !inMouth) continue;
        return {
          kind: 'intersection',
          roadId: null,
          intersectionId: ix.def.id,
          side: null,
          lane: null,
          speedLimitKmh: Math.min(...ix.roads.map((r) => r.def.speedLimitKmh)),
          lateral: 0,
        };
      }
    }
    for (const r of this.roads) {
      const rel = sub(p, r.start);
      const s = dot(rel, r.dir);
      // Pavements run on alongside the junction mouths, to the crossing road's kerb line.
      if (s < -r.flareStart || s > r.length + r.flareEnd) continue;
      const t = dot(rel, r.left);
      const at = Math.abs(t);
      if (at <= r.halfWidth && s >= 0 && s <= r.length) {
        const side = t >= 0 ? 'with' : 'against';
        const laneFromCentre = Math.floor(at / r.def.laneWidth); // 0 = nearest centre
        const lane = at <= r.laneHalfWidth ? r.def.lanesPerDirection - laneFromCentre : null;
        return {
          kind: 'road',
          roadId: r.def.id,
          intersectionId: null,
          side,
          lane,
          speedLimitKmh: r.def.speedLimitKmh,
          lateral: t,
        };
      }
      if (at <= r.halfWidth + r.def.sidewalkWidth) {
        return {
          kind: 'sidewalk',
          roadId: r.def.id,
          intersectionId: null,
          side: null,
          lane: null,
          speedLimitKmh: null,
          lateral: t,
        };
      }
    }
    return { kind: 'offroad', roadId: null, intersectionId: null, side: null, lane: null, speedLimitKmh: null, lateral: 0 };
  }

  /** Ground surface height at a point (carriageway = 0, kerbed areas = CURB_HEIGHT). */
  groundHeight(p: Vec2): number {
    const loc = this.locate(p);
    return loc.kind === 'road' || loc.kind === 'intersection' ? 0 : CURB_HEIGHT;
  }

  /** Lane centre position for a road, side and lane number (1 = kerb lane). */
  laneCentre(roadId: string, side: 'with' | 'against', lane: number, s: number): Vec2 {
    const r = this.road(roadId);
    const fromCentre = r.def.lanesPerDirection - lane + 0.5;
    const t = fromCentre * r.def.laneWidth * (side === 'with' ? 1 : -1);
    return add(add(r.start, scale(r.dir, s)), scale(r.left, t));
  }
}

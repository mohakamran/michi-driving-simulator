import type { Vec2 } from '../../utils/math';

/**
 * Declarative map description. A map is pure data; the RoadNetwork derives
 * geometry (road rectangles, intersection boxes, stop lines, blocks) from it,
 * and the world renderer / physics both consume the derived data.
 *
 * Phase 1 limitation: road segments must be axis-aligned (parallel to X or Z).
 */
export type CentreLineStyle = 'yellow-solid' | 'white-dashed' | 'white-solid';
export type RoadKind = 'arterial' | 'collector' | 'residential';
export type IntersectionControl = 'signal' | 'stop' | 'none';

export interface RoadDef {
  id: string;
  name: string;
  /** Centreline endpoints. Each endpoint must coincide with an intersection position. */
  from: string; // intersection id
  to: string; // intersection id
  kind: RoadKind;
  lanesPerDirection: number;
  laneWidth: number; // m
  shoulderWidth: number; // m, paved strip between edge line and curb
  sidewalkWidth: number; // m
  speedLimitKmh: number;
  centreLine: CentreLineStyle;
}

export interface SignalTiming {
  /** Seconds of green for phase group A (typically the major road). */
  greenA: number;
  greenB: number;
  yellow: number;
  allRed: number;
  /** Offset into the cycle at t = 0 (s). */
  offset: number;
}

export interface IntersectionDef {
  id: string;
  position: Vec2;
  control: IntersectionControl;
  /** For signals: road ids belonging to phase group A. All other arms belong to group B. */
  signalGroupA?: string[];
  signalTiming?: SignalTiming;
  /** For stop control: road ids whose approaches must stop. */
  stopRoads?: string[];
  /** Draw zebra crossings on every arm (signalised intersections). */
  crosswalks?: boolean;
}

export interface MidblockCrosswalkDef {
  id: string;
  roadId: string;
  /** Distance along the road from its `from` intersection centre (m). */
  s: number;
  width: number;
}

/** Areas the procedural building generator must leave empty (feature sites). */
export interface ReservedArea {
  id: string;
  min: Vec2;
  max: Vec2;
}

/** Named destination for navigation. */
export interface PlaceDef {
  id: string;
  name: string;
  nameJa: string;
  /** Point on the access road's kerb lane where the trip ends. */
  position: Vec2;
  roadId: string;
}

export interface MapDef {
  id: string;
  name: string;
  /** World bounds (inclusive) of the drivable/visible area. */
  bounds: { min: Vec2; max: Vec2 };
  intersections: IntersectionDef[];
  roads: RoadDef[];
  midblockCrosswalks: MidblockCrosswalkDef[];
  reserved: ReservedArea[];
  places: PlaceDef[];
  /** Default player spawn. */
  spawn: { position: Vec2; yaw: number };
  /** Seed for procedural dressing (buildings, trees). */
  dressingSeed: number;
}

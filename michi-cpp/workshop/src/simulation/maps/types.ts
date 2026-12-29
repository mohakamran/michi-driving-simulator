import type { Vec2 } from '../../utils/math';

/**
 * Declarative map description. A map is pure data; the RoadNetwork derives
 * geometry (road rectangles, intersection boxes, stop lines, blocks) from it,
 * and the world renderer / physics both consume the derived data.
 *
 * Phase 1 limitation: road segments must be axis-aligned (parallel to X or Z).
 */
export type CentreLineStyle = 'yellow-solid' | 'white-dashed' | 'white-solid' | 'none';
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
  /** 高架・立体交差: the road climbs, crosses over another road without a junction and comes down again. */
  over?: OverDef;
  /** How many times more traffic than usual looks for this road (default 1). */
  busy?: number;
}

/** Metres after the road's `from` junction: up between up0 and up1, down between down0 and down1; `h` is the height of the surface. */
export interface OverDef { h: number; up0: number; up1: number; down0: number; down1: number }

/** Sloping land: `h` metres higher where both ranges apply. A range [a, b, c, d] rises from a to b, stays, and falls from c to d. */
export interface HillDef { h: number; x?: [number, number, number, number]; z?: [number, number, number, number] }

export interface SignalTiming {
  /** Seconds of green for phase group A (typically the major road). */
  greenA: number;
  greenB: number;
  yellow: number;
  allRed: number;
  /** Offset into the cycle at t = 0 (s). */
  offset: number;
  /**
   * 右折矢印: seconds of green right-turn arrow after each group's yellow (main lamp red, → lit),
   * so right-turners waiting in the junction can clear. Omit for no arrow unit.
   */
  rightArrow?: number;
  /** 矢印信号: instead of the green lamp, red with green arrows: ← ↑ first, and after them → (needs `rightArrow`). */
  arrows?: boolean;
  /** 歩車分離式信号: seconds in which every car waits and people cross on all sides at once; while cars go, nobody walks. */
  scramble?: number;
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
  /**
   * 点滅信号: lights that only flash. Arms in `stopRoads` see flashing red (stop, look, then go: the same as 止まれ),
   * all others flashing yellow (go on with care). For `control: 'stop'`, or 'none' on a plain bend.
   */
  flashing?: boolean;
}

export interface MidblockCrosswalkDef {
  id: string;
  roadId: string;
  /** Distance along the road from its `from` intersection centre (m). */
  s: number;
  width: number;
  /** 押しボタン式信号: a pedestrian push-button signal controls the crossing. */
  pushButton?: boolean;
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

/** Area with special rules, e.g. a school zone (スクールゾーン) with a lower limit. */
export interface ZoneDef {
  id: string;
  kind: 'school';
  name: string;
  min: Vec2;
  max: Vec2;
  speedLimitKmh: number;
}

/** Driving-school course element laid out as a centreline polyline (entry → exit). */
export interface CoursePieceDef {
  id: string;
  kind: 'scurve' | 'crank' | 'hill';
  name: string;
  nameJa: string;
  points: Vec2[];
  /** Paved width (m). Leaving it with a wheel is 脱輪 (wheel off the course). */
  width: number;
  speedLimitKmh: number;
  /** Hill profile along the centreline (arc length → height): rise between up0..up1, flat, fall between down0..down1. */
  hill?: { rise: number; up0: number; up1: number; down0: number; down1: number };
}

/**
 * 環状線: a railway in a closed loop. It crosses the map from west to east at two z (add a railCrossing for each road it
 * meets there) and turns round outside the map, so it has no end. The land must be level under all of it.
 */
export interface RailwayDef {
  /** z of the northern and of the southern stretch. */
  lines: [number, number];
  /** How far beyond the edge of the map the loop reaches, and the radius of its bends (m). */
  out: number;
  radius: number;
  /** Two tracks side by side, the trains on them running opposite ways. */
  double?: boolean;
  /** No overhead wires and no fences: diesel railcars in the country. */
  rural?: boolean;
  kmh: number;
  /** What may run here (see TRAINS in world/train.ts and `src/sim/train.cpp`), and how many trains at a time. */
  trains: number;
}

/** Level crossing (踏切) across a road at arc length s from the road's `from` end. */
export interface RailCrossingDef {
  id: string;
  roadId: string;
  s: number;
  /** Track band width along the road (m). */
  width: number;
}

/** Marked bay with corner poles for parking practice. */
export interface ParkingBayDef {
  id: string;
  kind: 'parallel' | 'garage';
  name: string;
  nameJa: string;
  center: Vec2;
  /** Direction of the bay's long axis (rad, yaw convention). */
  yaw: number;
  length: number;
  width: number;
}

/** A straight river. `axis` is the way it flows: 'z' = north–south, 'x' = east–west. */
export interface RiverDef {
  axis: 'x' | 'z';
  /** Its middle line: an x for a north–south river, a z for an east–west one. */
  at: number;
  width: number;
  /** Where it starts and ends along its axis (default: far beyond the map). End it at another river's bank to let it flow in. */
  from?: number;
  to?: number;
  name: string;
  nameJa: string;
}

/** A tunnel (トンネル) on a straight road, from `s0` to `s1` metres after the road's `from` junction. */
export interface TunnelDef {
  roadId: string;
  s0: number;
  s1: number;
  nameJa: string;
}

export interface MapDef {
  /** 'urban' street network or 'school' (enclosed driving-school course). */
  kind?: 'urban' | 'school';
  /** Look of an 'urban' map: 'town' (default), 'city' (towers) or 'country' (fields and hamlets). */
  style?: 'town' | 'city' | 'country';
  /** Multiply the chosen number of vehicles / pedestrians for this map (default 1). */
  trafficScale?: number;
  pedestrianScale?: number;
  /** Share of buses and trucks in the traffic (default 0.12). */
  heavyShare?: number;
  /** Country maps: where houses stand (everything else is farmland). */
  villages?: { x: number; z: number; r: number }[];
  railway?: RailwayDef;
  /** Fenced campus area (school maps): blocks inside are not filled with houses. */
  campus?: { min: Vec2; max: Vec2 };
  coursePieces?: CoursePieceDef[];
  railCrossings?: RailCrossingDef[];
  parkingBays?: ParkingBayDef[];
  /** Name shown on the school building. */
  schoolName?: { ja: string; en: string };
  id: string;
  name: string;
  /** World bounds (inclusive) of the drivable/visible area. */
  bounds: { min: Vec2; max: Vec2 };
  /**
   * Junction mouth (m): lanes, stop lines and crosswalks start this far back from the crossing
   * road's kerb line, so turns have a realistic radius (≈ 4 m for a 2 m flare) instead of
   * pivoting inside a box no wider than the roads.
   */
  junctionFlare?: number;
  /** Radius (m) of the inner kerb where a road simply bends (two arms at a right angle). Default: as at junctions. */
  bendRadius?: number;
  /** Rivers and canals with stone embankments; every road that meets one crosses it on a bridge. */
  rivers?: RiverDef[];
  /** Slopes. Roads should run straight up them, not along them. */
  hills?: HillDef[];
  /** Hills with a road tunnel through them. */
  tunnels?: TunnelDef[];
  intersections: IntersectionDef[];
  roads: RoadDef[];
  midblockCrosswalks: MidblockCrosswalkDef[];
  reserved: ReservedArea[];
  places: PlaceDef[];
  zones: ZoneDef[];
  /** Default player spawn. */
  spawn: { position: Vec2; yaw: number };
  /** Seed for procedural dressing (buildings, trees). */
  dressingSeed: number;
}

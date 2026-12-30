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
  /** 石畳風: slabs of stone along both edges of an old street, and lanterns instead of street lights. */
  stone?: boolean;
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
  /** 矢印信号: instead of the green lamp, red with green arrows: ← ↑ first, and after them → (needs `rightArrow`).
   *  Six lamps; five at a T-junction, where one way leads nowhere. `rightArrow` alone gives four, neither gives three. */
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
 * 環状線: every railway is a closed loop without an end, in any shape. A map can have as many as you like, but no two of
 * them may meet or cross; `railLinks` join them. On the ground the land must be level under it, it meets roads at right angles on its straight
 * stretches, and withCrossings() puts a level crossing at each of them. On a viaduct (`deck`) it passes over roads and slopes.
 */
export interface RailwayDef {
  /** The corners of the loop as [x, z], clockwise on a map with north at the top. Corners may lie outside the map. */
  path: [number, number][];
  /** Radius of the bends (m), at least 40; smaller by itself where two corners are close together. */
  radius: number;
  /** 高架: height of the rails on a viaduct (m above sea level, whatever the land does). None: on the ground. */
  deck?: number;
  /** Two tracks side by side, the trains on them running opposite ways. */
  double?: boolean;
  /** No overhead wires and no fences: diesel railcars in the country. */
  rural?: boolean;
  kmh: number;
  /** How many trains at a time. */
  trains: number;
  /** 連絡線: not a loop but a single track with two ends, each lying on the track of a loop. */
  link?: boolean;
  /** A link that comes down from its viaduct to the ground: it stays up for `after` metres and is down `before` metres from its end. */
  ramp?: { after: number; before: number };
  /** The way of a link as points, for the map in the game. */
  line?: { x: number; z: number }[];
}
/** What a link needs: the way from track to track, and the height of its viaduct if it has one. */
export type RailLinkDef = Pick<RailwayDef, 'path' | 'radius' | 'deck' | 'rural' | 'ramp' | 'line'>;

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
  /** Look of an 'urban' map: 'town' (default), 'city' (towers), 'country' (fields and hamlets) or 'old' (wooden townhouses). */
  style?: 'town' | 'city' | 'country' | 'old';
  /** Multiply the chosen number of vehicles / pedestrians for this map (default 1). */
  trafficScale?: number;
  pedestrianScale?: number;
  /** Share of buses and trucks in the traffic (default 0.12). */
  heavyShare?: number;
  /** Country maps: where houses stand (everything else is farmland). */
  villages?: { x: number; z: number; r: number }[];
  railways?: RailwayDef[];
  /** 連絡線: single tracks from loop to loop, so that all railways are one network. They meet no road on the ground. */
  railLinks?: RailLinkDef[];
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
/** 歓楽街: here every house has a bar on each floor, with neon signs down its front. */
  nightlife?: { min: Vec2; max: Vec2 }[];
    dressingSeed: number;
}

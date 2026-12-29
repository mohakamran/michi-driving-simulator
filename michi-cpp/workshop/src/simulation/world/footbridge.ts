import type { Vec2 } from '../../utils/math';

/**
 * Pedestrian footbridge (歩道橋) shared geometry: the 3D model, the solid parts (for cars and for people
 * walking past) and the route people take over it all come from here, so they always agree.
 *
 * Local frame of the prop: X = across the road (the deck), Z = along the road (forward). A staircase stands
 * on each pavement against the kerb, running back along the road (−Z) from the deck down to the pavement.
 */
export interface FootbridgeProp {
  pos: Vec2;
  yaw: number;
  span?: number;
}

/** Height of the walking surface above the pavement (m) and the main sizes. */
export const FB = {
  deckTop: 5.5,
  girderDepth: 0.6,
  deckWidth: 2.0,
  /** Deck centre line (local Z). */
  deckZ: 0.4,
  stairWidth: 1.4,
  /** Stair runs from local Z = stairTopZ (top, meets the deck) back to stairTopZ − stairRun (pavement). */
  stairTopZ: -0.5,
  stairRun: 9.4,
  /** Steel columns under each deck end (local Z). */
  columnZ: [-0.2, 1.1] as const,
};

/** Local X of the staircases (±): against the kerb, leaving room to walk past behind them. */
export const stairX = (p: FootbridgeProp): number => (p.span ?? 19.6) / 2 - 1.7;

/** Local (x across, z along) → world. */
export function fbWorld(p: FootbridgeProp, lx: number, lz: number): Vec2 {
  const l = { x: Math.cos(p.yaw), z: -Math.sin(p.yaw) };
  const f = { x: Math.sin(p.yaw), z: Math.cos(p.yaw) };
  return { x: p.pos.x + l.x * lx + f.x * lz, z: p.pos.z + l.z * lx + f.z * lz };
}

/** Solid parts standing on the pavement (stairs and columns), as oriented boxes (U along the road). */
export function footbridgeSolids(p: FootbridgeProp): { center: Vec2; halfU: number; halfV: number; yaw: number }[] {
  const out: { center: Vec2; halfU: number; halfV: number; yaw: number }[] = [];
  const sx = stairX(p);
  for (const side of [1, -1]) {
    const x = side * sx;
    out.push({ center: fbWorld(p, x, FB.stairTopZ - FB.stairRun / 2), halfU: FB.stairRun / 2, halfV: FB.stairWidth / 2 + 0.05, yaw: p.yaw });
    // The columns (one box round both).
    const zc = (FB.columnZ[0] + FB.columnZ[1]) / 2;
    out.push({ center: fbWorld(p, x, zc), halfU: (FB.columnZ[1] - FB.columnZ[0]) / 2 + 0.2, halfV: 0.2, yaw: p.yaw });
  }
  return out;
}

/** A point of a walking route: world position and height above the pavement. */
export interface RoutePoint {
  x: number;
  z: number;
  h: number;
}

/** Bottom of the staircase on side `side` (where people step on from the pavement). */
export function stairFoot(p: FootbridgeProp, side: 1 | -1): Vec2 {
  return fbWorld(p, side * stairX(p), FB.stairTopZ - FB.stairRun - 0.5);
}

/** Route over the bridge starting on side `from`: up the stairs, across the deck, down the far stairs. */
export function footbridgeRoute(p: FootbridgeProp, from: 1 | -1): RoutePoint[] {
  const sx = stairX(p);
  const top = FB.deckTop;
  const bottomZ = FB.stairTopZ - FB.stairRun;
  const pt = (lx: number, lz: number, h: number): RoutePoint => ({ ...fbWorld(p, lx, lz), h });
  const a = from * sx;
  const b = -from * sx;
  return [
    pt(a, bottomZ - 0.5, 0),
    pt(a, bottomZ, 0),
    pt(a, FB.stairTopZ, top),
    pt(a, FB.deckZ, top),
    pt(b, FB.deckZ, top),
    pt(b, FB.stairTopZ, top),
    pt(b, bottomZ, 0),
    pt(b, bottomZ - 0.5, 0),
  ];
}

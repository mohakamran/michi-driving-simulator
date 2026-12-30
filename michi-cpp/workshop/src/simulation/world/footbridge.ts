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

/** Local X of the staircases (±): at the back of the pavement, so people pass between them and the kerb. */
export const stairX = (p: FootbridgeProp): number => (p.span ?? 24) / 2 - 0.9;
/** The span that puts the stairs behind the footway of a road: half its width, and the width of its pavement. */
export const spanFor = (halfWidth: number, sidewalk: number): number => 2 * (halfWidth + sidewalk / 2 + 1.55 + 0.9);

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

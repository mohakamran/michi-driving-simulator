import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { RoadNetwork } from '../maps/RoadNetwork';
import { CURB_HEIGHT, cornerArc, junctionBox, leftOf } from '../maps/RoadNetwork';
import { mouthGaps } from '../course/CourseGeometry';
import type { Building, LineMark, Rect, WorldLayout } from './layout';
import { FACADE_TILE, PLAIN_UV, type FacadeKind } from './textures';
import { type Vec2, add, scale, sub } from '../../utils/math';

/** Accumulates flat quads (y-up) into a single non-indexed geometry with world-scale UVs. */
export class QuadBatch {
  private pos: number[] = [];
  private uv: number[] = [];

  /** Quad from a→b of the given width at height y. UV in metres / uvScale. */
  strip(a: Vec2, b: Vec2, width: number, y: number, uvScale = 1): void {
    const d = sub(b, a);
    const len = Math.hypot(d.x, d.z);
    if (len < 1e-6) return;
    const n = scale(leftOf({ x: d.x / len, z: d.z / len }), width / 2);
    const p0 = add(a, n), p1 = sub(a, n), p2 = sub(b, n), p3 = add(b, n);
    this.quad([p0, p1, p2, p3], y, uvScale);
  }

  rect(r: Rect, y: number, uvScale = 1): void {
    this.quad(
      [
        { x: r.minX, z: r.minZ },
        { x: r.minX, z: r.maxZ },
        { x: r.maxX, z: r.maxZ },
        { x: r.maxX, z: r.minZ },
      ],
      y,
      uvScale,
    );
  }

  /** Four corners in counter-clockwise order seen from above (+Y). */
  quad(p: Vec2[], y: number, uvScale: number): void {
    // Ensure upward-facing winding.
    const cross = (p[1].x - p[0].x) * (p[2].z - p[0].z) - (p[1].z - p[0].z) * (p[2].x - p[0].x);
    const q = cross > 0 ? [p[0], p[3], p[2], p[1]] : p;
    for (const i of [0, 1, 2, 0, 2, 3]) {
      this.pos.push(q[i].x, y, q[i].z);
      this.uv.push(q[i].x / uvScale, q[i].z / uvScale);
    }
  }

  /** A polygon, as a fan from its first point (which must see all the others). */
  fan(p: Vec2[], y: number, uvScale: number): void {
    for (let i = 1; i + 1 < p.length; i++) {
      const cross = (p[i].x - p[0].x) * (p[i + 1].z - p[0].z) - (p[i].z - p[0].z) * (p[i + 1].x - p[0].x);
      if (Math.abs(cross) < 1e-9) continue;
      for (const q of cross > 0 ? [p[0], p[i + 1], p[i]] : [p[0], p[i], p[i + 1]]) {
        this.pos.push(q.x, y, q.z);
        this.uv.push(q.x / uvScale, q.z / uvScale);
      }
    }
  }

  get empty(): boolean {
    return this.pos.length === 0;
  }

  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    const n = new Float32Array(this.pos.length);
    for (let i = 1; i < n.length; i += 3) n[i] = 1;
    g.setAttribute('normal', new THREE.BufferAttribute(n, 3));
    g.computeBoundingSphere();
    return g;
  }
}

/** Carriageway asphalt: road strips + intersection boxes + lots. */
export function buildAsphalt(net: RoadNetwork, layout: WorldLayout): THREE.BufferGeometry {
  const q = new QuadBatch();
  for (const r of net.roads) if (!r.def.over) q.strip(r.start, r.end, r.halfWidth * 2, 0, 8); // flyovers: see flyover.ts
  for (const ix of net.intersections) q.rect(junctionBox(ix), 0, 8);
  // The road reaches into every rounded corner.
  for (const c of net.corners) q.fan([{ x: c.centre.x - c.sx * c.r, z: c.centre.z - c.sz * c.r }, ...cornerArc(c, c.r)], 0, 8);
  for (const a of layout.groundAreas) if (a.kind === 'asphalt_lot') q.rect(a, CURB_HEIGHT + 0.004, 8);
  return q.build();
}

/** Kerbed block slabs. Returns paving (sidewalk ring) top, lot interior top, and kerb sides. */
/** Parts of `r` outside the band x0..x1. */
export function clipX(r: Rect, x0: number, x1: number): Rect[] {
  const out: Rect[] = [];
  if (r.minX < x0) out.push({ ...r, maxX: Math.min(r.maxX, x0) });
  if (r.maxX > x1) out.push({ ...r, minX: Math.max(r.minX, x1) });
  return out.filter((q) => q.maxX - q.minX > 0.01);
}

/** The part of a convex polygon inside a rectangle. */
function clipPoly(poly: Vec2[], r: Rect): Vec2[] {
  const cut = (pts: Vec2[], axis: 'x' | 'z', at: number, keepAbove: boolean): Vec2[] => {
    const out: Vec2[] = [];
    const inside = (p: Vec2) => (keepAbove ? p[axis] >= at - 1e-9 : p[axis] <= at + 1e-9);
    pts.forEach((a, i) => {
      const b = pts[(i + 1) % pts.length];
      if (inside(a)) out.push(a);
      if (inside(a) !== inside(b)) {
        const t = (at - a[axis]) / (b[axis] - a[axis]);
        out.push({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t });
      }
    });
    return out;
  };
  return cut(cut(cut(cut(poly, 'x', r.minX, true), 'x', r.maxX, false), 'z', r.minZ, true), 'z', r.maxZ, false);
}

/** Vertical kerb face along a line of points, `out` away from the pavement. */
function kerbFace(pts: Vec2[], h: number, flip: boolean): THREE.BufferGeometry {
  const pos: number[] = [];
  for (let i = 0; i + 1 < pts.length; i++) {
    const [a, b] = flip ? [pts[i + 1], pts[i]] : [pts[i], pts[i + 1]];
    pos.push(a.x, 0, a.z, b.x, 0, b.z, b.x, h, b.z, a.x, 0, a.z, b.x, h, b.z, a.x, h, a.z);
  }
  const g = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

/** The parts of a rectangle outside another one. */
export function cutRect(r: Rect, hole: Rect): Rect[] {
  if (hole.minX >= r.maxX || hole.maxX <= r.minX || hole.minZ >= r.maxZ || hole.maxZ <= r.minZ) return [r];
  const z0 = Math.max(r.minZ, hole.minZ);
  const z1 = Math.min(r.maxZ, hole.maxZ);
  return [
    { ...r, maxX: hole.minX, minZ: z0, maxZ: z1 },
    { ...r, minX: hole.maxX, minZ: z0, maxZ: z1 },
    { ...r, maxZ: hole.minZ },
    { ...r, minZ: hole.maxZ },
  ].filter((q) => q.maxX - q.minX > 0.01 && q.maxZ - q.minZ > 0.01);
}
export const cutRects = (r: Rect, holes: Rect[]): Rect[] => holes.reduce((parts, h) => parts.flatMap((q) => cutRect(q, h)), [r]);

/**
 * Rivers (川): water surface, stone embankment walls and bridge decks under the roads that
 * cross them. Everything sits below road level, so the banks drop away like a real urban canal.
 */
export function buildRivers(net: RoadNetwork): { water: THREE.BufferGeometry; banks: THREE.BufferGeometry; decks: THREE.BufferGeometry | null } | null {
  if (!net.rivers.length) return null;
  const WATER_Y = -1.6;
  const BED_Y = -2.6;
  const waters: THREE.BufferGeometry[] = [];
  const banks: THREE.BufferGeometry[] = [];
  const decks: THREE.BufferGeometry[] = [];
  const { min, max } = net.map.bounds;
  for (const rv of net.rivers) {
    const ns = rv.def.axis === 'z';
    /** A box from its extent along the river (u) and across it (v). */
    const box = (u0: number, u1: number, v0: number, v1: number, y0: number, y1: number) => {
      const g = new THREE.BoxGeometry(ns ? v1 - v0 : u1 - u0, y1 - y0, ns ? u1 - u0 : v1 - v0);
      g.translate(ns ? (v0 + v1) / 2 : (u0 + u1) / 2, (y0 + y1) / 2, ns ? (u0 + u1) / 2 : (v0 + v1) / 2);
      g.deleteAttribute('uv');
      return g.toNonIndexed();
    };
    const [u0, u1, v0, v1] = ns ? [rv.minZ, rv.maxZ, rv.minX, rv.maxX] : [rv.minX, rv.maxX, rv.minZ, rv.maxZ];
    const water = new THREE.PlaneGeometry(rv.maxX - rv.minX, rv.maxZ - rv.minZ);
    water.rotateX(-Math.PI / 2);
    water.translate((rv.minX + rv.maxX) / 2, WATER_Y, (rv.minZ + rv.maxZ) / 2);
    waters.push(water);
    // Under the bridges the embankment stops below the carriageway.
    const crossings = net.bridges(rv).map((r) => {
      const u = ns ? r.fullStart.z : r.fullStart.x;
      return { a: u - r.halfWidth, b: u + r.halfWidth, u, half: r.halfWidth + r.def.sidewalkWidth + 0.3 };
    });
    const [m0, m1] = ns ? [min.z, max.z] : [min.x, max.x];
    const [n0, n1] = ns ? [min.x, max.x] : [min.z, max.z];
    for (const v of [v0, v1]) {
      const inward = v === v0 ? [v, v + 0.5] : [v - 0.5, v];
      // No wall where another river flows in or out.
      const mouths = net.rivers.filter((o) => o !== rv && (ns ? o.minX <= v + 0.6 && o.maxX >= v - 0.6 : o.minZ <= v + 0.6 && o.maxZ >= v - 0.6)).map((o) => (ns ? [o.minZ, o.maxZ] : [o.minX, o.maxX]));
      const cuts = [...new Set([u0, u1, m0, m1, ...crossings.flatMap((c) => [c.a, c.b]), ...mouths.flat()])].filter((u) => u >= u0 && u <= u1).sort((a, b) => a - b);
      for (let i = 0; i + 1 < cuts.length; i++) {
        const mid = (cuts[i] + cuts[i + 1]) / 2;
        if (cuts[i + 1] - cuts[i] < 0.01 || mouths.some(([a, b]) => mid > a && mid < b)) continue;
        // Kerb height inside the map, ground level beyond it.
        const top = crossings.some((c) => mid > c.a && mid < c.b) ? -0.05 : mid > m0 && mid < m1 && v > n0 && v < n1 ? CURB_HEIGHT : -0.02;
        banks.push(box(cuts[i], cuts[i + 1], inward[0], inward[1], BED_Y, top));
      }
    }
    // Bridge decks: a concrete slab with a fascia beam under each crossing.
    for (const c of crossings) decks.push(box(c.u - c.half, c.u + c.half, v0 - 0.6, v1 + 0.6, -0.92, -0.02));
  }
  return { water: mergeGeometries(waters)!, banks: mergeGeometries(banks)!, decks: decks.length ? mergeGeometries(decks)! : null };
}

export function buildBlocks(net: RoadNetwork): { paving: THREE.BufferGeometry; lots: THREE.BufferGeometry; kerbs: THREE.BufferGeometry } {
  const rivers = net.rivers;
  const paving = new QuadBatch();
  const lots = new QuadBatch();
  const kerbGeoms: THREE.BufferGeometry[] = [];
  const h = CURB_HEIGHT;
  for (const b of net.blocks) {
    const w = b.max.x - b.min.x;
    const d = b.max.z - b.min.z;
    if (w <= 0 || d <= 0) continue;
    const s = b.sidewalk;
    const inner: Rect = { minX: b.min.x + s.minX, maxX: b.max.x - s.maxX, minZ: b.min.z + s.minZ, maxZ: b.max.z - s.maxZ };
    // The block's outline: a rectangle whose corners are rounded where two roads meet there.
    const outline: Vec2[] = [];
    for (const [x, z, xFirst] of [[b.min.x, b.min.z, false], [b.max.x, b.min.z, true], [b.max.x, b.max.z, false], [b.min.x, b.max.z, true]] as const) {
      const c = net.corners.find((k) => Math.abs(k.centre.x - k.sx * k.r - x) < 0.01 && Math.abs(k.centre.z - k.sz * k.r - z) < 0.01);
      const arc = c ? cornerArc(c, c.r) : [{ x, z }];
      outline.push(...(xFirst ? arc : arc.reverse()));
    }
    // Where a course element (S字, クランク…) opens onto the road, the pavement gives way to its ramp.
    const mouths = net.map.coursePieces?.flatMap((p) => mouthGaps(p)) ?? [];
    const pave = (r: Rect) => {
      let rects = [r];
      for (const m of mouths) rects = rects.flatMap((q) => (m.maxZ <= q.minZ || m.minZ >= q.maxZ ? [q] : clipX(q, m.minX, m.maxX)));
      for (const q of rects) paving.fan(clipPoly(outline, q), h, 2);
    };
    // Sidewalk strips (paving) along road-facing edges.
    if (s.minZ) pave({ minX: b.min.x, maxX: b.max.x, minZ: b.min.z, maxZ: inner.minZ });
    if (s.maxZ) pave({ minX: b.min.x, maxX: b.max.x, minZ: inner.maxZ, maxZ: b.max.z });
    if (s.minX) pave({ minX: b.min.x, maxX: inner.minX, minZ: inner.minZ, maxZ: inner.maxZ });
    if (s.maxX) pave({ minX: inner.maxX, maxX: b.max.x, minZ: inner.minZ, maxZ: inner.maxZ });
    const kerb = (r: Rect) => {
      const p = clipPoly(outline, r);
      let run: Vec2[] = [];
      const flush = () => {
        if (run.length > 1) kerbGeoms.push(kerbFace(run, h, true));
        run = [];
      };
      p.forEach((a, i) => {
        const e = p[(i + 1) % p.length];
        // Kerbs stop at the course mouths, which have rounded kerbs of their own.
        if (!run.length) run.push(a);
        const dir = Math.sign(e.x - a.x);
        const at = (x: number) => ({ x, z: a.z + ((e.z - a.z) * (x - a.x)) / (e.x - a.x) });
        const inMouth = Math.abs(e.x - a.x) < 1e-6 ? [] : mouths
          .filter((m) => Math.min(a.z, e.z) >= m.minZ - 0.01 && Math.max(a.z, e.z) <= m.maxZ + 0.01)
          .map((m) => [Math.max(m.minX, Math.min(a.x, e.x)), Math.min(m.maxX, Math.max(a.x, e.x))] as const)
          .filter(([x0, x1]) => x1 > x0 + 1e-6);
        for (const [x0, x1] of inMouth.sort((q, w) => dir * (q[0] - w[0]))) {
          run.push(at(dir > 0 ? x0 : x1));
          flush();
          run.push(at(dir > 0 ? x1 : x0));
        }
        run.push(e);
      });
      flush();
    };
    const blockRect: Rect = { minX: b.min.x, maxX: b.max.x, minZ: b.min.z, maxZ: b.max.z };
    const wet = rivers.filter((v) => v.minX < b.max.x && v.maxX > b.min.x && v.minZ < b.max.z && v.maxZ > b.min.z);
    if (wet.length) {
      // The river cuts through: lots on either bank; the pavements cross on the bridges.
      for (const r of cutRects(inner, wet)) lots.rect(r, h, 6);
      for (const r of cutRects(blockRect, wet)) kerb(r);
      for (const v of wet) {
        const span = { minX: Math.max(b.min.x, v.minX), maxX: Math.min(b.max.x, v.maxX), minZ: Math.max(b.min.z, v.minZ), maxZ: Math.min(b.max.z, v.maxZ) };
        if (v.def.axis === 'z') {
          if (s.minZ && span.minZ === b.min.z) kerb({ ...span, maxZ: inner.minZ });
          if (s.maxZ && span.maxZ === b.max.z) kerb({ ...span, minZ: inner.maxZ });
        } else {
          if (s.minX && span.minX === b.min.x) kerb({ ...span, maxX: inner.minX });
          if (s.maxX && span.maxX === b.max.x) kerb({ ...span, minX: inner.maxX });
        }
      }
      continue;
    }
    lots.rect(inner, h, 6);
    // Kerb box (side faces only matter visually).
    kerb(blockRect);
  }
  // Outside of plain bends: the pavement and verge fill the corner beyond the outer kerb.
  for (const c of net.corners) {
    if (!c.outer) continue;
    const corner = { x: c.centre.x - c.sx * c.outer.x, z: c.centre.z - c.sz * c.outer.z };
    const kerb = cornerArc(c, c.outer.x, c.outer.z, 24);
    const back = cornerArc(c, c.outer.x + c.walk, c.outer.z + c.walk, 24);
    lots.fan([corner, ...kerb], h - 0.004, 6);
    for (let i = 0; i < 24; i++) {
      const q = clipPoly([kerb[i], kerb[i + 1], back[i + 1], back[i]], { minX: Math.min(corner.x, c.centre.x), maxX: Math.max(corner.x, c.centre.x), minZ: Math.min(corner.z, c.centre.z), maxZ: Math.max(corner.z, c.centre.z) });
      if (q.length > 2) paving.fan(q, h, 2);
    }
    // The face looks at the road, towards the bend's centre.
    const [a, e] = [kerb[11], kerb[12]];
    const looksAway = -(e.z - a.z) * (c.centre.x - a.x) + (e.x - a.x) * (c.centre.z - a.z) < 0;
    kerbGeoms.push(kerbFace(kerb, h, looksAway));
  }
  return { paving: paving.build(), lots: lots.build(), kerbs: mergeGeometries(kerbGeoms)! };
}

export interface MarkingGeometries {
  white: THREE.BufferGeometry;
  yellow: THREE.BufferGeometry;
  /** Green-painted pedestrian strips (グリーンベルト) in school zones. */
  green: THREE.BufferGeometry;
  decals: { texture: string; kind: 'text' | 'symbol'; center: Vec2; dir: Vec2; width: number; length: number }[];
}

const MARK_Y = 0.012;

export function buildMarkings(net: RoadNetwork, lotLines: LineMark[]): MarkingGeometries {
  const white = new QuadBatch();
  const yellow = new QuadBatch();
  const green = new QuadBatch();
  const decals: MarkingGeometries['decals'] = [];
  // School zones: green belt along both shoulders, スクールゾーン text at the entrances.
  for (const z of net.map.zones ?? []) {
    const inside = (p: Vec2) => p.x >= z.min.x && p.x <= z.max.x && p.z >= z.min.z && p.z <= z.max.z;
    for (const r of net.roads) {
      let a: number | null = null;
      const spans: [number, number][] = [];
      for (let s = 0; s <= r.length; s += 1) {
        const inZ = inside(add(r.start, scale(r.dir, s)));
        if (inZ && a === null) a = s;
        if ((!inZ || s + 1 > r.length) && a !== null) {
          spans.push([a, inZ ? s : s - 1]);
          a = null;
        }
      }
      for (const [s0, s1] of spans) {
        if (s1 - s0 < 4) continue;
        for (const side of [1, -1]) {
          const t = side * (r.laneHalfWidth + r.def.shoulderWidth / 2);
          green.strip(add(add(r.start, scale(r.dir, s0)), scale(r.left, t)), add(add(r.start, scale(r.dir, s1)), scale(r.left, t)), r.def.shoulderWidth - 0.1, MARK_Y - 0.001);
        }
        if (s1 - s0 > 30) {
          for (const side of [1, -1] as const) {
            const travel = side === 1 ? r.dir : scale(r.dir, -1);
            const s = side === 1 ? s0 + 12 : s1 - 12;
            const t = (r.def.lanesPerDirection - 0.5) * r.def.laneWidth * side;
            decals.push({ texture: 'スクールゾーン', kind: 'text', center: add(add(r.start, scale(r.dir, s)), scale(r.left, t)), dir: travel, width: 1.6, length: 7 });
          }
        }
      }
    }
  }
  const at = (start: Vec2, dir: Vec2, left: Vec2, s: number, t: number): Vec2 =>
    add(add(start, scale(dir, s)), scale(left, t));

  const dashed = (batch: QuadBatch, a: Vec2, dir: Vec2, len: number, width: number, dash = 5, gap = 5) => {
    for (let s = 0; s < len; s += dash + gap) {
      batch.strip(add(a, scale(dir, s)), add(a, scale(dir, Math.min(s + dash, len))), width, MARK_Y);
    }
  };

  for (const r of net.roads) {
    if (r.def.over) continue; // its lines climb with it: see flyover.ts
    const { dir, left, start, length } = r;
    // Stop-line / crosswalk setbacks: keep longitudinal lines out of crosswalks.
    const xws = net.crosswalks.filter((c) => c.roadId === r.def.id);
    const sOf = (p: Vec2) => (p.x - start.x) * dir.x + (p.z - start.z) * dir.z;
    const cuts: [number, number][] = xws.map((c) => [sOf(c.center) - c.width / 2 - 0.3, sOf(c.center) + c.width / 2 + 0.3]);
    const segments = (s0: number, s1: number): [number, number][] => {
      let segs: [number, number][] = [[s0, s1]];
      for (const [a, b] of cuts) {
        segs = segs
          .flatMap(([x, y]): [number, number][] =>
            b <= x || a >= y ? [[x, y]] : [[x, Math.min(a, y)], [Math.max(b, x), y]],
          )
          .filter(([u, v]) => v - u > 0.5);
      }
      return segs;
    };
    for (const [s0, s1] of segments(0, length)) {
      const a = at(start, dir, left, s0, 0);
      const len = s1 - s0;
      // Centre line.
      if (r.def.centreLine === 'yellow-solid') yellow.strip(a, add(a, scale(dir, len)), 0.15, MARK_Y);
      else if (r.def.centreLine === 'none') void 0; // 生活道路 without a centre line
      else if (r.def.centreLine === 'white-solid') white.strip(a, add(a, scale(dir, len)), 0.15, MARK_Y);
      else dashed(white, a, dir, len, 0.12);
      // Edge lines.
      for (const side of [1, -1]) {
        const e = at(start, dir, left, s0, side * r.laneHalfWidth);
        white.strip(e, add(e, scale(dir, len)), 0.15, MARK_Y);
      }
      // Lane dividers (multi-lane roads): dashed.
      for (let k = 1; k < r.def.lanesPerDirection; k++) {
        for (const side of [1, -1]) {
          const e = at(start, dir, left, s0, side * k * r.def.laneWidth);
          dashed(white, e, dir, len, 0.12, 6, 9);
        }
      }
    }
  }

  // Lines carried round the bends.
  for (const c of net.corners) {
    if (!c.outer) continue;
    const road = c.ix.roads[0];
    const shoulder = road.halfWidth - road.laneHalfWidth;
    const line = (batch: QuadBatch, k: number, width: number, dash: boolean) => {
      const p = cornerArc(c, c.r + (c.outer!.x - c.r) * k, c.r + (c.outer!.z - c.r) * k, 36);
      for (let i = 0; i < 36; i++) if (!dash || i % 8 < 4) batch.strip(p[i], p[i + 1], width, MARK_Y);
    };
    const full = road.halfWidth * 2;
    line(white, shoulder / full, 0.15, false);
    line(white, 1 - shoulder / full, 0.15, false);
    if (road.def.centreLine !== 'none') line(road.def.centreLine === 'yellow-solid' ? yellow : white, 0.5, 0.15, road.def.centreLine === 'white-dashed');
  }

  // Stop lines and associated road-surface markings.
  for (const a of net.controlApproaches) {
    const l = leftOf(a.inboundDir);
    const halfLen = a.stopLineHalfSpan;
    const p0 = add(a.stopLineCenter, scale(l, -halfLen));
    const p1 = add(a.stopLineCenter, scale(l, halfLen));
    // 0.45 m wide line whose trailing edge is the stop line.
    const back = scale(a.inboundDir, -0.225);
    white.strip(add(p0, back), add(p1, back), 0.45, MARK_Y + 0.001);
    if (a.control === 'stop') {
      decals.push({
        texture: '止まれ',
        kind: 'text',
        center: sub(a.stopLineCenter, scale(a.inboundDir, 4.5)),
        dir: a.inboundDir,
        width: Math.min(a.laneWidth - 0.6, 2.4),
        length: 5.5,
      });
    } else if (a.lanes >= 2 && !net.crossingApproaches.includes(a)) {
      for (let lane = 1; lane <= a.lanes; lane++) {
        const fromCentre = a.lanes - lane + 0.5;
        const laneC = add(sub(a.stopLineCenter, scale(l, halfLen)), scale(l, fromCentre * a.laneWidth));
        for (const back2 of [8, 30]) {
          decals.push({
            texture: lane === 1 ? 'straight_left' : 'straight_right',
            kind: 'symbol',
            center: sub(laneC, scale(a.inboundDir, back2)),
            dir: a.inboundDir,
            width: 1.2,
            length: 5,
          });
        }
      }
    }
  }

  // Painted speed numerals near the start of each arterial / collector link.
  for (const r of net.roads) {
    if (r.def.kind === 'residential' || r.def.over) continue;
    for (const side of [1, -1] as const) {
      const travel = side === 1 ? r.dir : scale(r.dir, -1);
      const s = side === 1 ? 26 : r.length - 26;
      if (r.length < 60) continue;
      const t = (r.def.lanesPerDirection - 0.5) * r.def.laneWidth * side; // kerb lane
      decals.push({
        texture: String(r.def.speedLimitKmh),
        kind: 'text',
        center: add(add(r.start, scale(r.dir, s)), scale(r.left, t)),
        dir: travel,
        width: 1.4,
        length: 5,
      });
    }
  }

  // Zebra crossings (Japanese style: bars parallel to traffic, no side lines).
  for (const c of net.crosswalks) {
    const l = leftOf(c.roadDir);
    const span = c.halfSpan - 0.5;
    for (let t = -span; t <= span - 0.45; t += 0.9) {
      const mid = add(c.center, scale(l, t + 0.225));
      white.strip(sub(mid, scale(c.roadDir, c.width / 2)), add(mid, scale(c.roadDir, c.width / 2)), 0.45, MARK_Y);
    }
    if (c.midblock) {
      // Advance diamond markings for both directions, in each lane, ~30 m and ~50 m before.
      const road = net.road(c.roadId);
      for (const side of [1, -1]) {
        const travel = scale(c.roadDir, side);
        for (let lane = 1; lane <= road.def.lanesPerDirection; lane++) {
          const t = (road.def.lanesPerDirection - lane + 0.5) * road.def.laneWidth * side;
          for (const back of [30, 50]) {
            decals.push({
              texture: 'diamond',
              kind: 'symbol',
              center: add(sub(c.center, scale(travel, back)), scale(leftOf(c.roadDir), t)),
              dir: travel,
              width: 1.4,
              length: 4.5,
            });
          }
        }
      }
    }
  }

  // スクランブル交差点: where all cars wait while people walk, the stripes also run from corner to corner.
  for (const ix of net.intersections) {
    if (!ix.def.signalTiming?.scramble) continue;
    const four = net.crosswalks.filter((c) => c.intersectionId === ix.def.id && !c.midblock);
    if (four.length !== 4) continue;
    const half = (k: 'x' | 'z') => Math.min(...four.filter((c) => Math.abs(c.roadDir[k]) > 0.5).map((c) => Math.abs(c.center[k] - ix.def.position[k]) - c.width / 2)) - 0.5;
    const [hx, hz] = [half('x'), half('z')];
    const { x: cx, z: cz } = ix.def.position;
    /** The part of a bar that lies between the four straight crossings. */
    const inside = (p: Vec2) => Math.abs(p.x - cx) < hx && Math.abs(p.z - cz) < hz;
    for (const k of [1, -1]) {
      const L = Math.hypot(hx, hz);
      const d = { x: hx / L, z: (k * hz) / L };
      const n = leftOf(d);
      for (let t = -L; t < L; t += 0.9) {
        if (k < 0 && Math.abs(t) < 2.9) continue; // the first one goes through the middle
        const m = { x: cx + d.x * t, z: cz + d.z * t };
        let [a, b] = [-2, 2];
        while (a < b && !inside(add(m, scale(n, a)))) a += 0.1;
        while (b > a && !inside(add(m, scale(n, b)))) b -= 0.1;
        if (b - a > 0.5) white.strip(add(m, scale(n, a)), add(m, scale(n, b)), 0.45, MARK_Y);
      }
    }
  }

  // 転回禁止: no U-turns on the widest roads.
  for (const r of net.roads) if (r.def.kind === 'arterial' && r.def.lanesPerDirection > 1 && !r.def.over && r.length > 100) for (const side of [1, -1]) {
    const s = r.length * (side > 0 ? 0.42 : 0.58);
    decals.push({ texture: 'no_uturn', kind: 'symbol', center: add(add(r.start, scale(r.dir, s)), scale(r.left, 0.5 * r.def.laneWidth * side)), dir: scale(r.dir, side), width: 1.5, length: 4.6 });
  }

  // Manhole covers along lane centres.
  for (const r of net.roads) {
    for (let s = 18; s < r.length - 12 && !r.def.over; s += 47) {
      const t = (r.def.laneWidth / 2) * ((Math.round(s) % 2) * 2 - 1);
      decals.push({
        texture: 'manhole',
        kind: 'symbol',
        center: add(add(r.start, scale(r.dir, s)), scale(r.left, t)),
        dir: r.dir,
        width: 0.65,
        length: 0.65,
      });
    }
  }

  for (const m of lotLines) {
    (m.color === 'yellow' ? yellow : white).strip(m.a, m.b, m.width, CURB_HEIGHT + 0.012);
  }

  return { white: white.build(), yellow: yellow.build(), green: green.build(), decals };
}

// ── Buildings ────────────────────────────────────────────────────────────

const tmpColor = new THREE.Color();

function colorize(g: THREE.BufferGeometry, hex: string): void {
  tmpColor.set(hex);
  const n = g.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    arr[i * 3] = tmpColor.r;
    arr[i * 3 + 1] = tmpColor.g;
    arr[i * 3 + 2] = tmpColor.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
}

function plainUVs(g: THREE.BufferGeometry): void {
  const n = g.attributes.position.count;
  const uv = new Float32Array(n * 2).fill(PLAIN_UV);
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

/** Box with facade UVs: side faces tile by storey/bay, top/bottom sample the plain corner. */
function facadeBox(w: number, h: number, d: number, tile: { w: number; h: number }, y0: number): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d);
  const uv = g.attributes.uv as THREE.BufferAttribute;
  // Face order: +x, −x, +y, −y, +z, −z (4 vertices each).
  for (let f = 0; f < 6; f++) {
    for (let k = 0; k < 4; k++) {
      const i = f * 4 + k;
      if (f === 2 || f === 3) {
        uv.setXY(i, PLAIN_UV, PLAIN_UV);
        continue;
      }
      const faceW = f < 2 ? d : w;
      uv.setXY(i, (uv.getX(i) * faceW) / tile.w, (uv.getY(i) * h + y0) / tile.h);
    }
  }
  return g.toNonIndexed();
}

function gableRoof(b: Building, overhang = 0.45): { roof: THREE.BufferGeometry; gables: THREE.BufferGeometry } {
  const w = b.maxX - b.minX;
  const d = b.maxZ - b.minZ;
  const ridgeAlongX = w >= d;
  const span = ridgeAlongX ? d : w;
  const rise = span * 0.3;
  const H = b.height;
  const cx = (b.minX + b.maxX) / 2;
  const cz = (b.minZ + b.maxZ) / 2;
  // Build in local coords with ridge along X, then rotate if needed.
  const L = (ridgeAlongX ? w : d) / 2 + overhang;
  const S = span / 2 + overhang;
  const eaveDrop = (overhang * rise) / (span / 2);
  const y0 = H - eaveDrop;
  const yR = H + rise;
  const v = (x: number, y: number, z: number) => [x, y, z];
  const roofTris = [
    // north slope (−z)
    v(-L, y0, -S), v(L, y0, -S), v(L, yR, 0),
    v(-L, y0, -S), v(L, yR, 0), v(-L, yR, 0),
    // south slope (+z)
    v(-L, y0, S), v(L, yR, 0), v(L, y0, S),
    v(-L, y0, S), v(-L, yR, 0), v(L, yR, 0),
  ].flat();
  const Lw = (ridgeAlongX ? w : d) / 2;
  const Sw = span / 2;
  const gableTris = [v(Lw, H, -Sw), v(Lw, H, Sw), v(Lw, yR, 0), v(-Lw, H, -Sw), v(-Lw, yR, 0), v(-Lw, H, Sw)].flat();
  const mk = (arr: number[]) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(arr, 3));
    g.computeVertexNormals();
    if (!ridgeAlongX) g.rotateY(Math.PI / 2);
    g.translate(cx, 0, cz);
    return g;
  };
  const roof = mk(roofTris);
  const gables = mk(gableTris);
  plainUVs(roof);
  plainUVs(gables);
  return { roof, gables };
}

export interface BuildingGeometries {
  walls: Record<FacadeKind, THREE.BufferGeometry | null>;
  roofs: THREE.BufferGeometry | null;
  /** Balconies, awnings, rooftop units: vertex-coloured, untextured. */
  details: THREE.BufferGeometry | null;
  shopfronts: { building: Building; center: THREE.Vector3; yaw: number; width: number; height: number; variant: number }[];
  signs: { building: Building; center: THREE.Vector3; yaw: number; width: number; height: number }[];
  /** Red paper lanterns (提灯) hung outside izakaya / ramen / sweet shops. */
  lanterns: THREE.Vector3[];
  /** Projecting vertical shop signs (袖看板); planes face along the street. */
  vsigns: { building: Building; center: THREE.Vector3; yaw: number; width: number; height: number }[];
  /** Door curtains (暖簾) on food shops. */
  noren: { word: string; color: string; center: THREE.Vector3; yaw: number; width: number; height: number }[];
}

const NOREN_WORD: [RegExp, string, string][] = [
  [/ラーメン/, '麺', '#7a1414'],
  [/そば|蕎麦/, 'そば', '#1d2b4f'],
  [/食堂/, 'めし', '#1d2b4f'],
  [/居酒屋/, '酒', '#1d2b4f'],
  [/和菓子/, '甘味', '#5a2a4a'],
];

/** Cheap deterministic 0..1 hash for per-building variety. */
const hash01 = (n: number) => {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};

/**
 * Air-conditioner outdoor unit (室外機): body + darker fan grille, vertex coloured. `y` is the surface it
 * stands on; a unit on the ground stands on the pavement (kerb height) on two small concrete blocks.
 */
function acUnit(out: THREE.BufferGeometry[], x: number, y0: number, z: number, yaw: number, onGround = false) {
  let y = y0;
  if (onGround) {
    y = CURB_HEIGHT + 0.08;
    for (const s of [-0.28, 0.28]) {
      const blk = new THREE.BoxGeometry(0.12, 0.08, 0.3);
      blk.translate(s, 0, 0);
      blk.rotateY(yaw);
      blk.translate(x, CURB_HEIGHT + 0.04, z);
      plainUVs(blk);
      const bk = blk.toNonIndexed();
      colorize(bk, '#9b9a94');
      out.push(bk);
    }
  }
  const body = new THREE.BoxGeometry(0.78, 0.58, 0.28);
  body.rotateY(yaw);
  body.translate(x, y + 0.29, z);
  plainUVs(body);
  const b = body.toNonIndexed();
  colorize(b, '#e3e4df');
  out.push(b);
  const fan = new THREE.CylinderGeometry(0.2, 0.2, 0.02, 12);
  fan.rotateX(Math.PI / 2);
  fan.translate(-0.13, 0, 0.145);
  fan.rotateY(yaw);
  fan.translate(x, y + 0.29, z);
  plainUVs(fan);
  const f = fan.toNonIndexed();
  colorize(f, '#5e6266');
  out.push(f);
}

const facingYaw = (f: Building['facing']): number => (f === '+z' ? 0 : f === '-z' ? Math.PI : f === '+x' ? Math.PI / 2 : -Math.PI / 2);

export function buildBuildings(buildings: Building[], done: ReadonlySet<number> = new Set()): BuildingGeometries {
  const walls: Record<FacadeKind, THREE.BufferGeometry[]> = { house: [], apartment: [], office: [], shopUpper: [], glass: [] };
  const roofs: THREE.BufferGeometry[] = [];
  const details: THREE.BufferGeometry[] = [];
  const shopfronts: BuildingGeometries['shopfronts'] = [];
  const signs: BuildingGeometries['signs'] = [];
  const lanterns: THREE.Vector3[] = [];
  const vsigns: BuildingGeometries['vsigns'] = [];
  const noren: BuildingGeometries['noren'] = [];

  for (const b of buildings) {
    if (b.type === 'konbini' || b.type === 'special' || done.has(b.id)) continue; // models of their own: drawn here too, both would flicker
    const w = b.maxX - b.minX;
    const d = b.maxZ - b.minZ;
    const cx = (b.minX + b.maxX) / 2;
    const cz = (b.minZ + b.maxZ) / 2;
    const yaw = facingYaw(b.facing);
    const fwd = { x: Math.sin(yaw), z: Math.cos(yaw) };
    const faceDepth = b.facing === '+z' || b.facing === '-z' ? d : w;
    const faceWidth = b.facing === '+z' || b.facing === '-z' ? w : d;
    const front = { x: cx + (fwd.x * faceDepth) / 2, z: cz + (fwd.z * faceDepth) / 2 };

    if (b.type === 'shop') {
      // Ground floor (plain wall + shopfront decal) and upper floors with windows.
      const gH = 3.2;
      const ground = facadeBox(w, gH, d, { w: 100, h: 100 }, 0);
      ground.translate(cx, gH / 2, cz);
      colorize(ground, b.wallColor);
      walls.shopUpper.push(ground);
      const upper = facadeBox(w, b.height - gH, d, FACADE_TILE.shopUpper, gH);
      upper.translate(cx, gH + (b.height - gH) / 2, cz);
      colorize(upper, b.wallColor);
      walls.shopUpper.push(upper);
      shopfronts.push({
        building: b,
        // Bottom edge on the pavement (kerb height), not below it.
        center: new THREE.Vector3(front.x + fwd.x * 0.03, CURB_HEIGHT + 1.3, front.z + fwd.z * 0.03),
        yaw,
        width: faceWidth - 0.6,
        height: 2.6,
        variant: b.id,
      });
      // Awning.
      const aw = new THREE.BoxGeometry(faceWidth - 0.4, 0.12, 1.1);
      aw.rotateX(0.18);
      aw.rotateY(yaw);
      aw.translate(front.x + fwd.x * 0.5, 2.85, front.z + fwd.z * 0.5);
      plainUVs(aw);
      const awNI = aw.toNonIndexed();
      colorize(awNI, b.signColor ?? '#555');
      details.push(awNI);
      if (/居酒屋|ラーメン|和菓子|食堂|そば/.test(b.signText ?? '')) {
        const side = { x: Math.cos(yaw), z: -Math.sin(yaw) };
        for (const k of [-1, 1]) {
          const off = k * (faceWidth / 2 - 0.7);
          lanterns.push(new THREE.Vector3(front.x + fwd.x * 0.95 + side.x * off, 2.35, front.z + fwd.z * 0.95 + side.z * off));
        }
      }
      signs.push({
        building: b,
        center: new THREE.Vector3(front.x + fwd.x * 0.06, 3.75, front.z + fwd.z * 0.06),
        yaw,
        width: Math.min(faceWidth - 0.8, 7),
        height: 0.95,
      });
      const side = { x: Math.cos(yaw), z: -Math.sin(yaw) };
      if (b.floors >= 2 && b.signText) {
        // Projecting sign at one end of the facade, above the awning.
        const k = hash01(b.id) < 0.5 ? -1 : 1;
        const off = k * (faceWidth / 2 - 0.35);
        const h = Math.min(2.4, b.height - 4.6);
        if (h > 1.2) {
          vsigns.push({
            building: b,
            center: new THREE.Vector3(front.x + side.x * off + fwd.x * 0.5, 4.3 + h / 2, front.z + side.z * off + fwd.z * 0.5),
            yaw: yaw + Math.PI / 2,
            width: 0.55,
            height: h,
          });
        }
      }
      const nw = NOREN_WORD.find(([re]) => re.test(b.signText ?? ''));
      if (nw) {
        const off = (hash01(b.id + 3) - 0.5) * (faceWidth - 3);
        noren.push({ word: nw[1], color: nw[2], center: new THREE.Vector3(front.x + side.x * off + fwd.x * 0.12, 2.15, front.z + side.z * off + fwd.z * 0.12), yaw, width: 1.5, height: 0.75 });
      }
    } else {
      const kind: FacadeKind = b.type === 'house' || b.type === 'koban' ? 'house' : b.glass ? 'glass' : b.type === 'office' ? 'office' : 'apartment';
      // Skyscrapers: a podium on the full plot, then a slimmer shaft, sometimes with a set-back top.
      const tall = b.type === 'office' && b.floors >= 18;
      const parts: THREE.BufferGeometry[] = [];
      const block = (bw: number, bd: number, y0: number, y1: number) => {
        const p = facadeBox(bw, y1 - y0, bd, FACADE_TILE[kind], y0);
        p.translate(cx, (y0 + y1) / 2, cz);
        parts.push(p);
      };
      if (tall) {
        const pod = 9 + hash01(b.id + 5) * 9;
        const inset = 0.8 + hash01(b.id + 6) * 0.12;
        const top = hash01(b.id + 7) < 0.55 ? b.height * (0.72 + hash01(b.id + 8) * 0.15) : b.height;
        block(w, d, 0, pod);
        block(w * inset, d * inset, pod, top);
        if (top < b.height) block(w * inset * 0.74, d * inset * 0.74, top, b.height);
      } else block(w, d, 0, b.height);
      const g = parts.length > 1 ? mergeGeometries(parts)! : parts[0];
      colorize(g, b.wallColor);
      if (b.roof === 'flat') {
        // Top face takes the roof colour.
        const col = g.attributes.color as THREE.BufferAttribute;
        const nrm = g.attributes.normal as THREE.BufferAttribute;
        tmpColor.set(b.roofColor);
        for (let i = 0; i < col.count; i++) if (nrm.getY(i) > 0.9) col.setXYZ(i, tmpColor.r, tmpColor.g, tmpColor.b);
      }
      walls[kind].push(g);
      if ((b.type === 'office' || b.type === 'school' || b.type === 'koban') && b.signText) {
        signs.push({
          building: b,
          center: new THREE.Vector3(front.x + fwd.x * 0.06, b.type === 'koban' ? 3.4 : b.glass ? 7.2 : b.height - 1.6, front.z + fwd.z * 0.06),
          yaw,
          width: b.type === 'koban' ? faceWidth - 1 : Math.min(faceWidth - 2, 12),
          height: b.type === 'koban' ? 0.9 : 1.7,
        });
      }
      if (b.roof === 'gable') {
        const { roof, gables } = gableRoof(b);
        colorize(roof, b.roofColor);
        colorize(gables, b.wallColor);
        roofs.push(roof);
        walls[kind].push(gables);
      } else if (tall) {
        // Plant room and lightning rod on the roof.
        const c = new THREE.BoxGeometry(w * 0.36, 4, d * 0.36);
        c.translate(cx, b.height + 2, cz);
        plainUVs(c);
        const cn = c.toNonIndexed();
        colorize(cn, '#59626b');
        details.push(cn);
        const mast = new THREE.CylinderGeometry(0.14, 0.2, 12, 6);
        mast.translate(cx, b.height + 10, cz);
        plainUVs(mast);
        const ms = mast.toNonIndexed();
        colorize(ms, '#c9302c');
        details.push(ms);
      } else if (b.type === 'office' && b.floors >= 10) {
        // Tower crown: a set-back plant floor and a darker parapet band, like a Japanese office tower.
        const crown = new THREE.BoxGeometry(w * 0.7, 3.2, d * 0.7);
        crown.translate(cx, b.height + 1.6, cz);
        plainUVs(crown);
        const c = crown.toNonIndexed();
        colorize(c, '#4b5560');
        details.push(c);
        const band = new THREE.BoxGeometry(w + 0.3, 0.9, d + 0.3);
        band.translate(cx, b.height - 0.45, cz);
        plainUVs(band);
        const bd = band.toNonIndexed();
        colorize(bd, '#3a434c');
        details.push(bd);
        const mast = new THREE.CylinderGeometry(0.12, 0.12, 6, 6);
        mast.translate(cx + w * 0.2, b.height + 3.2 + 3, cz);
        plainUVs(mast);
        const ms = mast.toNonIndexed();
        colorize(ms, '#c9302c');
        details.push(ms);
      } else {
        // Parapet + rooftop equipment.
        const unit = new THREE.BoxGeometry(Math.min(2.5, w * 0.3), 1.2, Math.min(2, d * 0.3));
        unit.translate(cx + w * 0.15, b.height + 0.6, cz - d * 0.15);
        plainUVs(unit);
        const u = unit.toNonIndexed();
        colorize(u, '#9a9c9e');
        details.push(u);
      }
      const side = { x: Math.cos(yaw), z: -Math.sin(yaw) };
      if (b.type === 'house') {
        // One or two outdoor AC units against the side wall at ground level.
        const n = 1 + (hash01(b.id) > 0.6 ? 1 : 0);
        const sideDepth = faceWidth / 2 + 0.2;
        for (let i = 0; i < n; i++) {
          const along = (i - (n - 1) / 2) * 1.1 - faceDepth * 0.15;
          acUnit(details, cx + side.x * sideDepth + fwd.x * along, 0, cz + side.z * sideDepth + fwd.z * along, yaw + Math.PI / 2, true);
        }
      }
      if (b.type === 'apartment' && b.floors >= 4 && hash01(b.id + 9) < 0.7) {
        // Rooftop water tank (高置水槽) on a steel stand.
        const tank = new THREE.CylinderGeometry(0.95, 0.95, 1.7, 14);
        tank.translate(cx - w * 0.2, b.height + 1.55, cz + d * 0.15);
        plainUVs(tank);
        const t = tank.toNonIndexed();
        colorize(t, '#d4d7d6');
        details.push(t);
        const stand = new THREE.BoxGeometry(1.8, 0.7, 1.8);
        stand.translate(cx - w * 0.2, b.height + 0.35, cz + d * 0.15);
        plainUVs(stand);
        const st = stand.toNonIndexed();
        colorize(st, '#6f7478');
        details.push(st);
      }
      if (b.type === 'apartment') {
        // Continuous balcony slabs on the facade side, an AC unit per flat.
        const flats = Math.max(1, Math.floor((faceWidth - 0.6) / 3.6));
        for (let f = 0; f < b.floors; f++) {
          for (let j = 0; j < flats; j++) {
            if (hash01(b.id * 31 + f * 7 + j) < 0.2) continue;
            const off = -faceWidth / 2 + 0.3 + (j + 0.5) * ((faceWidth - 0.6) / flats) + 1.0;
            acUnit(details, front.x + side.x * off + fwd.x * (f === 0 ? 0.4 : 0.35), f * 3.0 + 0.075, front.z + side.z * off + fwd.z * (f === 0 ? 0.4 : 0.35), yaw, f === 0);
          }
        }
        for (let f = 1; f < b.floors; f++) {
          const slab = new THREE.BoxGeometry(faceWidth - 0.6, 0.15, 1.1);
          slab.rotateY(yaw);
          slab.translate(front.x + fwd.x * 0.55, f * 3.0, front.z + fwd.z * 0.55);
          plainUVs(slab);
          const s = slab.toNonIndexed();
          colorize(s, '#d9d6cf');
          details.push(s);
          const rail = new THREE.BoxGeometry(faceWidth - 0.6, 1.0, 0.06);
          rail.rotateY(yaw);
          rail.translate(front.x + fwd.x * 1.07, f * 3.0 + 0.55, front.z + fwd.z * 1.07);
          plainUVs(rail);
          const r = rail.toNonIndexed();
          colorize(r, '#8f9aa3');
          details.push(r);
        }
      }
    }
  }

  const merge = (list: THREE.BufferGeometry[]) => {
    if (!list.length) return null;
    const m = mergeGeometries(list.map((g) => (g.index ? g.toNonIndexed() : g)));
    m?.computeBoundingSphere();
    return m;
  };
  return {
    walls: {
      house: merge(walls.house),
      apartment: merge(walls.apartment),
      office: merge(walls.office),
      shopUpper: merge(walls.shopUpper),
      glass: merge(walls.glass),
    },
    roofs: merge(roofs),
    details: merge(details),
    shopfronts,
    signs,
    lanterns,
    vsigns,
    noren,
  };
}

/** Guardrails (white pedestrian fence), park fences and boundary walls as merged geometry. */
export function buildLinearProps(layout: WorldLayout): { rails: THREE.BufferGeometry | null; walls: THREE.BufferGeometry | null; nets: THREE.BufferGeometry | null } {
  const rails: THREE.BufferGeometry[] = [];
  const nets: THREE.BufferGeometry[] = [];
  const walls: THREE.BufferGeometry[] = [];
  const place = (g: THREE.BufferGeometry, yaw: number, x: number, z: number) => {
    g.rotateY(yaw);
    g.translate(x, CURB_HEIGHT, z);
    g.deleteAttribute('uv');
    return g.toNonIndexed();
  };
  for (const p of layout.props) {
    const L = p.length ?? 2;
    if (p.kind === 'guardrail' || p.kind === 'fence') {
      const h = p.kind === 'guardrail' ? 0.8 : 1.1;
      for (const y of p.kind === 'guardrail' ? [0.75, 0.45] : [1.05, 0.55]) {
        const rail = new THREE.BoxGeometry(0.05, 0.05, L);
        rail.translate(0, y, 0);
        rails.push(place(rail, p.yaw, p.pos.x, p.pos.z));
      }
      const n = Math.max(2, Math.round(L / 2) + 1);
      for (let i = 0; i < n; i++) {
        const post = new THREE.BoxGeometry(0.06, h, 0.06);
        post.translate(0, h / 2, -L / 2 + (i * L) / (n - 1));
        rails.push(place(post, p.yaw, p.pos.x, p.pos.z));
      }
    } else if (p.kind === 'net_fence') {
      const h = 3.0;
      const n = Math.max(2, Math.round(L / 3) + 1);
      for (let i = 0; i < n; i++) {
        const post = new THREE.BoxGeometry(0.07, h, 0.07);
        post.translate(0, h / 2, -L / 2 + (i * L) / (n - 1));
        rails.push(place(post, p.yaw, p.pos.x, p.pos.z));
      }
      for (const y of [0.05, h]) {
        const rail = new THREE.BoxGeometry(0.05, 0.05, L);
        rail.translate(0, y, 0);
        rails.push(place(rail, p.yaw, p.pos.x, p.pos.z));
      }
      const net = new THREE.BoxGeometry(0.02, h - 0.1, L);
      net.translate(0, h / 2, 0);
      nets.push(place(net, p.yaw, p.pos.x, p.pos.z));
    } else if (p.kind === 'wall') {
      const h = p.variant === 1 ? 1.2 : p.variant === 2 ? 1.05 : 2.4;
      const wall = new THREE.BoxGeometry(0.2, h, L);
      wall.translate(0, h / 2 - 0.1, 0);
      walls.push(place(wall, p.yaw, p.pos.x, p.pos.z));
    }
  }
  return {
    rails: rails.length ? mergeGeometries(rails) : null,
    walls: walls.length ? mergeGeometries(walls) : null,
    nets: nets.length ? mergeGeometries(nets) : null,
  };
}

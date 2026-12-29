import * as THREE from 'three';
import { CURB_HEIGHT, type RoadGeometry, type RoadNetwork } from '../maps/RoadNetwork';
import { OVER_DECK, OVER_OPEN, overHeight } from '../maps/land';

/** Soft triangles, three corners each, with uvs in metres. */
class Soup {
  private pos: number[] = [];
  private uv: number[] = [];
  /** A four-sided face; `n` is roughly the way it faces. */
  face(p: THREE.Vector3[], n: THREE.Vector3, uv: (v: THREE.Vector3) => [number, number]) {
    const real = p[1].clone().sub(p[0]).cross(p[2].clone().sub(p[0]));
    const q = real.dot(n) < 0 ? [p[0], p[3], p[2], p[1]] : p;
    for (const i of [0, 1, 2, 0, 2, 3]) {
      this.pos.push(q[i].x, q[i].y, q[i].z);
      this.uv.push(...uv(q[i]));
    }
  }
  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.computeVertexNormals();
    return g;
  }
}

/** The roads that pass under flyover `r`, with where along `r` they cross. */
export function roadsUnder(net: RoadNetwork, r: RoadGeometry): { road: RoadGeometry; s: number }[] {
  const alongX = Math.abs(r.dir.x) > 0.5;
  return net.roads.flatMap((q) => {
    if (q === r || Math.abs(q.dir.x) > 0.5 === alongX) return [];
    const [a, b] = alongX ? [q.fullStart.z, q.fullStart.z + q.dir.z * q.fullLength] : [q.fullStart.x, q.fullStart.x + q.dir.x * q.fullLength];
    const at = alongX ? r.fullStart.z : r.fullStart.x;
    const s = alongX ? (q.fullStart.x - r.fullStart.x) * r.dir.x : (q.fullStart.z - r.fullStart.z) * r.dir.z;
    return at > Math.min(a, b) + 1 && at < Math.max(a, b) - 1 && s > 1 && s < r.fullLength - 1 ? [{ road: q, s }] : [];
  });
}

export interface Flyover { asphalt: THREE.BufferGeometry; white: THREE.BufferGeometry; yellow: THREE.BufferGeometry; concrete: THREE.BufferGeometry; paving: THREE.BufferGeometry; rail: THREE.BufferGeometry }

/** 高架橋: carriageway, lines, parapets with railings, solid ramps, the open part on its pillars and the ground below. */
export function buildFlyover(net: RoadNetwork, r: RoadGeometry): Flyover {
  const o = r.def.over!;
  const [top, white, yellow, stone, paving, rail] = Array.from({ length: 6 }, () => new Soup());
  const s0 = (r.start.x - r.fullStart.x) * r.dir.x + (r.start.z - r.fullStart.z) * r.dir.z;
  const s1 = s0 + r.length;
  const e = (s: number) => overHeight(o, s);
  const P = (s: number, t: number, y: number) => new THREE.Vector3(r.fullStart.x + r.dir.x * s + r.left.x * t, y, r.fullStart.z + r.dir.z * s + r.left.z * t);
  const UP = new THREE.Vector3(0, 1, 0);
  const side = new THREE.Vector3(r.left.x, 0, r.left.z);
  const ahead = new THREE.Vector3(r.dir.x, 0, r.dir.z);
  const flat = (k: number) => (v: THREE.Vector3): [number, number] => [v.x / k, v.z / k];
  const wall = (v: THREE.Vector3): [number, number] => [(v.x * r.dir.x + v.z * r.dir.z) / 4, v.y / 4];
  const H = r.halfWidth;
  const W = 0.25; // parapet
  const open = (s: number) => e(s) >= OVER_OPEN;
  const n = Math.ceil((s1 - s0) / 2);
  const at = (i: number) => s0 + ((s1 - s0) * i) / n;
  const line = (to: Soup, a: number, b: number, t: number, w: number) => to.face([P(a, t - w / 2, e(a) + 0.012), P(b, t - w / 2, e(b) + 0.012), P(b, t + w / 2, e(b) + 0.012), P(a, t + w / 2, e(a) + 0.012)], UP, flat(1));
  const cuts = net.crosswalks.filter((c) => c.roadId === r.def.id).map((c) => { const s = (c.center.x - r.fullStart.x) * r.dir.x + (c.center.z - r.fullStart.z) * r.dir.z; return [s - c.width / 2 - 0.3, s + c.width / 2 + 0.3]; });
  for (let i = 0; i < n; i++) {
    const [a, b] = [at(i), at(i + 1)];
    const [ya, yb] = [e(a), e(b)];
    top.face([P(a, -H, ya), P(b, -H, yb), P(b, H, yb), P(a, H, ya)], UP, flat(8));
    if (!cuts.some(([c, d]) => a < d && b > c)) {
      for (const t of [-1, 1]) line(white, a, b, t * r.laneHalfWidth, 0.15);
      line(yellow, a, b, 0, 0.15); // no overtaking on the ramps
      for (let k = 1; k < r.def.lanesPerDirection; k++) if (i % 8 < 3) for (const t of [-1, 1]) line(white, a, b, t * k * r.def.laneWidth, 0.12);
    }
    if (Math.max(ya, yb) < 0.02) continue;
    const isOpen = open((a + b) / 2);
    const low = (y: number) => (isOpen ? y - OVER_DECK : -0.05);
    for (const t of [-1, 1]) {
      const out = side.clone().multiplyScalar(t);
      const [x, y] = [t * H, t * (H - W)];
      const h = (q: number) => q + 0.55 * Math.min(1, q / 0.25);
      stone.face([P(a, x, low(ya)), P(b, x, low(yb)), P(b, x, h(yb)), P(a, x, h(ya))], out, wall);
      stone.face([P(a, y, ya), P(b, y, yb), P(b, y, h(yb)), P(a, y, h(ya))], out.clone().negate(), wall);
      stone.face([P(a, x, h(ya)), P(b, x, h(yb)), P(b, y, h(yb)), P(a, y, h(ya))], UP, wall);
      if (ya > 0.8 && yb > 0.8) {
        const m = (x + y) / 2;
        for (const z of [0.32, 0.55]) for (const w of [-1, 1]) rail.face([P(a, m + w * 0.03, h(ya) + z - 0.03), P(b, m + w * 0.03, h(yb) + z - 0.03), P(b, m + w * 0.03, h(yb) + z + 0.03), P(a, m + w * 0.03, h(ya) + z + 0.03)], side.clone().multiplyScalar(w), wall);
        for (const w of [-1, 1]) rail.face([P(a - 0.04, m + w * 0.04, h(ya)), P(a + 0.04, m + w * 0.04, h(ya)), P(a + 0.04, m + w * 0.04, h(ya) + 0.58), P(a - 0.04, m + w * 0.04, h(ya) + 0.58)], side.clone().multiplyScalar(w), wall);
      }
    }
    if (isOpen) stone.face([P(a, -H, ya - OVER_DECK), P(b, -H, yb - OVER_DECK), P(b, H, yb - OVER_DECK), P(a, H, ya - OVER_DECK)], UP.clone().negate(), flat(4));
  }
  // The solid ramps end in a wall; between the two walls the ground is open, down to the kerbs of the road below.
  const edge = (from: number, to: number) => { let [a, b] = [from, to]; for (let k = 0; k < 30; k++) { const m = (a + b) / 2; if (open(m)) b = m; else a = m; } return (a + b) / 2; };
  const [w0, w1] = [at(Math.round((edge(o.up0, o.up1) - s0) / ((s1 - s0) / n))), at(Math.round((edge(o.down1, o.down0) - s0) / ((s1 - s0) / n)))];
  for (const [s, f] of [[w0, 1], [w1, -1]]) stone.face([P(s, -H, -0.05), P(s, H, -0.05), P(s, H, e(s)), P(s, -H, e(s))], ahead.clone().multiplyScalar(f), flat(4));
  let from = w0;
  const under = roadsUnder(net, r).sort((a, b) => a.s - b.s);
  for (const { road, s } of [...under, { road: null, s: w1 }]) {
    const to = road ? s - road.halfWidth : w1;
    paving.face([P(from, -H, CURB_HEIGHT), P(to, -H, CURB_HEIGHT), P(to, H, CURB_HEIGHT), P(from, H, CURB_HEIGHT)], UP, flat(2));
    if (road) {
      stone.face([P(to, -H, 0), P(to, H, 0), P(to, H, CURB_HEIGHT), P(to, -H, CURB_HEIGHT)], ahead, flat(4));
      from = s + road.halfWidth;
      stone.face([P(from, -H, 0), P(from, H, 0), P(from, H, CURB_HEIGHT), P(from, -H, CURB_HEIGHT)], ahead.clone().negate(), flat(4));
      // Pillars either side, behind the pavement.
      for (const f of [-1, 1]) {
        const ps = s + f * (road.halfWidth + road.def.sidewalkWidth + 1);
        if (!open(ps - 0.8) || !open(ps + 0.8)) continue;
        const [y, a, b] = [e(ps) - OVER_DECK, 0.55, H - 0.9];
        for (const m of [1, -1]) {
          stone.face([P(ps + m * a, -b, 0), P(ps + m * a, b, 0), P(ps + m * a, b, y), P(ps + m * a, -b, y)], ahead.clone().multiplyScalar(m), (v) => [(v.x + v.z) / 4, v.y / 4]);
          stone.face([P(ps - a, m * b, 0), P(ps + a, m * b, 0), P(ps + a, m * b, y), P(ps - a, m * b, y)], side.clone().multiplyScalar(m), wall);
        }
      }
    }
  }
  return { asphalt: top.build(), white: white.build(), yellow: yellow.build(), concrete: stone.build(), paving: paving.build(), rail: rail.build() };
}

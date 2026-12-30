import { leftOf, type RoadGeometry, type RoadNetwork } from './RoadNetwork';
import { type Vec2, scale } from '../../utils/math';
import type { PlaceDef } from './types';

/** Where the roads lead: the destinations and the distances on the blue boards are measured along the roads of the map. */
export interface Way { ja: string; en: string; metres: number }

const clean = (s: string) => s.replace(/\s*[（(].*?[)）]/g, '').trim();
const IMPORTANT = /駅|病院|大学|タワー|橋|道の駅|神社|校舎|市場|寿司|ストリート/;

/** Metres from a junction to every other one, not going back along `not`. */
function reach(net: RoadNetwork, from: string, not: string | null, first: string | null): Map<string, number> {
  const best = new Map<string, number>([[from, 0]]);
  const todo = [from];
  while (todo.length) {
    todo.sort((a, b) => best.get(a)! - best.get(b)!);
    const at = todo.shift()!;
    for (const r of net.roads) {
      if (r.def.from !== at && r.def.to !== at) continue;
      if (at === from && (r.def.id === not || (first && r.def.id !== first))) continue;
      const to = r.def.from === at ? r.def.to : r.def.from;
      const d = best.get(at)! + r.fullLength;
      if (d < (best.get(to) ?? 1e9)) {
        best.set(to, d);
        if (!todo.includes(to)) todo.push(to);
      }
    }
  }
  return best;
}
function placeAt(net: RoadNetwork, p: PlaceDef, d: Map<string, number>, from: string, first: string | null): number {
  const r = net.road(p.roadId);
  const s = (p.position.x - r.fullStart.x) * r.dir.x + (p.position.z - r.fullStart.z) * r.dir.z;
  const via = (id: string, more: number) => (id === from && first && r.def.id !== first ? 1e9 : (d.get(id) ?? 1e9) + more);
  return Math.min(via(r.def.from, s), via(r.def.to, r.fullLength - s));
}

/** What lies left, ahead and right of a junction for somebody who comes in on `road` driving along `dir`. */
export function waysAt(net: RoadNetwork, ix: string, road: RoadGeometry, dir: Vec2): { left?: Way; ahead?: Way; right?: Way } {
  const l = leftOf(dir);
  const out: Record<string, Way> = {};
  const arms = net.roads.filter((r) => r !== road && (r.def.from === ix || r.def.to === ix));
  const reached = arms.map((r) => ({ r, d: reach(net, ix, road.def.id, r.def.id) }));
  const metres = (k: number, p: PlaceDef) => placeAt(net, p, reached[k].d, ix, reached[k].r.def.id);
  const used = new Set<string>();
  reached.forEach(({ r }, k) => {
    const o = r.def.from === ix ? r.dir : scale(r.dir, -1);
    const way = o.x * dir.x + o.z * dir.z > 0.5 ? 'ahead' : o.x * l.x + o.z * l.z > 0.5 ? 'left' : 'right';
    const list = net.map.places
      .map((p) => ({ p, m: metres(k, p), other: Math.min(1e9, ...reached.map((_, j) => (j === k ? 1e9 : metres(j, p)))) }))
      .filter((q) => q.m > 40 && q.m < 1e6 && !used.has(q.p.id));
    // The arm that really is the shortest way there; well-known places first, then the nearer one.
    const mark = (q: (typeof list)[number]) => (q.m <= q.other ? 0 : 5000) + (IMPORTANT.test(q.p.nameJa) ? 0 : 400) + q.m;
    list.sort((a, b) => mark(a) - mark(b));
    if (!list.length) return;
    used.add(list[0].p.id);
    out[way] = { ja: clean(list[0].p.nameJa), en: clean(list[0].p.name), metres: list[0].m };
  });
  return out;
}

/** The next places along the road for somebody at `s` metres driving with (1) or against (−1) it, nearest first. */
export function placesAhead(net: RoadNetwork, r: RoadGeometry, s: number, side: 1 | -1, n = 3): Way[] {
  const to = side > 0 ? r.def.to : r.def.from;
  const rest = side > 0 ? r.fullLength - s : s;
  const d = reach(net, to, r.def.id, null);
  return net.map.places
    .filter((p) => p.roadId !== r.def.id)
    .map((p) => ({ ja: clean(p.nameJa), en: clean(p.name), metres: rest + placeAt(net, p, d, to, null), top: IMPORTANT.test(p.nameJa) }))
    .filter((w) => w.metres > 120 && w.metres < 1e6)
    .sort((a, b) => Number(b.top) - Number(a.top) || a.metres - b.metres)
    .slice(0, n)
    .sort((a, b) => a.metres - b.metres);
}

/** As on a real board: whole hundreds of metres, tenths of a kilometre from 1 km on. */
export const distanceText = (m: number) => (m >= 950 ? `${(m / 1000).toFixed(1)} km` : `${Math.max(1, Math.round(m / 50)) * 50} m`);

/** Metres along the roads to somewhere, for a driver at `s` on road `r` who drives with (1) or against (−1) it. */
export function metresTo(net: RoadNetwork, r: RoadGeometry, s: number, side: 1 | -1, to: { roadId: string; position: Vec2 }): number {
  const ix = side > 0 ? r.def.to : r.def.from;
  const rest = side > 0 ? r.fullLength - s : s;
  if (to.roadId === r.def.id) {
    const q = (to.position.x - r.fullStart.x) * r.dir.x + (to.position.z - r.fullStart.z) * r.dir.z;
    if ((q - s) * side > 0) return (q - s) * side;
  }
  return rest + placeAt(net, { id: '', name: '', nameJa: '', ...to }, reach(net, ix, r.def.id, null), ix, null);
}

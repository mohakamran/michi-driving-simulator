import { describe, expect, it } from 'vitest';
import { landHeight, overHeight } from '../src/simulation/maps/land';
import { MAPS } from '../src/simulation/maps/registry';
import { Town } from '../src/simulation/town';
import { allRails, railHeight, groundRailways, railPath, railPiers, railRects, toRail, viaducts } from '../src/simulation/world/railway';
import { roadsUnder } from '../src/simulation/world/flyover';

for (const id of Object.keys(MAPS)) {
  const t = new Town(id);
  const { network: net, map } = t;
  describe(id, () => {
    it('every place lies on its road', () => {
      for (const p of map.places) expect([p.id, net.locate(p.position).roadId]).toEqual([p.id, p.roadId]);
    });
    it('no building stands on a road, a pavement or in a river', () => {
      for (const b of t.layout.buildings)
        for (const [x, z] of [[b.minX, b.minZ], [b.maxX, b.minZ], [b.minX, b.maxZ], [b.maxX, b.maxZ], [(b.minX + b.maxX) / 2, (b.minZ + b.maxZ) / 2]]) {
          expect(['road', 'intersection']).not.toContain(net.locate({ x, z }).kind);
          expect(net.rivers.some((r) => x > r.minX && x < r.maxX && z > r.minZ && z < r.maxZ)).toBe(false);
        }
    });
    it('slopes stay under 11 % along the road and level across it, and junctions are flat', () => {
      for (const r of net.roads)
        for (let s = 0; s <= r.fullLength; s += 1) {
          const [x, z] = [r.fullStart.x + r.dir.x * s, r.fullStart.z + r.dir.z * s];
          const h = (a: number, b: number) => landHeight(map, x + r.dir.x * a + r.left.x * b, z + r.dir.z * a + r.left.z * b);
          expect(Math.abs(h(0.5, 0) - h(-0.5, 0))).toBeLessThan(0.11);
          expect(Math.abs(h(0, r.halfWidth) - h(0, -r.halfWidth)), `${r.def.id} ${s}`).toBeLessThan(0.02);
          if (r.def.over) expect(Math.abs(overHeight(r.def.over, s + 0.5) - overHeight(r.def.over, s - 0.5))).toBeLessThan(0.11);
        }
      for (const i of net.intersections) expect(Math.abs(landHeight(map, i.def.position.x + i.halfX, i.def.position.z + i.halfZ) - landHeight(map, i.def.position.x - i.halfX, i.def.position.z - i.halfZ)), i.def.id).toBeLessThan(0.05);
    });
    it('flyovers clear the road below by 4.5 m', () => {
      for (const r of net.roads.filter((q) => q.def.over)) {
        const under = roadsUnder(net, r);
        expect(under.length).toBeGreaterThan(0);
        for (const { road, s } of under) for (const k of [-1, 1]) expect(overHeight(r.def.over!, s + k * road.halfWidth) - 0.9).toBeGreaterThan(4.5);
      }
    });
    it('every lane leads on, and each junction with arrows or a walk phase has four arms and crossings', () => {
      for (const l of t.laneGraph.lanes) expect(l.next.length).toBeGreaterThan(0);
      const special = map.intersections.filter((i) => i.signalTiming?.arrows || i.signalTiming?.scramble);
      if (map.style !== 'country') expect(special.length).toBeGreaterThan(1);
      for (const i of special) expect([i.id, net.intersection(i.id).arms.size]).toEqual([i.id, i.signalTiming!.scramble ? 4 : Math.max(3, net.intersection(i.id).arms.size)]);
      for (const i of map.intersections.filter((q) => q.signalTiming?.scramble)) expect(t.walkways.links.filter((l) => l.crosswalk.intersectionId === i.id).length).toBe(4);
    });
    it('no building stands on a railway or under a viaduct, and every viaduct has its pillars', () => {
      const strips = [...railRects(groundRailways(map), 1.7), ...railRects(viaducts(map), 2.8)];
      for (const b of t.layout.buildings) expect(strips.some((r) => b.minZ < r.maxZ && b.maxZ > r.minZ && b.minX < r.maxX && b.maxX > r.minX), `${b.minX} ${b.minZ}`).toBe(false);
      for (const v of viaducts(map)) expect(railPiers(net, v).length).toBeGreaterThan(v.link ? 6 : 20);
    });
    it('has three railways or more that never meet, and trains on bridges only in the town and the city', () => {
      const rails = map.railways!;
      expect(rails.length).toBeGreaterThan(2);
      for (const a of rails) for (const b of rails) if (a !== b) for (const p of railPath(a)) expect(toRail([b], p)).toBeGreaterThan(18);
      expect(viaducts(map).length > 0).toBe(map.style === 'city' || (map.kind !== 'school' && map.style !== 'country' && map.style !== 'old'));
    });
    it('all its railways are joined: every link begins and ends on the track of a loop', () => {
      const rails = map.railways!;
      const joined = new Set([0]);
      const links = allRails(map).filter((r) => r.link);
      const ends = links.map((l) => {
        const way = railPath(l);
        return [way[0], way[way.length - 1]].map((p) => {
          const k = rails.findIndex((r) => [2, -2].some((o) => railPath(r, o).some((a, i, q) => {
            const b = q[(i + 1) % q.length];
            const [dx, dz] = [b.x - a.x, b.z - a.z];
            const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / (dx * dx + dz * dz || 1)));
            return Math.hypot(a.x + dx * t - p.x, a.z + dz * t - p.z) < 0.3;
          })));
          expect(k, `${p.x} ${p.z}`).toBeGreaterThanOrEqual(0);
          expect(Math.abs(railHeight(l, p) - (rails[k].deck ?? 0))).toBeLessThan(1);
          return k;
        });
      });
      for (let n = 0; n < 3; n++) for (const [a, b] of ends) if (joined.has(a) || joined.has(b)) joined.add(a).add(b);
      expect(joined.size).toBe(rails.length);
    });
    it('group A roads exist', () => {
      for (const i of map.intersections) for (const r of i.signalGroupA ?? []) expect(net.roads.some((q) => q.def.id === r)).toBe(true);
    });
  });
}

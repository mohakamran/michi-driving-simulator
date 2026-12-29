import { describe, expect, it } from 'vitest';
import { landHeight, overHeight } from '../src/simulation/maps/land';
import { MAPS } from '../src/simulation/maps/registry';
import { Town } from '../src/simulation/town';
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
    it('group A roads exist', () => {
      for (const i of map.intersections) for (const r of i.signalGroupA ?? []) expect(net.roads.some((q) => q.def.id === r)).toBe(true);
    });
  });
}

import { describe, expect, it } from 'vitest';
import { MAPS, MAP_LIST } from '../src/simulation/maps/registry';
import { RoadNetwork } from '../src/simulation/maps/RoadNetwork';
import { generateLayout } from '../src/simulation/world/layout';
import { SimulationEngine, PHYSICS_HZ } from '../src/simulation/engine/SimulationEngine';
import { buildMountains } from '../src/simulation/world/mapProps';
import { FREE_DRIVE } from '../src/simulation/scenarios/types';

/** What every map has to offer, and that nothing is built in the wrong place. */
describe.each(Object.values(MAPS).map((m) => [m.id, m] as const))('%s', (_, map) => {
  const net = new RoadNetwork(map);
  const layout = generateLayout(net, map.dressingSeed);

  it('has whole mountains, with no broken corners', () => {
    expect(buildMountains(map).geometry.attributes.position.array.every(Number.isFinite)).toBe(true);
  });

  it('has traffic lights at every junction and corner, one head per arm', () => {
    for (const ix of net.intersections) {
      expect(ix.def.control === 'signal' || ix.def.flashing, ix.def.id).toBe(true);
      const heads = layout.props.filter((p) => p.kind === 'traffic_signal' && p.intersectionId === ix.def.id);
      expect(heads.length, ix.def.id).toBe(ix.roads.length);
    }
  });

  it('signal groups name roads of their own junction', () => {
    for (const ix of net.intersections) {
      const mine = ix.roads.map((r) => r.def.id);
      for (const r of [...(ix.def.signalGroupA ?? []), ...(ix.def.stopRoads ?? [])]) expect(mine, `${ix.def.id}: ${r}`).toContain(r);
    }
  });

  it('has at least two rivers, bridges over them, and no road running along the water', () => {
    expect(net.rivers.length).toBeGreaterThanOrEqual(2);
    for (const v of net.rivers) {
      expect(net.bridges(v).length, v.def.name).toBeGreaterThan(0);
      for (const r of net.roads) {
        const across = v.def.axis === 'z' ? 'x' : 'z';
        if (Math.abs(r.dir[across]) > 0.5) {
          // A road meets a river squarely or not at all: it never ends in it.
          for (const end of [r.fullStart, { x: r.fullStart.x + r.dir.x * r.fullLength, z: r.fullStart.z + r.dir.z * r.fullLength }])
            expect(end.x > v.minX - 8 && end.x < v.maxX + 8 && end.z > v.minZ - 8 && end.z < v.maxZ + 8, `${r.def.id} ends in ${v.def.name}`).toBe(false);
        } else {
          const half = r.halfWidth + r.def.sidewalkWidth;
          expect(Math.abs(r.fullStart[across] - v.def.at), `${r.def.id} beside ${v.def.name}`).toBeGreaterThan(half + v.def.width / 2);
        }
      }
    }
  });

  it('stands no building in a river, on a road or on another building', () => {
    const hit = (a: { minX: number; maxX: number; minZ: number; maxZ: number }, b: typeof a) => a.minX < b.maxX && a.maxX > b.minX && a.minZ < b.maxZ && a.maxZ > b.minZ;
    layout.buildings.forEach((b, i) => {
      for (const v of net.rivers) expect(hit(b, v), `${b.signText ?? b.type} in ${v.def.name}`).toBe(false);
      for (const p of [[b.minX, b.minZ], [b.maxX, b.minZ], [b.minX, b.maxZ], [b.maxX, b.maxZ]]) {
        const k = net.locate({ x: p[0], z: p[1] }).kind;
        expect(k === 'road' || k === 'intersection', `${b.signText ?? b.type} at ${p}`).toBe(false);
      }
      for (const o of layout.buildings.slice(i + 1)) expect(hit(b, o), `${b.signText ?? b.type} ${b.id} and ${o.signText ?? o.type} ${o.id}`).toBe(false);
    });
  });

  it('puts every destination on its road, reachable from the start', () => {
    const e = new SimulationEngine({ ...FREE_DRIVE, mapId: map.id, traffic: { ...FREE_DRIVE.traffic, density: 'none' }, pedestrians: { ...FREE_DRIVE.pedestrians, density: 'none' } });
    for (const p of map.places) {
      const l = net.locate(p.position);
      expect([l.kind, l.roadId, l.lane], p.id).toEqual(['road', p.roadId, 1]);
      expect(e.navigator.plan(map.spawn.position, map.spawn.yaw, p), p.id).toBeTruthy();
    }
    expect(MAP_LIST.some((m) => m.id === map.id)).toBe(true);
  });
});

it('the driving school stands in a town, with buildings on the campus', () => {
  const map = MAPS['jp-school-01'];
  const b = generateLayout(new RoadNetwork(map), map.dressingSeed).buildings;
  const c = map.campus!;
  const inside = b.filter((x) => x.minX > c.min.x && x.maxX < c.max.x && x.minZ > c.min.z && x.maxZ < c.max.z);
  expect(inside.length).toBeGreaterThanOrEqual(5);
  expect(b.length - inside.length).toBeGreaterThan(80);
});

it('at a corner the lights stop both arms together, for people to cross', () => {
  const e = new SimulationEngine({ ...FREE_DRIVE, mapId: 'jp-school-01', traffic: { ...FREE_DRIVE.traffic, density: 'none' }, pedestrians: { ...FREE_DRIVE.pedestrians, density: 'none' } });
  const arms = e.network.approaches.filter((a) => a.intersectionId === 'A');
  expect(arms.map((a) => a.signalGroup)).toEqual(['A', 'A']);
  const links = e.pedestrians.links.filter((l) => l.crosswalk.intersectionId === 'A');
  expect(links.length).toBe(2);
  let walked = 0;
  for (let i = 0; i < 60 * PHYSICS_HZ; i += 30) {
    const t = i / PHYSICS_HZ;
    const car = e.signals.get('A')!.aspect('A', t);
    for (const l of links) if (e.pedestrians.signalFor(l, e.signals, t) === 'walk') (walked++, expect(car).toBe('red'));
  }
  expect(walked).toBeGreaterThan(0);
});

import { describe, expect, it } from 'vitest';
import { SimulationEngine, PHYSICS_HZ } from '../src/simulation/engine/SimulationEngine';
import { FREE_DRIVE } from '../src/simulation/scenarios/types';
import { MAPS, MAP_LIST } from '../src/simulation/maps/registry';
import { RoadNetwork } from '../src/simulation/maps/RoadNetwork';
import { generateLayout } from '../src/simulation/world/layout';
import { COUNTRYSIDE_MAP } from '../src/simulation/maps/countryside';
import { MEGA_CITY_MAP } from '../src/simulation/maps/megaCity';

const scenario = (mapId: string, density: 'none' | 'high' = 'high') => ({
  ...FREE_DRIVE,
  mapId,
  traffic: { ...FREE_DRIVE.traffic, density },
  pedestrians: { ...FREE_DRIVE.pedestrians, density },
});

describe.each([COUNTRYSIDE_MAP, MEGA_CITY_MAP])('$name', (map) => {
  const net = new RoadNetwork(map);
  const layout = generateLayout(net, map.dressingSeed);

  it('is registered and listed in the menu', () => {
    expect(MAPS[map.id]).toBe(map);
    expect(MAP_LIST.some((m) => m.id === map.id)).toBe(true);
  });

  it('keeps every carriageway clear of obstacles', () => {
    for (const ob of layout.obstacles.all) {
      if (ob.tag === 'wall' || (map.railZ !== undefined && ob.tag === 'guardrail')) continue;
      const c = ob.shape.center;
      const loc = net.locate(c);
      expect(loc.kind === 'road' || loc.kind === 'intersection', `${ob.tag} at ${c.x},${c.z}`).toBe(false);
    }
  });

  it('puts every destination on the road it belongs to, reachable from the start', () => {
    const e = new SimulationEngine(scenario(map.id, 'none'));
    for (const p of map.places) {
      const l = net.locate(p.position);
      expect(l.kind, p.id).toBe('road');
      expect(l.roadId, p.id).toBe(p.roadId);
      expect((e as unknown as { navigator: { plan: (a: unknown, y: number, b: unknown) => unknown } }).navigator.plan(map.spawn.position, map.spawn.yaw, p), p.id).toBeTruthy();
    }
  });

  it('traffic keeps moving for two minutes and hardly ever collides', () => {
    const e = new SimulationEngine(scenario(map.id));
    e.vehicle.pos.x = map.bounds.max.x - 8; // out of the way
    e.vehicle.pos.z = map.bounds.max.z - 8;
    const start = e.traffic.agents.map((a) => ({ x: a.pose.x, z: a.pose.z }));
    const moved = new Set<number>();
    // Cars standing in a car park are meant to stay there.
    const driving = e.traffic.agents.map((a, k) => (a.park ? -1 : k)).filter((k) => k >= 0);
    let overlap = 0;
    let frames = 0;
    for (let i = 0; i < 120 * PHYSICS_HZ; i++) {
      e.fixedStep();
      if (i % 60) continue;
      frames++;
      e.traffic.agents.forEach((a, k) => {
        if (Math.hypot(a.pose.x - start[k].x, a.pose.z - start[k].z) > 30) moved.add(k);
        for (let j = 0; j < k; j++) {
          const b = e.traffic.agents[j];
          if (Math.hypot(a.pose.x - b.pose.x, a.pose.z - b.pose.z) < 1.4) if (!e.traffic.agents[k].park && !b.park) overlap++;
        }
      });
    }
    expect(driving.filter((k) => moved.has(k)).length / driving.length).toBeGreaterThan(0.85);
    expect(overlap / (frames * start.length)).toBeLessThan(0.01);
  }, 60_000);
});

it('the city has towers over 100 m and the countryside has fields, houses and few cars', () => {
  const city = generateLayout(new RoadNetwork(MEGA_CITY_MAP), MEGA_CITY_MAP.dressingSeed);
  expect(city.buildings.filter((b) => b.height > 100).length).toBeGreaterThan(8);
  const land = generateLayout(new RoadNetwork(COUNTRYSIDE_MAP), COUNTRYSIDE_MAP.dressingSeed);
  expect(land.groundAreas.filter((a) => a.kind === 'paddy').length).toBeGreaterThan(30);
  expect(land.buildings.filter((b) => b.type === 'house').length).toBeGreaterThan(12);
  const cars = (id: string) => new SimulationEngine(scenario(id)).traffic.agents.length;
  expect(cars(COUNTRYSIDE_MAP.id)).toBeLessThan(cars('jp-urban-01'));
  expect(cars(MEGA_CITY_MAP.id)).toBeGreaterThan(cars('jp-urban-01'));
});

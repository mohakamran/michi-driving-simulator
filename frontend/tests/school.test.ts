import { describe, expect, it } from 'vitest';
import { SimulationEngine, PHYSICS_HZ } from '../src/simulation/engine/SimulationEngine';
import { FREE_DRIVE, type ScenarioConfig } from '../src/simulation/scenarios/types';
import { NO_CONTROLS, type RawControls } from '../src/simulation/controls/InputShaper';
import { DRIVING_SCHOOL_MAP } from '../src/simulation/maps/drivingSchool';
import { RoadNetwork } from '../src/simulation/maps/RoadNetwork';
import { generateLayout } from '../src/simulation/world/layout';
import { projectOnPolyline, samplePolyline } from '../src/simulation/traffic/polyline';
import { CourseGeometry } from '../src/simulation/course/CourseGeometry';

const SCHOOL: ScenarioConfig = {
  ...FREE_DRIVE,
  mapId: DRIVING_SCHOOL_MAP.id,
  traffic: { ...FREE_DRIVE.traffic, density: 'none' },
  pedestrians: { ...FREE_DRIVE.pedestrians, density: 'none' },
};
const run = (e: SimulationEngine, s: number, c: RawControls) => {
  e.setControls(c);
  for (let i = 0; i < s * PHYSICS_HZ; i++) e.fixedStep();
};
const W = { ...NO_CONTROLS, up: true };
const S = { ...NO_CONTROLS, down: true };

describe('driving-school map', () => {
  it('builds a closed course network and keeps every carriageway clear', () => {
    const net = new RoadNetwork(DRIVING_SCHOOL_MAP);
    const layout = generateLayout(net, DRIVING_SCHOOL_MAP.dressingSeed);
    for (const ob of layout.obstacles.all) {
      if (ob.tag === 'wall') continue;
      const k = net.locate(ob.shape.center).kind;
      expect(k === 'road' || k === 'intersection', `${ob.tag} at ${ob.shape.center.x},${ob.shape.center.z}`).toBe(false);
    }
    const e = new SimulationEngine({ ...SCHOOL, traffic: { ...SCHOOL.traffic, density: 'low' } });
    expect(e.traffic.agents.length).toBe(13);
    expect(e.laneGraph.lanes.every((l) => l.next.length > 0)).toBe(true);
  });

  it('locates course elements and their edges', () => {
    const c = new CourseGeometry(DRIVING_SCHOOL_MAP);
    expect(c.locate({ x: 40, z: -5 })?.paved).toBe(true);
    expect(c.locate({ x: 92, z: -10 })?.piece.id).toBe('crank');
    // Crank outer corner square is paved.
    const corner = DRIVING_SCHOOL_MAP.coursePieces!.find((p) => p.id === 'crank')!.points[1];
    expect(c.locate({ x: corner.x - 1.8, z: corner.z - 1.8 })?.paved).toBe(true);
    const edge = c.locate({ x: 40 + 2.6, z: -8 });
    expect(edge?.paved).toBe(false);
    expect(edge?.overEdge).toBeGreaterThan(0.3);
    expect(c.heightAt({ x: -97, z: -4 - 40 })).toBeCloseTo(2.6, 1);
  });

  it('keeps every course apart from the roads, the canal and the other courses', () => {
    const net = new RoadNetwork(DRIVING_SCHOOL_MAP);
    const c = new CourseGeometry(DRIVING_SCHOOL_MAP);
    const canal = DRIVING_SCHOOL_MAP.rivers![0];
    for (const { def, line } of c.pieces) {
      for (let s = 12; s < line.length - 12; s += 1) {
        const p = samplePolyline(line, s);
        const clear = def.width / 2 + 3; // at least 3 m of grass on both sides
        expect(Math.abs(p.x - canal.at) - canal.width / 2, `${def.id} and the canal`).toBeGreaterThan(clear);
        for (const r of net.roads) {
          const alongX = Math.abs(r.dir.x) > 0.5;
          const inside = alongX ? p.x > Math.min(r.start.x, r.end.x) && p.x < Math.max(r.start.x, r.end.x) : p.z > Math.min(r.start.z, r.end.z) && p.z < Math.max(r.start.z, r.end.z);
          if (inside && !alongX) expect(Math.abs(p.x - r.start.x) - r.halfWidth - 3, `${def.id} and ${r.def.id}`).toBeGreaterThan(clear);
        }
        for (const o of c.pieces) if (o.def !== def) expect(projectOnPolyline(o.line, p).dist - o.def.width / 2, `${def.id} and ${o.def.id}`).toBeGreaterThan(clear);
      }
    }
  });

  it('rolls back on the hill without brakes and holds with brakes', () => {
    const mk = () => new SimulationEngine({ ...SCHOOL, spawn: { position: { x: -97, z: -4 - 22 }, yaw: Math.PI } }); // facing north, uphill
    const free = mk();
    run(free, 3, NO_CONTROLS);
    expect(free.vehicle.vx).toBeLessThan(-0.5); // rolled back
    const held = mk();
    run(held, 3, { ...NO_CONTROLS, handbrake: true });
    expect(Math.abs(held.vehicle.pos.z - -26)).toBeLessThan(0.3);
    const up = mk();
    run(up, 4, W);
    expect(up.vehicle.pos.z).toBeLessThan(-30); // climbs with throttle
  });

  it('detects 脱輪 when driving straight into the S-curve', () => {
    const e = new SimulationEngine({ ...SCHOOL, spawn: { position: { x: 40, z: -1.75 }, yaw: Math.PI } });
    run(e, 9, { ...W });
    expect(e.events.count('wheel_off_course') + e.events.count('wheel_touch_edge')).toBeGreaterThan(0);
  });

  it('requires a full stop before the level crossing', () => {
    // yn runs N1 (z = −90) → Y (z = 0); crossing at z = −45. Drive south (yaw 0) on the left lane (x = −58.25).
    const roll = new SimulationEngine({ ...SCHOOL, spawn: { position: { x: -58.25, z: -80 }, yaw: 0 } });
    run(roll, 6, W);
    expect(roll.events.count('railroad_stop_violation')).toBe(1);
    expect(roll.events.events.some((x) => x.type === 'penalty' && x.data.rule_code === 'railroad_stop')).toBe(true);

    const good = new SimulationEngine({ ...SCHOOL, spawn: { position: { x: -58.25, z: -62 }, yaw: 0 } });
    run(good, 2.2, W);
    // Brake to a stop, release before the automatic reverse engages.
    while (good.vehicle.vx > 0.01) run(good, 1 / PHYSICS_HZ, S);
    run(good, 0.5, NO_CONTROLS);
    run(good, 4, W);
    expect(good.events.count('railroad_stop_compliance')).toBe(1);
  });

  it('AI cars stop at the level crossing too', () => {
    const e = new SimulationEngine({ ...SCHOOL, traffic: { ...SCHOOL.traffic, density: 'high' }, spawn: { position: { x: -110, z: 60 }, yaw: 0 } });
    const prevZ = new Map<number, number>();
    const stoppedBefore = new Map<number, boolean>();
    let passes = 0;
    let violations = 0;
    for (let i = 0; i < 150 * PHYSICS_HZ; i++) {
      e.fixedStep();
      for (const a of e.traffic.agents) {
        const near = Math.abs(a.pose.x + 60) < 4;
        if (near && Math.abs(a.pose.z + 45) < 16 && Math.abs(a.pose.z + 45) > 5 && a.v < 0.3) stoppedBefore.set(a.id, true);
        const pz = prevZ.get(a.id);
        if (near && pz !== undefined && pz < -45 !== a.pose.z < -45) {
          // Ignore cars that spawned inside the crossing zone.
          if (i > 30 * PHYSICS_HZ) {
            passes++;
            if (!stoppedBefore.get(a.id)) violations++;
          }
          stoppedBefore.delete(a.id);
        }
        prevZ.set(a.id, a.pose.z);
      }
    }
    expect(passes).toBeGreaterThan(2);
    expect(violations).toBe(0);
  });

});

describe('solid course and street furniture', () => {
  it('the raised hill section has solid sides: a car driving into it from the side is stopped', () => {
    const hill = DRIVING_SCHOOL_MAP.coursePieces!.find((c) => c.hill)!;
    const x = hill.points[0].x;
    // Beside the highest part of the deck, facing it square-on.
    const e = new SimulationEngine({ ...SCHOOL, spawn: { position: { x: x - 9, z: -45 }, yaw: Math.PI / 2 } });
    run(e, 4, W);
    expect(e.vehicle.pos.x).toBeLessThan(x - hill.width / 2 - 0.2);
    expect(e.events.events.some((ev) => ev.type === 'collision' && ev.data.obstacle_type === 'wall')).toBe(true);
  });

  it('pedestrian signal poles at signalised crossings are solid', () => {
    const e = new SimulationEngine({ ...SCHOOL });
    const signalled = e.pedestrians.links.filter((l) => l.signal);
    expect(signalled.length).toBeGreaterThan(0);
    const poles = e.layout.obstacles.all.filter((o) => o.tag === 'signal_pole' && o.shape.kind === 'circle' && o.shape.radius === 0.12);
    expect(poles.length).toBe(signalled.length * 2);
  });
});

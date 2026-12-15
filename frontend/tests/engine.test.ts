import { describe, expect, it } from 'vitest';
import { SimulationEngine, PHYSICS_HZ } from '../src/simulation/engine/SimulationEngine';
import { FREE_DRIVE, type ScenarioConfig } from '../src/simulation/scenarios/types';
import { RoadNetwork } from '../src/simulation/maps/RoadNetwork';
import { JAPANESE_URBAN_MAP } from '../src/simulation/maps/japaneseUrban';
import { generateLayout } from '../src/simulation/world/layout';
import { NO_CONTROLS, type RawControls } from '../src/simulation/controls/InputShaper';
import { samplesToCsv, TELEMETRY_COLUMNS } from '../src/simulation/telemetry/TelemetryRecorder';
import { summarise } from '../src/simulation/telemetry/summary';

/** Player-only scenario so rule tests are not affected by AI traffic or pedestrians. */
const QUIET: ScenarioConfig = {
  ...FREE_DRIVE,
  traffic: { ...FREE_DRIVE.traffic, density: 'none' },
  pedestrians: { ...FREE_DRIVE.pedestrians, density: 'none' },
};

const steps = (e: SimulationEngine, seconds: number, controls: RawControls = NO_CONTROLS) => {
  e.setControls(controls);
  for (let i = 0; i < Math.round(seconds * PHYSICS_HZ); i++) e.fixedStep();
};
const W: RawControls = { ...NO_CONTROLS, up: true };
const S: RawControls = { ...NO_CONTROLS, down: true };

describe('road network', () => {
  const net = new RoadNetwork(JAPANESE_URBAN_MAP);

  it('places eastbound traffic on the −Z side (left-hand traffic)', () => {
    const loc = net.locate({ x: -125, z: -4.875 });
    expect(loc.kind).toBe('road');
    expect(loc.roadId).toBe('main_w');
    expect(loc.side).toBe('with'); // main_w runs W→C (+X); left of +X is −Z
    expect(loc.lane).toBe(1); // kerb lane
    expect(loc.speedLimitKmh).toBe(50);
    expect(net.locate({ x: -125, z: -1.6 }).lane).toBe(2);
    expect(net.locate({ x: -125, z: 4.875 }).side).toBe('against');
  });

  it('classifies intersections, sidewalks and off-road', () => {
    expect(net.locate({ x: 0, z: 0 }).kind).toBe('intersection');
    expect(net.locate({ x: -125, z: 9 }).kind).toBe('sidewalk');
    expect(net.locate({ x: -60, z: -50 }).kind).toBe('offroad');
    expect(net.groundHeight({ x: -125, z: 9 })).toBeGreaterThan(0);
    expect(net.groundHeight({ x: -125, z: 0 })).toBe(0);
  });

  it('creates signal approaches on all four arms of C and stop approaches on T-junction minor arms', () => {
    const c = net.approaches.filter((a) => a.intersectionId === 'C');
    expect(c).toHaveLength(4);
    expect(
      c
        .filter((a) => a.signalGroup === 'A')
        .map((a) => a.roadId)
        .sort(),
    ).toEqual(['main_ec', 'main_wc']);
    const stops = net.approaches
      .filter((a) => a.control === 'stop')
      .map((a) => a.roadId)
      .sort();
    for (const r of ['nis_n', 'nis_s', 'hig_n', 'hig_s']) expect(stops).toContain(r);
    // Every junction on Main Road and both ends of Central Avenue are signalised (7 in all).
    const signalled = new Set(net.approaches.filter((a) => a.control === 'signal').map((a) => a.intersectionId));
    expect([...signalled].sort()).toEqual(['C', 'E', 'EM', 'N', 'S', 'W', 'WM']);
    // The second signalised junction (Momiji St.) has four signal approaches too.
    expect(net.approaches.filter((a) => a.intersectionId === 'EM' && a.control === 'signal')).toHaveLength(4);
    // Stop line for eastbound main_w lies west of the intersection, on the −Z side.
    const eb = c.find((a) => a.roadId === 'main_wc')!;
    expect(eb.stopLineCenter.x).toBeLessThan(-6);
    expect(eb.stopLineCenter.z).toBeLessThan(0);
  });

  it('generates a deterministic layout', () => {
    const a = generateLayout(net, 42);
    const b = generateLayout(net, 42);
    expect(a.buildings.length).toBeGreaterThan(100);
    expect(a.buildings).toEqual(b.buildings);
    expect(a.props).toEqual(b.props);
  });

  it('keeps every carriageway clear of obstacles', () => {
    const layout = generateLayout(net, JAPANESE_URBAN_MAP.dressingSeed);
    for (const ob of layout.obstacles.all) {
      if (ob.tag === 'wall') continue;
      const c = ob.shape.center;
      const loc = net.locate(c);
      expect(loc.kind === 'road' || loc.kind === 'intersection', `${ob.tag} at ${c.x},${c.z}`).toBe(false);
    }
  });
});

describe('simulation engine', () => {
  it('starts with a session_start event and an initial sample', () => {
    const e = new SimulationEngine(QUIET);
    expect(e.events.events[0].type).toBe('session_start');
    expect(e.telemetry.samples).toHaveLength(1);
  });

  it('samples telemetry at the configured rate in simulation time', () => {
    const e = new SimulationEngine(QUIET);
    steps(e, 10, W);
    // 20 Hz for 10 s + the initial sample.
    expect(e.telemetry.samples).toHaveLength(201);
    const t = e.telemetry.samples.map((s) => s.sim_time_s);
    for (let i = 1; i < t.length; i++) expect(t[i] - t[i - 1]).toBeCloseTo(0.05, 9);
  });

  it('is unaffected by render frame pacing (same result for different frame sizes)', () => {
    const a = new SimulationEngine(QUIET);
    const b = new SimulationEngine(QUIET);
    a.setControls(W);
    b.setControls(W);
    for (let i = 0; i < 300; i++) a.advance(1 / 60); // 5 s at 60 fps
    for (let i = 0; i < 150; i++) b.advance(1 / 30); // 5 s at 30 fps
    expect(a.step).toBe(b.step);
    expect(a.vehicle.pos.x).toBeCloseTo(b.vehicle.pos.x, 9);
  });

  it('does not advance or record while paused', () => {
    const e = new SimulationEngine(QUIET);
    e.setControls(W);
    e.setPaused(true);
    e.advance(1);
    expect(e.step).toBe(0);
    expect(e.events.events.at(-1)!.type).toBe('session_pause');
  });

  it('is reproducible: identical inputs give identical telemetry and events', () => {
    const drive = () => {
      const e = new SimulationEngine(QUIET);
      steps(e, 6, W);
      steps(e, 1, { ...W, left: true });
      steps(e, 3, S);
      return e;
    };
    const a = drive();
    const b = drive();
    expect(a.telemetry.samples).toEqual(b.telemetry.samples);
    expect(a.events.events).toEqual(b.events.events);
  });

  it('emits a collision and stops the car when driving into a building', () => {
    // Spawn north of Main Road facing a building row; drive into it.
    const net = new RoadNetwork(JAPANESE_URBAN_MAP);
    const layout = generateLayout(net, JAPANESE_URBAN_MAP.dressingSeed);
    const target = layout.buildings.find((b) => b.facing === '-z' && b.minZ > 10 && b.maxX - b.minX > 6)!;
    const cx = (target.minX + target.maxX) / 2;
    const scenario: ScenarioConfig = { ...QUIET, spawn: { position: { x: cx, z: target.minZ - 12 }, yaw: 0 } };
    const e = new SimulationEngine(scenario);
    steps(e, 6, W);
    const collisions = e.events.events.filter((ev) => ev.type === 'collision');
    expect(collisions.length).toBeGreaterThan(0);
    expect(collisions[0].data.obstacle_type).toBe('building');
    expect(e.collisionCount).toBeGreaterThan(0);
    // The car's front must not have passed through the wall.
    expect(e.frontPoint().z).toBeLessThan(target.minZ + 0.05);
  });

  it('detects a red-light violation and does not flag a green pass', () => {
    // Eastbound on main_w toward C. Group A (main road) is green 0–30 s, then yellow, the
    // right-turn arrow (33–39 s, straight on is still red) and all-red; group B is green 41–59 s.
    const make = (offset: number) =>
      new SimulationEngine({
        ...QUIET,
        spawn: { position: { x: -60, z: -4.875 }, yaw: Math.PI / 2 },
        signalTimingOverrides: { C: { offset } },
      });
    const red = make(45); // starts during group-B green → main road red
    steps(red, 7, W);
    expect(red.events.count('red_light_violation')).toBe(1);
    expect(red.events.count('stop_line_crossed')).toBe(1);

    const green = make(0);
    steps(green, 7, W);
    expect(green.events.count('stop_line_crossed')).toBe(1);
    expect(green.events.count('red_light_violation')).toBe(0);
  });

  it('flags going straight on while only the right-turn arrow is lit', () => {
    // Offset 30: the main road is yellow, then red with the right arrow lit (33–39 s) as the car arrives.
    const e = new SimulationEngine({
      ...QUIET,
      spawn: { position: { x: -60, z: -4.875 }, yaw: Math.PI / 2 },
      signalTimingOverrides: { C: { offset: 30 } },
    });
    steps(e, 7, W);
    expect(e.events.count('stop_line_crossed')).toBe(1);
    // Not straight away (the driver may still be turning right on the arrow)…
    expect(e.events.count('red_light_violation')).toBe(0);
    steps(e, 8, W);
    // …but driving straight on is a red-light violation once it is clear they did not turn.
    expect(e.events.count('red_light_violation')).toBe(1);
  });

  it('records stopping at a red light and the wait time', () => {
    const e = new SimulationEngine({
      ...QUIET,
      spawn: { position: { x: -40, z: -4.875 }, yaw: Math.PI / 2 },
      signalTimingOverrides: { C: { offset: 30 } }, // red for the main road
    });
    // Approach slowly and stop before the line.
    steps(e, 3.2, W);
    let guard = 0;
    while (guard++ < 2000 && e.vehicle.vx > 0) (e.fixedStep(), e.setControls(S));
    e.setControls(NO_CONTROLS);
    const ev = e.events.events.find((x) => x.type === 'stopped_at_red');
    expect(ev, 'stopped_at_red').toBeTruthy();
    expect(e.events.count('red_light_violation')).toBe(0);
  });

  it('flags a stop-sign violation when rolling through without stopping', () => {
    // Northbound hig_n toward NEm (stop-controlled terminating arm, Zone 30).
    const e = new SimulationEngine({
      ...QUIET,
      spawn: { position: { x: 60.625, z: -60 }, yaw: Math.PI },
    });
    steps(e, 7, W);
    expect(e.events.count('stop_sign_violation')).toBe(1);
    expect(e.events.count('stop_sign_compliance')).toBe(0);
  });

  it('does not count reversing in your own lane as wrong-side driving', () => {
    const e = new SimulationEngine({ ...QUIET, spawn: { position: { x: -125, z: -4.875 }, yaw: Math.PI / 2 } });
    steps(e, 6, S); // hold brake at a standstill → reverse
    expect(e.vehicle.gear).toBe('R');
    expect(e.vehicle.vx).toBeLessThan(-1);
    expect(e.events.count('wrong_side_start')).toBe(0);
  });

  it('flags speeding above the posted limit', () => {
    const e = new SimulationEngine({ ...QUIET, spawn: { position: { x: -140, z: -4.875 }, yaw: Math.PI / 2 } });
    steps(e, 9, W); // exceeds 50 km/h on Main Road
    expect(e.events.count('speeding_start')).toBeGreaterThanOrEqual(1);
  });

  it('resets to the nearest lane centre at rest', () => {
    const e = new SimulationEngine(QUIET);
    e.vehicle.pos.x = -125;
    e.vehicle.pos.z = -8;
    e.vehicle.yaw = Math.PI / 2 + 0.6;
    e.vehicle.vx = 5;
    e.resetVehicle();
    expect(e.vehicle.vx).toBe(0);
    expect(e.vehicle.pos.z).toBeCloseTo(-4.875, 3);
    expect(e.vehicle.yaw).toBeCloseTo(Math.PI / 2, 6);
    expect(e.events.count('vehicle_reset')).toBe(1);
  });

  it('exports CSV with a stable header and one row per sample', () => {
    const e = new SimulationEngine(QUIET);
    steps(e, 1, W);
    const csv = samplesToCsv(e.telemetry.samples).trim().split('\n');
    expect(csv[0]).toBe(TELEMETRY_COLUMNS.join(','));
    expect(csv).toHaveLength(e.telemetry.samples.length + 1);
    const s = summarise(e.telemetry.samples, e.events.events);
    expect(s.duration_s).toBeCloseTo(1, 6);
    expect(s.max_speed_kmh).toBeGreaterThan(0);
  });
});

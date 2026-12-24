import { describe, expect, it } from 'vitest';
import { SimulationEngine, PHYSICS_HZ } from '../src/simulation/engine/SimulationEngine';
import { FREE_DRIVE, type ScenarioConfig } from '../src/simulation/scenarios/types';
import { RoadNetwork } from '../src/simulation/maps/RoadNetwork';
import { JAPANESE_URBAN_MAP } from '../src/simulation/maps/japaneseUrban';
import { LaneGraph } from '../src/simulation/traffic/LaneGraph';
import { obbVsObb, type OBB } from '../src/simulation/physics/collision';
import { samplePolyline } from '../src/simulation/traffic/polyline';
import type { TrafficAgent } from '../src/simulation/traffic/TrafficSystem';

const scenario = (over: Partial<ScenarioConfig> = {}): ScenarioConfig => ({
  ...FREE_DRIVE,
  traffic: { ...FREE_DRIVE.traffic, density: 'high' },
  pedestrians: { ...FREE_DRIVE.pedestrians, density: 'none' },
  // Park the participant out of the way (inside the coin-parking lot).
  spawn: { position: { x: -50, z: 25 }, yaw: 0 },
  ...over,
});

const box = (a: TrafficAgent, shrink = 0.25): OBB => ({
  kind: 'obb',
  center: { x: a.pose.x, z: a.pose.z },
  halfU: a.length / 2 - shrink,
  halfV: a.width / 2 - shrink,
  yaw: a.pose.yaw,
});

describe('lane graph', () => {
  const g = new LaneGraph(new RoadNetwork(JAPANESE_URBAN_MAP));

  it('gives every lane at least one exit and keeps traffic on the left', () => {
    for (const l of g.lanes) expect(l.next.length).toBeGreaterThan(0);
    // Eastbound main road lanes lie at z < 0.
    const eb = g.lanes.filter((l) => l.roadId === 'main_w' && l.side === 'with');
    for (const l of eb) expect(l.points[0].z).toBeLessThan(0);
  });

  it('allows left turns only from lane 1 and right turns only from the inner lane', () => {
    for (const c of g.elements.filter((e) => e.kind === 'connector')) {
      const from = g.el(c.fromLane!);
      if (c.turn === 'left') expect(from.lane).toBe(1);
      if (c.turn === 'right') expect(from.lane).toBe(from.lanes);
    }
  });

  it('makes right turns at the signalised junction yield to oncoming straight traffic', () => {
    const rights = g.elements.filter((e) => e.kind === 'connector' && e.intersectionId === 'C' && e.turn === 'right');
    expect(rights.length).toBe(4);
    for (const r of rights) {
      expect(r.yieldsTo.some((id) => g.el(id).turn === 'straight')).toBe(true);
    }
  });

  it('makes stop-controlled arms yield to the major road', () => {
    const fromStop = g.elements.filter(
      (e) => e.kind === 'connector' && g.el(e.fromLane!).approach?.control === 'stop',
    );
    expect(fromStop.length).toBeGreaterThan(0);
    for (const c of fromStop) if (c.conflicts.length) expect(c.yieldsTo.length).toBeGreaterThan(0);
  });
});

describe('AI traffic', () => {
  it('spawns the configured number of vehicles deterministically', () => {
    const a = new SimulationEngine(scenario());
    const b = new SimulationEngine(scenario());
    // 26 × the map's trafficScale on the road, plus some parked at the hospital / university / warehouse car parks.
    expect(a.traffic.agents.filter((x) => !x.park).length).toBe(39);
    for (let i = 0; i < 1200; i++) {
      a.fixedStep();
      b.fixedStep();
    }
    expect(a.traffic.agents.map((x) => [x.pose.x, x.pose.z])).toEqual(b.traffic.agents.map((x) => [x.pose.x, x.pose.z]));
  });

  it('keeps moving, never runs a red light and rarely overlaps over 3 simulated minutes', () => {
    const e = new SimulationEngine(scenario());
    const g = e.laneGraph;
    let overlaps = 0;
    let redRuns = 0;
    let speedSum = 0;
    let n = 0;
    const prevFront = new Map<number, { el: number; s: number }>();
    const steps = 180 * PHYSICS_HZ;
    for (let i = 0; i < steps; i++) {
      e.fixedStep();
      for (const a of e.traffic.agents) {
        if (a.park) {
          prevFront.delete(a.id);
          continue;
        }
        const el = g.el(a.el);
        const front = a.s + a.length / 2;
        const prev = prevFront.get(a.id);
        if (el.kind === 'lane' && el.approach?.signalGroup && el.stopS !== undefined && prev && prev.el === a.el) {
          const crossed = prev.s < el.stopS && front >= el.stopS;
          const aspect = e.signals.get(el.approach.intersectionId)!.aspect(el.approach.signalGroup, e.simTime);
          if (crossed && aspect === 'red' && a.yellowDecision !== 'go') redRuns++;
        }
        prevFront.set(a.id, { el: a.el, s: front });
      }
      if (i % 12 === 0) {
        // Cars in car parks (parked or manoeuvring) are not part of the flow on the road.
        const ag = e.traffic.agents.filter((x) => !x.park);
        for (let x = 0; x < ag.length; x++) {
          speedSum += ag[x].v;
          n++;
          for (let y = x + 1; y < ag.length; y++) {
            if (Math.abs(ag[x].pose.x - ag[y].pose.x) > 6 || Math.abs(ag[x].pose.z - ag[y].pose.z) > 6) continue;
            if (obbVsObb(box(ag[x]), box(ag[y]))) overlaps++;
          }
        }
      }
    }
    expect(redRuns).toBe(0);
    expect(speedSum / n).toBeGreaterThan(3); // traffic flows (> ~11 km/h average incl. stops)
    // Overlap samples across 39 cars × 1800 checks; a handful at merges is tolerated.
    expect(overlaps).toBeLessThan(30);
  });

  it('comes to a full stop at 止まれ lines before entering', () => {
    const e = new SimulationEngine(scenario());
    const g = e.laneGraph;
    const minSpeedNearLine = new Map<number, number>();
    let entries = 0;
    let violations = 0;
    for (let i = 0; i < 150 * PHYSICS_HZ; i++) {
      const before = e.traffic.agents.map((a) => ({ el: a.el }));
      e.fixedStep();
      e.traffic.agents.forEach((a, idx) => {
        const prevEl = g.el(before[idx].el);
        const el = g.el(a.el);
        if (prevEl.kind === 'lane' && prevEl.approach?.control === 'stop') {
          const toLine = (prevEl.stopS ?? 0) - a.s - a.length / 2;
          if (el.id === prevEl.id && toLine < 4) minSpeedNearLine.set(a.id, Math.min(minSpeedNearLine.get(a.id) ?? Infinity, a.v));
          if (el.kind === 'connector') {
            entries++;
            if ((minSpeedNearLine.get(a.id) ?? Infinity) > 0.35) violations++;
            minSpeedNearLine.delete(a.id);
          }
        }
      });
    }
    expect(entries).toBeGreaterThan(0);
    expect(violations).toBe(0);
  });

  it('stops behind the participant car when it blocks the lane', () => {
    // Participant parked in the eastbound kerb lane of Main Road.
    const e = new SimulationEngine(scenario({ traffic: { ...FREE_DRIVE.traffic, density: 'high' }, spawn: { position: { x: -100, z: -4.875 }, yaw: Math.PI / 2 } }));
    let minGap = Infinity;
    for (let i = 0; i < 120 * PHYSICS_HZ; i++) {
      e.fixedStep();
      for (const a of e.traffic.agents) {
        if (Math.abs(a.pose.z + 4.875) < 0.5 && a.pose.x < -100 && a.pose.x > -130) {
          minGap = Math.min(minGap, -100 - a.pose.x - a.length / 2 - 2.2);
        }
      }
    }
    expect(e.collisionCount).toBe(0);
    if (Number.isFinite(minGap)) expect(minGap).toBeGreaterThan(0.3);
  });
});

describe('traffic mix', () => {
  it('is a mix of cars and two-wheelers on the driving-school course too, whatever the player rides', async () => {
    const { isTwoWheel } = await import('../src/simulation/traffic/TrafficSystem');
    const e = new SimulationEngine({ ...FREE_DRIVE, mapId: 'jp-school-01', vehicleId: 'bicycle', traffic: { ...FREE_DRIVE.traffic, density: 'high' } });
    const styles = e.traffic.agents.map((a) => a.style);
    const two = styles.filter(isTwoWheel).length;
    expect(styles.length).toBeGreaterThan(4);
    expect(two).toBeGreaterThan(0);
    expect(styles.length - two).toBeGreaterThan(styles.length * 0.5);
  });

  it('always has a bus and a truck in town, and buses serve bus stops', () => {
    const e = new SimulationEngine(scenario());
    const styles = e.traffic.agents.map((a) => a.style);
    for (const s of ['bus', 'truck', 'minibus']) expect(styles).toContain(s);
    const served = new Set<number>();
    for (let i = 0; i < 400 * PHYSICS_HZ && !served.size; i++) {
      e.fixedStep();
      for (const a of e.traffic.agents) if (a.stopServed !== undefined) served.add(a.id);
    }
    expect(served.size).toBeGreaterThan(0);
  });

  it('keeps buses and trucks off the driving-school course', () => {
    const e = new SimulationEngine(scenario({ mapId: 'jp-school-01', spawn: undefined }));
    for (const a of e.traffic.agents) expect(['bus', 'truck', 'minibus']).not.toContain(a.style);
  });
});

describe('following distance of AI drivers (車間距離)', () => {
  it('every driver keeps at least two seconds behind the player at a steady speed, more in rain', () => {
    const gapBehind = (weather: 'clear' | 'rain', kmh: number) => {
      const e = new SimulationEngine(scenario({ environment: { timeOfDay: 'day', weather } }));
      const lane = e.laneGraph.elements.find((l) => l.kind === 'lane' && l.length > 75)!;
      const T = e.traffic as unknown as { decide(a: TrafficAgent, c: unknown): number; graph: typeof e.laneGraph; onEl: Map<number, TrafficAgent[]> };
      const a = e.traffic.agents.find((x) => x.style === 'sedan' || x.style === 'hatch' || x.style === 'kei')!;
      T.onEl.clear();
      const v = kmh / 3.6;
      Object.assign(a, { el: lane.id, s: 10, v, planned: null, stunned: 0, park: undefined });
      // The gap at which the driver neither speeds up nor slows down is the one they keep.
      for (let gap = 3; gap < 70; gap += 0.5) {
        const p = samplePolyline(lane, 10 + a.length / 2 + gap + 2);
        a.pose.x = samplePolyline(lane, 10).x;
        a.pose.z = samplePolyline(lane, 10).z;
        const player = { pos: { x: p.x, z: p.z }, yaw: p.yaw, speed: v, length: 4, width: 1.7, inIntersection: null };
        if (T.decide(a, { simTime: 0, signals: e.signals, player, hazards: [], walkers: [] }) >= 0) return gap / v;
      }
      return Infinity;
    };
    expect(gapBehind('clear', 25)).toBeGreaterThan(2);
    expect(gapBehind('clear', 25)).toBeLessThan(5);
    expect(gapBehind('rain', 25)).toBeGreaterThan(gapBehind('clear', 25));
  });
});

describe('AI vehicles drive forwards', () => {
  it.each(['jp-urban-01', 'jp-school-01', 'jp-city-01', 'jp-country-01'])('on %s, except when backing out of a parking space', (mapId) => {
    const e = new SimulationEngine(scenario({ mapId, spawn: undefined }));
    const wrong = new Map<string, number>();
    const last = e.traffic.agents.map((a) => ({ ...a.pose }));
    for (let i = 0; i < 90 * PHYSICS_HZ; i++) {
      e.fixedStep();
      if (i % 12) continue;
      e.traffic.agents.forEach((a, k) => {
        const p = last[k];
        const dx = a.pose.x - p.x;
        const dz = a.pose.z - p.z;
        const d = Math.hypot(dx, dz);
        if (d > 0.05 && d < 5 && !a.park && (dx * Math.sin(a.pose.yaw) + dz * Math.cos(a.pose.yaw)) / d < 0) wrong.set(`${k} ${a.style} ${e.laneGraph.elements[a.el].kind}`, (wrong.get(`${k} ${a.style} ${e.laneGraph.elements[a.el].kind}`) ?? 0) + 1);
        last[k] = { ...a.pose };
      });
    }
    expect([...wrong]).toEqual([]);
  });
});

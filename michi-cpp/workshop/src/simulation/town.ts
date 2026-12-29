import { CourseGeometry } from './course/CourseGeometry';
import { MAPS } from './maps/registry';
import { RoadNetwork } from './maps/RoadNetwork';
import type { MapDef } from './maps/types';
import { Walkways } from './pedestrians/Walkways';
import { PushButtonSignal } from './traffic-lights/PushButtonSignal';
import { SignalController } from './traffic-lights/SignalController';
import { LaneGraph } from './traffic/LaneGraph';
import { generateLayout, type WorldLayout } from './world/layout';

/** One finished map: its roads, junctions, lights, buildings and the ways of cars and people. The game reads this. */
export class Town {
  readonly map: MapDef;
  readonly network: RoadNetwork;
  readonly course: CourseGeometry;
  readonly layout: WorldLayout;
  readonly signals = new Map<string, SignalController>();
  readonly laneGraph: LaneGraph;
  readonly walkways: Walkways;

  constructor(id: string) {
    const map = MAPS[id];
    if (!map) throw new Error(`Unknown map ${id}`);
    this.map = map;
    this.network = new RoadNetwork(map);
    this.course = new CourseGeometry(map);
    this.layout = generateLayout(this.network, map.dressingSeed);
    for (const ix of map.intersections) if (ix.control === 'signal' && ix.signalTiming) this.signals.set(ix.id, new SignalController(ix.id, ix.signalTiming));
    for (const c of this.network.crosswalks) if (c.pushButton) this.signals.set(c.id, new PushButtonSignal(c.id));
    this.laneGraph = new LaneGraph(this.network);
    this.walkways = new Walkways(this.network);
    // The poles of the pedestrian lights are solid.
    for (const link of this.walkways.links) {
      if (!link.signal) continue;
      for (let e = 0; e < 2; e++) this.layout.obstacles.insert('signal_pole', { kind: 'circle', center: Walkways.signalPolePos(link, e), radius: 0.12 });
    }
  }
}

import { withCrossings } from '../world/railway';
import { corner as cornerLights } from './junctions';
import type { IntersectionDef, MapDef, RoadDef, RoadKind } from './types';

/**
 * Map 3: "Minato Chuo", a fictional Japanese city centre: wide avenues between glass towers, signals at
 * every junction, buses, taxis and crowds.
 *
 * A grid of seven avenues by six streets (north = −Z, east = +X), with the wide Minato river between the centre
 * and the Mukōjima district, and a canal in the south. Add to the end of X / Z to stretch the city;
 * roads and junctions are generated from them.
 */
const X = [-240, -120, 0, 120, 240, 360, 480];
const Z = [-200, -100, 0, 100, 200, 300];
const X_NAMES = ['Hama-dōri', 'Kawabata-dōri', 'Chūō-dōri (Central Avenue)', 'Ginkgo Street', 'Kaigan-dōri', 'Mukōjima Street', 'Wangan-dōri (Bay Avenue)'];
const Z_NAMES = ['Kita-dōri', 'Honchō Street', 'Minato-dōri (Grand Avenue)', 'Eki-mae Street', 'Minami-dōri', 'Unga Street'];

const node = (xi: number, zi: number) => `n${xi}${zi}`;
/** The even lines of the grid are avenues, the odd ones narrower streets. */
const kindOf = (i: number): RoadKind => (i % 2 ? 'collector' : 'arterial');

function road(id: string, name: string, from: string, to: string, kind: RoadKind, lanes: number): RoadDef {
  const avenue = kind === 'arterial';
  return {
    id, name, from, to, kind,
    lanesPerDirection: lanes,
    laneWidth: 3.25,
    shoulderWidth: 0.75,
    sidewalkWidth: avenue ? 5 : 4,
    speedLimitKmh: avenue ? 50 : 40,
    ...(name.includes('Grand Avenue') ? { busy: 3 } : name.includes('Central Avenue') ? { busy: 2 } : {}),
    centreLine: avenue ? 'yellow-solid' : 'white-dashed',
  };
}

/** 立体交差: at these junctions the street passes over the other one instead of meeting it: drive up and over. */
const OVER = new Set(['n21', 'n23', 'n14', 'n34']);

const roads: RoadDef[] = [];
const intersections: IntersectionDef[] = [];
/** The busiest crossing stops every car so that people can cross on all sides (歩車分離式); others have arrows under the lamps. */
const ARROWS = new Set(['n42', 'n11', 'n12', 'n33', 'n54', 'n20', 'n62', 'n02', 'n04', 'n25']); // six lamps; five at the T-junctions, the last five here
const RIGHT = new Set(['n24', 'n31', 'n51', 'n52', 'n13', 'n53']); // four lamps: only →
const special = (id: string) => (id === 'n22' ? { rightArrow: 0, scramble: 22 } : ARROWS.has(id) ? { arrows: true, rightArrow: 5 } : RIGHT.has(id) ? { rightArrow: 5 } : {});
Z.forEach((z, zi) => {
  X.forEach((x, xi) => {
    if (xi + 1 < X.length) roads.push(road(`h${zi}${xi}`, Z_NAMES[zi], node(xi, zi), node(xi + 1, zi), kindOf(zi), zi === 2 ? 3 : zi % 2 ? 1 : 2));
    if (zi + 1 < Z.length) roads.push(road(`v${xi}${zi}`, X_NAMES[xi], node(xi, zi), node(xi, zi + 1), kindOf(xi), xi % 2 ? 1 : 2));
    const corner = (xi === 0 || xi === X.length - 1) && (zi === 0 || zi === Z.length - 1);
    if (corner) {
      intersections.push(cornerLights(node(xi, zi), x, z, [`h${zi}${xi ? xi - 1 : 0}`, `v${xi}${zi ? zi - 1 : 0}`], xi * 7 + zi * 3));
      return;
    }
    const big = xi % 2 === 0 && zi % 2 === 0;
    intersections.push({
      id: node(xi, zi),
      position: { x, z },
      control: 'signal',
      signalGroupA: [`h${zi}${xi - 1}`, `h${zi}${xi}`].filter((id) => id[2] !== '-' && Number(id.slice(2)) >= 0 && Number(id.slice(2)) < X.length - 1),
      // A loose green wave along the avenues.
      signalTiming: { greenA: zi === 2 ? 28 : 20, greenB: 18, yellow: 3, allRed: 2, offset: (xi * 9 + zi * 14) % 50, ...(big ? { rightArrow: 5 } : {}), ...special(node(xi, zi)) },
      crosswalks: true,
    });
  });
});

for (const id of OVER) {
  const [xi, zi] = [Number(id[1]), Number(id[2])];
  const join = (a: string, b: string, more: Partial<RoadDef>) => {
    const [p, q] = [a, b].map((k) => roads.find((r) => r.id === k)!);
    Object.assign(p, { to: q.to }, more);
    roads.splice(roads.indexOf(q), 1);
    for (const i of intersections) if (i.signalGroupA?.includes(b)) i.signalGroupA = i.signalGroupA.map((k) => (k === b ? a : k));
  };
  join(`h${zi}${xi - 1}`, `h${zi}${xi}`, { busy: 2, over: { h: 5.6, up0: 22, up1: 100, down0: 140, down1: 218 } });
  join(`v${xi}${zi - 1}`, `v${xi}${zi}`, {});
  intersections.splice(intersections.findIndex((i) => i.id === id), 1);
}


export const MEGA_CITY_MAP: MapDef = withCrossings({
  id: 'jp-city-01',
  style: 'city',
  name: 'City centre (Minato Chuo)',
  trafficScale: 3.2,
  pedestrianScale: 1.6,
  heavyShare: 0.14,
  bounds: { min: { x: -310, z: -270 }, max: { x: 550, z: 370 } },
  rivers: [
    { axis: 'z', at: 300, width: 28, name: 'Minato River', nameJa: 'みなと川' },
    { axis: 'x', at: 250, width: 10, to: 286, name: 'Unga Canal', nameJa: '運河' },
  ],
  junctionFlare: 2,
  bendRadius: 9,
  intersections,
  roads,
  // On the ground through the north; a ring on a viaduct round Mukōjima, and the Shinkansen on its viaduct in the south.
  railways: [
    { path: [[-385, -235], [625, -235], [625, -150], [-385, -150]], radius: 42, double: true, kmh: 46, trains: 3 },
    { path: [[265, -50], [420, -50], [420, 150], [265, 150]], radius: 60, double: true, deck: 9, kmh: 60, trains: 2 },
    { path: [[-280, 150], [180, 150], [180, 335], [-280, 335]], radius: 70, double: true, deck: 10.8, kmh: 85, trains: 2 },
  ],
  railLinks: [
    { path: [[110, 148], [170, 148], [230, 152], [325, 152]], radius: 300, deck: 9.9 },
    { path: [[360, -52], [627, -52], [627, -192]], radius: 60, deck: 9, ramp: { after: 145, before: 25 } },
  ],
  midblockCrosswalks: [],
  reserved: [
    { id: 'station', min: { x: 14, z: 16 }, max: { x: 110, z: 74 } },
    { id: 'tower_park', min: { x: -106, z: -84 }, max: { x: -14, z: -17 } },
    { id: 'city_parking', min: { x: 130, z: 15.6 }, max: { x: 224, z: 40 } },
  ],
  zones: [],
  places: [
    { id: 'station', name: 'Minato Chuo Station', nameJa: 'みなと中央駅', position: { x: 60, z: 8.125 }, roadId: 'h22' },
    { id: 'tower', name: 'Minato Sky Tower', nameJa: 'みなとスカイタワー', position: { x: -60, z: -8.125 }, roadId: 'h21' },
    { id: 'city_parking', name: 'Central car park', nameJa: '中央駐車場', position: { x: 176, z: 8.125 }, roadId: 'h23' },
    { id: 'business', name: 'Business district (north)', nameJa: 'ビジネス街（北）', position: { x: 60, z: -195.125 }, roadId: 'h02' },
    { id: 'harbour', name: 'Kaigan-dōri (harbour side)', nameJa: '海岸通り', position: { x: 244.875, z: 50 }, roadId: 'v42' },
    { id: 'mukojima', name: 'Mukōjima district', nameJa: '向島', position: { x: 420, z: -98.375 }, roadId: 'h15' },
    { id: 'great_bridge', name: 'Minato Bridge', nameJa: 'みなと大橋', position: { x: 300, z: -8.125 }, roadId: 'h24' },
    { id: 'canal', name: 'Canal side', nameJa: '運河沿い', position: { x: 60, z: 298.375 }, roadId: 'h52' },
    { id: 'line', name: 'Level crossings (north)', nameJa: '北の踏切', position: { x: 118.375, z: -128 }, roadId: 'v30' },
    { id: 'old_town', name: 'Honchō Street', nameJa: '本町通り', position: { x: -180, z: -98.375 }, roadId: 'h10' },
    { id: 'south', name: 'Minami-dōri', nameJa: '南通り', position: { x: 420, z: 195.125 }, roadId: 'h45' },
  ],
  spawn: { position: { x: -90, z: -8.125 }, yaw: Math.PI / 2 },
  nightlife: [{ min: { x: -236, z: -196 }, max: { x: -124, z: -4 } }, { min: { x: 124, z: -196 }, max: { x: 236, z: -104 } }],
  dressingSeed: 20261224,
});

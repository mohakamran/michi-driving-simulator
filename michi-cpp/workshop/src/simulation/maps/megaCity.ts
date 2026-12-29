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

/** 立体交差: at these junctions the street passes over Chūō-dōri instead of meeting it. */
const OVER = new Set(['n21', 'n23']);

const roads: RoadDef[] = [];
const intersections: IntersectionDef[] = [];
/** The busiest crossing stops every car so that people can cross on all sides (歩車分離式); four others have ← ↑ → arrows. */
const special = (id: string) => (id === 'n22' ? { rightArrow: 0, scramble: 22 } : ['n42', 'n24', 'n20', 'n62'].includes(id) ? { arrows: true } : {});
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

/** z of the railway: it crosses all seven avenues twice, between Minami-dōri and the canal and south of Kita-dōri. */
const RAIL_Z = 230;
const RAIL_N = -150;

export const MEGA_CITY_MAP: MapDef = {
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
  railway: { lines: [RAIL_N, RAIL_Z], out: 95, radius: 70, double: true, kmh: 62, trains: 3 },
  railCrossings: X.flatMap((_, xi) => [
    { id: `line${xi}`, roadId: `v${xi}4`, s: RAIL_Z - 200, width: 10 },
    { id: `north${xi}`, roadId: `v${xi}0`, s: RAIL_N + 200, width: 10 },
  ]),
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
    { id: 'line', name: 'Level crossings (south)', nameJa: '南の踏切', position: { x: 120, z: 214 }, roadId: 'v34' },
    { id: 'old_town', name: 'Honchō Street', nameJa: '本町通り', position: { x: -180, z: -98.375 }, roadId: 'h10' },
    { id: 'south', name: 'Minami-dōri', nameJa: '南通り', position: { x: -60, z: 195.125 }, roadId: 'h41' },
  ],
  spawn: { position: { x: -90, z: -8.125 }, yaw: Math.PI / 2 },
  dressingSeed: 20261224,
};

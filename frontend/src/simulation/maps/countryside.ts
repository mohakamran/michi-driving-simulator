import type { MapDef, RoadDef } from './types';

/**
 * Map 4: "Midorisato", a fictional farming valley with light traffic (north = −Z, east = +X):
 *
 *   NW ─────────NA────────────NB───────────────────────NE     prefectural ring road, 40 km/h
 *   │    river   │ farm lane   │ village street        │
 *   W ══════════ A ═══════════ B ══════════ C ═════════ E     national road, 50 km/h
 *   │    river                 │ village    │ farm lane │
 *   ┼ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─ ─┼─ ─ railway ┼ ─ ─ ─ ─ ─ ┼    level crossings (踏切): always stop
 *   SW ────────────────────────SB───────────SC──────────SE
 *
 * The farm lanes have no centre line and no speed sign: since 1 September 2026 the legal limit there is 30 km/h.
 */
const national = (id: string, from: string, to: string): RoadDef => ({
  id, from, to, name: 'Kokudō 512 (national road)', kind: 'collector', lanesPerDirection: 1, laneWidth: 3.25, shoulderWidth: 0.75, sidewalkWidth: 2.6, speedLimitKmh: 50, centreLine: 'yellow-solid',
});
const ring = (id: string, from: string, to: string): RoadDef => ({
  id, from, to, name: 'Kendō 27 (prefectural road)', kind: 'collector', lanesPerDirection: 1, laneWidth: 3, shoulderWidth: 0.5, sidewalkWidth: 2.6, speedLimitKmh: 40, centreLine: 'white-dashed',
});
const lane = (id: string, from: string, to: string, name: string): RoadDef => ({
  id, from, to, name, kind: 'residential', lanesPerDirection: 1, laneWidth: 2.6, shoulderWidth: 0.4, sidewalkWidth: 2.4, speedLimitKmh: 30, centreLine: 'none',
});

/** z of the single-track railway. */
const RAIL_Z = 120;

export const COUNTRYSIDE_MAP: MapDef = {
  id: 'jp-country-01',
  style: 'country',
  name: 'Countryside (Midorisato)',
  trafficScale: 0.5,
  pedestrianScale: 0.45,
  heavyShare: 0.3,
  bounds: { min: { x: -350, z: -250 }, max: { x: 350, z: 250 } },
  junctionFlare: 1.5,
  bendRadius: 9,
  river: { x: -230, width: 14, name: 'Midori River', nameJa: 'みどり川' },
  railZ: RAIL_Z,
  villages: [
    { x: 0, z: 25, r: 78 },
    { x: 0, z: -200, r: 45 },
    { x: 140, z: 200, r: 50 },
  ],
  intersections: [
    {
      id: 'B', position: { x: 0, z: 0 }, control: 'signal', signalGroupA: ['nat_ab', 'nat_bc'],
      signalTiming: { greenA: 28, greenB: 14, yellow: 3, allRed: 2, offset: 0 }, crosswalks: true,
    },
    { id: 'W', position: { x: -300, z: 0 }, control: 'stop', stopRoads: ['nat_w'] },
    { id: 'A', position: { x: -160, z: 0 }, control: 'stop', stopRoads: ['farm_a'] },
    { id: 'C', position: { x: 140, z: 0 }, control: 'stop', stopRoads: ['farm_c'] },
    { id: 'E', position: { x: 300, z: 0 }, control: 'stop', stopRoads: ['nat_e'] },
    { id: 'NA', position: { x: -160, z: -200 }, control: 'stop', stopRoads: ['farm_a'] },
    { id: 'NB', position: { x: 0, z: -200 }, control: 'stop', stopRoads: ['vil_n'] },
    { id: 'SB', position: { x: 0, z: 200 }, control: 'stop', stopRoads: ['vil_s'] },
    { id: 'SC', position: { x: 140, z: 200 }, control: 'stop', stopRoads: ['farm_c'] },
    { id: 'NW', position: { x: -300, z: -200 }, control: 'none' },
    { id: 'NE', position: { x: 300, z: -200 }, control: 'none' },
    { id: 'SW', position: { x: -300, z: 200 }, control: 'none' },
    { id: 'SE', position: { x: 300, z: 200 }, control: 'none' },
  ],
  roads: [
    national('nat_w', 'W', 'A'),
    national('nat_ab', 'A', 'B'),
    national('nat_bc', 'B', 'C'),
    national('nat_e', 'C', 'E'),
    ring('r_n1', 'NW', 'NA'),
    ring('r_n2', 'NA', 'NB'),
    ring('r_n3', 'NB', 'NE'),
    ring('r_s1', 'SW', 'SB'),
    ring('r_s2', 'SB', 'SC'),
    ring('r_s3', 'SC', 'SE'),
    ring('r_w1', 'NW', 'W'),
    ring('r_w2', 'W', 'SW'),
    ring('r_e1', 'NE', 'E'),
    ring('r_e2', 'E', 'SE'),
    lane('farm_a', 'NA', 'A', 'Tanbo Lane (farm road)'),
    lane('vil_n', 'NB', 'B', 'Yamamichi (village lane)'),
    lane('vil_s', 'B', 'SB', 'Mura no Michi (village street)'),
    lane('farm_c', 'C', 'SC', 'Kajuen Lane (orchard road)'),
  ],
  railCrossings: [
    { id: 'rail_w', roadId: 'r_w2', s: RAIL_Z, width: 6 },
    { id: 'rail_v', roadId: 'vil_s', s: RAIL_Z, width: 6 },
    { id: 'rail_c', roadId: 'farm_c', s: RAIL_Z, width: 6 },
    { id: 'rail_e', roadId: 'r_e2', s: RAIL_Z, width: 6 },
  ],
  midblockCrosswalks: [],
  reserved: [
    { id: 'michi_no_eki', min: { x: 20, z: 6.5 }, max: { x: 104, z: 62 } },
    { id: 'shrine', min: { x: -62, z: -62 }, max: { x: -12, z: -8 } },
    { id: 'greenhouses', min: { x: -150, z: 10 }, max: { x: -94, z: 58 } },
  ],
  zones: [],
  places: [
    { id: 'michi_no_eki', name: 'Roadside station Midorisato', nameJa: '道の駅 みどり里', position: { x: 62, z: 1.625 }, roadId: 'nat_bc' },
    { id: 'shrine', name: 'Village shrine', nameJa: '村の神社', position: { x: -37, z: -1.625 }, roadId: 'nat_ab' },
    { id: 'greenhouses', name: 'Strawberry greenhouses', nameJa: 'いちごハウス', position: { x: -122, z: 1.625 }, roadId: 'nat_ab' },
    { id: 'north_hamlet', name: 'Kita hamlet', nameJa: '北集落', position: { x: 30, z: -198.5 }, roadId: 'r_n3' },
    { id: 'south_hamlet', name: 'Minami hamlet', nameJa: '南集落', position: { x: 180, z: 198.5 }, roadId: 'r_s3' },
    { id: 'river_bridge', name: 'Midori River bridge', nameJa: 'みどり川橋', position: { x: -210, z: -1.625 }, roadId: 'nat_w' },
  ],
  spawn: { position: { x: -120, z: -1.625 }, yaw: Math.PI / 2 },
  dressingSeed: 20261225,
};

import type { MapDef, RoadDef } from './types';

/**
 * Map 1 — "Sakuragaoka" fictional Japanese urban neighbourhood.
 *
 * Layout (north = −Z, east = +X; metres):
 *
 *            x=-150            x=0             x=+150
 *   z=-110   NW ─────ring N──── N ─────ring N──── NE
 *            │                  │ (residential)    │
 *          ring W            central St.        ring E
 *            │                  │                  │
 *   z=0      W ═══════ Main Rd ═ C ═══ Main Rd ═══ E      (C = signalised 4-way)
 *            │                  │                  │
 *          ring W            central St.        ring E
 *            │                  │                  │
 *   z=+110   SW ─────ring S──── S ─────ring S──── SE
 *
 * The outer ring forms a connected driving loop (880 m). Main Road is a
 * 4-lane arterial (50 km/h); the ring is 2-lane (40 km/h); the central street
 * is a residential "Zone 30" street (30 km/h).
 */
const arterial = (id: string, from: string, to: string): RoadDef => ({
  id,
  name: 'Sakura-dōri (Main Road)',
  from,
  to,
  kind: 'arterial',
  lanesPerDirection: 2,
  laneWidth: 3.25,
  shoulderWidth: 0.75,
  sidewalkWidth: 3.5,
  speedLimitKmh: 50,
  centreLine: 'yellow-solid',
});

const ring = (id: string, name: string, from: string, to: string): RoadDef => ({
  id,
  name,
  from,
  to,
  kind: 'collector',
  lanesPerDirection: 1,
  laneWidth: 3.0,
  shoulderWidth: 0.75,
  sidewalkWidth: 2.5,
  speedLimitKmh: 40,
  centreLine: 'white-dashed',
});

const residential = (id: string, from: string, to: string): RoadDef => ({
  id,
  name: 'Hinode-chō Street (Zone 30)',
  from,
  to,
  kind: 'residential',
  lanesPerDirection: 1,
  laneWidth: 2.75,
  shoulderWidth: 0.75,
  sidewalkWidth: 2.0,
  speedLimitKmh: 30,
  centreLine: 'white-dashed',
});

export const JAPANESE_URBAN_MAP: MapDef = {
  id: 'jp-urban-01',
  name: 'Japanese Urban Neighbourhood (Sakuragaoka)',
  bounds: { min: { x: -210, z: -170 }, max: { x: 210, z: 170 } },
  intersections: [
    {
      id: 'C',
      position: { x: 0, z: 0 },
      control: 'signal',
      signalGroupA: ['main_w', 'main_e'],
      signalTiming: { greenA: 24, greenB: 16, yellow: 3, allRed: 2, offset: 0 },
      crosswalks: true,
    },
    { id: 'N', position: { x: 0, z: -110 }, control: 'stop', stopRoads: ['cen_n'] },
    { id: 'S', position: { x: 0, z: 110 }, control: 'stop', stopRoads: ['cen_s'] },
    { id: 'W', position: { x: -150, z: 0 }, control: 'stop', stopRoads: ['main_w'] },
    { id: 'E', position: { x: 150, z: 0 }, control: 'stop', stopRoads: ['main_e'] },
    { id: 'NW', position: { x: -150, z: -110 }, control: 'none' },
    { id: 'NE', position: { x: 150, z: -110 }, control: 'none' },
    { id: 'SW', position: { x: -150, z: 110 }, control: 'none' },
    { id: 'SE', position: { x: 150, z: 110 }, control: 'none' },
  ],
  roads: [
    arterial('main_w', 'W', 'C'),
    arterial('main_e', 'C', 'E'),
    residential('cen_n', 'N', 'C'),
    residential('cen_s', 'C', 'S'),
    ring('ring_nw', 'Kita-dōri (North)', 'NW', 'N'),
    ring('ring_ne', 'Kita-dōri (North)', 'N', 'NE'),
    ring('ring_sw', 'Minami-dōri (South)', 'SW', 'S'),
    ring('ring_se', 'Minami-dōri (South)', 'S', 'SE'),
    ring('ring_wn', 'Nishi-dōri (West)', 'NW', 'W'),
    ring('ring_ws', 'Nishi-dōri (West)', 'W', 'SW'),
    ring('ring_en', 'Higashi-dōri (East)', 'NE', 'E'),
    ring('ring_es', 'Higashi-dōri (East)', 'E', 'SE'),
  ],
  midblockCrosswalks: [
    { id: 'xw_main_w', roadId: 'main_w', s: 70, width: 4 },
    { id: 'xw_cen_s', roadId: 'cen_s', s: 62, width: 3.5 },
  ],
  reserved: [
    // Convenience store + car park (south-east of the main intersection).
    { id: 'konbini', min: { x: 14, z: 9 }, max: { x: 58, z: 46 } },
    // Coin parking lot (south-west).
    { id: 'coin_parking', min: { x: -62, z: 9 }, max: { x: -30, z: 34 } },
    // Vending machine corner (north-west, on the residential street).
    { id: 'vending_corner', min: { x: -16, z: -64 }, max: { x: -5, z: -48 } },
    // Neighbourhood park (north-east block).
    { id: 'park', min: { x: 70, z: -98 }, max: { x: 130, z: -60 } },
    // Bus stop on Main Road (westbound side).
    { id: 'bus_stop', min: { x: 84, z: 9 }, max: { x: 100, z: 14 } },
    // Pedestrian footbridge (歩道橋) stairs on both Main Road sidewalks.
    { id: 'footbridge_n', min: { x: 109, z: -12 }, max: { x: 123.5, z: -7 } },
    { id: 'footbridge_s', min: { x: 109, z: 7 }, max: { x: 123.5, z: 12 } },
    // Spawn area kept clear.
    { id: 'spawn', min: { x: -140, z: 9 }, max: { x: -120, z: 14 } },
  ],
  places: [
    { id: 'konbini', name: 'HIKARI MART (convenience store)', nameJa: 'ヒカリマート', position: { x: 36, z: 4.875 }, roadId: 'main_e' },
    { id: 'coin_parking', name: 'Coin parking', nameJa: 'コインパーキング', position: { x: -46, z: 4.875 }, roadId: 'main_w' },
    { id: 'bus_stop', name: 'Sakuragaoka bus stop', nameJa: '桜ヶ丘バス停', position: { x: 92, z: 4.875 }, roadId: 'main_e' },
    { id: 'shrine', name: 'Sakuragaoka Shrine & park', nameJa: '桜ヶ丘神社', position: { x: 100, z: -108.5 }, roadId: 'ring_ne' },
    { id: 'vending', name: 'Vending-machine corner', nameJa: '自販機コーナー', position: { x: -1.375, z: -56 }, roadId: 'cen_n' },
    { id: 'west_gate', name: 'Nishi-dōri (south-west)', nameJa: '西通り', position: { x: -151.5, z: 60 }, roadId: 'ring_ws' },
  ],
  // Spawn on Main Road, eastbound (−Z side, left-hand traffic), heading east.
  spawn: { position: { x: -110, z: -4.875 }, yaw: Math.PI / 2 },
  dressingSeed: 20261201,
};

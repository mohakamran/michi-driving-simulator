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
 * Phase 3 adds two Zone-30 streets: Kaede (x = −100, stop-controlled
 * crossroads with Main Road) and Momiji (x = +62, second signalised junction).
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
  sidewalkWidth: 5.0,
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
  laneWidth: 3.25,
  shoulderWidth: 0.75,
  sidewalkWidth: 4.0,
  speedLimitKmh: 40,
  centreLine: 'white-dashed',
});

const residential = (id: string, from: string, to: string, name = 'Hinode-chō Street (Zone 30)'): RoadDef => ({
  id,
  name,
  from,
  to,
  kind: 'residential',
  lanesPerDirection: 1,
  laneWidth: 3.0,
  shoulderWidth: 0.75,
  sidewalkWidth: 3.0,
  speedLimitKmh: 30,
  centreLine: 'white-dashed',
});

export const JAPANESE_URBAN_MAP: MapDef = {
  id: 'jp-urban-01',
  name: 'Japanese Urban Neighbourhood (Sakuragaoka)',
  bounds: { min: { x: -210, z: -170 }, max: { x: 210, z: 170 } },
  junctionFlare: 2,
  bendRadius: 9,
  river: { x: -132, width: 10, name: 'Sakura River', nameJa: '桜川' },
  intersections: [
    {
      id: 'C',
      position: { x: 0, z: 0 },
      control: 'signal',
      signalGroupA: ['main_wc', 'main_ec'],
      signalTiming: { greenA: 30, greenB: 18, yellow: 3, allRed: 2, offset: 0, rightArrow: 6 },
      crosswalks: true,
    },
    {
      id: 'EM',
      position: { x: 62, z: 0 },
      control: 'signal',
      signalGroupA: ['main_ec', 'main_e'],
      signalTiming: { greenA: 26, greenB: 16, yellow: 3, allRed: 2, offset: 9, rightArrow: 5 },
      crosswalks: true,
    },
    // Signals are everywhere on Japanese main roads: every junction on Main Road and both ends of
    // Central Avenue are signalised (with a loose green wave along Main Road); quiet Zone 30 streets keep 止まれ.
    {
      id: 'WM',
      position: { x: -100, z: 0 },
      control: 'signal',
      signalGroupA: ['main_w', 'main_wc'],
      signalTiming: {
        greenA: 22,
        greenB: 14,
        yellow: 3,
        allRed: 2,
        offset: 18,
      },
      crosswalks: true,
    },
    {
      id: 'N',
      position: { x: 0, z: -110 },
      control: 'signal',
      signalGroupA: ['ring_nw2', 'ring_ne'],
      signalTiming: { greenA: 20, greenB: 14, yellow: 3, allRed: 2, offset: 5 },
      crosswalks: true,
    },
    {
      id: 'S',
      position: { x: 0, z: 110 },
      control: 'signal',
      signalGroupA: ['ring_sw2', 'ring_se'],
      signalTiming: {
        greenA: 20,
        greenB: 14,
        yellow: 3,
        allRed: 2,
        offset: 12,
      },
      crosswalks: true,
    },
    {
      id: 'W',
      position: { x: -150, z: 0 },
      control: 'signal',
      signalGroupA: ['main_w'],
      signalTiming: { greenA: 18, greenB: 16, yellow: 3, allRed: 2, offset: 8 },
      crosswalks: true,
    },
    {
      id: 'E',
      position: { x: 150, z: 0 },
      control: 'signal',
      signalGroupA: ['main_e'],
      signalTiming: { greenA: 18, greenB: 16, yellow: 3, allRed: 2, offset: 3 },
      crosswalks: true,
    },
    {
      id: 'NWm',
      position: { x: -100, z: -110 },
      control: 'stop',
      stopRoads: ['nis_n'],
    },
    {
      id: 'SWm',
      position: { x: -100, z: 110 },
      control: 'stop',
      stopRoads: ['nis_s'],
    },
    {
      id: 'NEm',
      position: { x: 62, z: -110 },
      control: 'stop',
      stopRoads: ['hig_n'],
    },
    {
      id: 'SEm',
      position: { x: 62, z: 110 },
      control: 'stop',
      stopRoads: ['hig_s'],
    },
    { id: 'NW', position: { x: -150, z: -110 }, control: 'none' },
    { id: 'NE', position: { x: 150, z: -110 }, control: 'none' },
    { id: 'SW', position: { x: -150, z: 110 }, control: 'none' },
    { id: 'SE', position: { x: 150, z: 110 }, control: 'none' },
  ],
  roads: [
    arterial('main_w', 'W', 'WM'),
    arterial('main_wc', 'WM', 'C'),
    arterial('main_ec', 'C', 'EM'),
    arterial('main_e', 'EM', 'E'),
    residential('cen_n', 'N', 'C'),
    residential('cen_s', 'C', 'S'),
    residential('nis_n', 'NWm', 'WM', 'Kaede Street (Zone 30)'),
    residential('nis_s', 'WM', 'SWm', 'Kaede Street (Zone 30)'),
    residential('hig_n', 'NEm', 'EM', 'Momiji Street (Zone 30)'),
    residential('hig_s', 'EM', 'SEm', 'Momiji Street (Zone 30)'),
    ring('ring_nw', 'Kita-dōri (North)', 'NW', 'NWm'),
    ring('ring_nw2', 'Kita-dōri (North)', 'NWm', 'N'),
    ring('ring_ne', 'Kita-dōri (North)', 'N', 'NEm'),
    ring('ring_ne2', 'Kita-dōri (North)', 'NEm', 'NE'),
    ring('ring_sw', 'Minami-dōri (South)', 'SW', 'SWm'),
    ring('ring_sw2', 'Minami-dōri (South)', 'SWm', 'S'),
    ring('ring_se', 'Minami-dōri (South)', 'S', 'SEm'),
    ring('ring_se2', 'Minami-dōri (South)', 'SEm', 'SE'),
    ring('ring_wn', 'Nishi-dōri (West)', 'NW', 'W'),
    ring('ring_ws', 'Nishi-dōri (West)', 'W', 'SW'),
    ring('ring_en', 'Higashi-dōri (East)', 'NE', 'E'),
    ring('ring_es', 'Higashi-dōri (East)', 'E', 'SE'),
  ],
  midblockCrosswalks: [
    { id: 'xw_main_w', roadId: 'main_w', s: 26, width: 4, pushButton: true },
    { id: 'xw_cen_s', roadId: 'cen_s', s: 62, width: 3.5, pushButton: true },
  ],
  reserved: [
    // Convenience store + car park (south-east of the main intersection).
    { id: 'konbini', min: { x: 14, z: 9 }, max: { x: 55, z: 46 } },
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
    // Elementary school (school building + schoolyard) and the police box (交番) at the junction.
    { id: 'school', min: { x: 8, z: -102 }, max: { x: 56, z: -28 } },
    { id: 'koban', min: { x: 5, z: -26 }, max: { x: 22, z: -9 } },
    // Clinic on Main Road east.
    { id: 'clinic', min: { x: 100, z: 24 }, max: { x: 134, z: 52 } },
    // Large sites outside the ring road: warehouse store, university, general hospital.
    { id: 'warehouse', min: { x: 68, z: 116 }, max: { x: 148, z: 168 } },
    { id: 'university', min: { x: -98, z: -168 }, max: { x: -2, z: -116 } },
    { id: 'hospital', min: { x: -98, z: 116 }, max: { x: -2, z: 168 } },
    // Sakura Logistics head office (mission destination).
    { id: 'office_hq', min: { x: -90, z: 84 }, max: { x: -54, z: 104 } },
    // Spawn area kept clear.
      ],
  zones: [
    { id: 'school_zone', kind: 'school', name: 'Sakuragaoka Elementary school zone', min: { x: -6, z: -116 }, max: { x: 68, z: -8 }, speedLimitKmh: 20 },
  ],
  places: [
    { id: 'school', name: 'Sakuragaoka Elementary School', nameJa: '桜ヶ丘小学校', position: { x: 1.5, z: -60 }, roadId: 'cen_n' },
    { id: 'clinic', name: 'Sakura Internal Medicine Clinic', nameJa: 'さくら内科クリニック', position: { x: 116, z: 4.875 }, roadId: 'main_e' },
    { id: 'konbini', name: 'HIKARI MART (convenience store)', nameJa: 'ヒカリマート', position: { x: 36, z: 4.875 }, roadId: 'main_ec' },
    { id: 'coin_parking', name: 'Coin parking', nameJa: 'コインパーキング', position: { x: -46, z: 4.875 }, roadId: 'main_wc' },
    { id: 'bus_stop', name: 'Sakuragaoka bus stop', nameJa: '桜ヶ丘バス停', position: { x: 92, z: 4.875 }, roadId: 'main_e' },
    { id: 'shrine', name: 'Sakuragaoka Shrine & park', nameJa: '桜ヶ丘神社', position: { x: 100, z: -108.375 }, roadId: 'ring_ne2' },
    { id: 'vending', name: 'Vending-machine corner', nameJa: '自販機コーナー', position: { x: -1.5, z: -56 }, roadId: 'cen_n' },
    { id: 'office', name: 'Sakura Logistics head office', nameJa: '桜ロジスティクス本社', position: { x: -72, z: 108.375 }, roadId: 'ring_sw2' },
    { id: 'warehouse', name: 'KURA WAREHOUSE (warehouse store)', nameJa: '倉庫市場 KURA', position: { x: 106, z: 111.625 }, roadId: 'ring_se2' },
    { id: 'university', name: 'Sakuragaoka University', nameJa: '桜ヶ丘大学', position: { x: -50, z: -111.625 }, roadId: 'ring_nw2' },
    { id: 'hospital', name: 'Sakuragaoka General Hospital', nameJa: '桜ヶ丘総合病院', position: { x: -50, z: 111.625 }, roadId: 'ring_sw2' },
    { id: 'west_gate', name: 'Nishi-dōri (south-west)', nameJa: '西通り', position: { x: -151.625, z: 60 }, roadId: 'ring_ws' },
  ],
  // Spawn on Main Road, eastbound (−Z side, left-hand traffic), heading east.
  spawn: { position: { x: -110, z: -4.875 }, yaw: Math.PI / 2 },
  dressingSeed: 20261201,
};

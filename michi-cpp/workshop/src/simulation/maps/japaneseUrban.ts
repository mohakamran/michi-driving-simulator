import { withCrossings } from '../world/railway';
import { corner, flashing, signal } from './junctions';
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
 * Outside the ring lie the outer districts: roads at x = ±250 and z = ±190, the Higashi river (x = 200) with the
 * Momiji stream flowing into it, and wooded mountains all round.
 *
 * The inner ring forms a connected driving loop (880 m). Main Road is a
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
  busy: 2.5,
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


export const JAPANESE_URBAN_MAP: MapDef = withCrossings({
  id: 'jp-urban-01',
  name: 'Japanese Urban Neighbourhood (Sakuragaoka)',
  trafficScale: 1.5,
  pedestrianScale: 1.4,
  bounds: { min: { x: -320, z: -335 }, max: { x: 320, z: 255 } },
  // 坂の街: the northern district lies on a slope, up to 10 % steep.
  hills: [{ h: 4.2, z: [-2000, -1999, -178, -124] }],
  junctionFlare: 2,
  bendRadius: 9,
  rivers: [
    { axis: 'z', at: -132, width: 10, name: 'Sakura River', nameJa: '桜川' },
    { axis: 'z', at: 200, width: 14, name: 'Higashi River', nameJa: '東川' },
    { axis: 'x', at: 55, width: 8, from: 207, name: 'Momiji Stream', nameJa: 'もみじ川' },
  ],
  intersections: [
    {
      id: 'C',
      position: { x: 0, z: 0 },
      control: 'signal',
      signalGroupA: ['main_wc', 'main_ec'],
      signalTiming: { greenA: 28, greenB: 18, yellow: 3, allRed: 2, offset: 0, rightArrow: 6, arrows: true },
      crosswalks: true,
    },
    {
      // 歩車分離式: beside the school and the shops, everybody on foot crosses at once.
      id: 'EM',
      position: { x: 62, z: 0 },
      control: 'signal',
      signalGroupA: ['main_ec', 'main_e'],
      signalTiming: { greenA: 24, greenB: 14, yellow: 3, allRed: 2, offset: 9, scramble: 17 },
      crosswalks: true,
    },
    // Signals are everywhere on Japanese main roads: every junction on Main Road and both ends of
    // Central Avenue are signalised (with a loose green wave along Main Road). By the primary school, Momiji Street has flashing
    // signals (点滅信号) with 止まれ.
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
        offset: 18, rightArrow: 5 },
      crosswalks: true,
    },
    {
      id: 'N',
      position: { x: 0, z: -110 },
      control: 'signal',
      signalGroupA: ['ring_nw2', 'ring_ne'],
      signalTiming: { greenA: 20, greenB: 14, yellow: 3, allRed: 2, offset: 5, rightArrow: 5, arrows: true },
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
        offset: 12, rightArrow: 5, arrows: true },
      crosswalks: true,
    },
    {
      id: 'W',
      position: { x: -150, z: 0 },
      control: 'signal',
      signalGroupA: ['main_ww2', 'main_w'],
      signalTiming: { greenA: 18, greenB: 16, yellow: 3, allRed: 2, offset: 8, rightArrow: 5, arrows: true },
      crosswalks: true,
    },
    {
      id: 'E',
      position: { x: 150, z: 0 },
      control: 'signal',
      signalGroupA: ['main_e', 'main_ee'],
      signalTiming: { greenA: 18, greenB: 16, yellow: 3, allRed: 2, offset: 3, rightArrow: 5 },
      crosswalks: true,
    },
    signal('NWm', -100, -110, ['ring_nw', 'ring_nw2'], 20, 12, 16),
    signal('SWm', -100, 110, ['ring_sw', 'ring_sw2'], 20, 12, 21),
    flashing('NEm', 62, -110, ['hig_n']),
    signal('SEm', 62, 110, ['ring_se3', 'ring_se2'], 20, 12, 2),
    signal('Nq', 120, -110, ['ring_ne2', 'ring_ne3'], 20, 12, 10),
    signal('Sq', 33, 110, ['ring_se', 'ring_se3'], 20, 12, 24),
    signal('NW', -150, -110, ['link_nw2', 'ring_nw'], 18, 16, 6, 5),
    signal('NE', 150, -110, ['ring_ne3', 'link_ne'], 18, 14, 19),
    signal('SW', -150, 110, ['link_sw2', 'ring_sw'], 18, 16, 13, 5, { arrows: true }),
    signal('SE', 150, 110, ['ring_se2', 'link_se'], 18, 14, 27),
    signal('TsN', -200, -110, ['link_nw', 'link_nw2'], 18, 12, 9),
    signal('TsC', -200, 0, ['main_ww', 'main_ww2'], 22, 14, 4, 5, { arrows: true }),
    signal('TsS', -200, 110, ['link_sw', 'link_sw2'], 18, 12, 22),
    // Outer districts.
    corner('ONW', -250, -190, ['out_n1', 'out_w1'], 4),
    signal('ONw', -150, -190, ['out_n1', 'out_n2'], 20, 12, 8),
    corner('N2W', -150, -270, ['out_x1', 'out_x2'], 11),
    corner('N2Q', 120, -270, ['out_x2', 'sak_n'], 3),
    corner('ONE', 250, -190, ['out_n2', 'out_e1'], 22),
    signal('NWW', -250, -110, ['out_w1', 'out_w2'], 18, 14, 0),
    signal('WW', -250, 0, ['out_w2', 'out_w3'], 18, 16, 12, 5, { arrows: true }),
    signal('SWW', -250, 110, ['out_w3', 'out_w4'], 18, 14, 20),
    signal('NEE', 250, -110, ['out_e1', 'out_e2'], 18, 14, 7),
    signal('EE', 250, 0, ['out_e2', 'out_e3'], 18, 16, 16, 5, { arrows: true }),
    signal('SEE', 250, 110, ['out_e3', 'out_e4'], 18, 14, 25, 5, { arrows: true }),
    corner('OSW', -250, 190, ['out_s1', 'out_w4'], 9),
    signal('OSw', -150, 190, ['out_s1', 'out_s2'], 20, 12, 18),
    signal('OSq', 33, 190, ['out_s2', 'out_s3'], 20, 12, 5),
    corner('OSE', 250, 190, ['out_s3', 'out_e4'], 30),
  ],
  roads: [
    arterial('main_ww', 'WW', 'TsC'),
    arterial('main_ww2', 'TsC', 'W'),
    arterial('main_w', 'W', 'WM'),
    arterial('main_wc', 'WM', 'C'),
    arterial('main_ec', 'C', 'EM'),
    arterial('main_e', 'EM', 'E'),
    arterial('main_ee', 'E', 'EE'),
    residential('cen_n', 'N', 'C'),
    residential('cen_s', 'C', 'S'),
    residential('nis_n', 'NWm', 'WM', 'Kaede Street (Zone 30)'),
    residential('nis_s', 'WM', 'SWm', 'Kaede Street (Zone 30)'),
    residential('hig_n', 'NEm', 'EM', 'Momiji Street (Zone 30)'),
    residential('hig_s', 'EM', 'SEm', 'Momiji Street (Zone 30)'),
    ring('ring_nw', 'Kita-dōri (North)', 'NW', 'NWm'),
    ring('ring_nw2', 'Kita-dōri (North)', 'NWm', 'N'),
    ring('ring_ne', 'Kita-dōri (North)', 'N', 'NEm'),
    ring('ring_ne2', 'Kita-dōri (North)', 'NEm', 'Nq'),
    ring('ring_ne3', 'Kita-dōri (North)', 'Nq', 'NE'),
    ring('ring_sw', 'Minami-dōri (South)', 'SW', 'SWm'),
    ring('ring_sw2', 'Minami-dōri (South)', 'SWm', 'S'),
    ring('ring_se', 'Minami-dōri (South)', 'S', 'Sq'),
    ring('ring_se3', 'Minami-dōri (South)', 'Sq', 'SEm'),
    ring('ring_se2', 'Minami-dōri (South)', 'SEm', 'SE'),
    ring('ring_wn', 'Nishi-dōri (West)', 'NW', 'W'),
    ring('ring_ws', 'Nishi-dōri (West)', 'W', 'SW'),
    ring('ring_en', 'Higashi-dōri (East)', 'NE', 'E'),
    ring('ring_es', 'Higashi-dōri (East)', 'E', 'SE'),
    // Outer districts.
    ring('out_n1', 'Yamate-dōri (Hillside)', 'ONW', 'ONw'),
    // 高架橋: Yamate-dōri passes over Sakamichi Street.
    { ...ring('out_n2', 'Yamate-dōri (Hillside)', 'ONw', 'ONE'), over: { h: 5.5, up0: 178, up1: 258, down0: 282, down1: 362 } },
    ring('out_x1', 'Miharashi-dōri (Viewpoint road)', 'ONw', 'N2W'),
    ring('out_x2', 'Miharashi-dōri (Viewpoint road)', 'N2W', 'N2Q'),
    ring('out_e1', 'Kawahigashi-dōri (East bank)', 'ONE', 'NEE'),
    ring('out_e2', 'Kawahigashi-dōri (East bank)', 'NEE', 'EE'),
    ring('out_e3', 'Kawahigashi-dōri (East bank)', 'EE', 'SEE'),
    ring('out_e4', 'Kawahigashi-dōri (East bank)', 'SEE', 'OSE'),
    ring('out_s1', 'Tanbo-dōri (Paddy road)', 'OSW', 'OSw'),
    ring('out_s2', 'Tanbo-dōri (Paddy road)', 'OSw', 'OSq'),
    ring('out_s3', 'Tanbo-dōri (Paddy road)', 'OSq', 'OSE'),
    ring('out_w1', 'Kawanishi-dōri (West bank)', 'ONW', 'NWW'),
    ring('out_w2', 'Kawanishi-dōri (West bank)', 'NWW', 'WW'),
    ring('out_w3', 'Kawanishi-dōri (West bank)', 'WW', 'SWW'),
    ring('out_w4', 'Kawanishi-dōri (West bank)', 'SWW', 'OSW'),
    ring('link_nw', 'Kita-dōri (North)', 'NWW', 'TsN'),
    ring('link_nw2', 'Kita-dōri (North)', 'TsN', 'NW'),
    ring('link_sw', 'Minami-dōri (South)', 'SWW', 'TsS'),
    ring('link_sw2', 'Minami-dōri (South)', 'TsS', 'SW'),
    residential('tsu_n', 'TsN', 'TsC', 'Tsubaki Street (Zone 30)'),
    residential('tsu_s', 'TsC', 'TsS', 'Tsubaki Street (Zone 30)'),
    ring('link_ne', 'Kita-dōri (North)', 'NE', 'NEE'),
    ring('link_se', 'Minami-dōri (South)', 'SE', 'SEE'),
    ring('link_n', 'Nishi-dōri (West)', 'ONw', 'NW'),
    ring('link_s', 'Nishi-dōri (West)', 'SW', 'OSw'),
    residential('sak_n', 'N2Q', 'Nq', 'Sakamichi Street (Zone 30)'),
    residential('sak_s', 'Sq', 'OSq', 'Mizuho Street (Zone 30)'),
  ],
  // On the ground through the south; on viaducts in the west and, for the Shinkansen, from the hillside to the east bank.
  railways: [
    { path: [[-415, 80], [415, 80], [415, 222], [-415, 222]], radius: 70, double: true, kmh: 54, trains: 2 },
    { path: [[-300, -228], [-175, -228], [-175, 32], [-300, 32]], radius: 60, double: true, deck: 10.8, kmh: 58, trains: 2 },
    { path: [[30, -228], [305, -228], [305, 40], [225, 40], [225, -148], [30, -148]], radius: 41, double: true, deck: 10.8, kmh: 75, trains: 2 },
  ],
  railLinks: [
    { path: [[-235, -230], [71, -230]], radius: 60, deck: 10.8 },
    { path: [[-240, 34], [-417, 34], [-417, 150]], radius: 60, deck: 10.8, ramp: { after: 22, before: 25 } },
  ],
  midblockCrosswalks: [
    { id: 'xw_main_w', roadId: 'main_w', s: 26, width: 4, pushButton: true },
    { id: 'xw_cen_s', roadId: 'cen_s', s: 54, width: 3.5, pushButton: true },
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
    { id: 'footbridge_n', min: { x: 109, z: -12.6 }, max: { x: 123.5, z: -7 } },
    { id: 'footbridge_s', min: { x: 109, z: 7 }, max: { x: 123.5, z: 12.6 } },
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
    { id: 'line', name: 'Level crossing (Minami-dōri side)', nameJa: '桜ヶ丘の踏切', position: { x: -1.5, z: 62 }, roadId: 'cen_s' },
    { id: 'hillside', name: 'Yamate hillside (north)', nameJa: '山手（北の丘）', position: { x: -20, z: -191.625 }, roadId: 'out_n2' },
    { id: 'east_bank', name: 'Kawahigashi (east bank)', nameJa: '川東', position: { x: 248.375, z: -60 }, roadId: 'out_e2' },
    { id: 'paddies', name: 'Tanbo-dōri (south)', nameJa: '田んぼ通り', position: { x: 90, z: 191.625 }, roadId: 'out_s3' },
    { id: 'west_gate', name: 'Nishi-dōri (south-west)', nameJa: '西通り', position: { x: -151.625, z: 60 }, roadId: 'ring_ws' },
  ],
  // Spawn on Main Road, eastbound (−Z side, left-hand traffic), heading east.
  spawn: { position: { x: -110, z: -4.875 }, yaw: Math.PI / 2 },
  nightlife: [{ min: { x: -96, z: 4 }, max: { x: -64, z: 106 } }, { min: { x: 66, z: 40 }, max: { x: 116, z: 106 } }],
  dressingSeed: 20261201,
});

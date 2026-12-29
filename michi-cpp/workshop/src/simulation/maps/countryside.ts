import { withCrossings } from '../world/railway';
import { flashing, signal } from './junctions';
import type { MapDef, RoadDef } from './types';

/**
 * Map 4: "Midorisato", a fictional farming valley under the mountains, with light traffic (north = −Z, east = +X):
 *
 *            PW ═════════ mountain pass (峠) ═════════PE              climbs to 14 m, up and down over two crests
 *             │                                      │
 *   MW ────────MA ──────── (tunnel) ───────────ME ────MEE    mountain road, 40 km/h
 *   │    river  │ ~~~~~~~~~~ stream ~~~~~~~~~~~~│       │
 *   NW ─────────NA────────────NB─────────NC────NE ─────NEE   prefectural ring road, 40 km/h
 *   ┼ ─ ─ ─ ─ ─ ┼ ─ ─ ─ ─ ─ ─ ┼─ railway ┼ ─ ─ ─┼ ─ ─ ─ ┼    it is a loop: its two ends meet outside the map
 *   W ══════════ A ═══════════ B ═══════ C ════ E ═════ EE   national road, 50 km/h
 *   │    river  │             │ village  │ farm │ river │
 *   ┼ ─ ─ ─ ─ ─ ┼ ─ ─ ─ ─ ─ ─ ┼─ railway ┼ ─ ─ ─┼ ─ ─ ─ ┼    level crossings (踏切): always stop
 *   SW ─────────SA────────────SB─────────SC────SE ─────SEE
 *
 * The farm lanes have no centre line and no speed sign: since 1 September 2026 the legal limit there is 30 km/h.
 */
const national = (id: string, from: string, to: string): RoadDef => ({
  id, from, to, name: 'Kokudō 512 (national road)', kind: 'collector', lanesPerDirection: 1, laneWidth: 3.25, shoulderWidth: 0.75, sidewalkWidth: 2.6, speedLimitKmh: 50, centreLine: 'yellow-solid', busy: 2,
});
const ring = (id: string, from: string, to: string): RoadDef => ({
  id, from, to, name: 'Kendō 27 (prefectural road)', kind: 'collector', lanesPerDirection: 1, laneWidth: 3, shoulderWidth: 0.5, sidewalkWidth: 2.6, speedLimitKmh: 40, centreLine: 'white-dashed',
});
const lane = (id: string, from: string, to: string, name: string): RoadDef => ({
  id, from, to, name, kind: 'residential', lanesPerDirection: 1, laneWidth: 2.6, shoulderWidth: 0.4, sidewalkWidth: 2.4, speedLimitKmh: 30, centreLine: 'none',
});


export const COUNTRYSIDE_MAP: MapDef = withCrossings({
  id: 'jp-country-01',
  style: 'country',
  name: 'Countryside (Midorisato)',
  trafficScale: 0.75,
  pedestrianScale: 0.45,
  heavyShare: 0.3,
  bounds: { min: { x: -365, z: -510 }, max: { x: 495, z: 260 } },
  // 山道: the valley's northern side climbs to the mountain road and on to the pass, with crests on the way (8–10 % steep).
  hills: [
    { h: 7.5, z: [-2000, -1999, -315, -215] },
    { h: 6.4, z: [-2000, -1999, -430, -345] },
    { h: 4.5, x: [-135, -76, -74, -15], z: [-2000, -1999, -320, -290] },
    { h: 4.5, x: [146, 206, 220, 280], z: [-2000, -1999, -320, -290] },
    { h: 3.5, x: [0, 55, 75, 130], z: [-2000, -1999, -428, -396] },
  ],
  junctionFlare: 1.5,
  bendRadius: 9,
  rivers: [
    { axis: 'z', at: -230, width: 14, name: 'Midori River', nameJa: 'みどり川' },
    { axis: 'z', at: 365, width: 11, name: 'Ayu River', nameJa: '鮎川' },
    { axis: 'x', at: -262, width: 9, from: -223, to: 359.5, name: 'Tanigawa Stream', nameJa: '谷川' },
  ],
  tunnels: [{ roadId: 'yama_2', s0: 170, s1: 290, nameJa: 'みどりトンネル' }],
  // All on the ground: the main line round the valley (with the small Shinkansen that uses ordinary tracks, as in Akita), and
  // two local lines inside it.
  railways: [
    { path: [[-460, -150], [590, -150], [590, 165], [-460, 165]], radius: 100, double: true, kmh: 72, trains: 2 },
    { path: [[-400, -95], [-120, -95], [-80, -55], [-80, 100], [-340, 100], [-400, 40]], radius: 60, double: true, rural: true, kmh: 42, trains: 2 },
    { path: [[235, -105], [505, -105], [540, -70], [540, 102], [260, 102], [200, 42], [200, -70]], radius: 42, double: true, rural: true, kmh: 45, trains: 2 },
  ],
  railLinks: [
    { path: [[-145, -97], [-113.8, -97], [-78, -148], [-46.8, -148]], radius: 60, rural: true },
    { path: [[252, -107], [224.8, -107], [188.9, -148], [161.7, -148]], radius: 60, rural: true },
  ],
  villages: [
    { x: 0, z: 25, r: 78 },
    { x: 0, z: -200, r: 45 },
    { x: 140, z: 200, r: 50 },
    { x: 400, z: 40, r: 60 },
  ],
  intersections: [
    {
      id: 'B', position: { x: 0, z: 0 }, control: 'signal', signalGroupA: ['nat_ab', 'nat_bc'],
      signalTiming: { greenA: 28, greenB: 14, yellow: 3, allRed: 2, offset: 0, rightArrow: 5, arrows: true }, crosswalks: true,
    },
    signal('W', -300, 0, ['r_w1', 'r_w2'], 20, 14, 8, 5, { arrows: true }),
    signal('A', -160, 0, ['nat_w', 'nat_ab'], 26, 12, 14, 5, { arrows: true }),
    signal('C', 140, 0, ['nat_bc', 'nat_e'], 26, 12, 6, 5, { arrows: true }),
    signal('E', 300, 0, ['nat_e', 'nat_ee'], 24, 16, 20, 5, { arrows: true }),
    signal('EE', 430, 0, ['r_f2', 'r_f3'], 20, 14, 3, 5, { arrows: true }),
    flashing('NA', -160, -200, ['farm_a', 'r_m2']),
    signal('NB', 0, -200, ['r_n2', 'r_n3'], 22, 12, 10, 5, { arrows: true }),
    flashing('NC', 140, -200, ['farm_c2']),
    signal('NE', 300, -200, ['r_n4', 'r_n5'], 20, 16, 17, 5, { arrows: true }),
    signal('NEE', 430, -200, ['r_f1', 'r_f2'], 20, 12, 5),
    flashing('SA', -160, 200, ['farm_a2']),
    signal('SB', 0, 200, ['r_s4', 'r_s2'], 22, 12, 1, 5, { arrows: true }),
    flashing('SC', 140, 200, ['farm_c']),
    signal('SE', 300, 200, ['r_s3', 'r_s5'], 20, 14, 12),
    signal('NW', -300, -200, ['r_m1', 'r_w1'], 20, 14, 24),
    signal('MA', -160, -330, ['yama_1', 'yama_2'], 22, 12, 7, 5, { arrows: true }),
    signal('ME', 300, -330, ['yama_2', 'yama_3'], 22, 12, 18, 5, { arrows: true }),
    // Lonely bends: flashing yellow, take care.
    flashing('PW', -160, -440),
    flashing('PE', 300, -440),
    flashing('MW', -300, -330),
    flashing('MEE', 430, -330),
    flashing('SW', -300, 200),
    flashing('SEE', 430, 200),
  ],
  roads: [
    national('nat_w', 'W', 'A'),
    national('nat_ab', 'A', 'B'),
    national('nat_bc', 'B', 'C'),
    national('nat_e', 'C', 'E'),
    ring('r_n1', 'NW', 'NA'),
    ring('r_n2', 'NA', 'NB'),
    ring('r_n3', 'NB', 'NC'),
    ring('r_n4', 'NC', 'NE'),
    ring('r_n5', 'NE', 'NEE'),
    ring('r_s1', 'SW', 'SA'),
    ring('r_s4', 'SA', 'SB'),
    ring('r_s2', 'SB', 'SC'),
    ring('r_s3', 'SC', 'SE'),
    ring('r_w1', 'NW', 'W'),
    ring('r_w2', 'W', 'SW'),
    ring('r_e1', 'NE', 'E'),
    ring('r_e2', 'E', 'SE'),
    national('nat_ee', 'E', 'EE'),
    ring('r_s5', 'SE', 'SEE'),
    ring('r_f1', 'MEE', 'NEE'),
    ring('r_f2', 'NEE', 'EE'),
    ring('r_f3', 'EE', 'SEE'),
    // Yamamichi: the mountain road, with the tunnel.
    { ...ring('yama_1', 'MW', 'MA'), name: 'Yama-dōri (mountain road)' },
    { ...ring('yama_2', 'MA', 'ME'), name: 'Yama-dōri (mountain road)' },
    { ...ring('yama_3', 'ME', 'MEE'), name: 'Yama-dōri (mountain road)' },
    { ...ring('pass_w', 'MA', 'PW'), name: 'Tōge-dōri (mountain pass)' },
    { ...ring('pass_n', 'PW', 'PE'), name: 'Tōge-dōri (mountain pass)' },
    { ...ring('pass_e', 'PE', 'ME'), name: 'Tōge-dōri (mountain pass)' },
    ring('r_m1', 'MW', 'NW'),
    lane('r_m2', 'MA', 'NA', 'Tanigawa Lane (valley road)'),
    ring('r_m3', 'ME', 'NE'),
    lane('farm_a2', 'A', 'SA', 'Tanbo Lane (farm road)'),
    lane('farm_c2', 'NC', 'C', 'Kajuen Lane (orchard road)'),
    lane('farm_a', 'NA', 'A', 'Tanbo Lane (farm road)'),
    lane('vil_n', 'NB', 'B', 'Yamamichi (village lane)'),
    lane('vil_s', 'B', 'SB', 'Mura no Michi (village street)'),
    lane('farm_c', 'C', 'SC', 'Kajuen Lane (orchard road)'),
  ],
  midblockCrosswalks: [],
  reserved: [
    { id: 'michi_no_eki', min: { x: 20, z: 6.5 }, max: { x: 104, z: 62 } },
    { id: 'shrine', min: { x: -62, z: -62 }, max: { x: -12, z: -8 } },
    { id: 'greenhouses', min: { x: -150, z: 10 }, max: { x: -94, z: 58 } },
    { id: 'tunnel_hill', min: { x: 2, z: -378 }, max: { x: 138, z: -282 } },
  ],
  zones: [],
  places: [
    { id: 'michi_no_eki', name: 'Roadside station Midorisato', nameJa: '道の駅 みどり里', position: { x: 62, z: 1.625 }, roadId: 'nat_bc' },
    { id: 'shrine', name: 'Village shrine', nameJa: '村の神社', position: { x: -37, z: -1.625 }, roadId: 'nat_ab' },
    { id: 'greenhouses', name: 'Strawberry greenhouses', nameJa: 'いちごハウス', position: { x: -122, z: 1.625 }, roadId: 'nat_ab' },
    { id: 'north_hamlet', name: 'Kita hamlet', nameJa: '北集落', position: { x: 30, z: -198.5 }, roadId: 'r_n3' },
    { id: 'south_hamlet', name: 'Minami hamlet', nameJa: '南集落', position: { x: 180, z: 198.5 }, roadId: 'r_s3' },
    { id: 'mountain_road', name: 'Mountain road (Midori Tunnel)', nameJa: '山道（みどりトンネル）', position: { x: 180, z: -331.5 }, roadId: 'yama_2' },
    { id: 'pass', name: 'Mountain pass (Tōge)', nameJa: '峠', position: { x: 70, z: -441.5 }, roadId: 'pass_n' },
    { id: 'east_hamlet', name: 'Higashi hamlet', nameJa: '東集落', position: { x: 428.5, z: 50 }, roadId: 'r_f3' },
    { id: 'river_bridge', name: 'Midori River bridge', nameJa: 'みどり川橋', position: { x: -210, z: -1.625 }, roadId: 'nat_w' },
  ],
  spawn: { position: { x: -120, z: -1.625 }, yaw: Math.PI / 2 },
  dressingSeed: 20261225,
});

import { withCrossings } from '../world/railway';
import { corner, flashing, signal } from './junctions';
import type { MapDef, RoadDef } from './types';

/**
 * Map 5: "Nakama old town", in the spirit of the streets round Nakama Station in Fukuoka: a small railway town on the
 * Onga river, with wooden townhouses (町家), white storehouses (蔵) and narrow lanes. It is not a copy of the real place
 * (north = −Z, east = +X):
 *
 *   NW ──── river ─── NA ──────────────────────── NC ──────── NE   Kita-dōri, 40 km/h
 *   │         ~        ┼ ─ ─ ─ ─ ─ main line ─ ─ ─ ┼ ─ ─ ─ ─ ─ ┼
 *   │         ~        A1 ─── A2 ─── A3 (station) ─ A4 ──────── A5  Eki-mae street, 40 km/h
 *   │         ~        │      │      ║             │           │
 *   │         ~        B1 ─── B2 ─── B3 ────────── B4          │   Kyū-Kaidō (old highway): wooden houses, 30 km/h
 *   │         ~        │      │      ║             │           │
 *   │         ~        C1 ─── C2 ─── C3 ────────── C4          │   Ura-dōri (back street), 30 km/h
 *   W ═══ bridge ═════ D1 ════════ flyover ════════════════════ E   national road, 50 km/h: Hama-sushi, 2nd STREET
 *   │         ~        │             ║                         │
 *   SW ─── bridge ──── S1 ────────── S3 ────────────────────── SE  Minami-dōri, 40 km/h
 */
const national = (id: string, from: string, to: string): RoadDef => ({
  id, from, to, name: 'Kokudō 200 (national road)', kind: 'collector', lanesPerDirection: 1, laneWidth: 3.25, shoulderWidth: 0.75, sidewalkWidth: 3.4, speedLimitKmh: 50, centreLine: 'yellow-solid', busy: 2.4,
});
const ring = (id: string, from: string, to: string, name: string): RoadDef => ({
  id, from, to, name, kind: 'collector', lanesPerDirection: 1, laneWidth: 3.1, shoulderWidth: 0.6, sidewalkWidth: 3, speedLimitKmh: 40, centreLine: 'white-dashed',
});
const lane = (id: string, from: string, to: string, name: string): RoadDef => ({
  id, from, to, name, kind: 'residential', lanesPerDirection: 1, laneWidth: 2.6, shoulderWidth: 0.4, sidewalkWidth: 2, speedLimitKmh: 30, centreLine: 'none',
});
const kaido = (id: string, from: string, to: string): RoadDef => ({ ...lane(id, from, to, 'Kyū-Kaidō (old highway)'), sidewalkWidth: 2.2, stone: true });

export const OLD_TOWN_MAP: MapDef = withCrossings({
  id: 'jp-oldtown-01',
  style: 'old',
  name: 'Old town (Nakama)',
  trafficScale: 1.1,
  pedestrianScale: 1.1,
  heavyShare: 0.22,
  bounds: { min: { x: -310, z: -250 }, max: { x: 310, z: 245 } },
  junctionFlare: 1.6,
  bendRadius: 9,
  rivers: [{ axis: 'z', at: -195, width: 28, name: 'Onga River', nameJa: '遠賀川' }],
  // The main line runs past the station; two country lines come in from the west bank and from the east.
  railways: [
    { path: [[-520, -300], [520, -300], [520, -150], [-520, -150]], radius: 60, double: true, kmh: 60, trains: 2 },
    { path: [[-520, -52], [-236, -52], [-236, 78], [-520, 78]], radius: 45, double: true, rural: true, kmh: 42, trains: 1 },
    { path: [[236, -52], [520, -52], [520, 78], [236, 78]], radius: 45, double: true, rural: true, kmh: 42, trains: 1 },
  ],
  railLinks: [
    { path: [[-460, -54], [-425, -54], [-370, -148], [-330, -148]], radius: 60, rural: true },
    { path: [[330, -148], [370, -148], [425, -54], [460, -54]], radius: 60, rural: true },
  ],
  intersections: [
    corner('NW', -280, -210, ['kita_1', 'nishi_1'], 6),
    signal('NA', -110, -210, ['kita_1', 'kita_2'], 20, 14, 4),
    signal('NC', 150, -210, ['kita_2', 'kita_3'], 20, 12, 12),
    corner('NE', 280, -210, ['kita_3', 'higashi_1'], 20),
    signal('A1', -110, -96, ['dote_1', 'dote_2'], 20, 14, 9),
    flashing('A2', -30, -96, ['yoko_1']),
    signal('A3', 60, -96, ['eki_2', 'eki_3'], 20, 16, 0, 5, { arrows: true }),
    signal('A4', 150, -96, ['eki_3', 'eki_4'], 20, 14, 15, 5),
    signal('A5', 280, -96, ['higashi_1', 'higashi_2'], 20, 14, 7),
    flashing('B1', -110, -30, ['kaido_1']),
    flashing('B2', -30, -30, ['yoko_1', 'yoko_2']),
    signal('B3', 60, -30, ['hon_1', 'hon_2'], 22, 14, 6),
    flashing('B4', 150, -30, ['kaido_3']),
    flashing('C1', -110, 40, ['ura_1']),
    flashing('C2', -30, 40, ['yoko_2']),
    signal('C3', 60, 40, ['hon_2', 'hon_3'], 22, 12, 14),
    corner('C4', 150, 40, ['ura_3', 'yoko_5'], 13),
    signal('W', -280, 120, ['nishi_1', 'nishi_2'], 20, 16, 3, 5, { arrows: true }),
    signal('D1', -110, 120, ['nat_1', 'nat_2'], 26, 14, 10, 5),
    signal('E', 280, 120, ['higashi_2', 'higashi_3'], 20, 16, 17, 5, { arrows: true }),
    corner('SW', -280, 200, ['minami_1', 'nishi_2'], 2),
    signal('S1', -110, 200, ['minami_1', 'minami_2'], 20, 12, 11),
    signal('S3', 60, 200, ['minami_2', 'minami_3'], 20, 12, 5),
    corner('SE', 280, 200, ['minami_3', 'higashi_3'], 24),
  ],
  roads: [
    ring('kita_1', 'NW', 'NA', 'Kita-dōri (North)'),
    ring('kita_2', 'NA', 'NC', 'Kita-dōri (North)'),
    ring('kita_3', 'NC', 'NE', 'Kita-dōri (North)'),
    ring('nishi_1', 'NW', 'W', 'Kendō 73 (west bank)'),
    ring('nishi_2', 'W', 'SW', 'Kendō 73 (west bank)'),
    ring('higashi_1', 'NE', 'A5', 'Kendō 61 (east side)'),
    ring('higashi_2', 'A5', 'E', 'Kendō 61 (east side)'),
    ring('higashi_3', 'E', 'SE', 'Kendō 61 (east side)'),
    ring('dote_0', 'NA', 'A1', 'Dote-dōri (embankment road)'),
    ring('dote_1', 'A1', 'B1', 'Dote-dōri (embankment road)'),
    ring('dote_2', 'B1', 'C1', 'Dote-dōri (embankment road)'),
    ring('dote_3', 'C1', 'D1', 'Dote-dōri (embankment road)'),
    ring('dote_4', 'D1', 'S1', 'Dote-dōri (embankment road)'),
    ring('eki_1', 'A1', 'A2', 'Eki-mae-dōri (station street)'),
    ring('eki_2', 'A2', 'A3', 'Eki-mae-dōri (station street)'),
    ring('eki_3', 'A3', 'A4', 'Eki-mae-dōri (station street)'),
    ring('eki_4', 'A4', 'A5', 'Eki-mae-dōri (station street)'),
    ring('hon_1', 'A3', 'B3', 'Honmachi-dōri'),
    ring('hon_2', 'B3', 'C3', 'Honmachi-dōri'),
    ring('hon_3', 'C3', 'S3', 'Honmachi-dōri'),
    kaido('kaido_1', 'B1', 'B2'),
    kaido('kaido_2', 'B2', 'B3'),
    kaido('kaido_3', 'B3', 'B4'),
    lane('ura_1', 'C1', 'C2', 'Ura-dōri (back street)'),
    lane('ura_2', 'C2', 'C3', 'Ura-dōri (back street)'),
    lane('ura_3', 'C3', 'C4', 'Ura-dōri (back street)'),
    lane('yoko_1', 'A2', 'B2', 'Kura Lane (storehouse lane)'),
    lane('yoko_2', 'B2', 'C2', 'Kura Lane (storehouse lane)'),
    lane('yoko_4', 'A4', 'B4', 'Shokunin Lane (craftsmen’s lane)'),
    lane('yoko_5', 'B4', 'C4', 'Shokunin Lane (craftsmen’s lane)'),
    lane('yoko_0', 'NC', 'A4', 'Fumikiri Lane (level-crossing lane)'),
    national('nat_1', 'W', 'D1'),
    // 高架橋: over Honmachi-dōri.
    { ...national('nat_2', 'D1', 'E'), over: { h: 5.5, up0: 80, up1: 160, down0: 180, down1: 260 } },
    ring('minami_1', 'SW', 'S1', 'Minami-dōri (South)'),
    ring('minami_2', 'S1', 'S3', 'Minami-dōri (South)'),
    ring('minami_3', 'S3', 'SE', 'Minami-dōri (South)'),
  ],
  midblockCrosswalks: [],
  reserved: [
    { id: 'station', min: { x: 14, z: -142 }, max: { x: 106, z: -103 } },
    { id: 'shrine', min: { x: -172, z: -74 }, max: { x: -117, z: -8 } },
    { id: 'pump_house', min: { x: -172, z: 20 }, max: { x: -117, z: 70 } },
  ],
  zones: [],
  places: [
    { id: 'station', name: 'Nakama Station', nameJa: '中間駅', position: { x: 30, z: -97.55 }, roadId: 'eki_2' },
    { id: 'kaido', name: 'Kyū-Kaidō (old highway)', nameJa: '旧街道', position: { x: 10, z: -31.3 }, roadId: 'kaido_2' },
    { id: 'kura', name: 'Kura Lane (storehouses)', nameJa: '蔵の小路', position: { x: -31.3, z: 10 }, roadId: 'yoko_2' },
    { id: 'hama', name: 'Hama-sushi', nameJa: 'はま寿司', position: { x: 195, z: 121.6 }, roadId: 'nat_2' },
    { id: 'second', name: '2nd STREET', nameJa: 'セカンドストリート', position: { x: 242, z: 121.6 }, roadId: 'nat_2' },
    { id: 'pump_house', name: 'Old pump house (red brick)', nameJa: '赤れんがポンプ室', position: { x: -111.55, z: 60 }, roadId: 'dote_3' },
    { id: 'shrine', name: 'Riverside shrine', nameJa: '川辺の神社', position: { x: -111.55, z: 5 }, roadId: 'dote_2' },
    { id: 'bridge', name: 'Onga River bridge', nameJa: '遠賀橋', position: { x: -195, z: 118.4 }, roadId: 'nat_1' },
    { id: 'line', name: 'Level crossing (Kita-machi)', nameJa: '北町の踏切', position: { x: 151.3, z: -165 }, roadId: 'yoko_0' },
    { id: 'west_bank', name: 'West bank', nameJa: '川西', position: { x: -281.55, z: 10 }, roadId: 'nishi_1' },
    { id: 'east_side', name: 'Higashi-machi', nameJa: '東町', position: { x: 281.55, z: 20 }, roadId: 'higashi_2' },
    { id: 'south', name: 'Minami-machi', nameJa: '南町', position: { x: 170, z: 201.55 }, roadId: 'minami_3' },
  ],
  spawn: { position: { x: -85, z: -97.55 }, yaw: Math.PI / 2 },
  nightlife: [{ min: { x: -26, z: 44 }, max: { x: 56, z: 78 } }, { min: { x: 64, z: 4 }, max: { x: 146, z: 36 } }],
  dressingSeed: 20261230,
});

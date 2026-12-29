import { withCrossings } from '../world/railway';
import { corner, flashing, signal } from './junctions';
import type { MapDef, RoadDef } from './types';
import type { Vec2 } from '../../utils/math';

/**
 * Map 2: driving-school course (場内コース) laid out like a standard Japanese 指定自動車教習所, with the small
 * town round it: an outer loop (外周), signalised crossroads, junctions with flashing signals and 止まれ, a level
 * crossing (踏切), the skill elements S字, 連続S字 (four bends), 狭いS字 (narrow), 大曲線 (wide curve), クランク,
 * 坂道 (hill start), 縦列駐車 and 方向変換, and a canal crossed on bridges. Four gates lead out to the town.
 *
 * The course (north = −Z); the town roads are at x = −250, 200, 280 and z = ±180:
 *
 *                    ↑ north gate
 *   A ───── N1(点) ── N0(点) ─────────── B        z = −90
 *   │       │(踏切)     │  S字   クランク  │
 *   │ 坂道   │          │                 │
 * ← Wm(信)─ Y(信) ──── X(信号) ─────── Em(信) →    z = 0
 *   │  校舎  │          │  縦列 / 方向変換   │
 *   D ───── S1(信) ──── S0(点) ───────── C        z = +90
 *  x=−130  −60          0 ↓ south gate   130
 */
const course = (id: string, name: string, from: string, to: string, limit: number): RoadDef => ({
  id,
  name,
  from,
  to,
  kind: limit >= 40 ? 'collector' : 'residential',
  lanesPerDirection: 1,
  laneWidth: 3.5,
  shoulderWidth: 0.5,
  sidewalkWidth: 3,
  speedLimitKmh: limit,
  centreLine: limit >= 40 ? 'white-solid' : 'white-dashed',
});

/** S-curve centreline from (x, z0) to (x, z1): `waves` left-right pairs of bends, each swinging `amp` metres out. */
function sCurve(x: number, z0: number, z1: number, amp: number, waves = 1): Vec2[] {
  const pts: Vec2[] = [];
  const n = 48 * Math.ceil(waves);
  const ease = (t: number) => {
    const c = Math.min(1, Math.max(0, t));
    return c * c * (3 - 2 * c);
  };
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    // Straight lead-in and lead-out, running smoothly into the bends.
    const u = Math.min(1, Math.max(0, (t - 0.1) / 0.8));
    pts.push({ x: x + amp * Math.sin(u * Math.PI * 2 * waves) * ease((u * waves) / 0.22) * ease(((1 - u) * waves) / 0.22), z: z0 + (z1 - z0) * t });
  }
  return pts;
}

/** Crank: two right-angle doglegs (90° left then right). */
function crank(x: number, z0: number, z1: number, jog: number): Vec2[] {
  const a = z0 + (z1 - z0) * 0.28;
  const b = z0 + (z1 - z0) * 0.72;
  return [
    { x, z: z0 },
    { x, z: a },
    { x: x + jog, z: a },
    { x: x + jog, z: b },
    { x, z: b },
    { x, z: z1 },
  ];
}


export const DRIVING_SCHOOL_MAP: MapDef = withCrossings({
  id: 'jp-school-01',
  kind: 'school',
  name: 'Driving-school course (場内コース)',
  trafficScale: 1.6,
  pedestrianScale: 1.4,
  // A canal crosses the course: the outer loop and the centre road cross it on bridges (橋). Beyond the fence
  // run the Nogawa river and a stream that flows into it.
  rivers: [
    { axis: 'z', at: -38, width: 9, name: 'Course canal', nameJa: '教習所の水路' },
    { axis: 'z', at: -190, width: 16, name: 'Nogawa River', nameJa: '野川' },
    { axis: 'x', at: 138, width: 8, from: -182, name: 'Hotaru Stream', nameJa: 'ほたる川' },
  ],
  // Wide junction mouths, and sweeping bends on the outer loop.
  // 坂道: the streets up to Yamate (east) and Okanoue (south) climb.
  hills: [{ h: 3.5, x: [212, 257, 2000, 2001], z: [-78, -22, 2000, 2001] }, { h: 3.6, z: [196, 247, 2000, 2001] }],
  junctionFlare: 3,
  bendRadius: 18,
  bounds: { min: { x: -330, z: -250 }, max: { x: 350, z: 340 } },
  campus: { min: { x: -137, z: -97 }, max: { x: 137, z: 97 } },
  intersections: [
    { id: 'X', position: { x: 0, z: 0 }, control: 'signal', signalGroupA: ['cw', 'ce'], signalTiming: { greenA: 22, greenB: 16, yellow: 3, allRed: 2, offset: 0, rightArrow: 5, arrows: true }, crosswalks: true },
    // 歩車分離式: here every car waits while people cross on all sides.
    { id: 'Y', position: { x: -60, z: 0 }, control: 'signal', signalGroupA: ['cww', 'cw'], signalTiming: { greenA: 18, greenB: 12, yellow: 3, allRed: 2, offset: 10, scramble: 13 }, crosswalks: true },
    // 点滅信号: flashing red with 止まれ for the side roads, flashing yellow for the loop.
    flashing('N0', 0, -90, ['xn', 'gate_n']),
    flashing('S0', 0, 90, ['xs', 'gate_s']),
    flashing('N1', -60, -90, ['yn']),
    // Signalised junctions on the outer loop (信号交差点), each with pedestrian crossings.
    { id: 'S1', position: { x: -60, z: 90 }, control: 'signal', signalGroupA: ['o_s1', 'o_s2'], signalTiming: { greenA: 18, greenB: 12, yellow: 3, allRed: 2, offset: 7, rightArrow: 5, arrows: true }, crosswalks: true },
    { id: 'Wm', position: { x: -130, z: 0 }, control: 'signal', signalGroupA: ['o_w1', 'o_w2'], signalTiming: { greenA: 18, greenB: 12, yellow: 3, allRed: 2, offset: 15 }, crosswalks: true },
    { id: 'Em', position: { x: 130, z: 0 }, control: 'signal', signalGroupA: ['o_e1', 'o_e2'], signalTiming: { greenA: 18, greenB: 12, yellow: 3, allRed: 2, offset: 3, rightArrow: 5, arrows: true }, crosswalks: true },
    // The sweeping corners of the loop: lights for the pedestrian crossing.
    corner('A', -130, -90, ['o_n1', 'o_w1'], 20),
    corner('B', 130, -90, ['o_n3', 'o_e1'], 5),
    corner('C', 130, 90, ['o_e2', 'o_s3'], 30),
    corner('D', -130, 90, ['o_s1', 'o_w2'], 12),
    // The town round the school.
    corner('TNW', -250, -180, ['t_n1', 't_w1'], 8),
    signal('TN', 0, -180, ['t_n1', 't_n2'], 20, 14, 4, 5, { arrows: true }),
    signal('TN2', 200, -180, ['t_n2', 't_n3'], 20, 14, 11),
    corner('TNE', 280, -180, ['t_n3', 't_f1'], 22),
    signal('TW', -250, 0, ['t_w1', 't_w2'], 20, 14, 17, 5, { arrows: true }),
    signal('TE1', 200, -90, ['t_e1', 't_e2'], 18, 12, 2, 5, { arrows: true }),
    signal('TE2', 200, 0, ['gate_e', 't_m'], 20, 16, 9, 5, { arrows: true }),
    signal('TE3', 200, 90, ['t_e3', 't_e4'], 18, 12, 14),
    signal('TF1', 280, -90, ['t_f1', 't_f2'], 18, 12, 6),
    signal('TF2', 280, 0, ['t_f2', 't_f3'], 18, 12, 19, 5, { arrows: true }),
    signal('TF3', 280, 90, ['t_f3', 't_f4'], 18, 12, 25),
    signal('TSW', -250, 180, ['t_w2', 't_v1'], 18, 12, 15),
    signal('TS', 0, 180, ['t_s1', 't_s2'], 20, 14, 1, 5, { arrows: true }),
    signal('TS2', 200, 180, ['t_s2', 't_s3'], 20, 14, 13, 5, { arrows: true }),
    signal('TSE', 280, 180, ['t_f4', 't_v4'], 18, 12, 28),
    // The new district in the south, on its slope.
    corner('TUW', -250, 270, ['t_u1', 't_v1'], 5),
    signal('TU', 0, 270, ['t_u1', 't_u2'], 20, 12, 16, 5, { arrows: true }),
    signal('TU2', 200, 270, ['t_u2', 't_u3'], 20, 12, 7),
    corner('TUE', 280, 270, ['t_u3', 't_v4'], 21),
  ],
  roads: [
    // Outer loop (外周), 40 km/h.
    course('o_n1', '外周 Outer loop', 'A', 'N1', 40),
    course('o_n2', '外周 Outer loop', 'N1', 'N0', 40),
    course('o_n3', '外周 Outer loop', 'N0', 'B', 40),
    course('o_e1', '外周 Outer loop', 'B', 'Em', 40),
    course('o_e2', '外周 Outer loop', 'Em', 'C', 40),
    course('o_s3', '外周 Outer loop', 'S0', 'C', 40),
    course('o_s2', '外周 Outer loop', 'S1', 'S0', 40),
    course('o_s1', '外周 Outer loop', 'D', 'S1', 40),
    course('o_w1', '外周 Outer loop', 'A', 'Wm', 40),
    course('o_w2', '外周 Outer loop', 'Wm', 'D', 40),
    // Inner course roads, 30 km/h.
    course('cww', '中央通り Centre road', 'Wm', 'Y', 30),
    course('cw', '中央通り Centre road', 'Y', 'X', 30),
    course('ce', '中央通り Centre road', 'X', 'Em', 30),
    course('yn', '踏切通り Crossing road', 'N1', 'Y', 30),
    course('ys', '西通り West road', 'Y', 'S1', 30),
    course('xn', '北通り North road', 'N0', 'X', 30),
    course('xs', '南通り South road', 'X', 'S0', 30),
    // Through the four gates to the town.
    course('gate_n', '北門通り North gate road', 'TN', 'N0', 30),
    course('gate_s', '南門通り South gate road', 'S0', 'TS', 30),
    course('gate_w', '西門通り West gate road', 'TW', 'Wm', 40),
    course('gate_e', '東門通り East gate road', 'Em', 'TE2', 40),
    course('t_n1', '北町通り Kitamachi Street', 'TNW', 'TN', 40),
    course('t_n2', '北町通り Kitamachi Street', 'TN', 'TN2', 40),
    course('t_n3', '北町通り Kitamachi Street', 'TN2', 'TNE', 40),
    course('t_s1', '南町通り Minamimachi Street', 'TSW', 'TS', 40),
    course('t_s2', '南町通り Minamimachi Street', 'TS', 'TS2', 40),
    course('t_s3', '南町通り Minamimachi Street', 'TS2', 'TSE', 40),
    course('t_w1', '川西通り Kawanishi Street', 'TNW', 'TW', 40),
    course('t_w2', '川西通り Kawanishi Street', 'TW', 'TSW', 40),
    course('t_e1', '東町通り Higashimachi Street', 'TN2', 'TE1', 40),
    course('t_e2', '東町通り Higashimachi Street', 'TE1', 'TE2', 40),
    course('t_e3', '東町通り Higashimachi Street', 'TE2', 'TE3', 40),
    course('t_e4', '東町通り Higashimachi Street', 'TE3', 'TS2', 40),
    course('t_f1', '山手通り Yamate Street', 'TNE', 'TF1', 40),
    course('t_f2', '山手通り Yamate Street', 'TF1', 'TF2', 40),
    course('t_f3', '山手通り Yamate Street', 'TF2', 'TF3', 40),
    course('t_f4', '山手通り Yamate Street', 'TF3', 'TSE', 40),
    course('t_u1', '丘の上通り Okanoue Street', 'TUW', 'TU', 40),
    course('t_u2', '丘の上通り Okanoue Street', 'TU', 'TU2', 40),
    course('t_u3', '丘の上通り Okanoue Street', 'TU2', 'TUE', 40),
    course('t_v1', '川西通り Kawanishi Street', 'TSW', 'TUW', 40),
    course('t_v2', '坂道通り Sakamichi Street', 'TS', 'TU', 30),
    course('t_v3', '東町通り Higashimachi Street', 'TS2', 'TU2', 40),
    course('t_v4', '山手通り Yamate Street', 'TSE', 'TUE', 40),
    course('t_m', '東門通り East gate road', 'TE2', 'TF2', 30),
    course('t_l1', '桜小路 Sakura Lane', 'TE1', 'TF1', 30),
    course('t_l2', '柳小路 Yanagi Lane', 'TE3', 'TF3', 30),
  ],
  midblockCrosswalks: [{ id: 'xw_cw', roadId: 'cw', s: 32, width: 4 }],
  // 踏切: one for practice on the course, without trains, and the real line through the north of the town.
  // The real lines, all on the ground: through the northern town, round the course, and a country line on the west bank.
  railways: [
    { path: [[-405, -232], [425, -232], [425, -146], [-405, -146]], radius: 41, double: true, kmh: 54, trains: 2 },
    { path: [[-160, -118], [170, -118], [170, 118], [-160, 118]], radius: 55, double: true, kmh: 36, trains: 2 },
    { path: [[-304, -105], [-222, -105], [-222, 150], [-304, 150]], radius: 41, double: true, rural: true, kmh: 36, trains: 1 },
  ],
  railLinks: [
    { path: [[25, -144], [45, -144], [77, -120], [97, -120]], radius: 60 },
    { path: [[-263, -107], [-288.6, -107], [-324.1, -144], [-349.7, -144]], radius: 60, rural: true },
  ],
  railCrossings: [{ id: 'rail1', roadId: 'yn', s: 45, width: 6 }],
  coursePieces: [
    { id: 'scurve', kind: 'scurve', name: 'S-curve', nameJa: 'S字', points: sCurve(40, -4.0, -86.0, 7.5), width: 4.2, speedLimitKmh: 15 },
    // 大曲線: a long, wide double bend between the centre road and the north loop (smooth steering at speed).
    { id: 'curve', kind: 'scurve', name: 'Wide curve', nameJa: '大曲線', points: sCurve(-20, -4.0, -86.0, 5.5), width: 4.6, speedLimitKmh: 20 },
    // 連続S字: four bends in a row, and 狭いS字: the narrow lane of the real test course (3.5 m).
    { id: 'slalom', kind: 'scurve', name: 'Four-bend S-curve', nameJa: '連続S字', points: sCurve(69, -4.0, -86.0, 3.6, 2), width: 4.2, speedLimitKmh: 15 },
    { id: 'narrow', kind: 'scurve', name: 'Narrow S-curve', nameJa: '狭いS字', points: sCurve(-78, -4.0, -86.0, 4.6, 1.5), width: 3.6, speedLimitKmh: 10 },
    { id: 'crank', kind: 'crank', name: 'Crank', nameJa: 'クランク', points: crank(92, -4.0, -86.0, 11), width: 4.0, speedLimitKmh: 10 },
    {
      id: 'hill',
      kind: 'hill',
      name: 'Hill start',
      nameJa: '坂道',
      points: [
        { x: -97, z: -4.0 },
        { x: -97, z: -86.0 },
      ],
      width: 4.5,
      speedLimitKmh: 20,
      hill: { rise: 2.6, up0: 12, up1: 34, down0: 50, down1: 72 },
    },
  ],
  parkingBays: [
    // 縦列駐車: bays along a practice lane, entered forward then reversed in.
    { id: 'par1', kind: 'parallel', name: 'Parallel parking 1', nameJa: '縦列駐車 1', center: { x: 40, z: 30 }, yaw: Math.PI / 2, length: 7.0, width: 2.6 },
    { id: 'par2', kind: 'parallel', name: 'Parallel parking 2', nameJa: '縦列駐車 2', center: { x: 75, z: 30 }, yaw: Math.PI / 2, length: 7.0, width: 2.6 },
    // 方向変換: reverse into a side garage.
    { id: 'gar1', kind: 'garage', name: 'Garage (reverse in) 1', nameJa: '方向変換 1', center: { x: 30, z: 70 }, yaw: 0, length: 5.8, width: 3.0 },
    { id: 'gar2', kind: 'garage', name: 'Garage (reverse in) 2', nameJa: '方向変換 2', center: { x: 60, z: 70 }, yaw: 0, length: 5.8, width: 3.0 },
    { id: 'gar3', kind: 'garage', name: 'Garage (reverse in) 3', nameJa: '方向変換 3', center: { x: 90, z: 70 }, yaw: 0, length: 5.8, width: 3.0 },
  ],
  reserved: [
    { id: 'school_building', min: { x: -125, z: 10 }, max: { x: -66, z: 84 } },
    { id: 'practice_lot', min: { x: 6, z: 6 }, max: { x: 124, z: 84 } },
    { id: 'lecture_hall', min: { x: -32, z: 38 }, max: { x: -8, z: 82 } },
    { id: 'workshop', min: { x: 8, z: -60 }, max: { x: 28, z: -26 } },
    { id: 'canteen', min: { x: 108, z: -72 }, max: { x: 122, z: -28 } },
  ],
  zones: [],
  places: [
    { id: 'school_gate', name: 'School building (校舎)', nameJa: '校舎前', position: { x: -95, z: 1.75 }, roadId: 'cww' },
    { id: 'scurve_entry', name: 'S-curve entry', nameJa: 'S字入口', position: { x: 36, z: -1.75 }, roadId: 'ce' },
    { id: 'crank_entry', name: 'Crank entry', nameJa: 'クランク入口', position: { x: 88, z: -1.75 }, roadId: 'ce' },
    { id: 'rail', name: 'Level crossing', nameJa: '踏切', position: { x: -58.25, z: -30 }, roadId: 'yn' },
    { id: 'line', name: 'Railway line (Kitamachi)', nameJa: '北町の踏切', position: { x: -1.75, z: -134 }, roadId: 'gate_n' },
    { id: 'curve_entry', name: 'Wide curve entry', nameJa: '大曲線入口', position: { x: -24, z: -1.75 }, roadId: 'cw' },
    { id: 'slalom_entry', name: 'Four-bend S-curve entry', nameJa: '連続S字入口', position: { x: 63, z: -1.75 }, roadId: 'ce' },
    { id: 'narrow_entry', name: 'Narrow S-curve entry', nameJa: '狭いS字入口', position: { x: -84, z: -1.75 }, roadId: 'cww' },
    { id: 'north_town', name: 'Kitamachi (north town)', nameJa: '北町', position: { x: 100, z: -178.25 }, roadId: 't_n2' },
    { id: 'east_town', name: 'Higashimachi (east town)', nameJa: '東町', position: { x: 201.75, z: -45 }, roadId: 't_e2' },
    { id: 'south_town', name: 'Minamimachi (south town)', nameJa: '南町', position: { x: 90, z: 178.25 }, roadId: 't_s2' },
    { id: 'hilltop', name: 'Okanoue (hill street)', nameJa: '丘の上', position: { x: 100, z: 268.25 }, roadId: 't_u2' },
    { id: 'west_bank', name: 'Nogawa west bank', nameJa: '野川の西岸', position: { x: -248.25, z: 60 }, roadId: 't_w2' },
    { id: 'bridge', name: 'Canal bridge', nameJa: '水路の橋', position: { x: -38, z: 1.75 }, roadId: 'cw' },
  ],
  spawn: { position: { x: -110, z: -1.75 }, yaw: Math.PI / 2 },
  dressingSeed: 20261202,
});

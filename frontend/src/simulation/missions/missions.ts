import { tr } from '../../i18n';
import type { Vec2 } from '../../utils/math';
import type { Density, EnvironmentConfig } from '../scenarios/types';
import type { SituationLevel } from '../situations/SituationSystem';

/**
 * Timed driving missions: reach a destination before an in-game deadline
 * while respecting mission rules. Missions are configuration; the
 * MissionTracker evaluates them from engine state and behavioural events.
 */
export interface MissionDef {
  id: string;
  /** Map the mission is played on. */
  mapId: string;
  title: string;
  titleJa: string;
  brief: string;
  briefJa: string;
  destinationId: string;
  /** Errand: park at the destination, buy these products on foot, then drive to `returnTo` (a place of the map). */
  errand?: { items: string[]; returnTo: string };
  /** In-game clock at the start, "HH:MM:SS". */
  startClock: string;
  timeLimitS: number;
  /** Reward points for arriving on time, before bonuses and deductions (default 100). */
  baseReward?: number;
  spawn: { position: Vec2; yaw: number };
  environment: EnvironmentConfig;
  traffic: Density;
  pedestrians: Density;
  /** Road situations on the way (default: a few). */
  situations?: SituationLevel;
  rules: {
    maxPenaltyPoints?: number;
    failOnCollision?: boolean;
    failOnPedestrianCollision?: boolean;
    failOnRedLight?: boolean;
  };
}

const TOWN = 'jp-urban-01';
const SCHOOL = 'jp-school-01';
const COUNTRY = 'jp-country-01';
const CITY = 'jp-city-01';

export const MISSIONS: MissionDef[] = [
  {
    id: 'first-day',
    title: 'First day at work',
    titleJa: '初出勤',
    brief: 'Your new job at Sakura Logistics starts at 08:45. Drive to the head office on Minami-dōri and arrive on time — without collecting more than 3 points.',
    briefJa: 'さくら物流での新しい仕事は8時45分から。南通りの本社まで時間内に、違反点数3点以内で到着しましょう。',
    mapId: TOWN,
    destinationId: 'office',
    startClock: '08:41:00',
    timeLimitS: 240,
    spawn: { position: { x: -110, z: -4.875 }, yaw: Math.PI / 2 },
    environment: { timeOfDay: 'day', weather: 'clear' },
    traffic: 'medium',
    pedestrians: 'medium',
    rules: { maxPenaltyPoints: 3, failOnPedestrianCollision: true },
  },
  {
    id: 'konbini-run',
    title: 'Konbini run at dusk',
    titleJa: '夕方のコンビニ',
    brief: 'Pick up dinner at HIKARI MART before the bento shelf empties.',
    briefJa: 'お弁当がなくなる前に、ひかりマートで夕食を買いましょう。',
    mapId: TOWN,
    destinationId: 'konbini',
    startClock: '17:52:00',
    timeLimitS: 210,
    spawn: { position: { x: 30, z: -111.5 }, yaw: Math.PI / 2 },
    environment: { timeOfDay: 'dusk', weather: 'clear' },
    traffic: 'medium',
    pedestrians: 'high',
    rules: { maxPenaltyPoints: 4, failOnPedestrianCollision: true },
  },
  {
    id: 'rainy-school-run',
    title: 'Rainy school run',
    titleJa: '雨の送迎',
    brief: 'Heavy rain and busy sidewalks. Get to the Sakuragaoka bus stop for 07:55 — no collisions allowed, and give way at every crossing.',
    briefJa: '大雨で歩道は混雑。7時55分までに桜ヶ丘バス停へ。衝突は禁止、横断歩道では必ず歩行者に道を譲りましょう。',
    mapId: TOWN,
    destinationId: 'bus_stop',
    startClock: '07:51:00',
    timeLimitS: 240,
    spawn: { position: { x: -151.5, z: 60 }, yaw: Math.PI },
    environment: { timeOfDay: 'day', weather: 'rain' },
    traffic: 'medium',
    pedestrians: 'high',
    rules: { maxPenaltyPoints: 2, failOnCollision: true, failOnPedestrianCollision: true },
  },
  {
    id: 'night-delivery',
    title: 'Night delivery',
    titleJa: '夜の配達',
    brief: 'Deliver a parcel to the coin-parking lot customer by 22:30. Streets are dark — watch for pedestrians.',
    briefJa: '22時30分までにコインパーキングのお客様へ荷物を届けましょう。暗い道では歩行者に注意。',
    mapId: TOWN,
    destinationId: 'coin_parking',
    startClock: '22:26:30',
    timeLimitS: 210,
    spawn: { position: { x: 120, z: 111.5 }, yaw: -Math.PI / 2 },
    environment: { timeOfDay: 'night', weather: 'clear' },
    traffic: 'low',
    pedestrians: 'medium',
    rules: { maxPenaltyPoints: 3, failOnPedestrianCollision: true },
  },
  {
    id: 'rush-hour',
    title: 'Rush hour in the fog',
    titleJa: '霧のラッシュアワー',
    brief: 'Dense traffic and fog. Reach the vending-machine corner on Hinode-chō Street by 18:15 without running a single red light.',
    briefJa: '渋滞と濃い霧。18時15分までに日の出町通りの自販機コーナーへ。信号無視は1回も許されません。',
    mapId: TOWN,
    destinationId: 'vending',
    startClock: '18:11:00',
    timeLimitS: 240,
    spawn: { position: { x: 140, z: 4.875 }, yaw: -Math.PI / 2 },
    environment: { timeOfDay: 'dusk', weather: 'fog' },
    traffic: 'high',
    pedestrians: 'medium',
    rules: { maxPenaltyPoints: 4, failOnRedLight: true, failOnPedestrianCollision: true },
  },
  {
    id: 'lunch-errand',
    mapId: TOWN,
    baseReward: 200,
    title: 'Lunch for the office',
    titleJa: 'お昼の買い出し',
    brief: 'Drive to HIKARI MART, park in its car park, get out (F), buy a lunch box and a green tea, and be back at the office on time. Fasten your seatbelt again before you drive off.',
    briefJa: 'ヒカリマートの駐車場に止めて車を降り（F）、お弁当と緑茶を買って、時間内に会社へ戻りましょう。再び乗ったら、発進前にシートベルトを忘れずに。',
    destinationId: 'konbini',
    errand: { items: ['bento', 'tea'], returnTo: 'office' },
    startClock: '11:50:00',
    timeLimitS: 480,
    spawn: { position: { x: -72, z: 108.375 }, yaw: Math.PI / 2 },
    environment: { timeOfDay: 'day', weather: 'clear' },
    traffic: 'medium',
    pedestrians: 'medium',
    rules: { maxPenaltyPoints: 3, failOnPedestrianCollision: true },
  },
  {
    id: 'storm-errand',
    mapId: TOWN,
    baseReward: 220,
    title: 'Before the typhoon',
    titleJa: '台風が来る前に',
    brief: 'A typhoon is coming. Get water, batteries and bread at the KURA warehouse store and take them to the hospital in the rain.',
    briefJa: '台風が近づいています。倉庫市場 KURA で水・乾電池・パンを買い、雨の中、病院まで届けましょう。',
    destinationId: 'warehouse',
    errand: { items: ['water', 'batteries', 'bread'], returnTo: 'hospital' },
    startClock: '17:10:00',
    timeLimitS: 480,
    spawn: { position: { x: -110, z: -4.875 }, yaw: Math.PI / 2 },
    environment: { timeOfDay: 'dusk', weather: 'rain' },
    traffic: 'medium',
    pedestrians: 'low',
    rules: { maxPenaltyPoints: 4, failOnPedestrianCollision: true },
  },
  // ── Countryside (みどり里) ─────────────────────────────────────────────
  {
    id: 'country-vegetables', mapId: COUNTRY, baseReward: 120,
    title: 'Fresh vegetables', titleJa: '朝どれ野菜の配達',
    brief: 'The roadside station opens at 09:00 and is waiting for your vegetables. Drive carefully: no collisions, and stop fully at every 止まれ.',
    briefJa: '道の駅は9時開店。朝どれ野菜を届けましょう。接触なしで、「止まれ」では必ず停止。',
    destinationId: 'michi_no_eki', startClock: '08:54:00', timeLimitS: 150,
    spawn: { position: { x: -270, z: -1.625 }, yaw: Math.PI / 2 },
    environment: { timeOfDay: 'morning', weather: 'clear' }, traffic: 'medium', pedestrians: 'medium',
    rules: { maxPenaltyPoints: 3, failOnCollision: true, failOnPedestrianCollision: true },
  },
  {
    id: 'country-errand', mapId: COUNTRY, baseReward: 200,
    title: 'Dinner from the farm shop', titleJa: '道の駅で夕食の買い物',
    brief: 'Drive to the roadside station, park, buy tomatoes, eggs and rice, and bring them home to the north hamlet before dinner.',
    briefJa: '道の駅に車を止めてトマト・たまご・お米を買い、夕食までに北の集落へ持ち帰りましょう。',
    destinationId: 'michi_no_eki', errand: { items: ['tomatoes', 'eggs', 'rice'], returnTo: 'north_hamlet' }, startClock: '16:20:00', timeLimitS: 480,
    spawn: { position: { x: -270, z: -1.625 }, yaw: Math.PI / 2 },
    environment: { timeOfDay: 'day', weather: 'clear' }, traffic: 'low', pedestrians: 'low',
    rules: { maxPenaltyPoints: 3, failOnPedestrianCollision: true },
  },
  {
    id: 'country-crossing', mapId: COUNTRY, baseReward: 150,
    title: 'Over the tracks', titleJa: '踏切の向こうへ',
    brief: 'Visit a friend in the south hamlet. There is a level crossing on the way: stop, look and listen before the tracks.',
    briefJa: '南集落の友人を訪ねましょう。途中に踏切があります。線路の手前で必ず一時停止し、左右を確認。',
    destinationId: 'south_hamlet', startClock: '16:30:00', timeLimitS: 200,
    spawn: { position: { x: -120, z: -1.625 }, yaw: Math.PI / 2 },
    environment: { timeOfDay: 'dusk', weather: 'clear' }, traffic: 'medium', pedestrians: 'low',
    rules: { maxPenaltyPoints: 2, failOnPedestrianCollision: true },
  },
  // ── City centre (みなと中央) ─────────────────────────────────────────
  {
    id: 'city-station', mapId: CITY, baseReward: 150,
    title: 'Last train', titleJa: '終電に間に合わせて',
    brief: 'Your passenger must catch the last train at Minato Chuo Station. Night, heavy traffic, and no red lights.',
    briefJa: 'お客さまを、みなと中央駅の終電に間に合わせましょう。夜の大通り、信号無視は禁止です。',
    destinationId: 'station', startClock: '23:48:00', timeLimitS: 260,
    spawn: { position: { x: 90, z: -195.125 }, yaw: -Math.PI / 2 },
    environment: { timeOfDay: 'night', weather: 'clear' }, traffic: 'medium', pedestrians: 'medium',
    rules: { maxPenaltyPoints: 4, failOnRedLight: true, failOnPedestrianCollision: true },
  },
  {
    id: 'city-meeting', mapId: CITY, baseReward: 180,
    title: 'Morning rush', titleJa: '朝のラッシュ',
    brief: 'A meeting in the business district at 09:30. Choose your lane early on the wide avenues and give way to pedestrians when you turn.',
    briefJa: '9時30分からビジネス街で会議。広い通りでは早めに車線を選び、右左折では歩行者を優先しましょう。',
    destinationId: 'business', startClock: '09:24:00', timeLimitS: 300,
    spawn: { position: { x: -180, z: 195.125 }, yaw: Math.PI / 2 },
    environment: { timeOfDay: 'morning', weather: 'rain' }, traffic: 'high', pedestrians: 'high',
    rules: { maxPenaltyPoints: 4, failOnRedLight: true, failOnPedestrianCollision: true },
  },
  // ── Driving-school course (教習所) ────────────────────────────────────
  {
    id: 'school-check-in',
    mapId: SCHOOL,
    title: 'Morning check-in',
    titleJa: '朝の受付',
    brief: 'Your first lesson starts soon. Drive round the course to the school building and check in on time — no more than 2 points.',
    briefJa: 'もうすぐ最初の教習です。コースを回って校舎前まで時間内に。違反点数は2点まで。',
    destinationId: 'school_gate',
    startClock: '08:55:00',
    timeLimitS: 120,
    spawn: { position: { x: 60, z: 1.75 }, yaw: -Math.PI / 2 },
    environment: { timeOfDay: 'day', weather: 'clear' },
    traffic: 'low',
    pedestrians: 'low',
    rules: { maxPenaltyPoints: 2, failOnPedestrianCollision: true },
  },
  {
    id: 'school-rail',
    mapId: SCHOOL,
    baseReward: 120,
    title: 'Level-crossing drill',
    titleJa: '踏切の練習',
    brief: 'The instructor is waiting at the level crossing. Get there in time without a single scrape — and remember the full stop before the tracks.',
    briefJa: '教官が踏切で待っています。接触なしで時間内に到着しましょう。線路の手前では必ず一時停止。',
    destinationId: 'rail',
    startClock: '10:20:00',
    timeLimitS: 120,
    spawn: { position: { x: 60, z: 1.75 }, yaw: -Math.PI / 2 },
    environment: { timeOfDay: 'day', weather: 'clear' },
    traffic: 'low',
    pedestrians: 'low',
    rules: { maxPenaltyPoints: 2, failOnCollision: true, failOnPedestrianCollision: true },
  },
  {
    id: 'school-dusk-rain',
    mapId: SCHOOL,
    baseReward: 150,
    title: 'Last slot in the rain',
    titleJa: '雨の最終時限',
    brief: 'The last practice slot of the day, at dusk in the rain. Reach the crank entry before the bell — the signals are on, so no red lights.',
    briefJa: '夕方、雨の中の最終時限。チャイムまでにクランク入口へ。信号があるので信号無視は禁止です。',
    destinationId: 'crank_entry',
    startClock: '17:40:00',
    timeLimitS: 150,
    spawn: { position: { x: -110, z: -1.75 }, yaw: Math.PI / 2 },
    environment: { timeOfDay: 'dusk', weather: 'rain' },
    traffic: 'low',
    pedestrians: 'low',
    rules: { maxPenaltyPoints: 3, failOnRedLight: true, failOnPedestrianCollision: true },
  },
  // ── The outer districts: rivers, bridges, the hills. Road situations on the way differ every time. ──
  {
    id: 'town-snow-hill', mapId: TOWN, baseReward: 180, situations: 'many',
    title: 'Snow on the hill', titleJa: '雪の山手',
    brief: 'It snowed overnight. Take a customer up to the Yamate hillside. Brake early: everything takes longer on snow.',
    briefJa: '夜のうちに雪が積もりました。お客さまを山手までお送りしましょう。雪道ではすべて早めに。',
    destinationId: 'hillside', startClock: '07:30:00', timeLimitS: 300,
    spawn: { position: { x: -110, z: -4.875 }, yaw: Math.PI / 2 },
    environment: { timeOfDay: 'morning', weather: 'snow' }, traffic: 'low', pedestrians: 'low',
    rules: { maxPenaltyPoints: 3, failOnPedestrianCollision: true },
  },
  {
    id: 'town-piano', mapId: TOWN, baseReward: 190, situations: 'many',
    title: 'Piano across the river', titleJa: '川向こうへピアノ',
    brief: 'A piano is going to Kawahigashi, over the bridge. Not one scrape, and watch out for roadworks.',
    briefJa: 'ピアノを橋の向こうの川東まで運びます。接触は厳禁。道路工事にも注意しましょう。',
    destinationId: 'east_bank', startClock: '13:10:00', timeLimitS: 300,
    spawn: { position: { x: -110, z: -4.875 }, yaw: Math.PI / 2 },
    environment: { timeOfDay: 'day', weather: 'clear' }, traffic: 'medium', pedestrians: 'medium',
    rules: { maxPenaltyPoints: 3, failOnCollision: true, failOnPedestrianCollision: true },
  },
  {
    id: 'country-tunnel', mapId: COUNTRY, baseReward: 190, situations: 'many',
    title: 'Through the tunnel', titleJa: 'トンネルを抜けて',
    brief: 'Take the mountain road at dusk, through the Midori Tunnel. Headlights on, and expect deer.',
    briefJa: '夕暮れの山道を、みどりトンネルを抜けて進みます。ライトを点け、シカの飛び出しに注意。',
    destinationId: 'mountain_road', startClock: '17:20:00', timeLimitS: 300,
    spawn: { position: { x: -120, z: -1.625 }, yaw: Math.PI / 2 },
    environment: { timeOfDay: 'dusk', weather: 'clear' }, traffic: 'low', pedestrians: 'low',
    rules: { maxPenaltyPoints: 3, failOnPedestrianCollision: true },
  },
  {
    id: 'country-doctor', mapId: COUNTRY, baseReward: 210, situations: 'many',
    title: 'Night call to Higashi', titleJa: '東集落へ夜の往診',
    brief: 'You are the village doctor. A patient in the east hamlet needs you: it is dark, wet and there are few street lamps.',
    briefJa: '村の医師として、東集落の患者さんのもとへ。雨の夜道で、街灯もわずかです。',
    destinationId: 'east_hamlet', startClock: '21:15:00', timeLimitS: 360,
    spawn: { position: { x: -120, z: -1.625 }, yaw: Math.PI / 2 },
    environment: { timeOfDay: 'night', weather: 'rain' }, traffic: 'low', pedestrians: 'low',
    rules: { maxPenaltyPoints: 3, failOnPedestrianCollision: true },
  },
  {
    id: 'city-island', mapId: CITY, baseReward: 200, situations: 'many',
    title: 'Over the Minato Bridge', titleJa: 'みなと大橋を渡って',
    brief: 'A taxi passenger for Mukōjima, on the far side of the river. Keep out of the way of ambulances.',
    briefJa: 'お客さまを川の向こうの向島まで。救急車が来たら必ず道をゆずりましょう。',
    destinationId: 'mukojima', startClock: '15:05:00', timeLimitS: 330,
    spawn: { position: { x: -90, z: -8.125 }, yaw: Math.PI / 2 },
    environment: { timeOfDay: 'afternoon', weather: 'clear' }, traffic: 'high', pedestrians: 'medium',
    rules: { maxPenaltyPoints: 3, failOnRedLight: true, failOnPedestrianCollision: true },
  },
  {
    id: 'city-canal', mapId: CITY, baseReward: 210, situations: 'many',
    title: 'Canal side in the fog', titleJa: '霧の運河',
    brief: 'The fish market opens before dawn and the fog is thick. Get the ice to the canal side.',
    briefJa: '夜明け前の魚市場は霧の中。運河沿いまで氷を届けましょう。',
    destinationId: 'canal', startClock: '04:30:00', timeLimitS: 330,
    spawn: { position: { x: -90, z: -8.125 }, yaw: Math.PI / 2 },
    environment: { timeOfDay: 'night', weather: 'fog' }, traffic: 'medium', pedestrians: 'low',
    rules: { maxPenaltyPoints: 3, failOnPedestrianCollision: true },
  },
  {
    id: 'school-town', mapId: SCHOOL, baseReward: 150, situations: 'many',
    title: 'First trip into town', titleJa: 'はじめての町',
    brief: 'Leave the course and drive to Kitamachi, the streets north of the school. Anything can happen on a real road.',
    briefJa: 'コースを出て、教習所の北にある北町まで走りましょう。実際の道路では何が起こるかわかりません。',
    destinationId: 'north_town', startClock: '14:00:00', timeLimitS: 300,
    spawn: { position: { x: -110, z: -1.75 }, yaw: Math.PI / 2 },
    environment: { timeOfDay: 'afternoon', weather: 'clear' }, traffic: 'low', pedestrians: 'medium',
    rules: { maxPenaltyPoints: 3, failOnPedestrianCollision: true },
  },
  {
    id: 'school-river', mapId: SCHOOL, baseReward: 170, situations: 'many',
    title: 'Over the Nogawa', titleJa: '野川を渡って',
    brief: 'Cross the river to the west bank in light rain. Slow down before the bridges and before any wet patch.',
    briefJa: '小雨の中、川を渡って西岸まで。橋や水たまりの手前では減速しましょう。',
    destinationId: 'west_bank', startClock: '16:40:00', timeLimitS: 300,
    spawn: { position: { x: -110, z: -1.75 }, yaw: Math.PI / 2 },
    environment: { timeOfDay: 'dusk', weather: 'rain' }, traffic: 'low', pedestrians: 'low',
    rules: { maxPenaltyPoints: 2, failOnPedestrianCollision: true },
  },
];

export const MISSIONS_BY_ID: Record<string, MissionDef> = Object.fromEntries(MISSIONS.map((m) => [m.id, m]));

export const missionsForMap = (mapId: string): MissionDef[] => MISSIONS.filter((m) => m.mapId === mapId);

/**
 * Reward points. Only a mission completed on time earns any. A clean run (no
 * violations, no collisions) earns the clean bonus; every violation and
 * collision costs points; arriving early adds a time bonus.
 */
export const REWARD = {
  /** Time bonus at 100 % of the limit left (scaled linearly). */
  timeBonusMax: 100,
  cleanBonus: 100,
  perViolation: 25,
  perCollision: 40,
} as const;

export interface MissionReward {
  base: number;
  timeBonus: number;
  cleanBonus: number;
  violations: number;
  collisions: number;
  deductions: number;
  total: number;
}

export function computeReward(def: MissionDef, success: boolean, timeLeftS: number, violations: number, collisions: number): MissionReward {
  const base = success ? (def.baseReward ?? 100) : 0;
  const timeBonus = success ? Math.round((REWARD.timeBonusMax * Math.max(0, timeLeftS)) / def.timeLimitS) : 0;
  const clean = success && violations === 0 && collisions === 0;
  const cleanBonus = clean ? REWARD.cleanBonus : 0;
  const deductions = success ? violations * REWARD.perViolation + collisions * REWARD.perCollision : 0;
  const total = Math.max(0, base + timeBonus + cleanBonus - deductions);
  return { base, timeBonus, cleanBonus, violations, collisions, deductions, total };
}

export function parseClock(hms: string): number {
  const [h, m, s] = hms.split(':').map(Number);
  return h * 3600 + m * 60 + (s || 0);
}

export function formatClock(seconds: number, withSeconds = false): string {
  const t = ((Math.floor(seconds) % 86400) + 86400) % 86400;
  const h = String(Math.floor(t / 3600)).padStart(2, '0');
  const m = String(Math.floor((t % 3600) / 60)).padStart(2, '0');
  const s = String(t % 60).padStart(2, '0');
  return withSeconds ? `${h}:${m}:${s}` : `${h}:${m}`;
}

export type MissionStatus = 'active' | 'success' | 'failed';

export interface MissionResult {
  status: MissionStatus;
  reason: string;
  elapsedS: number;
  timeLeftS: number;
  stars: number;
  reward: MissionReward;
}

/** Evaluates one mission against engine state; pure apart from its own fields. */
export class MissionTracker {
  status: MissionStatus = 'active';
  reason = '';
  elapsed = 0;
  /** Rule violations (penalty events) and collisions while the mission was running. */
  violations = 0;
  collisions = 0;
  private lastCollisionAt = -Infinity;
  readonly startClockS: number;
  /** Errands: on the way to the shop, shopping on foot, or driving back. */
  stage: 'drive' | 'shop' | 'return' = 'drive';
  /** Products of the errand already paid for. */
  readonly bought = new Set<string>();

  constructor(readonly def: MissionDef) {
    this.startClockS = parseClock(def.startClock);
  }

  get deadlineClock(): string {
    return formatClock(this.startClockS + this.def.timeLimitS);
  }

  clock(): string {
    return formatClock(this.startClockS + this.elapsed, true);
  }

  timeLeft(): number {
    return Math.max(0, this.def.timeLimitS - this.elapsed);
  }

  /** Called every physics step. Returns a status change (or null). */
  step(dt: number, penaltyPoints: number): MissionStatus | null {
    if (this.status !== 'active') return null;
    this.elapsed += dt;
    const max = this.def.rules.maxPenaltyPoints;
    if (max !== undefined && penaltyPoints > max) return this.fail(tr(`More than ${max} penalty points`, `違反点数が ${max} 点を超えました`));
    if (this.elapsed > this.def.timeLimitS) return this.fail(tr(`Did not arrive by ${this.deadlineClock}`, `${this.deadlineClock} までに到着できませんでした`));
    return null;
  }

  onEvent(type: string, data: Record<string, unknown>): MissionStatus | null {
    if (this.status !== 'active') return null;
    const r = this.def.rules;
    if (type === 'penalty') this.violations++;
    if (type === 'collision' && Number(data.impact_speed_mps ?? 0) >= 1) {
      // One crash often reports several contacts: count once per second.
      if (this.elapsed - this.lastCollisionAt > 1) this.collisions++;
      this.lastCollisionAt = this.elapsed;
    }
    if (type === 'collision') {
      if (r.failOnPedestrianCollision && data.obstacle_type === 'pedestrian') return this.fail(tr('Hit a pedestrian', '歩行者と接触しました'));
      if (r.failOnCollision && Number(data.impact_speed_mps) >= 1) return this.fail(tr('Collision', '衝突しました'));
    }
    if (type === 'red_light_violation' && r.failOnRedLight) return this.fail(tr('Ran a red light', '信号無視をしました'));
    const errand = this.def.errand;
    if (errand && this.stage === 'drive' && type === 'destination_reached' && data.destination_id === this.def.destinationId) this.stage = 'shop';
    if (errand && type === 'purchase') {
      for (const id of String(data.items ?? '').split(' ')) if (errand.items.includes(id)) this.bought.add(id);
      if (this.bought.size === errand.items.length) this.stage = 'return';
    }
    if (type === 'destination_reached' && (errand ? this.stage === 'return' && data.destination_id === errand.returnTo : data.destination_id === this.def.destinationId)) {
      this.status = 'success';
      this.reason = tr(`Arrived at ${formatClock(this.startClockS + this.elapsed)}`, `${formatClock(this.startClockS + this.elapsed)} に到着`);
      return 'success';
    }
    return null;
  }

  private fail(reason: string): MissionStatus {
    this.status = 'failed';
    this.reason = reason;
    return 'failed';
  }

  result(penaltyPoints: number): MissionResult {
    const timeLeft = this.timeLeft();
    let stars = 0;
    if (this.status === 'success') {
      stars = 1;
      if (penaltyPoints === 0 && this.violations === 0 && this.collisions === 0) stars++;
      if (timeLeft >= this.def.timeLimitS * 0.25) stars++;
    }
    const reward = computeReward(this.def, this.status === 'success', timeLeft, this.violations, this.collisions);
    return { status: this.status, reason: this.reason, elapsedS: this.elapsed, timeLeftS: timeLeft, stars, reward };
  }
}

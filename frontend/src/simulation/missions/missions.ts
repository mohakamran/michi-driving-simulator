import { tr } from '../../i18n';
import type { Vec2 } from '../../utils/math';
import type { Density, EnvironmentConfig } from '../scenarios/types';

/**
 * Timed driving missions: reach a destination before an in-game deadline
 * while respecting mission rules. Missions are configuration; the
 * MissionTracker evaluates them from engine state and behavioural events.
 */
export interface MissionDef {
  id: string;
  title: string;
  titleJa: string;
  brief: string;
  briefJa: string;
  destinationId: string;
  /** In-game clock at the start, "HH:MM:SS". */
  startClock: string;
  timeLimitS: number;
  spawn: { position: Vec2; yaw: number };
  environment: EnvironmentConfig;
  traffic: Density;
  pedestrians: Density;
  rules: {
    maxPenaltyPoints?: number;
    failOnCollision?: boolean;
    failOnPedestrianCollision?: boolean;
    failOnRedLight?: boolean;
  };
}

export const MISSIONS: MissionDef[] = [
  {
    id: 'first-day',
    title: 'First day at work',
    titleJa: '初出勤',
    brief: 'Your new job at Sakura Logistics starts at 08:45. Drive to the head office on Minami-dōri and arrive on time — without collecting more than 3 points.',
    briefJa: 'さくら物流での新しい仕事は8時45分から。南通りの本社まで時間内に、違反点数3点以内で到着しましょう。',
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
    destinationId: 'vending',
    startClock: '18:11:00',
    timeLimitS: 240,
    spawn: { position: { x: 140, z: 4.875 }, yaw: -Math.PI / 2 },
    environment: { timeOfDay: 'dusk', weather: 'fog' },
    traffic: 'high',
    pedestrians: 'medium',
    rules: { maxPenaltyPoints: 4, failOnRedLight: true, failOnPedestrianCollision: true },
  },
];

export const MISSIONS_BY_ID: Record<string, MissionDef> = Object.fromEntries(MISSIONS.map((m) => [m.id, m]));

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
}

/** Evaluates one mission against engine state; pure apart from its own fields. */
export class MissionTracker {
  status: MissionStatus = 'active';
  reason = '';
  elapsed = 0;
  readonly startClockS: number;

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
    if (type === 'collision') {
      if (r.failOnPedestrianCollision && data.obstacle_type === 'pedestrian') return this.fail(tr('Hit a pedestrian', '歩行者と接触しました'));
      if (r.failOnCollision && Number(data.impact_speed_mps) >= 1) return this.fail(tr('Collision', '衝突しました'));
    }
    if (type === 'red_light_violation' && r.failOnRedLight) return this.fail(tr('Ran a red light', '信号無視をしました'));
    if (type === 'destination_reached' && data.destination_id === this.def.destinationId) {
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
      if (penaltyPoints === 0) stars++;
      if (timeLeft >= this.def.timeLimitS * 0.25) stars++;
    }
    return { status: this.status, reason: this.reason, elapsedS: this.elapsed, timeLeftS: timeLeft, stars };
  }
}

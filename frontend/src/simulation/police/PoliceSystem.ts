import type { Penalty } from '../rules/PenaltySystem';
import type { PathPose } from '../traffic/polyline';
import type { Vec2 } from '../../utils/math';

/**
 * Police response, on the towns only (the driving-school course has none).
 *
 * The police come for one thing: a pedestrian who was struck at `fatalImpactKmh` or more (default
 * 40 km/h: a likely fatal 人身事故; the risk of death rises steeply from ~30–40 km/h). Every other
 * offence costs points and a fine, shown at once, and nobody comes.
 *
 * A study can switch on more, through the scenario: a chase at a total of fines (`finesThresholdJpy`) or
 * after a number of incidents (`incidentThreshold`), and ordinary traffic stops with a ticket
 * (取り締まり, `stopChance`): the patrol car comes up behind with its red light on, the driver pulls over,
 * gets the ticket (青切符, or 赤切符 for a criminal case) and drives on. Not stopping becomes a chase.
 *
 * Once dispatched the patrol car chases the participant (siren on), following
 * the participant's own driven path so it only uses drivable routes. The
 * participant is arrested (game over) when they stop / crawl near the patrol
 * car, when they collide with it, or after the patrol car has stayed close
 * behind them for a long time. There is no escaping a chase.
 *
 *  idle → pullover → ticket → idle
 *            └────→ chase → arrested
 */
export type PoliceState = 'idle' | 'pullover' | 'ticket' | 'chase' | 'arrested';

export interface PoliceConfig {
  enabled: boolean;
  /** Chase after striking a pedestrian at `fatalImpactKmh` or more. */
  chaseOnPedestrianHit: boolean;
  /** Impact speed (km/h) from which hitting a pedestrian counts as likely fatal and brings a chase. */
  fatalImpactKmh: number;
  /** Chase once the total of fines reaches this (JPY); null = never. */
  finesThresholdJpy: number | null;
  /** Chase once this many incidents (violations + collisions) have happened; null = never. */
  incidentThreshold: number | null;
  /** Chance (0–1) that a patrol car sees a clear offence and pulls the driver over. */
  stopChance: number;
  /** Points collected since the last ticket before a patrol car takes an interest. */
  stopAfterPoints: number;
  /** No traffic stop before this much of the drive has passed (s). */
  stopGraceS: number;
  /** At least this long between two traffic stops (s). */
  stopCooldownS: number;
}

export const DEFAULT_POLICE: PoliceConfig = {
  enabled: true,
  chaseOnPedestrianHit: true,
  fatalImpactKmh: 40,
  finesThresholdJpy: null,
  incidentThreshold: null,
  stopChance: 0,
  stopAfterPoints: 0,
  stopGraceS: 0,
  stopCooldownS: 60,
};

export const NO_POLICE: PoliceConfig = { ...DEFAULT_POLICE, enabled: false };

export interface PoliceEvent {
  type: 'police_dispatched' | 'police_arrest' | 'police_stop_signal' | 'police_ticket' | 'police_stop_refused';
  data: Record<string, string | number | boolean | null>;
}

export interface PlayerSnapshot {
  pos: Vec2;
  speed: number;
}

export interface ArrestRecord {
  /** Why the police were called. */
  reasonJa: string;
  reasonEn: string;
  /** How the chase ended. */
  howEn: string;
  howJa: string;
  violations: { ja: string; en: string; points: number; fineJpy: number | null }[];
  points: number;
  fineJpy: number;
  incidents: number;
  pedestriansHit: number;
  chaseDurationS: number;
}

/** Paper handed over at a traffic stop: every violation since the last ticket. */
export interface TicketRecord {
  /** 青切符 (administrative fine) or 赤切符 (criminal case, no fine system). */
  colour: 'blue' | 'red';
  violations: Penalty[];
  fineJpy: number;
  points: number;
  /** Licence points of the whole drive so far. */
  totalPoints: number;
}

/** Driving on this long with the patrol car behind counts as refusing to stop (s). */
const REFUSE_S = 25;
const TRAIL_SPACING = 1.0;
const MAX_TRAIL = 1500;
/** Arrest when crawling below this (m/s ≈ 10 km/h) close to the patrol car… */
const ARREST_SPEED = 2.8;
const ARREST_GAP = 8;
const ARREST_HOLD_S = 1.5;
/** …or after the patrol car has been within this distance for this long. */
const TAIL_GAP = 14;
const TAIL_HOLD_S = 20;

export class PoliceSystem {
  state: PoliceState = 'idle';
  /** Patrol car pose (body centre) and speed; null when not deployed. */
  unit: { pose: PathPose; prev: PathPose; v: number } | null = null;
  readonly length = 4.69;
  readonly width = 1.8;
  /** All violations of the session (fined). */
  violations: Penalty[] = [];
  incidents = 0;
  pedestriansHit = 0;
  arrest: ArrestRecord | null = null;
  ticket: TicketRecord | null = null;
  /** Violations already written on a ticket. */
  private ticketed = 0;
  private lastStop = -Infinity;
  private refuseTimer = 0;
  reasonJa = '';
  reasonEn = '';
  /** Remaining gap to the participant (m), for the HUD. */
  gap = Infinity;
  private trail: Vec2[] = [];
  private trailIdx = 0;
  private chaseTime = 0;
  private slowTimer = 0;
  private tailTimer = 0;
  /** A trigger fired before enough path was recorded to place the patrol car. */
  private waiting = false;

  constructor(readonly config: PoliceConfig = DEFAULT_POLICE) {}

  get sirenOn(): boolean {
    return this.state === 'chase' || this.state === 'pullover';
  }

  get lightsOn(): boolean {
    return this.state !== 'idle';
  }

  get fines(): number {
    return this.violations.reduce((a, p) => a + (p.rule.fineJpy ?? 0), 0);
  }

  /** Record the participant's path (breadcrumbs the patrol car follows). */
  recordTrail(p: Vec2): void {
    const last = this.trail[this.trail.length - 1];
    if (last && Math.hypot(p.x - last.x, p.z - last.z) < TRAIL_SPACING) return;
    this.trail.push({ x: p.x, z: p.z });
    if (this.trail.length > MAX_TRAIL) {
      this.trail.shift();
      this.trailIdx = Math.max(0, this.trailIdx - 1);
    }
  }

  /** Reset the trail (the vehicle was teleported). A chase restarts behind the new position. */
  clearTrail(p: Vec2): void {
    this.trail = [{ x: p.x, z: p.z }];
    this.trailIdx = 0;
    if (this.state === 'chase' || this.state === 'pullover') {
      this.unit = null;
      this.waiting = true;
    }
  }

  onPenalty(p: Penalty): PoliceEvent | null {
    this.violations.push(p);
    this.incidents += 1;
    return this.check() ?? this.trafficStop(p);
  }

  /** A patrol car saw the offence: it comes up behind and signals the driver to stop. */
  private trafficStop(p: Penalty): PoliceEvent | null {
    const c = this.config;
    const clear = p.rule.fineJpy === null || p.rule.points >= 2 || (p.rule.points === 0 && p.rule.fineJpy >= 5000);
    if (!c.enabled || c.stopChance <= 0 || this.state !== 'idle' || !clear || p.simTime < c.stopGraceS || p.simTime - this.lastStop < c.stopCooldownS) return null;
    const since = this.violations.slice(this.ticketed).reduce((a, v) => a + v.rule.points, 0);
    if (since < c.stopAfterPoints) return null;
    // Repeatable "luck" from the violation itself, so a session replays the same way.
    const luck = Math.abs(Math.sin(this.violations.length * 12.9898 + Math.round(p.simTime * 10) * 0.0782) * 43758.5453) % 1;
    if (luck >= c.stopChance) return null;
    this.state = 'pullover';
    this.reasonJa = p.rule.nameJa;
    this.reasonEn = p.rule.nameEn;
    this.chaseTime = 0;
    this.slowTimer = 0;
    this.refuseTimer = 0;
    this.waiting = !this.place();
    return { type: 'police_stop_signal', data: { reason: p.rule.nameEn, rule_code: p.rule.code } };
  }

  private writeTicket(): PoliceEvent {
    const violations = this.violations.slice(this.ticketed);
    this.ticketed = this.violations.length;
    this.ticket = {
      colour: violations.some((v) => v.rule.fineJpy === null) ? 'red' : 'blue',
      violations,
      fineJpy: violations.reduce((a, v) => a + (v.rule.fineJpy ?? 0), 0),
      points: violations.reduce((a, v) => a + v.rule.points, 0),
      totalPoints: this.violations.reduce((a, v) => a + v.rule.points, 0),
    };
    this.state = 'ticket';
    if (this.unit) this.unit.v = 0;
    return {
      type: 'police_ticket',
      data: { colour: this.ticket.colour, fines_jpy: this.ticket.fineJpy, points: this.ticket.points, violations: violations.length, seconds_to_stop: Math.round(this.chaseTime) },
    };
  }

  /** The driver took the ticket: the patrol car stays parked and drops out of sight once they have left. */
  acceptTicket(simTime: number): void {
    if (this.state !== 'ticket') return;
    this.state = 'idle';
    this.lastStop = simTime;
  }

  /**
   * Collisions count as incidents through their penalty (安全運転義務違反). Striking a pedestrian at
   * high speed (likely fatal) calls the police at once; lighter contacts are fined only.
   */
  onCollision(obstacleType: string, impactKmh = 0): PoliceEvent | null {
    if (obstacleType !== 'pedestrian') return null;
    this.pedestriansHit += 1;
    if (!this.config.chaseOnPedestrianHit || impactKmh < this.config.fatalImpactKmh) return null;
    return this.trigger('歩行者との重大な人身事故（死亡のおそれ）', 'You struck a pedestrian at high speed (likely fatal)');
  }

  private check(): PoliceEvent | null {
    if (this.config.finesThresholdJpy !== null && this.fines >= this.config.finesThresholdJpy) {
      return this.trigger(`反則金の累計が¥${this.config.finesThresholdJpy.toLocaleString('ja-JP')}以上`, `Total fines reached ¥${this.config.finesThresholdJpy.toLocaleString('en-US')}`);
    }
    if (this.config.incidentThreshold !== null && this.incidents >= this.config.incidentThreshold) {
      return this.trigger(`違反・事故が${this.config.incidentThreshold}件以上`, `${this.config.incidentThreshold} or more violations / collisions`);
    }
    return null;
  }

  private trigger(ja: string, en: string): PoliceEvent | null {
    if (!this.config.enabled || this.state === 'chase' || this.state === 'arrested') return null;
    this.state = 'chase';
    this.reasonJa = ja;
    this.reasonEn = en;
    this.chaseTime = 0;
    this.slowTimer = 0;
    this.tailTimer = 0;
    if (!this.unit) this.waiting = !this.place();
    return {
      type: 'police_dispatched',
      data: { reason: en, fines_jpy: this.fines, incidents: this.incidents, pedestrians_hit: this.pedestriansHit },
    };
  }

  /** Put the patrol car ~110 m back along the participant's path. */
  private place(): boolean {
    if (this.trail.length < 5) return false;
    let idx = this.trail.length - 1;
    let dist = 0;
    while (idx > 0 && dist < 110) {
      dist += Math.hypot(this.trail[idx].x - this.trail[idx - 1].x, this.trail[idx].z - this.trail[idx - 1].z);
      idx--;
    }
    const a = this.trail[idx];
    const b = this.trail[Math.min(idx + 1, this.trail.length - 1)];
    const yaw = Math.atan2(b.x - a.x, b.z - a.z);
    this.unit = { pose: { x: a.x, z: a.z, yaw }, prev: { x: a.x, z: a.z, yaw }, v: 12 };
    this.trailIdx = idx + 1;
    return true;
  }

  /** Distance from the patrol car to the participant along the remaining trail. */
  private distanceToPlayer(player: Vec2): number {
    if (!this.unit) return Infinity;
    let d = 0;
    let prev: Vec2 = this.unit.pose;
    for (let i = this.trailIdx; i < this.trail.length; i++) {
      d += Math.hypot(this.trail[i].x - prev.x, this.trail[i].z - prev.z);
      prev = this.trail[i];
    }
    return d + Math.hypot(player.x - prev.x, player.z - prev.z);
  }

  /** The participant's car touched the patrol car during a chase. */
  onContact(): PoliceEvent | null {
    if (this.state !== 'chase') return null;
    return this.doArrest('パトカーに接触', 'You collided with the patrol car');
  }

  update(dt: number, player: PlayerSnapshot, aheadBlocked: (pose: PathPose) => number): PoliceEvent[] {
    const out: PoliceEvent[] = [];
    if (this.state === 'idle' && this.unit && Math.hypot(this.unit.pose.x - player.pos.x, this.unit.pose.z - player.pos.z) > 70) this.unit = null;
    if (this.state !== 'chase' && this.state !== 'pullover') {
      if (this.unit) Object.assign(this.unit.prev, this.unit.pose);
      return out;
    }
    if (this.waiting) this.waiting = !this.place();
    const u = this.unit;
    if (!u) return out;
    u.prev.x = u.pose.x;
    u.prev.z = u.pose.z;
    u.prev.yaw = u.pose.yaw;
    this.chaseTime += dt;
    const gap = this.distanceToPlayer(player.pos) - (this.length / 2 + 2.2);
    this.gap = gap;

    // Longitudinal control: patrol cars are fast (up to ~120 km/h), close in, hold ~4 m behind.
    let target = 33;
    const vGap = Math.sqrt(Math.max(0, 2 * 5 * (gap - 4))) + player.speed;
    target = Math.min(target, vGap);
    const blocked = aheadBlocked(u.pose);
    if (blocked < 12) target = Math.min(target, Math.max(0, (blocked - 4) * 1.2));
    u.v = target > u.v ? Math.min(target, u.v + 4.5 * dt) : Math.max(target, u.v - 8 * dt);

    // Follow the breadcrumbs.
    let step = u.v * dt;
    while (step > 0 && this.trailIdx < this.trail.length) {
      const t = this.trail[this.trailIdx];
      const dx = t.x - u.pose.x;
      const dz = t.z - u.pose.z;
      const d = Math.hypot(dx, dz);
      if (d <= step) {
        u.pose.x = t.x;
        u.pose.z = t.z;
        step -= d;
        this.trailIdx++;
      } else {
        u.pose.x += (dx / d) * step;
        u.pose.z += (dz / d) * step;
        step = 0;
      }
      if (d > 0.05) {
        const want = Math.atan2(dx, dz);
        const diff = Math.atan2(Math.sin(want - u.pose.yaw), Math.cos(want - u.pose.yaw));
        u.pose.yaw += diff * Math.min(1, dt * 6);
      }
    }

    if (this.state === 'pullover') {
      this.slowTimer = gap < 14 && player.speed < 0.3 ? this.slowTimer + dt : 0;
      if (gap < 25 && player.speed > 3) this.refuseTimer += dt;
      if (this.slowTimer >= 1.5) out.push(this.writeTicket());
      else if (this.refuseTimer >= REFUSE_S) {
        out.push({ type: 'police_stop_refused', data: { seconds: REFUSE_S } });
        const pe = this.trigger('警察官の停止の求めに従わず走行', 'You did not stop when the police signalled');
        if (pe) out.push(pe);
      } else if (this.chaseTime > 150) {
        // Stuck behind traffic: the patrol car gives up.
        this.state = 'idle';
        this.lastStop = this.violations[this.violations.length - 1].simTime + 150;
      }
      return out;
    }
    this.slowTimer = gap < ARREST_GAP && player.speed < ARREST_SPEED ? this.slowTimer + dt : 0;
    this.tailTimer = gap < TAIL_GAP ? this.tailTimer + dt : Math.max(0, this.tailTimer - dt * 0.5);
    if (this.slowTimer >= ARREST_HOLD_S) out.push(this.doArrest('停車したところを確保', 'You stopped and were detained'));
    else if (this.tailTimer >= TAIL_HOLD_S) out.push(this.doArrest('追跡の末に確保', 'The patrol car boxed you in after a chase'));
    return out;
  }

  private doArrest(howJa: string, howEn: string): PoliceEvent {
    const violations = this.violations.map((p) => ({ ja: p.rule.nameJa, en: p.rule.nameEn, points: p.rule.points, fineJpy: p.rule.fineJpy }));
    const rec: ArrestRecord = {
      reasonJa: this.reasonJa,
      reasonEn: this.reasonEn,
      howJa,
      howEn,
      violations,
      points: violations.reduce((a, v) => a + v.points, 0),
      fineJpy: violations.reduce((a, v) => a + (v.fineJpy ?? 0), 0),
      incidents: this.incidents,
      pedestriansHit: this.pedestriansHit,
      chaseDurationS: Math.round(this.chaseTime),
    };
    this.arrest = rec;
    this.state = 'arrested';
    if (this.unit) this.unit.v = 0;
    return {
      type: 'police_arrest',
      data: { reason: this.reasonEn, how: howEn, chase_duration_s: rec.chaseDurationS, fines_jpy: rec.fineJpy, points: rec.points, incidents: rec.incidents },
    };
  }
}

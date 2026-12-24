import { tr } from '../../i18n';
import type { BehaviourEvent } from '../telemetry/types';
import type { RulesConfig } from '../scenarios/types';
import { FINES_BY_CLASS, RULES, speedingRule, type RuleCode, type RuleDef } from './japaneseRules';
import type { VehicleKind } from '../vehicles/params';

export interface Penalty {
  rule: RuleDef;
  simTime: number;
  sourceEventSeq: number;
  detail: string;
}

/**
 * Maps detected behavioural events to Japanese rule violations. Penalties are
 * derived data: the raw events remain the primary record, and each penalty
 * references the event that triggered it.
 */
export class PenaltySystem {
  readonly penalties: Penalty[] = [];

  constructor(
    private readonly config: RulesConfig,
    /** What the participant rides: fines (and which offences apply) depend on it. */
    private readonly kind: VehicleKind = 'car',
  ) {}

  get points(): number {
    return this.penalties.reduce((a, p) => a + p.rule.points, 0);
  }

  get fines(): number {
    return this.penalties.reduce((a, p) => a + (p.rule.fineJpy ?? 0), 0);
  }

  /** Returns the penalty created for this event, if any. */
  assess(e: BehaviourEvent): Penalty | null {
    if (!this.config.penaltiesEnabled) return null;
    let code: RuleCode | null = null;
    let detail = '';
    switch (e.type) {
      case 'red_light_violation':
        code = 'signal_disregard';
        detail = e.data.on_crosswalk
          ? tr(`Crossed on the zebra crossing on red at ${e.data.speed_kmh} km/h`, `赤信号の横断歩道を ${e.data.speed_kmh} km/h で横断`)
          : tr(`${e.data.speed_kmh} km/h at the stop line`, `停止線を ${e.data.speed_kmh} km/h で通過`);
        break;
      case 'stop_sign_violation':
        code = 'stop_sign';
        detail = tr(`slowest ${e.data.min_speed_in_zone_kmh} km/h — a full stop is required`, `最低速度 ${e.data.min_speed_in_zone_kmh} km/h — 完全に停止してください`);
        break;
      case 'pedestrian_yield_violation':
        code = 'pedestrian_obstruction';
        detail = tr(`${e.data.pedestrians} pedestrian(s) at the crossing`, `横断歩道に歩行者 ${e.data.pedestrians} 人`);
        break;
      case 'railroad_stop_violation':
        code = 'railroad_stop';
        detail = tr(`slowest ${e.data.min_speed_in_zone_kmh} km/h — stop before every crossing`, `最低速度 ${e.data.min_speed_in_zone_kmh} km/h — 踏切の手前では必ず停止`);
        break;
      case 'headlights_off_in_dark':
        code = 'no_lights';
        detail = tr('headlights must be on at night, in tunnels and in poor visibility', '夜間・トンネル・視界不良時は前照灯をつけてください');
        break;
      case 'situation_result':
        if (e.data.situation === 'ambulance' && e.data.outcome === 'blocked') {
          code = 'emergency_obstruction';
          detail = tr('pull over to the left and stop until the ambulance has passed', '左に寄って止まり、救急車が通り過ぎるまで待ちましょう');
        }
        break;
      case 'wrong_side_start':
        if (e.data.avoiding) break;
        code = 'lane_division';
        break;
      case 'off_road_start':
        if (e.data.location_kind === 'sidewalk') code = 'sidewalk_driving';
        break;
      case 'tailgating_start':
        code = 'following_distance';
        detail = tr(
          `${e.data.gap_m} m behind the car ahead at ${Math.round(Number(e.data.speed_kmh))} km/h — keep at least ${e.data.guide_m} m`,
          `${Math.round(Number(e.data.speed_kmh))} km/h で前の車まで ${e.data.gap_m} m — ${e.data.guide_m} m 以上あけましょう`,
        );
        break;
      case 'turn_without_signal':
      case 'lane_change_without_signal':
        code = 'signal_failure';
        detail = e.type === 'turn_without_signal' ? (e.data.turn === 'right' ? tr('right turn', '右折') : tr('left turn', '左折')) : tr('lane change', '車線変更');
        break;
      case 'high_beam_glare':
        code = 'dimming';
        detail = tr('dip to low beam (K) when a car comes the other way', '対向車がいるときはロービームに（K）');
        break;
      case 'collision':
        if (e.data.obstacle_type === 'pedestrian') {
          code = 'injury_accident';
          detail = tr('hitting a pedestrian is a criminal case: no fine, a court and licence points', '歩行者との人身事故は刑事事件：反則金ではなく裁判と違反点数');
        } else if (Number(e.data.impact_speed_mps) >= 1.5) {
          code = 'safe_driving';
          detail = tr(`collision with ${String(e.data.obstacle_type).replace('_', ' ')}`, '衝突');
        }
        break;
      case 'speeding_end': {
        const excess = Number(e.data.max_speed_kmh) - Number(e.data.speed_limit_kmh);
        // School zones are enforced strictly: no tolerance.
        const school = e.data.zone === 'school';
        if (excess > (school ? 0 : this.config.speedingPenaltyToleranceKmh)) {
          code = speedingRule(excess);
          detail = tr(
            `max ${Number(e.data.max_speed_kmh).toFixed(0)} km/h in a ${e.data.speed_limit_kmh} ${school ? 'school zone' : 'zone'}`,
            `制限 ${e.data.speed_limit_kmh} km/h の${school ? 'スクールゾーン' : '区間'}で最高 ${Number(e.data.max_speed_kmh).toFixed(0)} km/h`,
          );
        }
        break;
      }
    }
    if (e.type === 'cycle_sidewalk_fast') {
      code = 'cycle_sidewalk';
      detail = tr(`${e.data.speed_kmh} km/h on the pavement — ride slowly (about walking pace), pedestrians first`, `歩道を ${e.data.speed_kmh} km/h で走行 — 徐行し、歩行者優先で`);
    }
    if (!code) return null;
    let rule = RULES[code];
    if (this.kind !== 'car') {
      const table = FINES_BY_CLASS[this.kind];
      if (!(code in table)) return null; // not an offence for this vehicle class
      rule = { ...rule, fineJpy: table[code] ?? null, points: this.kind === 'bicycle' ? 0 : rule.points };
      if (this.kind === 'bicycle') rule = { ...rule, nameEn: `${rule.nameEn} (bicycle blue ticket)`, nameJa: `${rule.nameJa}（自転車・青切符）` };
    } else if (code === 'cycle_sidewalk') return null;
    const p: Penalty = { rule, simTime: e.sim_time_s, sourceEventSeq: e.seq, detail };
    this.penalties.push(p);
    return p;
  }
}

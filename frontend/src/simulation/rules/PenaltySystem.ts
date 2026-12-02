import type { BehaviourEvent } from '../telemetry/types';
import type { RulesConfig } from '../scenarios/types';
import { RULES, speedingRule, type RuleCode, type RuleDef } from './japaneseRules';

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

  constructor(private readonly config: RulesConfig) {}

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
        detail = `${e.data.speed_kmh} km/h at the stop line`;
        break;
      case 'stop_sign_violation':
        code = 'stop_sign';
        detail = `slowest ${e.data.min_speed_in_zone_kmh} km/h — a full stop is required`;
        break;
      case 'pedestrian_yield_violation':
        code = 'pedestrian_obstruction';
        detail = `${e.data.pedestrians} pedestrian(s) at the crossing`;
        break;
      case 'railroad_stop_violation':
        code = 'railroad_stop';
        detail = `slowest ${e.data.min_speed_in_zone_kmh} km/h — stop before every crossing`;
        break;
      case 'wrong_side_start':
        code = 'lane_division';
        break;
      case 'off_road_start':
        if (e.data.location_kind === 'sidewalk') code = 'sidewalk_driving';
        break;
      case 'tailgating_start':
        code = 'following_distance';
        detail = `headway ${e.data.time_headway_s} s`;
        break;
      case 'turn_without_signal':
      case 'lane_change_without_signal':
        code = 'signal_failure';
        detail = e.type === 'turn_without_signal' ? `${e.data.turn} turn` : 'lane change';
        break;
      case 'collision':
        if (Number(e.data.impact_speed_mps) >= 1.5 || e.data.obstacle_type === 'pedestrian') {
          code = 'safe_driving';
          detail =
            e.data.obstacle_type === 'pedestrian'
              ? 'collision with a pedestrian (injury points not modelled)'
              : `collision with ${String(e.data.obstacle_type).replace('_', ' ')}`;
        }
        break;
      case 'speeding_end': {
        const excess = Number(e.data.max_speed_kmh) - Number(e.data.speed_limit_kmh);
        // School zones are enforced strictly: no tolerance.
        const school = e.data.zone === 'school';
        if (excess > (school ? 0 : this.config.speedingPenaltyToleranceKmh)) {
          code = speedingRule(excess);
          detail = `max ${Number(e.data.max_speed_kmh).toFixed(0)} km/h in a ${e.data.speed_limit_kmh} ${school ? 'school zone (スクールゾーン)' : 'zone'}`;
        }
        break;
      }
    }
    if (!code) return null;
    const p: Penalty = { rule: RULES[code], simTime: e.sim_time_s, sourceEventSeq: e.seq, detail };
    this.penalties.push(p);
    return p;
  }
}

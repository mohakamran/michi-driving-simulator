import type { BehaviourEvent, BehaviourEventType, EventValue } from './types';

type Listener = (e: BehaviourEvent) => void;

/**
 * Append-only, in-order log of behavioural events. Events are stamped with
 * simulation time at the fixed step in which they were detected, so they do
 * not depend on rendering frame rate. `drain()` hands unsent events to a
 * persistence layer (Phase 3) without removing them from the local log.
 */
export class EventLog {
  readonly events: BehaviourEvent[] = [];
  private listeners = new Set<Listener>();
  private drainedUpTo = 0;

  emit(
    type: BehaviourEventType,
    simTime: number,
    simStep: number,
    pos: { x: number; z: number },
    speed: number,
    data: Record<string, EventValue> = {},
  ): BehaviourEvent {
    const e: BehaviourEvent = {
      seq: this.events.length,
      sim_time_s: simTime,
      sim_step: simStep,
      type,
      pos_x_m: pos.x,
      pos_z_m: pos.z,
      speed_mps: speed,
      data,
    };
    this.events.push(e);
    for (const l of this.listeners) l(e);
    return e;
  }

  subscribe(l: Listener): () => void {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  }

  drain(): BehaviourEvent[] {
    const out = this.events.slice(this.drainedUpTo);
    this.drainedUpTo = this.events.length;
    return out;
  }

  count(type: BehaviourEventType): number {
    let n = 0;
    for (const e of this.events) if (e.type === type) n++;
    return n;
  }
}

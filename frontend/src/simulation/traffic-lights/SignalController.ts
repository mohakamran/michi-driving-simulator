import type { SignalTiming } from '../maps/types';

export type SignalAspect = 'green' | 'yellow' | 'red';
export type SignalGroup = 'A' | 'B';

export interface SignalPhase {
  name: string;
  duration: number; // s
  A: SignalAspect;
  B: SignalAspect;
  /** Group whose green right-turn arrow is lit (its main lamp shows red). */
  arrow?: SignalGroup;
}

/**
 * Fixed-time two-group traffic-signal controller.
 *
 * Cycle: A green → A yellow → (A right-turn arrow) → all red → B green → B yellow → (B arrow) → all red.
 * Japanese practice: yellow 3 s (4 s on faster roads), all-red 2–3 s, arrow 5–7 s.
 * The state is a pure function of simulation time, so it is deterministic and
 * cannot drift with the frame rate.
 */
export class SignalController {
  readonly id: string;
  readonly phases: SignalPhase[];
  readonly cycleLength: number;
  private readonly offset: number;

  constructor(id: string, timing: SignalTiming) {
    if (timing.greenA <= 0 || timing.greenB <= 0 || timing.yellow < 0 || timing.allRed < 0) {
      throw new Error(`Invalid signal timing for ${id}`);
    }
    this.id = id;
    this.offset = timing.offset;
    const phases: SignalPhase[] = [
      { name: 'A_green', duration: timing.greenA, A: 'green', B: 'red' },
      { name: 'A_yellow', duration: timing.yellow, A: 'yellow', B: 'red' },
      { name: 'A_arrow', duration: timing.rightArrow ?? 0, A: 'red', B: 'red', arrow: 'A' },
      { name: 'all_red_1', duration: timing.allRed, A: 'red', B: 'red' },
      { name: 'B_green', duration: timing.greenB, A: 'red', B: 'green' },
      { name: 'B_yellow', duration: timing.yellow, A: 'red', B: 'yellow' },
      { name: 'B_arrow', duration: timing.rightArrow ?? 0, A: 'red', B: 'red', arrow: 'B' },
      { name: 'all_red_2', duration: timing.allRed, A: 'red', B: 'red' },
    ];
    this.phases = phases.filter((p) => p.duration > 0);
    this.cycleLength = this.phases.reduce((acc, p) => acc + p.duration, 0);
  }

  /** Phase index, the phase, and time remaining in it at simulation time t. */
  phaseAt(t: number): { index: number; phase: SignalPhase; remaining: number } {
    let tc = (t + this.offset) % this.cycleLength;
    if (tc < 0) tc += this.cycleLength;
    for (let i = 0; i < this.phases.length; i++) {
      const ph = this.phases[i];
      if (tc < ph.duration) return { index: i, phase: ph, remaining: ph.duration - tc };
      tc -= ph.duration;
    }
    // Floating-point edge: treat as start of the cycle.
    return { index: 0, phase: this.phases[0], remaining: this.phases[0].duration };
  }

  aspect(group: SignalGroup, t: number): SignalAspect {
    return this.phaseAt(t).phase[group];
  }

  /** Whether the group's green right-turn arrow (右折矢印) is lit at time t. */
  rightArrow(group: SignalGroup, t: number): boolean {
    return this.phaseAt(t).phase.arrow === group;
  }

  /** Whether this junction has right-turn arrow units. */
  get hasArrow(): boolean {
    return this.phases.some((p) => p.arrow);
  }

  /** Seconds until the given group's aspect next changes. */
  timeToChange(group: SignalGroup, t: number): number {
    const { index, remaining } = this.phaseAt(t);
    const current = this.phases[index][group];
    let acc = remaining;
    for (let k = 1; k <= this.phases.length; k++) {
      const ph = this.phases[(index + k) % this.phases.length];
      if (ph[group] !== current) return acc;
      acc += ph.duration;
    }
    return Infinity;
  }
}

/** 点滅信号: lights that only flash, once a second: yellow for group A, red for group B. */
export class FlashingSignal {
  readonly hasArrow = false;
  aspect(group: SignalGroup, t: number): SignalAspect | 'off' {
    return t % 1 < 0.5 ? (group === 'A' ? 'yellow' : 'red') : 'off';
  }
  rightArrow(): boolean {
    return false;
  }
}

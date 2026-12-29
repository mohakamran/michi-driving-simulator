import type { SignalTiming } from '../maps/types';

export type SignalAspect = 'green' | 'yellow' | 'red';
export type SignalGroup = 'A' | 'B';

export interface SignalPhase {
  name: string;
  duration: number; // s
  A: SignalAspect;
  B: SignalAspect;
  /** Group with green arrows lit under its red lamp: → only, or ← ↑. */
  arrow?: SignalGroup;
  ways?: 'right' | 'ahead';
  /** 歩車分離: everybody on foot may cross. */
  walk?: boolean;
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
  /** 歩車分離式. */
  readonly scramble: boolean;
  /** ← ↑ → under the lamps. */
  readonly allArrows: boolean;
  private readonly offset: number;

  constructor(id: string, timing: SignalTiming) {
    if (timing.greenA <= 0 || timing.greenB <= 0 || timing.yellow < 0 || timing.allRed < 0) {
      throw new Error(`Invalid signal timing for ${id}`);
    }
    this.id = id;
    this.offset = timing.offset;
    this.scramble = !!timing.scramble;
    this.allArrows = !!timing.arrows;
    const go = (g: SignalGroup, duration: number): SignalPhase =>
      timing.arrows ? { name: `${g}_ahead`, duration, A: 'red', B: 'red', arrow: g, ways: 'ahead' } : { name: `${g}_green`, duration, A: g === 'A' ? 'green' : 'red', B: g === 'B' ? 'green' : 'red' };
    const phases: SignalPhase[] = [
      go('A', timing.greenA),
      { name: 'A_yellow', duration: timing.yellow, A: 'yellow', B: 'red' },
      { name: 'A_arrow', duration: timing.rightArrow ?? 0, A: 'red', B: 'red', arrow: 'A', ways: 'right' },
      { name: 'all_red_1', duration: timing.allRed, A: 'red', B: 'red' },
      go('B', timing.greenB),
      { name: 'B_yellow', duration: timing.yellow, A: 'red', B: 'yellow' },
      { name: 'B_arrow', duration: timing.rightArrow ?? 0, A: 'red', B: 'red', arrow: 'B', ways: 'right' },
      { name: 'all_red_2', duration: timing.allRed, A: 'red', B: 'red' },
      { name: 'walk', duration: timing.scramble ?? 0, A: 'red', B: 'red', walk: true },
      { name: 'all_red_3', duration: timing.scramble ? 3 : 0, A: 'red', B: 'red' },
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
    const p = this.phaseAt(t).phase;
    return p.arrow === group && p.ways === 'right';
  }
  /** Whether the green arrows for straight on and left (← ↑) are lit. */
  aheadArrow(group: SignalGroup, t: number): boolean {
    const p = this.phaseAt(t).phase;
    return p.arrow === group && p.ways === 'ahead';
  }

  /** May people walk alongside this group's traffic? With 歩車分離 only in their own phase. */
  private walks(p: SignalPhase, group: SignalGroup): boolean {
    return this.scramble ? !!p.walk : p[group] === 'green' || (p.arrow === group && p.ways === 'ahead');
  }
  walk(group: SignalGroup, t: number): 'walk' | 'flash' | 'dont_walk' {
    const { index, phase, remaining } = this.phaseAt(t);
    if (!this.walks(phase, group)) return 'dont_walk';
    let left = remaining;
    for (let k = 1; k < this.phases.length; k++) {
      const next = this.phases[(index + k) % this.phases.length];
      if (!this.walks(next, group)) break;
      left += next.duration;
    }
    return left > 6 ? 'walk' : 'flash';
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
  readonly allArrows = false;
  rightArrow(): boolean {
    return false;
  }
  aheadArrow(): boolean {
    return false;
  }
}

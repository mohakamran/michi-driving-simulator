import { SignalController, type SignalGroup, type SignalPhase } from './SignalController';

/** Car signal rests on green until a pedestrian asks to cross. */
const IDLE: SignalPhase = { name: 'A_green', duration: Infinity, A: 'green', B: 'red' };

/** Sequence run after a button press: group A = road traffic, group B = pedestrians. */
const SEQUENCE: SignalPhase[] = [
  { name: 'A_yellow', duration: 3, A: 'yellow', B: 'red' },
  { name: 'all_red_1', duration: 2, A: 'red', B: 'red' },
  { name: 'B_green', duration: 14, A: 'red', B: 'green' },
  { name: 'all_red_2', duration: 2, A: 'red', B: 'red' },
];
const SEQUENCE_LENGTH = SEQUENCE.reduce((s, p) => s + p.duration, 0);

/** Delay between a press and the car signal changing (s). */
export const PUSH_BUTTON_DELAY = 3;
/** Shortest car green between two pedestrian phases (s). */
export const PUSH_BUTTON_MIN_CAR_GREEN = 25;

/**
 * 押しボタン式信号: a mid-block pedestrian crossing signal.
 *
 * Cars see green until a pedestrian presses the button. After a short delay (and once the cars
 * have had their minimum green) the car signal goes yellow, red, then pedestrians get the walk
 * signal; afterwards cars go back to green until the next press. The state is a pure function
 * of simulation time and the accepted requests, so it is deterministic.
 */
export class PushButtonSignal extends SignalController {
  /** Start of the current or pending sequence, or null when resting on car green. */
  private cycleStart: number | null = null;
  /** When the cars last got green (−∞ before the first sequence). */
  private carGreenSince = -Infinity;
  /** Simulation time of the last accepted press (null: none yet). */
  requestedAt: number | null = null;
  /** Number of accepted presses so far. */
  requests = 0;

  constructor(id: string) {
    super(id, { greenA: PUSH_BUTTON_MIN_CAR_GREEN, greenB: 14, yellow: 3, allRed: 2, offset: 0 });
  }

  /** True while a press is waiting or the pedestrian sequence is running. */
  pending(t: number): boolean {
    return this.cycleStart !== null && t < this.cycleStart + SEQUENCE_LENGTH;
  }

  /** A pedestrian presses the button. Returns false if a request is already pending. */
  request(t: number): boolean {
    if (this.pending(t)) return false;
    if (this.cycleStart !== null) this.carGreenSince = this.cycleStart + SEQUENCE_LENGTH;
    this.cycleStart = Math.max(t + PUSH_BUTTON_DELAY, this.carGreenSince + PUSH_BUTTON_MIN_CAR_GREEN);
    this.requestedAt = t;
    this.requests++;
    return true;
  }

  override phaseAt(t: number): { index: number; phase: SignalPhase; remaining: number } {
    if (this.cycleStart === null) return { index: 0, phase: IDLE, remaining: Infinity };
    if (t < this.cycleStart) return { index: 0, phase: IDLE, remaining: this.cycleStart - t };
    let tc = t - this.cycleStart;
    for (let i = 0; i < SEQUENCE.length; i++) {
      if (tc < SEQUENCE[i].duration) return { index: i + 1, phase: SEQUENCE[i], remaining: SEQUENCE[i].duration - tc };
      tc -= SEQUENCE[i].duration;
    }
    return { index: 0, phase: IDLE, remaining: Infinity };
  }

  override timeToChange(group: SignalGroup, t: number): number {
    const { index, phase, remaining } = this.phaseAt(t);
    if (!Number.isFinite(remaining)) return Infinity;
    const current = phase[group];
    let acc = remaining;
    const rest = index === 0 ? [...SEQUENCE, IDLE] : [...SEQUENCE.slice(index), IDLE];
    for (const ph of rest) {
      if (ph[group] !== current) return acc;
      acc += ph.duration;
    }
    return Infinity;
  }
}

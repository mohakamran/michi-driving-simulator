import type { PedalAxis, WheelConfig } from './GamepadControls';
import type { Pad } from './pads';

export type LearnStep = 'steer' | 'centre' | 'throttle' | 'brake' | 'done';

interface Travel {
  first: number;
  min: number;
  max: number;
  /** Last value and how long it has stayed there (s). */
  last: number;
  still: number;
}

/**
 * Learns steering and pedals from what the player does: wheel fully left (and held), wheel back to the
 * middle, accelerator down and up, brake down and up. It goes by how far each axis really moves, because a
 * browser shows 0 for an axis that has not moved yet, wherever it really stands.
 */
export class WheelLearner {
  step: LearnStep = 'steer';
  private seen = new Map<string, Travel>();
  private steer = { pad: '', axis: -1, end: 0 };
  private result: { steerAxis: number; steerInvert: boolean; steerRange: number; throttle?: PedalAxis; brake?: PedalAxis; pedalsId?: string };

  constructor(private readonly deviceId: string) {
    this.result = { steerAxis: 0, steerInvert: false, steerRange: 1 };
  }

  update(pads: Pad[], dt: number): void {
    if (this.step === 'done') return;
    for (const p of pads)
      p.axes.forEach((v, axis) => {
        const key = `${axis}|${p.id}`;
        const t = this.seen.get(key);
        if (!t) {
          if (v !== 0) this.seen.set(key, { first: v, min: v, max: v, last: v, still: 0 });
          return;
        }
        t.min = Math.min(t.min, v);
        t.max = Math.max(t.max, v);
        t.still = Math.abs(v - t.last) < 0.02 ? t.still + dt : 0;
        if (t.still === 0) t.last = v;
      });
    if (this.step === 'steer') this.learnSteer();
    else if (this.step === 'centre') {
      const v = pads.find((p) => p.id === this.steer.pad)?.axes[this.steer.axis] ?? 0;
      if (Math.abs(v) < 0.08) this.next('throttle');
    } else this.learnPedal(this.step);
  }

  private next(step: LearnStep): void {
    this.step = step;
    this.seen.clear();
  }

  private learnSteer(): void {
    let best: [string, Travel] | null = null;
    // Only the wheel itself, and only an axis that was moved here: a pedal at rest stands at an end without moving.
    for (const e of this.seen) if (e[0].endsWith(`|${this.deviceId}`) && e[1].max - e[1].min > 0.25 && (!best || e[1].max - e[1].min > best[1].max - best[1].min)) best = e;
    if (!best || best[1].still < 0.7 || Math.abs(best[1].last) < 0.25) return;
    const axis = parseInt(best[0], 10);
    this.steer = { pad: this.deviceId, axis, end: best[1].last };
    this.result = { steerAxis: axis, steerInvert: best[1].last > 0, steerRange: Math.min(1, Math.abs(best[1].last)) };
    this.next('centre');
  }

  private learnPedal(which: 'throttle' | 'brake'): void {
    let best: { axis: number; pad: string; rest: number; full: number; travel: number } | null = null;
    for (const [key, t] of this.seen) {
      const i = key.indexOf('|');
      const axis = Number(key.slice(0, i));
      const pad = key.slice(i + 1);
      if (pad === this.steer.pad && axis === this.steer.axis) continue;
      const travel = t.max - t.min;
      // Pressed well down and let go again. The released end is the one where the movement began, so holding
      // the pedal down for a while is not mistaken for letting go.
      if (travel < 0.6 || t.still < 0.4) continue;
      const [rest, full] = t.first - t.min < t.max - t.first ? [t.min, t.max] : [t.max, t.min];
      if (Math.abs(t.last - rest) > travel * 0.12) continue;
      const other = this.result.throttle;
      // Both pedals on one axis (old driver modes): only the opposite direction can be the brake.
      if (which === 'brake' && other && other.axis === axis && pad === (this.result.pedalsId ?? this.deviceId) && Math.sign(full - rest) === Math.sign(other.full - other.rest)) continue;
      if (!best || travel > best.travel) best = { axis, pad, rest, full, travel };
    }
    if (!best) return;
    this.result[which] = { axis: best.axis, rest: best.rest, full: best.full };
    if (best.pad !== this.deviceId) this.result.pedalsId = best.pad;
    this.next(which === 'throttle' ? 'brake' : 'done');
  }

  /** The learned settings on top of `cfg` (buttons and the rest stay). */
  apply(cfg: WheelConfig): WheelConfig {
    const { throttle, brake, ...r } = this.result;
    return { ...cfg, ...r, pedalsId: r.pedalsId, throttle: throttle ?? cfg.throttle, brake: brake ?? cfg.brake, deviceId: this.deviceId, enabled: true, calibrated: true };
  }
}

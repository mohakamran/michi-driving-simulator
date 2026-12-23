import { describe, expect, it } from 'vitest';
import { createEngineVoice, ENGINE_OF, engineOfStyle, ENGINES, soundRpm, workletSource, type EngineId } from '../src/features/simulation/engineVoice';
import { VEHICLE_MODELS } from '../src/simulation/vehicles/catalog';

const RATE = 24000;

function run(id: EngineId, rpm: number, load: number, seconds: number): Float32Array {
  const v = createEngineVoice(RATE, ENGINES[id]);
  v.rpm = rpm;
  v.load = load;
  v.render(new Float32Array(RATE));
  const out = new Float32Array(RATE * seconds);
  v.render(out);
  return out;
}

const rms = (a: Float32Array) => Math.sqrt(a.reduce((s, v) => s + v * v, 0) / a.length);
/** Strength of one frequency (Goertzel). */
function level(a: Float32Array, hz: number): number {
  let re = 0;
  let im = 0;
  for (let i = 0; i < a.length; i++) {
    const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / a.length);
    re += a[i] * w * Math.cos((2 * Math.PI * hz * i) / RATE);
    im += a[i] * w * Math.sin((2 * Math.PI * hz * i) / RATE);
  }
  return Math.hypot(re, im) / a.length;
}

describe('engine voices', () => {
  const ids = Object.keys(ENGINES) as EngineId[];

  it.each(ids)('%s: clean, never clipping, louder under load', (id) => {
    const p = ENGINES[id];
    const idle = run(id, p.idle, 0, 2);
    const full = run(id, p.idle * 3.5, 1, 2);
    for (const a of [idle, full]) {
      expect(a.every(Number.isFinite)).toBe(true);
      expect(Math.max(...a)).toBeLessThan(1);
      expect(Math.abs(a.reduce((s, v) => s + v, 0) / a.length)).toBeLessThan(0.02);
    }
    expect(rms(idle)).toBeGreaterThan(0.02);
    expect(rms(full)).toBeGreaterThan(rms(idle) * 1.2);
  });

  it('a four-cylinder fires twice a turn, a three-cylinder one and a half times, a single every other turn', () => {
    for (const [id, perTurn] of [['sedan', 2], ['kei', 1.5], ['scooter', 0.5]] as const) {
      const a = run(id, 3000, 0.7, 2);
      const fire = 50 * perTurn;
      expect(level(a, fire), id).toBeGreaterThan(level(a, fire * 1.27) * 3);
    }
  });

  it('no two moments are the same, unlike a looped tone', () => {
    const a = run('small', 760, 0, 2);
    const cycle = Math.round((RATE * 120) / 760);
    let diff = 0;
    for (let i = 0; i < cycle * 4; i++) diff += (a[i] - a[i + cycle]) ** 2;
    expect(Math.sqrt(diff / (cycle * 4)) / rms(a)).toBeGreaterThan(0.1);
  });

  it('the audio thread runs the same generator from its source text', () => {
    let made: (new (o: unknown) => { process(i: unknown, o: Float32Array[][]): boolean }) | undefined;
    class Base {
      port = { onmessage: null };
    }
    new Function('AudioWorkletProcessor', 'registerProcessor', 'sampleRate', workletSource())(Base, (_: string, c: never) => (made = c), RATE);
    const out = new Float32Array(4800);
    expect(new made!({ processorOptions: ENGINES.twin }).process([], [[out]])).toBe(true);
    expect(rms(out)).toBeGreaterThan(0.01);
  });

  it('every motor vehicle has its engine, and bicycles have none', () => {
    for (const m of VEHICLE_MODELS) expect(!!ENGINE_OF[m.id], m.id).toBe(m.params.kind !== 'bicycle');
    expect(engineOfStyle('bus')).toBe('diesel');
    expect(soundRpm(ENGINES.superbike, 5000, 1, 60)).toBeGreaterThan(8000);
  });
});

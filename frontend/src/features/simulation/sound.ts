/**
 * Procedural sound (Web Audio). Every sound is synthesised at run time — no
 * recorded samples are shipped. Categories can be switched on and off
 * independently (see SoundSettings):
 *
 *  - engine:       own engine (RPM from a simple automatic gearbox model), tyre/wind noise, nearby AI cars
 *  - signals:      accessible pedestrian-signal tones (誘導音) at crossings while the walk light is on:
 *                  a two-note "cuckoo" for one crossing direction and a "piyo" chirp for the other
 *  - pedestrians:  footsteps and a murmur of voices near people on the sidewalk
 *  - effects:      indicator relay, collisions, rain
 *  - siren:        patrol car siren during a chase
 *
 * Audio starts only after a user gesture (browser autoplay policy).
 */
export interface SoundSettings {
  enabled: boolean;
  volume: number;
  engine: boolean;
  signals: boolean;
  pedestrians: boolean;
  effects: boolean;
  siren: boolean;
}

export const DEFAULT_SOUND: SoundSettings = { enabled: true, volume: 0.8, engine: true, signals: true, pedestrians: true, effects: true, siren: true };

export type WalkTone = 'cuckoo' | 'piyo';

export interface SoundFrame {
  /** Simulation running (not paused / over). */
  active: boolean;
  /** Engine running (off before the start-up routine's ignition step). */
  engineOn: boolean;
  inCar: boolean;
  listener: { x: number; z: number };
  speed: number; // m/s
  throttle: number; // 0..1
  reverse: boolean;
  blink: boolean | null; // indicator lamp state, null = indicator off
  rain: boolean;
  /** Crossings currently showing "walk", with their tone. */
  walk: { x: number; z: number; tone: WalkTone }[];
  /** Pedestrians (position, moving or not). */
  peds: { x: number; z: number; moving: boolean }[];
  /** Other cars (position, speed). */
  cars: { x: number; z: number; v: number }[];
  /** Siren loudness 0..1 (distance-based), 0 = off. */
  siren: number;
  /** Impact speeds (m/s) of collisions since the last frame. */
  impacts: number[];
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const GEARS = [0, 18, 36, 56, 80, 110, 300];

export class SoundSystem {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private exterior!: BiquadFilterNode;
  private bus: Record<'engine' | 'signals' | 'pedestrians' | 'effects' | 'siren', GainNode> = {} as never;
  private noise!: AudioBuffer;
  // Continuous voices.
  private engA!: OscillatorNode;
  private engB!: OscillatorNode;
  private engFilter!: BiquadFilterNode;
  private engGain!: GainNode;
  private roadGain!: GainNode;
  private trafficGain!: GainNode;
  private rainGain!: GainNode;
  private murmurGain!: GainNode;
  private murmurFilter!: BiquadFilterNode;
  private sirenOsc!: OscillatorNode;
  private sirenGain!: GainNode;
  // Schedulers.
  private nextCuckoo = 0;
  private nextPiyo = 0;
  private nextStep = 0;
  private lastBlink: boolean | null = null;
  private unlockBound = false;

  private ensure(): boolean {
    if (this.ctx) return true;
    try {
      const ctx = new AudioContext();
      this.ctx = ctx;
      this.master = ctx.createGain();
      this.master.connect(ctx.destination);
      // Outside sounds are muffled when heard from inside the cabin.
      this.exterior = ctx.createBiquadFilter();
      this.exterior.type = 'lowpass';
      this.exterior.frequency.value = 12000;
      this.exterior.connect(this.master);
      for (const k of ['engine', 'signals', 'pedestrians', 'effects', 'siren'] as const) {
        const g = ctx.createGain();
        g.connect(k === 'engine' || k === 'effects' ? this.master : this.exterior);
        this.bus[k] = g;
      }
      // 2 s of white noise, shared by all noise voices.
      this.noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
      const d = this.noise.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

      // Engine: two detuned oscillators through a throttle-dependent low-pass.
      this.engFilter = ctx.createBiquadFilter();
      this.engFilter.type = 'lowpass';
      this.engFilter.Q.value = 2;
      this.engGain = ctx.createGain();
      this.engGain.gain.value = 0;
      this.engA = ctx.createOscillator();
      this.engA.type = 'sawtooth';
      this.engB = ctx.createOscillator();
      this.engB.type = 'square';
      const bG = ctx.createGain();
      bG.gain.value = 0.5;
      this.engA.connect(this.engFilter);
      this.engB.connect(bG).connect(this.engFilter);
      this.engFilter.connect(this.engGain).connect(this.bus.engine);
      this.engA.start();
      this.engB.start();
      this.roadGain = this.loopNoise('bandpass', 500, 0.7, this.bus.engine);
      this.trafficGain = this.loopNoise('lowpass', 380, 1, this.bus.engine);
      this.rainGain = this.loopNoise('highpass', 1800, 0.5, this.bus.effects);
      this.murmurFilter = ctx.createBiquadFilter();
      this.murmurGain = this.loopNoise('bandpass', 700, 3, this.bus.pedestrians, this.murmurFilter);

      // Siren: Japanese patrol-car wail (rising/falling sweep).
      this.sirenOsc = ctx.createOscillator();
      this.sirenOsc.type = 'sawtooth';
      this.sirenOsc.frequency.value = 700;
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.4;
      const lfoG = ctx.createGain();
      lfoG.gain.value = 260;
      lfo.connect(lfoG).connect(this.sirenOsc.frequency);
      const sf = ctx.createBiquadFilter();
      sf.type = 'lowpass';
      sf.frequency.value = 1800;
      this.sirenGain = ctx.createGain();
      this.sirenGain.gain.value = 0;
      this.sirenOsc.connect(sf).connect(this.sirenGain).connect(this.bus.siren);
      this.sirenOsc.start();
      lfo.start();
      this.bindUnlock();
      return true;
    } catch {
      this.ctx = null;
      return false;
    }
  }

  /** Resume a suspended context on the next user interaction. */
  private bindUnlock(): void {
    if (this.unlockBound) return;
    this.unlockBound = true;
    const resume = () => {
      if (this.ctx && this.ctx.state === 'suspended') void this.ctx.resume();
    };
    window.addEventListener('pointerdown', resume);
    window.addEventListener('keydown', resume);
  }

  private loopNoise(type: BiquadFilterType, freq: number, q: number, out: AudioNode, filter?: BiquadFilterNode): GainNode {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const f = filter ?? ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.value = 0;
    src.connect(f).connect(g).connect(out);
    src.start(0, Math.random() * 1.9);
    return g;
  }

  private set(param: AudioParam, v: number, tc = 0.08): void {
    param.setTargetAtTime(v, this.ctx!.currentTime, tc);
  }

  /** Short tone with an attack/decay envelope, optionally swept. */
  private tone(at: number, f0: number, f1: number, dur: number, vol: number, out: AudioNode, type: OscillatorType = 'sine'): void {
    const ctx = this.ctx!;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(f0, at);
    o.frequency.linearRampToValueAtTime(f1, at + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(vol, at + 0.012);
    g.gain.setValueAtTime(vol, at + dur * 0.7);
    g.gain.linearRampToValueAtTime(0, at + dur);
    o.connect(g).connect(out);
    o.start(at);
    o.stop(at + dur + 0.02);
  }

  /** Noise burst through a filter (clicks, footsteps, thumps). */
  private burst(at: number, dur: number, vol: number, type: BiquadFilterType, freq: number, out: AudioNode, q = 1): void {
    const ctx = this.ctx!;
    const s = ctx.createBufferSource();
    s.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, at);
    g.gain.exponentialRampToValueAtTime(0.0005, at + dur);
    s.connect(f).connect(g).connect(out);
    s.start(at, Math.random() * 1.5, dur + 0.05);
  }

  update(f: SoundFrame, s: SoundSettings): void {
    const on = s.enabled && f.active;
    if (!this.ctx) {
      if (!on) return;
      if (!this.ensure()) return;
    }
    const ctx = this.ctx!;
    if (ctx.state === 'suspended') void ctx.resume();
    const now = ctx.currentTime;
    this.set(this.master.gain, on ? s.volume : 0, 0.05);
    this.set(this.bus.engine.gain, s.engine && f.engineOn ? 1 : 0, f.engineOn ? 0.25 : 0.05);
    this.set(this.bus.signals.gain, s.signals ? 1 : 0);
    this.set(this.bus.pedestrians.gain, s.pedestrians ? 1 : 0);
    this.set(this.bus.effects.gain, s.effects ? 1 : 0);
    this.set(this.bus.siren.gain, s.siren ? 1 : 0);
    this.set(this.exterior.frequency, f.inCar ? 2600 : 12000, 0.2);
    if (!on) {
      this.lastBlink = f.blink;
      return;
    }
    const L = f.listener;
    const dist = (p: { x: number; z: number }) => Math.hypot(p.x - L.x, p.z - L.z);

    // --- Engine (simple automatic gearbox: RPM rises through each gear band).
    const kmh = Math.abs(f.speed) * 3.6;
    let gi = 0;
    while (gi < GEARS.length - 2 && kmh > GEARS[gi + 1]) gi++;
    const band = (kmh - GEARS[gi]) / (GEARS[gi + 1] - GEARS[gi]);
    const rpm = f.reverse ? 900 + kmh * 120 : 800 + (gi === 0 ? band * 2600 : 1400 + band * 2400) + f.throttle * 500;
    const fire = rpm / 30; // 4-cylinder firing frequency
    this.set(this.engA.frequency, fire, 0.05);
    this.set(this.engB.frequency, fire * 0.501, 0.05);
    this.set(this.engFilter.frequency, 220 + f.throttle * 1400 + rpm * 0.12, 0.05);
    this.set(this.engGain.gain, 0.07 + f.throttle * 0.1, 0.05);
    this.set(this.roadGain.gain, clamp01(kmh / 110) * 0.35, 0.2);
    let traffic = 0;
    for (const c of f.cars) {
      const d = dist(c);
      if (d < 45) traffic += (0.25 + c.v / 15) * (1 - d / 45) ** 2;
    }
    this.set(this.trafficGain.gain, Math.min(0.5, traffic * 0.35), 0.3);

    // --- Effects.
    this.set(this.rainGain.gain, f.rain ? (f.inCar ? 0.16 : 0.09) : 0, 0.5);
    if (f.blink !== null && this.lastBlink !== null && f.blink !== this.lastBlink) {
      // Relay click on both edges ("カチ・カチ").
      this.burst(now, 0.03, 0.35, 'bandpass', f.blink ? 3200 : 2300, this.bus.effects, 4);
    }
    this.lastBlink = f.blink;
    for (const imp of f.impacts) {
      const v = clamp01(imp / 8);
      this.burst(now, 0.35 + v * 0.3, 0.3 + v * 0.7, 'lowpass', 500 + v * 900, this.bus.effects);
      this.tone(now, 90, 45, 0.25, 0.25 + v * 0.4, this.bus.effects);
    }

    // --- Pedestrian-signal tones, per tone kind; loudness from the nearest crossing.
    let cuckoo = 0;
    let piyo = 0;
    for (const w of f.walk) {
      const v = clamp01(1 - dist(w) / 70) ** 2;
      if (w.tone === 'cuckoo') cuckoo = Math.max(cuckoo, v);
      else piyo = Math.max(piyo, v);
    }
    if (cuckoo > 0.01 && this.nextCuckoo < now + 0.12) {
      const t = Math.max(now + 0.02, this.nextCuckoo);
      this.tone(t, 1170, 1170, 0.2, 0.22 * cuckoo, this.bus.signals, 'triangle');
      this.tone(t + 0.26, 920, 920, 0.38, 0.22 * cuckoo, this.bus.signals, 'triangle');
      this.nextCuckoo = t + 1.6;
    } else if (cuckoo <= 0.01) this.nextCuckoo = 0;
    if (piyo > 0.01 && this.nextPiyo < now + 0.12) {
      const t = Math.max(now + 0.02, this.nextPiyo);
      this.tone(t, 2300, 3300, 0.09, 0.16 * piyo, this.bus.signals);
      this.tone(t + 0.14, 2500, 3400, 0.1, 0.16 * piyo, this.bus.signals);
      this.nextPiyo = t + 1.0;
    } else if (piyo <= 0.01) this.nextPiyo = 0;

    // --- Pedestrians: footsteps from the nearest walkers, murmur from the crowd around.
    let near = 0;
    let crowd = 0;
    let nearestD = Infinity;
    for (const p of f.peds) {
      const d = dist(p);
      if (d < 30) crowd += 1 - d / 30;
      if (p.moving && d < 14) {
        near++;
        nearestD = Math.min(nearestD, d);
      }
    }
    if (near > 0 && this.nextStep < now + 0.1) {
      const t = Math.max(now + 0.01, this.nextStep);
      const vol = 0.12 * clamp01(1 - nearestD / 14) + 0.03;
      this.burst(t, 0.06, vol, 'bandpass', 900 + Math.random() * 700, this.bus.pedestrians, 1.5);
      // About two steps per second per walker (with some irregularity), capped.
      this.nextStep = t + (0.5 / Math.min(near, 6)) * (0.8 + Math.random() * 0.4);
    }
    this.set(this.murmurGain.gain, Math.min(0.12, crowd * 0.025), 0.6);
    this.set(this.murmurFilter.frequency, 550 + Math.sin(now * 2.3) * 120 + Math.sin(now * 5.1) * 80, 0.1);

    // --- Siren.
    this.set(this.sirenGain.gain, clamp01(f.siren) * 0.12, 0.1);
  }

  dispose(): void {
    void this.ctx?.close();
    this.ctx = null;
  }
}

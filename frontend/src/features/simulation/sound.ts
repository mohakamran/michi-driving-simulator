import { autoRpm } from '../../simulation/physics/transmission';
import { ENGINES, EngineNode, soundRpm, type EngineId } from './engineVoice';

/**
 * Procedural sound (Web Audio). Every sound is synthesised at run time — no
 * recorded samples are shipped. Categories can be switched on and off
 * independently (see SoundSettings):
 *
 *  - engine:       own engine and those of the nearest vehicles, cylinder by cylinder (engineVoice.ts),
 *                  tyre and wind noise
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
  /** The instructor teaches when a rule is broken, and warns before it is. */
  coach: 'off' | 'lessons' | 'always';
  /** A beep while over the speed limit. */
  chime: boolean;
  /** Loudness of the instructor 0..1. */
  voiceVolume: number;
}

export const DEFAULT_SOUND: SoundSettings = { enabled: true, volume: 0.8, engine: true, signals: true, pedestrians: true, effects: true, siren: true, coach: 'always', chime: true, voiceVolume: 1 };

export type WalkTone = 'cuckoo' | 'piyo';

export interface SoundFrame {
  /** Simulation running (not paused / over). */
  active: boolean;
  /** Engine running (off before the start-up routine's ignition step). */
  engineOn: boolean;
  inCar: boolean;
  listener: { x: number; z: number; yaw?: number };
  speed: number; // m/s
  throttle: number; // 0..1
  reverse: boolean;
  /** Engine speed from the gearbox model (rpm), when known. */
  rpm?: number;
  /** Which engine is fitted. */
  engine?: EngineId;
  /** Brake pedal 0..1 (for the brake / tyre sound). */
  brake?: number;
  /** Share of tyre grip in use 0..1 (≈1 = sliding: tyre screech). */
  grip?: number;
  blink: boolean | null; // indicator lamp state, null = indicator off
  rain: boolean;
  /** Crossings currently showing "walk", with their tone. */
  walk: { x: number; z: number; tone: WalkTone }[];
  /** Pedestrians (position, moving or not). */
  peds: { x: number; z: number; moving: boolean }[];
  /** Other vehicles (position, speed, acceleration, engine). */
  cars: { id: number; x: number; z: number; v: number; vx: number; vz: number; accel: number; engine: EngineId }[];
  /** Siren loudness 0..1 (distance-based), 0 = off. */
  siren: number;
  /** Loudness of an ambulance's two-tone siren (ピーポー) 0..1. */
  ambulance?: number;
  /** Impact speeds (m/s) of collisions since the last frame. */
  impacts: number[];
  /** Horn held: a car's two-tone horn, a motorbike's lighter horn, or a bicycle bell. */
  horn?: HornKind | null;
}

export type HornKind = 'car' | 'moto' | 'bell';

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const GEARS = [0, 18, 36, 56, 80, 110, 300];

export class SoundSystem {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private exterior!: BiquadFilterNode;
  private bus: Record<'engine' | 'signals' | 'pedestrians' | 'effects' | 'siren', GainNode> = {} as never;
  private noise!: AudioBuffer;
  // Continuous voices.
  private own!: EngineNode;
  private ownTone!: BiquadFilterNode;
  private motor!: OscillatorNode;
  private motorGain!: GainNode;
  /** Hybrid: whether the petrol engine is running at the moment. */
  private petrol = true;
  /** The engines of the nearest vehicles, each heard from its own direction. */
  private near: { node: EngineNode; pan: StereoPannerNode; id: number }[] = [];
  private scrubGain!: GainNode;
  private screechGain!: GainNode;
  private squealOsc!: OscillatorNode;
  private squealGain!: GainNode;
  private starterOsc!: OscillatorNode;
  private starterGain!: GainNode;
  /** Engine start sequence: time the key was turned (crank, then catch and settle). */
  private startAt = -1;
  private lastEngineOn = false;
  private roadGain!: GainNode;
  private trafficGain!: GainNode;
  private rainGain!: GainNode;
  private murmurGain!: GainNode;
  private murmurFilter!: BiquadFilterNode;
  private sirenOsc!: OscillatorNode;
  private sirenGain!: GainNode;
  private peepoOsc!: OscillatorNode;
  private peepoGain!: GainNode;
  private hornA!: OscillatorNode;
  private hornB!: OscillatorNode;
  private hornGain!: GainNode;
  private hornFilter!: BiquadFilterNode;
  private nextBell = 0;
  private bellHeld = false;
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

      // Engines. From inside the cabin the firewall takes the brightness off one's own.
      const ready = EngineNode.load(ctx);
      this.own = new EngineNode(ctx, ready, ENGINES.small);
      this.ownTone = ctx.createBiquadFilter();
      this.ownTone.type = 'lowpass';
      this.ownTone.Q.value = 0.4;
      this.own.out.connect(this.ownTone).connect(this.bus.engine);
      this.near = Array.from({ length: 3 }, () => {
        const node = new EngineNode(ctx, ready, ENGINES.small);
        const pan = ctx.createStereoPanner();
        node.out.connect(pan).connect(this.exterior);
        return { node, pan, id: -1 };
      });
      // The hum of a hybrid's electric motor.
      this.motor = ctx.createOscillator();
      this.motor.type = 'sine';
      this.motorGain = ctx.createGain();
      this.motorGain.gain.value = 0;
      this.motor.connect(this.motorGain).connect(this.bus.engine);
      this.motor.start();
      // Tyres: scrub under braking, screech when sliding; a faint squeal from the brakes near a stop.
      this.scrubGain = this.loopNoise('bandpass', 850, 1.2, this.bus.engine);
      this.screechGain = this.loopNoise('bandpass', 1500, 7, this.bus.effects);
      this.squealOsc = ctx.createOscillator();
      this.squealOsc.frequency.value = 3600;
      this.squealGain = ctx.createGain();
      this.squealGain.gain.value = 0;
      this.squealOsc.connect(this.squealGain).connect(this.bus.effects);
      this.squealOsc.start();
      // Starter motor: a pulsing whine (the engine turning over against compression).
      this.starterOsc = ctx.createOscillator();
      this.starterOsc.type = 'sawtooth';
      this.starterOsc.frequency.value = 160;
      const starterF = ctx.createBiquadFilter();
      starterF.type = 'lowpass';
      starterF.frequency.value = 900;
      this.starterGain = ctx.createGain();
      this.starterGain.gain.value = 0;
      this.starterOsc.connect(starterF).connect(this.starterGain).connect(this.effectsOrMaster());
      this.starterOsc.start();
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
      // Ambulance ピーポー: 960 Hz and 770 Hz in turn, 0.65 s each (switched in update()).
      this.peepoOsc = ctx.createOscillator();
      this.peepoOsc.type = 'triangle';
      this.peepoGain = ctx.createGain();
      this.peepoGain.gain.value = 0;
      this.peepoOsc.connect(this.peepoGain).connect(this.bus.siren);
      this.peepoOsc.start();
      lfo.start();

      // Horn: two square-wave reeds (Japanese cars use a ~400 / 500 Hz pair, a major third apart),
      // band-passed and slightly clipped so it blares rather than beeps. Motorbikes use one higher pair.
      this.hornA = ctx.createOscillator();
      this.hornB = ctx.createOscillator();
      this.hornA.type = this.hornB.type = 'square';
      this.hornFilter = ctx.createBiquadFilter();
      this.hornFilter.type = 'bandpass';
      this.hornFilter.frequency.value = 900;
      this.hornFilter.Q.value = 0.8;
      const hornShape = ctx.createWaveShaper();
      const hc = new Float32Array(256);
      for (let i = 0; i < hc.length; i++) hc[i] = Math.tanh(((i / 255) * 2 - 1) * 2.2);
      hornShape.curve = hc;
      this.hornGain = ctx.createGain();
      this.hornGain.gain.value = 0;
      const mix = ctx.createGain();
      mix.gain.value = 0.5;
      this.hornA.connect(mix);
      this.hornB.connect(mix);
      mix.connect(hornShape).connect(this.hornFilter).connect(this.hornGain).connect(this.bus.effects);
      this.hornA.start();
      this.hornB.start();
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

  private effectsOrMaster(): AudioNode {
    return this.bus.effects ?? this.master;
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

    // --- Engine. RPM comes from the gearbox model when given (automatic or manual).
    const kmh = Math.abs(f.speed) * 3.6;
    let gi = 0;
    while (gi < GEARS.length - 2 && kmh > GEARS[gi + 1]) gi++;
    const band = (kmh - GEARS[gi]) / (GEARS[gi + 1] - GEARS[gi]);
    let rpm = f.rpm ?? (f.reverse ? 900 + kmh * 120 : 800 + (gi === 0 ? band * 2600 : 1400 + band * 2400) + f.throttle * 500);
    // Start sequence: ~0.8 s of cranking, then the engine catches, flares to ~1500 rpm and settles.
    if (f.engineOn && !this.lastEngineOn) this.startAt = now;
    this.lastEngineOn = f.engineOn;
    const since = this.startAt < 0 ? 99 : now - this.startAt;
    const cranking = f.engineOn && since < 0.8;
    if (cranking) {
      this.set(this.starterGain.gain, 0.12 * (0.6 + 0.4 * Math.sin(now * 2 * Math.PI * 9)), 0.01);
      this.set(this.starterOsc.frequency, 150 + since * 40, 0.05);
    } else this.set(this.starterGain.gain, 0, 0.03);
    if (f.engineOn && since >= 0.8 && since < 2.2) rpm = Math.max(rpm, 800 + 700 * Math.exp(-(since - 0.8) * 2.5) * Math.min(1, (since - 0.8) * 8));
    const profile = ENGINES[f.engine ?? 'small'];
    const hybrid = 'hybrid' in profile ? profile.hybrid : 0;
    this.own.setProfile(profile);
    const load = clamp01(f.throttle);
    // A hybrid pulls away on its motor; the petrol engine joins in when it is needed.
    if (hybrid) this.petrol = since < 3 || load > 0.55 || kmh > hybrid || (this.petrol && (load > 0.35 || kmh > hybrid - 8));
    else this.petrol = true;
    const turning = cranking ? 220 : soundRpm(profile, rpm, load, kmh);
    this.set(this.ownTone.frequency, f.inCar ? 1500 + load * 2200 : 9000, 0.1);
    this.own.set(turning, load, f.engineOn && !cranking && this.petrol ? 1 : 0, (f.inCar ? 0.42 : 0.6) * (0.75 + load * 0.35));
    this.set(this.motor.frequency, 180 + kmh * 24, 0.05);
    this.set(this.motorGain.gain, hybrid && f.engineOn && kmh > 1 ? 0.006 + load * 0.012 : 0, 0.15);
    this.set(this.roadGain.gain, clamp01(kmh / 110) * 0.35, 0.2);
    // Tyres and brakes.
    const brake = clamp01(f.brake ?? 0);
    this.set(this.scrubGain.gain, brake > 0.15 && kmh > 8 ? brake * clamp01(kmh / 60) * 0.12 : 0, 0.08);
    this.set(this.screechGain.gain, (f.grip ?? 0) > 0.97 && kmh > 10 ? 0.14 : 0, 0.05);
    this.set(this.squealGain.gain, brake > 0.25 && kmh > 1 && kmh < 9 ? 0.012 : 0, 0.1);
    let traffic = 0;
    for (const c of f.cars) {
      const d = dist(c);
      if (d < 45) traffic += (0.25 + c.v / 15) * (1 - d / 45) ** 2;
    }
    this.set(this.trafficGain.gain, Math.min(0.35, traffic * 0.2), 0.3);
    this.updateNear(f, s.engine);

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
    this.set(this.peepoGain.gain, clamp01(f.ambulance ?? 0) ** 1.5 * 0.16, 0.1);
    if ((f.ambulance ?? 0) > 0) this.peepoOsc.frequency.setTargetAtTime(Math.floor(now / 0.65) % 2 ? 770 : 960, now, 0.012);
    this.updateHorn(f.horn ?? null, now);
  }

  /** The three nearest engines: louder close by, from their side, and higher as they approach (Doppler). */
  private updateNear(f: SoundFrame, on: boolean): void {
    const L = f.listener;
    const list = on ? f.cars.map((c) => ({ c, d: Math.hypot(c.x - L.x, c.z - L.z) })).filter((q) => q.d < 45).sort((a, b) => a.d - b.d).slice(0, this.near.length) : [];
    // A voice stays with its vehicle while that is among the nearest.
    const free = this.near.filter((v) => !list.some((q) => q.c.id === v.id));
    for (const v of free) {
      v.id = -1;
      v.node.set(700, 0, 0, 0, 0.08);
    }
    for (const { c, d } of list) {
      let v = this.near.find((q) => q.id === c.id);
      if (!v) {
        v = free.pop()!;
        v.id = c.id;
        v.node.setProfile(ENGINES[c.engine]);
      }
      const p = ENGINES[c.engine];
      const kmh = c.v * 3.6;
      const load = clamp01(0.15 + c.accel / 2.5);
      const towards = d > 1 ? -((c.x - L.x) * c.vx + (c.z - L.z) * c.vz) / d : 0;
      const electric = 'hybrid' in p && kmh < p.hybrid && load < 0.6;
      const yaw = L.yaw ?? 0;
      // +X is to the left when facing +Z.
      const right = d > 0.5 ? -((c.x - L.x) * Math.cos(yaw) - (c.z - L.z) * Math.sin(yaw)) / d : 0;
      this.set(v.pan.pan, Math.max(-0.85, Math.min(0.85, right)), 0.1);
      v.node.set(soundRpm(p, autoRpm(kmh, load, false), load, kmh) * (1 + towards / 343), load, electric ? 0 : 1, (0.5 * (1 - d / 45) ** 1.5) / (1 + d / 7), 0.1);
    }
  }

  private updateHorn(kind: HornKind | null, now: number): void {
    const blare = kind === 'car' || kind === 'moto';
    if (blare) {
      const [a, b] = kind === 'car' ? [415, 520] : [560, 700];
      this.hornA.frequency.setValueAtTime(a, now);
      this.hornB.frequency.setValueAtTime(b, now);
      this.hornFilter.frequency.setValueAtTime(kind === 'car' ? 900 : 1300, now);
    }
    // Fast attack, quick release (a horn stops as soon as you let go).
    this.set(this.hornGain.gain, blare ? (kind === 'car' ? 0.22 : 0.15) : 0, blare ? 0.012 : 0.03);
    // Bicycle bell: "chirin-chirin" — two quick strikes, repeated while the lever is held.
    if (kind === 'bell') {
      if (!this.bellHeld || now >= this.nextBell) {
        this.bellStrike(now + 0.005);
        this.bellStrike(now + 0.13);
        this.nextBell = now + 0.45;
      }
    }
    this.bellHeld = kind === 'bell';
  }

  /** One strike of a small dome bell: inharmonic partials with a bright, fast-decaying ring. */
  private bellStrike(at: number): void {
    const ctx = this.ctx!;
    const out = this.bus.effects;
    for (const [mult, vol, decay] of [
      [1, 0.09, 0.9],
      [2.32, 0.05, 0.55],
      [4.25, 0.03, 0.3],
      [5.4, 0.015, 0.2],
    ] as const) {
      const o = ctx.createOscillator();
      o.frequency.value = 2350 * mult;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(vol, at + 0.003);
      g.gain.exponentialRampToValueAtTime(0.0003, at + decay);
      o.connect(g).connect(out);
      o.start(at);
      o.stop(at + decay + 0.05);
    }
    this.burst(at, 0.02, 0.05, 'highpass', 5000, out); // the clapper's tick
  }

  dispose(): void {
    void this.ctx?.close();
    this.ctx = null;
  }
}

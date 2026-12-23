/**
 * A running petrol or diesel engine, computed sample by sample instead of played from tones or recordings.
 *
 * Every cylinder fires once in two crankshaft turns, at the angle its real layout gives (`fire`), never twice
 * exactly alike. Each firing sends a pressure pulse and a rush of gas down the exhaust pipe, where it echoes
 * between the ports and the open end; the muffler then takes the edge off. The intake breathes under load and
 * the valve gear ticks. The character of a single-cylinder scooter, a three-cylinder kei car or a four-cylinder
 * sport bike comes from those parts alone.
 */
export interface EngineProfile {
  /** When each cylinder fires, as shares of the two-turn cycle. */
  fire: number[];
  idle: number;
  /** Engine speed relative to the game's gearbox model, which is geared like a small car. */
  rev: number;
  /** Belt drive (scooters): the engine holds its working speed instead of following the road speed. */
  cvt?: boolean;
  /** Length of the exhaust pipe (m): longer is deeper. */
  pipe: number;
  /** Muffler cut-off (Hz) at idle, and how far it opens at full load and speed. */
  muffler: number;
  open: number;
  /** Loudness of the valve gear and injectors, and of the intake. */
  tick: number;
  intake: number;
  /** Turbocharger whistle. */
  turbo?: number;
  /** Electric drive below this speed (km/h) with a light foot: the engine stops, the motor hums. */
  hybrid?: number;
  gain: number;
}

const I3 = [0, 1 / 3, 2 / 3];
const I4 = [0, 0.25, 0.5, 0.75];

export const ENGINES = {
  kei: { fire: I3, idle: 850, rev: 1.25, pipe: 2.3, muffler: 420, open: 1500, tick: 0.5, intake: 0.5, gain: 0.95 },
  keiTurbo: { fire: I3, idle: 900, rev: 1.3, pipe: 1.9, muffler: 520, open: 2300, tick: 0.45, intake: 0.7, turbo: 0.5, gain: 1 },
  small: { fire: I4, idle: 760, rev: 1, pipe: 2.8, muffler: 380, open: 1500, tick: 0.35, intake: 0.5, gain: 0.95 },
  sedan: { fire: I4, idle: 700, rev: 0.95, pipe: 3.3, muffler: 330, open: 1300, tick: 0.3, intake: 0.45, gain: 0.95 },
  sports: { fire: I4, idle: 850, rev: 1.15, pipe: 2.6, muffler: 560, open: 2900, tick: 0.3, intake: 0.9, turbo: 0.6, gain: 1.1 },
  hybrid: { fire: I4, idle: 950, rev: 0.85, pipe: 3.2, muffler: 330, open: 1100, tick: 0.3, intake: 0.4, hybrid: 40, gain: 0.85 },
  diesel: { fire: I4, idle: 650, rev: 0.7, pipe: 3.6, muffler: 420, open: 1000, tick: 1.6, intake: 0.5, turbo: 0.5, gain: 1.1 },
  scooter: { fire: [0], idle: 1700, rev: 1, cvt: true, pipe: 0.75, muffler: 750, open: 2400, tick: 0.5, intake: 0.7, gain: 0.8 },
  // 180° crank: two firings close together, then a pause.
  twin: { fire: [0, 0.25], idle: 1300, rev: 1.75, pipe: 1.25, muffler: 650, open: 3200, tick: 0.45, intake: 0.8, gain: 0.95 },
  superbike: { fire: I4, idle: 1150, rev: 1.7, pipe: 1.15, muffler: 700, open: 4200, tick: 0.35, intake: 1, gain: 1.05 },
  bigbike: { fire: I4, idle: 1000, rev: 1.3, pipe: 1.45, muffler: 560, open: 3200, tick: 0.35, intake: 0.9, gain: 1.05 },
} satisfies Record<string, EngineProfile>;

export type EngineId = keyof typeof ENGINES;

/** The engine of each vehicle the player can take. */
export const ENGINE_OF: Record<string, EngineId> = {
  'compact-rhd': 'small', 'kei-wagon': 'kei', 'sedan-fr': 'sedan', minivan: 'sedan', 'sports-fr': 'sports', suv: 'hybrid', wagon: 'small', 'kei-truck': 'kei', 'kei-van': 'kei', hybrid: 'hybrid', taxi: 'sedan', 'kei-sport': 'keiTurbo', scooter: 'scooter', motorcycle: 'twin', 'sport-1000': 'superbike', 'cruiser-1300': 'bigbike',
};

/** …and of the traffic, by body style. */
export function engineOfStyle(style: string): EngineId {
  return ({ kei: 'kei', kei_van: 'kei', kei_truck: 'kei', sedan: 'sedan', taxi: 'sedan', minivan: 'sedan', suv: 'hybrid', scooter: 'scooter', motorcycle: 'twin', sport: 'superbike', cruiser: 'bigbike', truck: 'diesel', minibus: 'diesel', bus: 'diesel', liftback: 'hybrid', sports: 'sports' } as Record<string, EngineId>)[style] ?? 'small';
}

/** Crankshaft speed (rpm) for the sound, from the gearbox model's speed, the pedal and the road speed. */
export function soundRpm(p: EngineProfile, rpm: number, throttle: number, kmh: number): number {
  if (p.cvt) return p.idle + Math.min(1, kmh / 6 + throttle * 0.6) * (2300 + throttle * 2700) + kmh * 18;
  return p.idle + Math.max(0, rpm - 800) * p.rev;
}

export interface EngineVoice {
  rpm: number;
  load: number;
  /** 0 = stopped, 1 = running: fades the combustion. */
  run: number;
  render(out: Float32Array): void;
}

/**
 * The generator itself. It must not use anything outside its own body: its source text is what the audio
 * thread runs (see `workletSource`).
 */
export function createEngineVoice(rate: number, p: EngineProfile): EngineVoice {
  const n = p.fire.length;
  const TAU = Math.PI * 2;
  const pipe = new Float32Array(Math.max(8, Math.round((rate * p.pipe * 2) / 480)));
  // The header pipes of the cylinders differ a little in length, so the firings do not sound alike.
  const strength = p.fire.map((_, i) => 1 - 0.13 * ((i * 7) % 3));
  const amp = new Float32Array(n).fill(1);
  const last = new Float32Array(n).fill(1);
  let phase = 0;
  let write = 0;
  let rpm = p.idle;
  let load = 0;
  let run = 0;
  let pipeLp = 0;
  let m1 = 0;
  let m2 = 0;
  let dcIn = 0;
  let dcOut = 0;
  let gas = 0;
  let in1 = 0;
  let in2 = 0;
  let tickEnv = 0;
  let tickLp = 0;
  let whistle = 0;
  let boost = 0;
  let wander = 0;
  let seed = 22222;
  const noise = () => {
    seed = (seed * 1664525 + 1013904223) | 0;
    return seed / 2147483648;
  };
  const voice: EngineVoice = {
    rpm: p.idle,
    load: 0,
    run: 1,
    render(out) {
      const kr = 1 - Math.exp(-1 / (rate * 0.05));
      const kl = 1 - Math.exp(-1 / (rate * 0.04));
      const kb = 1 - Math.exp(-1 / (rate * 0.45));
      const kTick = Math.exp(-1 / (rate * 0.0016));
      for (let i = 0; i < out.length; i++) {
        rpm += (voice.rpm - rpm) * kr;
        load += (voice.load - load) * kl;
        run += (voice.run - run) * kl;
        wander += noise() * 0.0009 - wander * 0.00006;
        const revs = Math.min(1, rpm / 7000);
        phase += ((rpm * (1 + wander * (1 - revs) * 0.12)) / 120 / rate);
        if (phase >= 1) phase -= 1;
        // Gas leaving the cylinders. The valve is open for about a third of the cycle, whatever the speed.
        let push = 0;
        let flow = 0;
        for (let c = 0; c < n; c++) {
          let x = phase - p.fire[c];
          if (x < 0) x += 1;
          if (x < last[c]) {
            // A new firing: no two burn alike, least of all at idle.
            amp[c] = strength[c] * (1 + noise() * (0.2 - 0.13 * revs));
            tickEnv = 1;
          }
          last[c] = x;
          if (x < 0.34) {
            const a = x / 0.022;
            const blow = a * Math.exp(1 - a); // blow-down when the valve opens
            const sweep = Math.sin((x / 0.34) * Math.PI); // then the piston pushes out the rest
            push += amp[c] * (blow + sweep * 0.22);
            flow += amp[c] * (blow * 0.7 + sweep * 0.3);
          }
        }
        const force = (0.3 + 0.7 * load) * run;
        gas += (noise() - gas) * 0.35;
        const src = (push + gas * flow * (0.3 + 0.3 * load)) * force;
        // Exhaust pipe: the pulse returns inverted from the open end and back again from the valves.
        const back = pipe[write];
        pipeLp += (back - pipeLp) * 0.42;
        const wave = src - pipeLp * 0.62;
        pipe[write] = wave;
        write = write + 1 === pipe.length ? 0 : write + 1;
        // Muffler: two gentle low-passes that open with load and speed.
        const cut = 1 - Math.exp((-TAU * (p.muffler + p.open * (0.65 * load + 0.35 * revs))) / rate);
        m1 += (wave + pipeLp * 0.5 - m1) * cut;
        m2 += (m1 - m2) * cut;
        const ex = m2 * 0.85 + m1 * 0.15;
        dcOut = ex - dcIn + 0.9965 * dcOut;
        dcIn = ex;
        // Intake: air drawn in gulps through the filter box, a hollow resonance.
        const gulp = 0.4 + 0.6 * Math.max(0, Math.sin(TAU * n * phase));
        const f = (TAU * (210 + 260 * revs)) / rate;
        in1 += f * (noise() * gulp - in2 - in1 * 0.55);
        in2 += f * in1;
        // Valve gear, chain and injectors.
        tickEnv *= kTick;
        const t = noise() * (tickEnv + 0.12 * revs);
        tickLp += (t - tickLp) * 0.45;
        let y = dcOut * 0.62 + in2 * p.intake * load * (0.12 + 0.4 * revs) * run + (t - tickLp) * p.tick * 0.03 * run;
        if (p.turbo) {
          boost += (load * revs - boost) * kb;
          whistle += (TAU * (2600 + 5200 * boost)) / rate;
          if (whistle > TAU) whistle -= TAU;
          y += (Math.sin(whistle) * 0.25 + noise() * 0.12) * boost * boost * p.turbo * 0.09 * run;
        }
        y *= p.gain;
        out[i] = y / (1 + Math.abs(y) * 0.55);
      }
    },
  };
  return voice;
}

/** The audio-thread program: the generator above wrapped as a processor. */
export function workletSource(): string {
  return `const createEngineVoice = ${createEngineVoice.toString()};
registerProcessor('engine-voice', class extends AudioWorkletProcessor {
  constructor(o) {
    super();
    this.voice = createEngineVoice(sampleRate, o.processorOptions);
    this.port.onmessage = (e) => { if (e.data.profile) this.voice = createEngineVoice(sampleRate, e.data.profile); else Object.assign(this.voice, e.data); };
  }
  process(_, outputs) { this.voice.render(outputs[0][0]); return true; }
});`;
}

/** An engine in the sound graph: on the audio thread where possible, otherwise on the page's own. */
export class EngineNode {
  readonly out: GainNode;
  private post: (m: Partial<Pick<EngineVoice, 'rpm' | 'load' | 'run'>> | { profile: EngineProfile }) => void = () => {};
  private profile: EngineProfile;

  constructor(
    private readonly ctx: AudioContext,
    ready: Promise<boolean>,
    profile: EngineProfile,
  ) {
    this.profile = profile;
    this.out = ctx.createGain();
    this.out.gain.value = 0;
    void ready.then((worklet) => {
      if (ctx.state === 'closed') return;
      if (worklet) {
        const node = new AudioWorkletNode(ctx, 'engine-voice', { numberOfInputs: 0, outputChannelCount: [1], processorOptions: this.profile });
        this.post = (m) => node.port.postMessage(m);
        node.connect(this.out);
        return;
      }
      const node = ctx.createScriptProcessor(2048, 1, 1);
      let voice = createEngineVoice(ctx.sampleRate, this.profile);
      this.post = (m) => {
        if ('profile' in m) voice = createEngineVoice(ctx.sampleRate, m.profile);
        else Object.assign(voice, m);
      };
      node.onaudioprocess = (e) => voice.render(e.outputBuffer.getChannelData(0));
      node.connect(this.out);
    });
  }

  /** Loads the audio-thread program; resolves to false where that is not possible. */
  static async load(ctx: AudioContext): Promise<boolean> {
    const url = URL.createObjectURL(new Blob([workletSource()], { type: 'text/javascript' }));
    try {
      await ctx.audioWorklet.addModule(url);
      return true;
    } catch {
      return false;
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  setProfile(p: EngineProfile): void {
    if (p === this.profile) return;
    this.profile = p;
    this.post({ profile: p });
  }

  set(rpm: number, load: number, run: number, gain: number, tc = 0.06): void {
    this.post({ rpm, load, run });
    this.out.gain.setTargetAtTime(gain, this.ctx.currentTime, tc);
  }
}

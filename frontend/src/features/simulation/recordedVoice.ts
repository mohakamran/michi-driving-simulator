import { assetUrl } from '../../utils/assetUrl';
import recorded from './recordedLines.json';

/**
 * Plays the recorded voices in public/voice: one MP3 per sentence, named after its text. The recordings are
 * made with scripts/record-voice.py (see the Developers page); recordedLines.json lists what exists.
 */
type Lang = 'ja' | 'en';
const have: Record<Lang, Set<string>> = { en: new Set(recorded.en), ja: new Set(recorded.ja) };

/** Short name of a sentence's recording (FNV-1a). Also used by scripts/voice-lines.mjs. */
export function clipId(sentence: string): string {
  let h = 0x811c9dc5;
  for (const c of new TextEncoder().encode(sentence)) h = Math.imul(h ^ c, 0x01000193) >>> 0;
  return h.toString(16).padStart(8, '0');
}

/** People who can be bumped into, each with their own 「すみません！」. */
const CALLERS = { female: ['jf_alpha', 'jf_gongitsune', 'jf_nezumi', 'jf_tebukuro'], male: ['jm_kumo'] };
export const SORRY = 'すみません！';

let ctx: AudioContext | null = null;
let out: GainNode | null = null;
/** Loudness of the instructor and everybody else who speaks, 0..1. */
export let voiceVolume = 1;
export function setVoiceVolume(v: number): void {
  voiceVolume = Math.min(1, Math.max(0, v));
  if (out && ctx) out.gain.setTargetAtTime(voiceVolume, ctx.currentTime, 0.05);
}
const buffers = new Map<string, Promise<AudioBuffer>>();
function load(path: string): Promise<AudioBuffer> {
  ctx ??= new AudioContext();
  const c = ctx;
  if (!out) {
    out = c.createGain();
    out.gain.value = voiceVolume;
    out.connect(c.destination);
  }
  let b = buffers.get(path);
  if (!b) {
    b = fetch(assetUrl(path))
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(`${path}: ${r.status}`))))
      .then((d) => c.decodeAudioData(d));
    b.catch(() => buffers.delete(path)); // try again next time
    buffers.set(path, b);
  }
  return b;
}

/** Files for these sentences, or null if any has no recording. */
export function filesFor(parts: string[], lang: Lang, who?: { voice?: 'female' | 'male'; who?: number }): string[] | null {
  if (who?.voice) {
    if (parts.length !== 1 || parts[0] !== SORRY || lang !== 'ja') return null;
    const pool = CALLERS[who.voice];
    return [`voice/people/${pool[Math.abs(who.who ?? 0) % pool.length]}.mp3`];
  }
  const ids = parts.map(clipId);
  return ids.length && ids.every((id) => have[lang].has(id)) ? ids.map((id) => `voice/${lang}/${id}.mp3`) : null;
}
export const isRecorded = (parts: string[], lang: Lang): boolean => !!filesFor(parts, lang);

export function preloadSpeech(parts: string[], lang: Lang): void {
  if (typeof AudioContext === 'undefined') return;
  for (const p of parts) if (have[lang].has(clipId(p))) void load(`voice/${lang}/${clipId(p)}.mp3`).catch(() => undefined);
}

const playing = new Set<AudioBufferSourceNode>();
let turn = 0;
let freeAt = 0;
/** Lines are said one after the other: each waits for the one before to be placed. */
let line: Promise<void> = Promise.resolve();
const PAUSE = 0.18;

export function stopRecorded(): void {
  turn++;
  freeAt = 0;
  for (const s of playing) s.stop();
  playing.clear();
}

/** Say these sentences. Returns false if they are not recorded; calls `failed` if a file cannot be played. */
export function playRecorded(parts: string[], lang: Lang, o: { rate?: number; pitch?: number; voice?: 'female' | 'male'; who?: number }, failed: () => void): boolean {
  if (typeof AudioContext === 'undefined') return false;
  const files = filesFor(parts, lang, o);
  if (!files) return false;
  const mine = turn;
  const clips = Promise.all(files.map(load));
  line = line.then(async () => {
    try {
      const all = await clips;
      if (mine !== turn || !ctx) return;
      if (ctx.state !== 'running') await Promise.race([ctx.resume(), new Promise((r) => setTimeout(r, 300))]);
      if (mine !== turn) return;
      // A child's voice is a woman's recording played faster and so higher; an old person's a little slower.
      const speed = o.voice ? (o.pitch && o.pitch >= 1.5 ? 1.28 : o.rate && o.rate < 1 ? 0.9 : 1) : 1;
      let at = Math.max(ctx.currentTime + 0.02, freeAt);
      for (const buffer of all) {
        const s = ctx.createBufferSource();
        s.buffer = buffer;
        s.playbackRate.value = speed;
        s.connect(out!);
        s.onended = () => playing.delete(s);
        playing.add(s);
        s.start(at);
        at += buffer.duration / speed + PAUSE;
      }
      freeAt = at;
    } catch {
      if (mine === turn) failed();
    }
  });
  return true;
}

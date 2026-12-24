/**
 * Spoken instructions. The game's own lines are recorded (recordedVoice.ts); anything without a recording,
 * or with a voice chosen in Settings, is read by the computer. Browsers offer
 * very different voices, basic robotic ones and natural, neural ones, on the same computer. This picks the most natural voice installed, or the one chosen in
 * Settings → Sound, and speaks sentence by sentence with short pauses, like a person.
 */
import { playRecorded, stopRecorded, voiceVolume } from './recordedVoice';

export type SpeechLang = 'ja' | 'en';
const KEY = (l: SpeechLang) => `michi.voiceName.${l}`;

const GOOD: [RegExp, number][] = [
  [/natural|neural|premium/i, 100],
  [/enhanced|siri/i, 80],
  [/google/i, 60],
  [/online|wavenet/i, 50],
  // Better standard voices (macOS / Windows / Android).
  [/samantha|daniel|serena|kate|ava|allison|karen|moira|sonia|ryan|jenny|aria|guy/i, 30],
  [/kyoko|o-ren|otoya|hattori|nanami|keita|sayaka/i, 30],
];
/** Novelty and old formant voices: understandable, but the "robot" people complain about. */
const BAD = /albert|bad news|bahh|bells|boing|bubbles|cellos|good news|jester|organ|superstar|trinoids|whisper|wobble|zarvox|fred|junior|kathy|ralph|eddy|flo|grandma|grandpa|reed|rocko|sandy|shelley|espeak|compact/i;

export const voiceScore = (v: { name: string; lang: string; localService?: boolean }, lang: SpeechLang): number => {
  let s = 0;
  for (const [re, p] of GOOD) if (re.test(v.name)) s = Math.max(s, p);
  if (BAD.test(v.name)) s -= 100;
  if (lang === 'en' && /en[-_](GB|US)/i.test(v.lang)) s += 5;
  return s;
};

const hasSpeech = () => typeof window !== 'undefined' && 'speechSynthesis' in window;

/** Voices for a language, most natural first. */
export function voicesFor(lang: SpeechLang): SpeechSynthesisVoice[] {
  if (!hasSpeech()) return [];
  return window.speechSynthesis
    .getVoices()
    .filter((v) => v.lang.toLowerCase().startsWith(lang))
    .sort((a, b) => voiceScore(b, lang) - voiceScore(a, lang));
}
export const chosenVoice = (lang: SpeechLang): string => {
  try {
    return localStorage.getItem(KEY(lang)) ?? '';
  } catch {
    return '';
  }
};
export const chooseVoice = (lang: SpeechLang, name: string): void => {
  try {
    if (name) localStorage.setItem(KEY(lang), name);
    else localStorage.removeItem(KEY(lang));
  } catch {
    /* ignore */
  }
};
/** Is the best voice for this language a natural one? (Settings suggests a better browser or voice if not.) */
export const hasNaturalVoice = (lang: SpeechLang): boolean => {
  const v = voicesFor(lang)[0];
  return !!v && voiceScore(v, lang) >= 60;
};
export const onVoicesChanged = (f: () => void): (() => void) => {
  if (!hasSpeech()) return () => undefined;
  window.speechSynthesis.addEventListener?.('voiceschanged', f);
  return () => window.speechSynthesis.removeEventListener?.('voiceschanged', f);
};

/** Symbols read badly aloud: say them as words. */
export function speakable(text: string, lang: SpeechLang): string {
  const kmh = lang === 'ja' ? 'キロ' : ' kilometres per hour';
  let t = (lang === 'en' ? text.replace(/止まれ(?= sign)/g, 'stop').replace(/止まれ/g, 'the stop sign') : text)
    .replace(/(\d)\s*[–-]\s*(\d)/g, lang === 'ja' ? '$1から$2' : '$1 to $2')
    .replace(/(\d)\s*km\/h/g, `$1${kmh}`)
    .replace(/(\d)\s*m\b/g, lang === 'ja' ? '$1メートル' : '$1 metres')
    .replace(/[（(][^）)]*[）)]/g, '')
    .replace(/[▶◀★☆✓•]/g, '');
  t = lang === 'ja' ? t.replace(/\s*[—–]\s*/g, '、') : t.replace(/\s*[—–]\s*/g, ', ').replace(/[\u3000-\u9fff]+/g, '');
  return t.replace(/\s{2,}/g, ' ').replace(/\s+([.,!?])/g, '$1').trim();
}

/** The sentences of a line, as they are spoken: one recording each. */
export const sentences = (text: string, lang: SpeechLang): string[] =>
  speakable(text, lang)
    .split(/(?<=[。！？])|(?<=[.!?])\s+/)
    .map((x) => x.trim())
    .filter(Boolean);

/** Settings value for the computer's most natural voice instead of the recorded instructor. */
export const DEVICE_VOICE = 'device';

/** Said by the ▶ button next to the voices in Settings. */
export const VOICE_SAMPLE = {
  en: 'Check your mirrors. At the next junction, turn left, and look over your shoulder for bicycles.',
  ja: 'ミラーを確認しましょう。次の交差点を左です。左後ろの自転車に気をつけてください。',
};

/** Stop whatever is being said. */
export function stopSpeaking(): void {
  stopRecorded();
  if (hasSpeech()) window.speechSynthesis.cancel();
}

export interface Speaker {
  voice: 'female' | 'male';
  /** Any number: different people get different voices when the device has several. */
  who: number;
}
const FEMALE = /kyoko|o-ren|\bfemale|nanami|haruka|ayumi|sayaka|mizuki|aoi|mayu|shiori|google 日本語|samantha|serena|kate|ava|allison|karen|moira|sonia|jenny|aria|flo|sandy|shelley|grandma/i;
const MALE = /otoya|hattori|\bmale|keita|ichiro|takumi|kenji|daichi|naoki|daniel|ryan|guy|eddy|reed|rocko|grandpa/i;
/**
 * A device voice for a person of that sex. Many devices have a single Japanese voice, a woman's: a man then
 * gets it lowered (`shift` multiplies the pitch), and never the other way round when a woman's voice exists.
 */
export function voiceForPerson<V extends { name: string; lang: string }>(voices: V[], sex: Speaker['voice'], who: number): { voice: V | undefined; shift: number } {
  const right = sex === 'female' ? FEMALE : MALE;
  const wrong = sex === 'female' ? MALE : FEMALE;
  const fits = voices.filter((v) => right.test(v.name) && !BAD.test(v.name));
  const pool = fits.length ? fits : voices.filter((v) => right.test(v.name));
  if (pool.length) return { voice: pool[Math.abs(who) % pool.length], shift: 1 };
  const other = voices.find((v) => !wrong.test(v.name)) ?? voices[0];
  return { voice: other, shift: other && wrong.test(other.name) ? (sex === 'female' ? 1.5 : 0.6) : 1 };
}

type SpeakOptions = { pitch?: number; rate?: number } & Partial<Speaker>;

export function speak(text: string, lang: SpeechLang, opts: SpeakOptions = {}): void {
  const byDevice = () => speakWithDevice(text, lang, opts);
  if (chosenVoice(lang) && !opts.voice) byDevice();
  else if (!playRecorded(sentences(text, lang), lang, opts, byDevice)) byDevice();
}

function speakWithDevice(text: string, lang: SpeechLang, opts: SpeakOptions): void {
  if (!hasSpeech()) return;
  const voices = voicesFor(lang);
  const picked = voices.find((v) => v.name === chosenVoice(lang)) ?? voices[0];
  // Somebody else speaking (a pedestrian): a voice of their own sex, or the nearest there is, shifted.
  const own = opts.voice ? voiceForPerson(voices, opts.voice, opts.who ?? 0) : null;
  const v = own?.voice ?? picked;
  const pitch = opts.pitch && own ? Math.min(2, Math.max(0.1, opts.pitch * own.shift)) : opts.pitch;
  const natural = !!v && voiceScore(v, lang) >= 60;
  // One utterance per sentence: natural pauses, and long texts are not cut off.
  for (const part of sentences(text, lang)) {
    const u = new SpeechSynthesisUtterance(part);
    u.lang = v?.lang ?? (lang === 'ja' ? 'ja-JP' : 'en-GB');
    if (v) u.voice = v;
    u.rate = opts.rate ?? (natural ? 1 : 0.95);
    if (pitch) u.pitch = pitch;
    u.volume = voiceVolume;
    window.speechSynthesis.speak(u);
  }
}

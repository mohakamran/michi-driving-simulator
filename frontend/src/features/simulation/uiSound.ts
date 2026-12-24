import { useSettings } from '../../stores/settingsStore';

/**
 * Short notes for the menus and for the instructor, the same as in the Mac game (michi-cpp/src/audio.mm).
 * move: another button · choose: pressed · good / bad · attention: ding-dong, listen · overspeed: two short beeps
 */
export type Note = 'move' | 'choose' | 'good' | 'bad' | 'attention' | 'overspeed';
/** start (s), from and to (Hz), length (s), loudness */
const NOTES: Record<Note, [number, number, number, number, number][]> = {
  move: [[0, 880, 900, 0.04, 0.05]],
  choose: [[0, 660, 660, 0.06, 0.1], [0.05, 990, 990, 0.1, 0.1]],
  good: [[0, 784, 784, 0.12, 0.12], [0.11, 988, 988, 0.12, 0.12], [0.22, 1318, 1318, 0.28, 0.12]],
  bad: [[0, 330, 300, 0.16, 0.13], [0.15, 247, 220, 0.26, 0.13]],
  attention: [[0, 1175, 1175, 0.16, 0.13], [0.14, 880, 880, 0.3, 0.13]],
  overspeed: [[0, 1960, 1960, 0.07, 0.07], [0.12, 1960, 1960, 0.07, 0.07]],
};
let ctx: AudioContext | null = null;

export function playNote(note: Note): void {
  const s = useSettings.getState().sound;
  if (!s.enabled || s.volume <= 0 || typeof AudioContext === 'undefined') return;
  // Browsers allow sound only after the first click or key: moving the mouse before that stays silent.
  if (!ctx && note === 'move' && !navigator.userActivation?.hasBeenActive) return;
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
    for (const [start, from, to, length, loud] of NOTES[note]) {
      const at = ctx.currentTime + 0.005 + start;
      const o = ctx.createOscillator();
      o.type = 'triangle';
      o.frequency.setValueAtTime(from, at);
      o.frequency.exponentialRampToValueAtTime(to, at + length);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(loud * s.volume, at + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0005, at + length);
      o.connect(g).connect(ctx.destination);
      o.start(at);
      o.stop(at + length + 0.03);
    }
  } catch {
    /* no sound device */
  }
}

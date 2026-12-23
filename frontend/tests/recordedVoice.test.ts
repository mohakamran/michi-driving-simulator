import { describe, expect, it } from 'vitest';
import recorded from '../src/features/simulation/recordedLines.json';
import { clipId, filesFor, isRecorded, SORRY } from '../src/features/simulation/recordedVoice';
import { sentences, VOICE_SAMPLE } from '../src/features/simulation/voice';
import { LESSONS } from '../src/simulation/lessons/lessons';

const files = new Set(Object.keys(import.meta.glob('../public/voice/**/*.mp3')).map((f) => f.replace('../public/voice/', '')));

describe('recorded voices', () => {
  it('has a file for every line listed', () => {
    for (const l of ['en', 'ja'] as const) {
      expect(recorded[l].filter((id) => !files.has(`${l}/${id}.mp3`))).toEqual([]);
    }
  });
  it('has a woman’s or a man’s voice for every pedestrian', () => {
    for (let who = 0; who < 6; who++) for (const voice of ['female', 'male'] as const) expect(files).toContain(filesFor([SORRY], 'ja', { voice, who })?.[0].replace('voice/', ''));
    expect(filesFor([SORRY], 'ja', { voice: 'male', who: 1 })?.[0]).toContain('jm_');
    expect(filesFor([SORRY], 'ja', { voice: 'female', who: 1 })?.[0]).toContain('jf_');
  });
  it('says numbers in brackets on screen only, and symbols as words', () => {
    expect(sentences('Rolled back (0.8 m). Drive at 20–30 km/h. Stop at 止まれ.', 'en')).toEqual(['Rolled back.', 'Drive at 20 to 30 kilometres per hour.', 'Stop at the stop sign.']);
    expect(sentences('坂道で後退（0.8m）。時速20〜30km/hで走行。', 'ja')[0]).toBe('坂道で後退。');
    expect(clipId('すみません！')).toMatch(/^[0-9a-f]{8}$/);
  });
  it('covers the lessons (a reminder only: unrecorded lines are read by the computer)', () => {
    const missing = (['en', 'ja'] as const).flatMap((l) => [VOICE_SAMPLE, ...LESSONS.flatMap((x) => [x.intro, ...x.steps.map((s) => s.say)])].flatMap((s) => (s ? sentences(s[l], l) : [])).filter((s) => !isRecorded([s], l)));
    if (missing.length) console.warn('Not recorded yet, run scripts/record-voice.py:', missing);
  });
});

import { describe, expect, it } from 'vitest';
import { voiceForPerson } from '../src/features/simulation/voice';

const v = (name: string) => ({ name, lang: 'ja-JP' });

describe('pedestrian voices', () => {
  it('gives women a woman’s voice and men a man’s when the device has both', () => {
    const all = [v('Eddy (日本語（日本）)'), v('Otoya'), v('Kyoko')];
    expect(voiceForPerson(all, 'female', 3).voice?.name).toBe('Kyoko');
    expect(voiceForPerson(all, 'male', 3).voice?.name).toBe('Otoya');
  });
  it('lowers the only voice for a man, and leaves it alone for a woman', () => {
    expect(voiceForPerson([v('Google 日本語')], 'male', 0).shift).toBeLessThan(1);
    expect(voiceForPerson([v('Google 日本語')], 'female', 0).shift).toBe(1);
  });
  it('gives different people different voices when there are several', () => {
    const two = [v('Kyoko'), v('O-ren')];
    expect(voiceForPerson(two, 'female', 0).voice).not.toBe(voiceForPerson(two, 'female', 1).voice);
  });
});

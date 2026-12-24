/**
 * Lists every sentence the game speaks, as JSON {en: [{id, text}], ja: [...]}: node scripts/voice-lines.mjs [--missing]
 * --missing lists only those without a recording. Used by scripts/record-voice.py.
 */
import fs from 'node:fs';
import { createServer } from 'vite';

const vite = await createServer({ server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error', optimizeDeps: { noDiscovery: true } });
try {
  const { sentences, VOICE_SAMPLE } = await vite.ssrLoadModule('/src/features/simulation/voice.ts');
  const { clipId } = await vite.ssrLoadModule('/src/features/simulation/recordedVoice.ts');
  const { LESSONS } = await vite.ssrLoadModule('/src/simulation/lessons/lessons.ts');
  const { StartupRoutine } = await vite.ssrLoadModule('/src/simulation/lessons/StartupRoutine.ts');
  const lines = [VOICE_SAMPLE];
  const add = (ja, en) => lines.push({ ja, en });

  for (const l of LESSONS) for (const s of [l.intro, ...l.steps.map((x) => x.say)]) if (s) lines.push(s);

  const { coachLines } = await vite.ssrLoadModule('/src/simulation/lessons/coach.ts');
  lines.push(...coachLines());

  // The start-up routine: every step, and what is said when you accelerate too early.
  const r = new StartupRoutine((s) => lines.push(s));
  r.start();
  for (let i = 0; i < r.items.length; i++) {
    r.index = i;
    lines.push(r.items[i].label);
    r.nudge(i * 100);
  }
  const quoted = String.raw`(?:'((?:[^'\\]|\\.)*)'|` + '`([^`]*)`)';
  const pairs = (file, re) => {
    for (const m of fs.readFileSync(new URL(file, import.meta.url), 'utf8').matchAll(re)) yield_(m[1] ?? m[2], m[3] ?? m[4], m[0]);
  };
  const yield_ = (ja, en, src) => {
    // Numbers in brackets are not spoken; anything else that changes cannot be recorded.
    const plain = (t) => t.replace(/\$\{[^}]*\}/g, '§').replace(/[（(][^）)]*[）)]/g, '').trim();
    ja = plain(ja);
    en = plain(en);
    if (/§/.test(ja + en)) {
      if (/rank/.test(src)) for (const k of 'SABC') add(ja.replace('§', k), en.replace('§', k));
      else if (!/\$\{(ja|en|cur|praise|hi|s|o|wrong)\b/.test(src)) console.error('Not recordable (put the changing part in brackets):', src);
      return;
    }
    add(ja, en);
  };
  const L = '../src/simulation/lessons/LessonSystem.ts';
  const fault = [];
  for (const m of fs.readFileSync(new URL(L, import.meta.url), 'utf8').matchAll(new RegExp(String.raw`(?:deduct|fail)\((?:t|simTime),(?: [^'` + '`' + String.raw`]*?,)? ` + quoted + ', ' + quoted, 'g'))) fault.push([m[1] ?? m[2], m[3] ?? m[4], m[0]]);
  for (const [ja, en, src] of fault) if (!/\$\{(ja|en)\}/.test(src)) yield_(`${ja}。`, `${en}.`, src);
  pairs(L, new RegExp(String.raw`ja:\s*` + quoted + String.raw`,\s*en:\s*` + quoted, 'g'));
  add('ここで終了です。', 'The lesson ends here.');
  pairs('../src/simulation/lessons/StartupRoutine.ts', new RegExp(String.raw`(?:mistake|onSay\(s)\(\s*` + quoted + String.raw`,\s*` + quoted, 'g'));

  const { default: have } = await vite.ssrLoadModule('/src/features/simulation/recordedLines.json');
  const out = {};
  for (const lang of ['en', 'ja']) {
    const all = new Map(lines.flatMap((s) => sentences(s[lang], lang)).map((text) => [clipId(text), text]));
    out[lang] = [...all].filter(([id]) => !process.argv.includes('--missing') || !have[lang].includes(id)).map(([id, text]) => ({ id, text }));
  }
  console.log(JSON.stringify(out, null, 1));
} finally {
  await vite.close();
}

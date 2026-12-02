import { useT } from '../../i18n';
import { useEffect, useRef, useState } from 'react';
import type { SimulationEngine } from '../../simulation/engine/SimulationEngine';
import { useSimStore } from '../../stores/simStore';

export type VoiceMode = 'ja' | 'en' | 'off';

/** Speaks instructor lines with the browser's speech synthesis (Japanese voice if installed). */
function speak(text: string, lang: 'ja' | 'en') {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  const u = new SpeechSynthesisUtterance(text);
  u.lang = lang === 'ja' ? 'ja-JP' : 'en-GB';
  const voices = window.speechSynthesis.getVoices();
  const v = voices.find((x) => x.lang.startsWith(lang === 'ja' ? 'ja' : 'en'));
  if (v) u.voice = v;
  u.rate = lang === 'ja' ? 1.05 : 1;
  window.speechSynthesis.speak(u);
}

/**
 * Instructor (教官) panel: current instruction in Japanese with English
 * caption, step progress, live score and recent deductions. Reads the
 * engine's instructor queue and voices each new line.
 */
export function InstructorPanel({ engine, voice }: { engine: SimulationEngine; voice: VoiceMode }) {
  const t = useT();
  const [, setTick] = useState(0);
  const lastSpoken = useRef<string>('');
  const phase = useSimStore((s) => s.phase);
  useEffect(() => {
    const t = setInterval(() => {
      const q = engine.instructorQueue;
      while (q.length) {
        const item = q.shift()!;
        const text = voice === 'en' ? item.say.en : item.say.ja;
        if (voice !== 'off' && text !== lastSpoken.current) {
          if (item.kind !== 'feedback') window.speechSynthesis?.cancel();
          speak(text, voice === 'en' ? 'en' : 'ja');
          lastSpoken.current = text;
        }
      }
      setTick((x) => x + 1);
    }, 150);
    return () => clearInterval(t);
  }, [engine, voice]);
  useEffect(() => {
    if (phase !== 'driving') window.speechSynthesis?.cancel();
  }, [phase]);
  useEffect(() => () => window.speechSynthesis?.cancel(), []);

  const L = engine.lesson;
  if (!L) return null;
  const total = L.def.steps.length;
  const recent = L.deductions.slice(-3).reverse();
  return (
    <div className="pointer-events-none absolute top-4 left-1/2 w-[520px] max-w-[calc(100vw-2rem)] -translate-x-1/2 translate-y-12 rounded-2xl border border-white/15 bg-slate-950/80 p-3 text-white shadow-2xl backdrop-blur">
      <div className="flex items-start gap-3">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-sky-500/20 text-2xl ring-1 ring-sky-300/40">🧑‍🏫</div>
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between text-xs text-slate-400">
            <span>
              {t('Instructor', '教官')} · {t(L.def.title, L.def.titleJa)}
            </span>
            <span className="font-mono">
              {Math.min(L.stepIndex + 1, total)}/{total}
            </span>
          </div>
          <div className={`mt-0.5 text-base leading-6 font-semibold ${L.messageKind === 'feedback' ? 'text-amber-200' : ''}`}>{t(L.message.en, L.message.ja)}</div>
        </div>
        <div className="shrink-0 text-right">
          <div className="text-[10px] tracking-wider text-slate-400 uppercase">{t('Score', '得点')}</div>
          <div className={`font-mono text-2xl font-bold ${L.score >= L.def.passScore ? 'text-emerald-300' : 'text-red-300'}`}>{L.score}</div>
        </div>
      </div>
      <div className="mt-2 h-1 overflow-hidden rounded bg-white/10">
        <div className="h-full bg-sky-400" style={{ width: `${(Math.min(L.stepIndex, total) / total) * 100}%` }} />
      </div>
      {recent.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5 text-xs">
          {recent.map((d, i) => (
            <span key={i} className="rounded bg-red-500/20 px-2 py-0.5 text-red-200">
              −{d.points} {t(d.en, d.ja)}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

export function LessonResult(props: { engine: SimulationEngine; onRetry: () => void; onMenu: () => void; onNext: (() => void) | null }) {
  const L = props.engine.lesson;
  if (!L) return null;
  const ok = L.status === 'passed';
  const t = useT();
  return (
    <div className="absolute inset-0 z-20 flex items-center justify-center bg-slate-950/70 p-6 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-2xl border border-white/15 bg-slate-900 p-7 text-white shadow-2xl">
        <div className={`text-sm font-semibold tracking-[0.3em] uppercase ${ok ? 'text-emerald-300' : 'text-red-300'}`}>{ok ? t('Passed', '合格') : t('Not passed', '不合格')}</div>
        <h2 className="mt-1 text-2xl font-semibold">
          {t(L.def.title, L.def.titleJa)}
        </h2>
        <div className="mt-4 flex items-end gap-3">
          <div className={`font-mono text-6xl font-bold ${ok ? 'text-emerald-300' : 'text-red-300'}`}>{L.score}</div>
          <div className="pb-2 text-slate-400">/ 100 · {t('pass', '合格')} {L.def.passScore}</div>
        </div>
        {L.failReason && !ok && <p className="mt-2 text-sm text-red-200">{t(L.failReason, L.failReasonJa || L.failReason)}</p>}
        <h3 className="mt-5 text-sm font-semibold text-slate-300">{t('Deductions', '減点')}</h3>
        {L.deductions.length === 0 ? (
          <p className="text-sm text-slate-400">{t('None — excellent driving.', 'なし — すばらしい運転です。')}</p>
        ) : (
          <table className="mt-1 w-full text-sm">
            <tbody>
              {L.deductions.map((d, i) => (
                <tr key={i} className="border-b border-white/10 last:border-0">
                  <td className="py-1">
                    {t(d.en, d.ja)}
                  </td>
                  <td className="py-1 text-right font-mono">−{d.points}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <div className="mt-6 flex justify-end gap-3">
          <button type="button" onClick={props.onMenu} className="rounded-lg border border-white/20 px-4 py-2 text-sm hover:bg-white/10">
            {t('Garage', 'ガレージ')}
          </button>
          <button type="button" onClick={props.onRetry} className="rounded-lg border border-white/20 px-4 py-2 text-sm hover:bg-white/10">
            {t('Retry', 'もう一度')} ↻
          </button>
          {props.onNext && (
            <button type="button" autoFocus onClick={props.onNext} className="rounded-lg bg-sky-600 px-5 py-2 text-sm font-semibold hover:bg-sky-500">
              {t('Next lesson', '次の教習')} ▶
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

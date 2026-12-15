import { useLang, useT } from '../../i18n';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { StartupAction } from '../../simulation/lessons/StartupRoutine';
import { RANK_COLOUR, loadChallengeRecords, saveChallengeRecord } from './challengeRecords';
import type { SimulationEngine } from '../../simulation/engine/SimulationEngine';
import { useSimStore } from '../../stores/simStore';

export type VoiceMode = 'auto' | 'ja' | 'en' | 'off';

/** Speaks instructor lines with the browser's speech synthesis (Japanese voice if installed). */
export function speak(text: string, lang: 'ja' | 'en', opts: { pitch?: number; rate?: number; voice?: 'female' | 'male' } = {}) {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  const u = new SpeechSynthesisUtterance(text);
  u.lang = lang === 'ja' ? 'ja-JP' : 'en-GB';
  const voices = window.speechSynthesis.getVoices().filter((x) => x.lang.startsWith(lang === 'ja' ? 'ja' : 'en'));
  // A different person (not the instructor): prefer a voice whose name suggests the wanted gender.
  const female = /kyoko|o-ren|female|nanami|haruka|ayumi|sayaka|mizuki/i;
  const male = /otoya|hattori|male|keita|ichiro|takumi|kenji/i;
  const v = opts.voice ? (voices.find((x) => (opts.voice === 'female' ? female : male).test(x.name)) ?? voices[0]) : voices[0];
  if (v) u.voice = v;
  u.rate = opts.rate ?? (lang === 'ja' ? 1.05 : 1);
  if (opts.pitch) u.pitch = opts.pitch;
  window.speechSynthesis.speak(u);
}

/**
 * Instructor (教官) panel: current instruction in Japanese with English
 * caption, step progress, live score and recent deductions. Reads the
 * engine's instructor queue and voices each new line.
 */
export function InstructorPanel({ engine, voice: voiceSetting }: { engine: SimulationEngine; voice: VoiceMode }) {
  const t = useT();
  const lang = useLang();
  const voice = voiceSetting === 'auto' ? lang : voiceSetting;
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
  const su = engine.startup && !engine.startup.complete ? engine.startup : null;
  const total = L.def.steps.length;
  const recent = L.deductions.slice(-3).reverse();
  const message = su ? su.message : L.message;
  const kind = su ? su.messageKind : L.messageKind;
  const ch = L.def.challenge;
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
              {ch && (
                <span className={`mr-2 ${L.elapsed > ch.parS ? 'text-red-300' : 'text-sky-200'}`}>
                  ⏱ {L.elapsed.toFixed(1)} s / {t('par', '目標')} {ch.parS} s
                </span>
              )}
              {su ? `${t('Before driving', '乗車前')} ${Math.min(su.index + 1, su.items.length)}/${su.items.length}` : `${Math.min(L.stepIndex + 1, total)}/${total}`}
            </span>
          </div>
          <div className={`mt-0.5 text-base leading-6 font-semibold ${kind === 'feedback' ? 'text-amber-200' : ''}`}>{t(message.en, message.ja)}</div>
        </div>
        <div className="shrink-0 text-right">
          <div className="text-[10px] tracking-wider text-slate-400 uppercase">{t('Score', '得点')}</div>
          <div className={`font-mono text-2xl font-bold ${L.score >= L.def.passScore ? 'text-emerald-300' : 'text-red-300'}`}>{L.score}</div>
        </div>
      </div>
      <div className="mt-2 h-1 overflow-hidden rounded bg-white/10">
        <div className="h-full bg-sky-400" style={{ width: `${(Math.min(L.stepIndex, total) / total) * 100}%` }} />
      </div>
      {su && <StartupChecklist engine={engine} />}
      {su && su.holdsCar && (
        <div className="mt-2 flex items-center justify-between gap-2 border-t border-white/10 pt-2 text-[11px] text-slate-300">
          <span>{t('The car stays parked until the checklist is done.', 'チェックリストが終わるまで車は動きません。')}</span>
          <button
            type="button"
            className="pointer-events-auto shrink-0 rounded bg-white/15 px-2 py-1 font-semibold text-white hover:bg-white/25"
            onClick={() => engine.autoStart()}
          >
            ⏩ {t('Start the car for me (Enter)', '自動で発進準備（Enter）')}
          </button>
        </div>
      )}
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

const ACTION_OF: Partial<Record<string, StartupAction>> = { seatbelt: 'seatbelt', ignition: 'ignition', shift: 'shift', release: 'release' };

/** 乗車前の確認: the start-up checklist, with buttons for drivers without a keyboard to hand. */
function StartupChecklist({ engine }: { engine: SimulationEngine }) {
  const t = useT();
  const su = engine.startup!;
  const looked = su.lookedProgress;
  return (
    <ol className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
      {su.items.map((it, i) => {
        const cur = i === su.index;
        const act = ACTION_OF[it.id];
        return (
          <li key={it.id} className={`flex items-center gap-1.5 rounded px-1.5 py-1 ${cur ? 'bg-sky-500/20 ring-1 ring-sky-300/50' : ''}`}>
            <span className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[10px] ${it.done ? 'bg-emerald-500 text-slate-950' : 'bg-white/10 text-slate-300'}`}>
              {it.done ? '✓' : i + 1}
            </span>
            <span className={`min-w-0 flex-1 ${it.done ? 'text-slate-400 line-through' : cur ? 'text-white' : 'text-slate-300'}`}>
              {t(it.label.en, it.label.ja)}
              {cur && (
                <span className="block text-[10px] text-sky-200">
                  {t(it.keys.en, it.keys.ja)}
                  {it.id === 'look' && ` · ${looked.left ? '✓' : '○'}${t('L', '左')} ${looked.right ? '✓' : '○'}${t('R', '右')} ${looked.back ? '✓' : '○'}${t('Back', '後')}`}
                </span>
              )}
            </span>
            {cur && act && (
              <button
                type="button"
                className="pointer-events-auto shrink-0 rounded bg-sky-600 px-2 py-0.5 text-[11px] font-semibold hover:bg-sky-500"
                onClick={() => engine.startupAction(act)}
              >
                {t('Do it', '実行')}
              </button>
            )}
          </li>
        );
      })}
    </ol>
  );
}

export function LessonResult(props: { engine: SimulationEngine; onRetry: () => void; onMenu: () => void; onNext: (() => void) | null; onSummary: () => void }) {
  const L = props.engine.lesson;
  if (!L) return null;
  const ok = L.status === 'passed';
  const t = useT();
  const ch = L.def.challenge;
  // Read the previous best before saving this run, then save once.
  const best = useMemo(() => {
    const prev = loadChallengeRecords()[L.def.id] ?? null;
    const isNew = !!(ch && L.rank && saveChallengeRecord(L.def.id, { rank: L.rank, timeS: L.elapsed, score: L.score }));
    return { prev, isNew };
  }, [L, ch]);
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
        {ch && (
          <div className="mt-3 flex items-center gap-4 rounded-lg bg-white/5 px-4 py-3">
            {L.rank && <div className={`font-mono text-5xl font-black ${RANK_COLOUR[L.rank]}`}>{L.rank}</div>}
            <div className="text-sm">
              <div>
                ⏱ <span className="font-mono">{L.elapsed.toFixed(1)} s</span>{' '}
                <span className="text-slate-400">
                  / {t('par', '目標')} {ch.parS} s
                </span>
              </div>
              {best.isNew && <div className="font-semibold text-amber-300">{t('New personal best!', '自己ベスト更新！')}</div>}
              {!best.isNew && best.prev && (
                <div className="text-slate-400">
                  {t('Best', 'ベスト')}: {best.prev.rank} · {best.prev.timeS.toFixed(1)} s
                </div>
              )}
              <div className="text-[11px] text-slate-500">{t('S: 100 pts within par · A: 90+ within 1.3× par · B: 80+', 'S：満点かつ目標内 · A：90点以上かつ目標の1.3倍以内 · B：80点以上')}</div>
            </div>
          </div>
        )}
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
          <button type="button" onClick={props.onSummary} className="rounded-lg border border-white/20 px-4 py-2 text-sm hover:bg-white/10">
            📊 {t('Full report', '詳細レポート')}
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

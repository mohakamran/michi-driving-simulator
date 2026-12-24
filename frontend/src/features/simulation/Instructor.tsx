import { LESSONS } from '../../simulation/lessons/lessons';
import { quizFor, type QuizItem } from '../../simulation/lessons/quiz';
import type { BehaviourArea, BehaviourReview, Rating } from '../../simulation/lessons/behaviour';
import { adviceFor } from '../../simulation/skilltest/testAnalysis';
import type { VehicleKind } from '../../simulation/vehicles/params';
import { savePassed } from './lessonProgress';
import { useLang, useT } from '../../i18n';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { StartupAction } from '../../simulation/lessons/StartupRoutine';
import { RANK_COLOUR, loadChallengeRecords, saveChallengeRecord } from './challengeRecords';
import type { SimulationEngine } from '../../simulation/engine/SimulationEngine';
import { useSimStore } from '../../stores/simStore';
import { preloadSpeech } from './recordedVoice';
import { playNote } from './uiSound';
import { sentences, speak, stopSpeaking } from './voice';

export type VoiceMode = 'auto' | 'ja' | 'en' | 'off';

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
        if (item.kind === 'warning') playNote('attention');
        const text = voice === 'en' ? item.say.en : item.say.ja;
        if (voice !== 'off' && text !== lastSpoken.current) {
          if (item.kind !== 'feedback') stopSpeaking();
          speak(text, voice === 'en' ? 'en' : 'ja');
          lastSpoken.current = text;
        }
      }
      setTick((x) => x + 1);
    }, 150);
    return () => clearInterval(t);
  }, [engine, voice]);
  useEffect(() => {
    if (phase !== 'driving') stopSpeaking();
  }, [phase]);
  useEffect(() => () => stopSpeaking(), []);
  // Fetch today's lines beforehand, so that the instructor never hesitates.
  const lesson = engine.lesson?.def;
  useEffect(() => {
    if (voice === 'off' || !lesson) return;
    const l = voice === 'en' ? 'en' : 'ja';
    preloadSpeech([lesson.intro, ...lesson.steps.map((s) => s.say)].flatMap((s) => (s ? sentences(s[l], l) : [])), l);
  }, [lesson, voice]);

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
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brand-500/20 text-2xl ring-1 ring-brand-300/40">🧑‍🏫</div>
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between text-xs text-slate-400">
            <span>
              {t('Instructor', '教官')} · {t(L.def.title, L.def.titleJa)}
            </span>
            <span className="font-mono">
              {ch && (
                <span className={`mr-2 ${L.elapsed > ch.parS ? 'text-red-300' : 'text-brand-200'}`}>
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
        <div className="h-full bg-brand-400" style={{ width: `${(Math.min(L.stepIndex, total) / total) * 100}%` }} />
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
export function StartupChecklist({ engine }: { engine: SimulationEngine }) {
  const t = useT();
  const su = engine.startup!;
  const looked = su.lookedProgress;
  return (
    <ol className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
      {su.items.map((it, i) => {
        const cur = i === su.index;
        const act = ACTION_OF[it.id];
        return (
          <li key={it.id} className={`flex items-center gap-1.5 rounded px-1.5 py-1 ${cur ? 'bg-brand-500/20 ring-1 ring-brand-300/50' : ''}`}>
            <span className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[10px] ${it.done ? 'bg-emerald-500 text-slate-950' : 'bg-white/10 text-slate-300'}`}>
              {it.done ? '✓' : i + 1}
            </span>
            <span className={`min-w-0 flex-1 ${it.done ? 'text-slate-400 line-through' : cur ? 'text-white' : 'text-slate-300'}`}>
              {t(it.label.en, it.label.ja)}
              {cur && (
                <span className="block text-[10px] text-brand-200">
                  {t(it.keys.en, it.keys.ja)}
                  {it.id === 'look' && ` · ${looked.left ? '✓' : '○'}${t('L', '左')} ${looked.right ? '✓' : '○'}${t('R', '右')} ${looked.back ? '✓' : '○'}${t('Back', '後')}`}
                </span>
              )}
            </span>
            {cur && act && (
              <button
                type="button"
                className="pointer-events-auto shrink-0 rounded bg-brand-600 px-2 py-0.5 text-[11px] font-semibold hover:bg-brand-500"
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

/** 学科: the questions after the drive, one at a time, each with its explanation. */
function LessonQuiz({ items, title, onDone }: { items: QuizItem[]; title: string; onDone: (wrong: number) => void }) {
  const t = useT();
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<boolean | null>(null);
  const [wrong, setWrong] = useState(0);
  const it = items[i];
  const right = picked === it.answer;
  return (
    <div className="absolute inset-0 z-20 flex items-center justify-center bg-slate-950/70 p-6 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-2xl border border-white/15 bg-slate-900 p-7 text-white shadow-2xl">
        <div className="flex justify-between text-sm text-slate-400">
          <span>📖 {t('Questions', '学科')} · {title}</span>
          <span className="font-mono">{i + 1}/{items.length}</span>
        </div>
        <p className="mt-4 min-h-20 text-lg leading-8 font-semibold">{t(it.q.en, it.q.ja)}</p>
        <div className="mt-4 grid grid-cols-2 gap-3">
          {[true, false].map((v) => (
            <button
              key={String(v)}
              type="button"
              disabled={picked !== null}
              onClick={() => {
                setPicked(v);
                if (v !== it.answer) setWrong(wrong + 1);
              }}
              className={`rounded-xl border px-4 py-4 text-lg font-bold ${picked === null ? 'border-white/20 hover:bg-white/10' : v === it.answer ? 'border-emerald-400 bg-emerald-500/20' : picked === v ? 'border-red-400 bg-red-500/20' : 'border-white/10 opacity-50'}`}
            >
              {v ? `〇 ${t('True', '正しい')}` : `✕ ${t('False', '誤り')}`}
            </button>
          ))}
        </div>
        <div className="mt-4 min-h-24" aria-live="polite">
          {picked !== null && (
            <>
              <p className={`text-sm font-semibold ${right ? 'text-emerald-300' : 'text-red-300'}`}>{right ? t('Correct', '正解です') : t('Not quite (−5 points)', '不正解（5点減点）')}</p>
              <p className="mt-1 text-sm leading-6 text-slate-200">{t(it.why.en, it.why.ja)}</p>
            </>
          )}
        </div>
        <div className="flex justify-end">
          <button
            type="button"
            disabled={picked === null}
            onClick={() => {
              if (i + 1 === items.length) onDone(wrong);
              else {
                setI(i + 1);
                setPicked(null);
              }
            }}
            className="rounded-lg bg-brand-600 px-5 py-2 text-sm font-semibold hover:bg-brand-500 disabled:opacity-40"
          >
            {i + 1 === items.length ? t('See the result', '結果を見る') : t('Next question', '次の問題')} ▶
          </button>
        </div>
      </div>
    </div>
  );
}

interface LessonResultProps {
  engine: SimulationEngine;
  onRetry: () => void;
  onMenu: () => void;
  /** Starts the following lesson; offered only after a pass. */
  next: (() => void) | null;
  onSummary: () => void;
}
/** After the drive: the questions (only if the drive was good enough), then the result. */
export function LessonResult(props: LessonResultProps) {
  const L = props.engine.lesson;
  const t = useT();
  const items = useMemo(() => (L?.status === 'passed' ? quizFor(L.def, LESSONS) : []), [L]);
  const [answered, setAnswered] = useState(false);
  if (!L) return null;
  if (items.length && !answered)
    return (
      <LessonQuiz
        items={items}
        title={t(L.def.title, L.def.titleJa)}
        onDone={(wrong) => {
          L.applyQuiz(wrong, items.length);
          setAnswered(true);
        }}
      />
    );
  return <LessonReport {...props} />;
}

const LICENCE: Record<string, [string, string]> = {
  exam: ['🪪 Provisional licence earned! Public roads are open to you now.', '🪪 仮免許を取得しました！次からは路上教習です。'],
  graduation: ['🎓 You have graduated from the MICHI driving school. Congratulations!', '🎓 MICHI教習所を卒業しました。おめでとうございます！'],
};

export const AREA_NAME: Record<BehaviourArea, [string, string]> = {
  rules: ['Following the rules', '交通ルールを守る'],
  speed: ['Speed', '速度'],
  distance: ['Distance and people', '車間距離・歩行者への配慮'],
  observation: ['Signals and looking', '合図と安全確認'],
  control: ['Handling the vehicle', '運転操作'],
};
const RATING: Record<Rating, [string, string, string]> = {
  excellent: ['Excellent', '◎ とても良い', 'text-emerald-300'],
  good: ['Good', '○ 良い', 'text-emerald-300'],
  practise: ['Needs practice', '△ 要練習', 'text-amber-300'],
  repeat: ['Repeat', '× やり直し', 'text-red-300'],
};

/** How the student drove, area by area, and what to do about faults that kept coming back. */
function BehaviourCard({ review, kind }: { review: BehaviourReview; kind: VehicleKind }) {
  const t = useT();
  return (
    <>
      <h3 className="mt-4 text-sm font-semibold text-slate-300">{t('How you drove', '運転の評価')}</h3>
      <dl className="mt-1 text-sm">
        {review.areas.map((a) => (
          <div key={a.id} className="flex justify-between border-b border-white/10 py-1.5 last:border-0">
            <dt>{t(...AREA_NAME[a.id])}</dt>
            <dd className={`font-semibold ${RATING[a.rating][2]}`}>{t(RATING[a.rating][0], RATING[a.rating][1])}</dd>
          </div>
        ))}
      </dl>
      {review.habits.slice(0, 3).map((h) => {
        const tip = adviceFor(h.key, kind);
        return tip && <p key={h.key} className="mt-2 rounded-lg bg-white/5 px-3 py-2 text-sm leading-6 text-slate-200"><b>{h.times}×</b> {t(...tip)}</p>;
      })}
    </>
  );
}

function LessonReport(props: LessonResultProps) {
  const L = props.engine.lesson;
  const t = useT();
  const ch = L?.def.challenge;
  // Read the previous best before saving this run, then save once.
  const best = useMemo(() => {
    if (!L) return { prev: null, isNew: false };
    if (L.status === 'passed' && !L.def.challenge) savePassed(L.def.id, L.score);
    const prev = loadChallengeRecords()[L.def.id] ?? null;
    const isNew = !!(ch && L.rank && saveChallengeRecord(L.def.id, { rank: L.rank, timeS: L.elapsed, score: L.score }));
    return { prev, isNew };
  }, [L, ch]);
  if (!L) return null;
  const ok = L.status === 'passed';
  const onNext = ok ? props.next : null;
  return (
    <div className="absolute inset-0 z-20 flex items-center justify-center bg-slate-950/70 p-6 backdrop-blur-sm">
      <div className="max-h-full w-full max-w-lg overflow-y-auto rounded-2xl border border-white/15 bg-slate-900 p-7 text-white shadow-2xl">
        <div className={`text-sm font-semibold tracking-[0.3em] uppercase ${ok ? 'text-emerald-300' : 'text-red-300'}`}>{ok ? t('Passed', '合格') : t('Not passed', '不合格')}</div>
        <h2 className="mt-1 text-2xl font-semibold">
          {t(L.def.title, L.def.titleJa)}
        </h2>
        {!ch && <BehaviourCard review={L.review} kind={props.engine.params.kind ?? 'car'} />}
        {(ch || L.def.stage === '検定') && <div className="mt-4 flex items-end gap-3">
          <div className={`font-mono text-6xl font-bold ${ok ? 'text-emerald-300' : 'text-red-300'}`}>{L.score}</div>
          <div className="pb-2 text-slate-400">/ 100 · {t('pass', '合格')} {L.def.passScore}</div>
        </div>}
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
        {ok && LICENCE[L.def.id] && <p className="mt-3 rounded-lg bg-amber-400/15 px-4 py-3 font-semibold text-amber-200">{t(...LICENCE[L.def.id])}</p>}
        {!ok && !ch && <p className="mt-2 text-sm text-slate-300">{t('Don’t worry, everybody repeats a lesson now and then. Pass this one to open the next.', '大丈夫、だれでもやり直すことがあります。合格すると次の教習に進めます。')}</p>}
        {L.failReason && !ok && <p className="mt-2 text-sm text-red-200">{t(L.failReason, L.failReasonJa || L.failReason)}</p>}
        <h3 className="mt-5 text-sm font-semibold text-slate-300">{t('What the instructor noted', '教官の記録')}</h3>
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
          <button type="button" onClick={props.onRetry} className={ok ? 'rounded-lg border border-white/20 px-4 py-2 text-sm hover:bg-white/10' : 'rounded-lg bg-brand-600 px-5 py-2 text-sm font-semibold hover:bg-brand-500'}>
            {ok ? t('Retry', 'もう一度') : ch ? t('Try again', 'もう一度挑戦') : t('Take this lesson again', 'この教習をもう一度')} ↻
          </button>
          {onNext && (
            <button type="button" autoFocus onClick={onNext} className="rounded-lg bg-brand-600 px-5 py-2 text-sm font-semibold hover:bg-brand-500">
              {t('Next lesson', '次の教習')} ▶
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

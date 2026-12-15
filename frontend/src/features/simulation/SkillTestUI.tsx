import { useEffect, useMemo, useState } from 'react';
import type { SimulationEngine } from '../../simulation/engine/SimulationEngine';
import { TEST_DURATIONS, type TestMinutes, type TestResult } from '../../simulation/skilltest/skillTest';
import { vehicleNoun } from '../../simulation/vehicles/vehicleModel';
import { useT } from '../../i18n';
import { analyseTest } from '../../simulation/skilltest/testAnalysis';
import { downloadText } from '../../utils/download';

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

const GRADE_COLOUR: Record<string, string> = {
  'A+': 'from-emerald-300 to-teal-400',
  A: 'from-emerald-300 to-sky-400',
  B: 'from-sky-300 to-indigo-400',
  C: 'from-amber-200 to-amber-400',
  D: 'from-amber-300 to-orange-500',
  E: 'from-orange-400 to-red-500',
  F: 'from-red-400 to-rose-600',
};

/** Countdown, live score and mistake count while "Test my driving" runs. */
export function TestPanel({ engine }: { engine: SimulationEngine }) {
  const t = useT();
  const [tick, setTick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setTick((n) => n + 1), 250);
    return () => clearInterval(id);
  }, []);
  const test = engine.skillTest;
  const r = useMemo(() => engine.skillTestResult(), [engine, tick]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!test || !r) return null;
  const left = test.timeLeft(engine.simTime);
  const urgent = left <= 15;
  const mistakes = r.mistakes.reduce((n, m) => n + m.count, 0);
  const leg = engine.testCurrentLeg();
  const dist = engine.testGoalDistance();
  return (
    <div
      className="pointer-events-none absolute top-4 left-1/2 w-[300px] -translate-x-1/2 translate-y-14 rounded-xl border border-fuchsia-300/40 bg-slate-950/70 px-4 py-2 text-white shadow-lg backdrop-blur-sm"
      data-testid="test-panel"
    >
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold tracking-wider text-fuchsia-300 uppercase">🎯 {t('Driving test', '運転技能チェック')}</span>
        <span className={`font-mono text-xl font-bold ${urgent ? 'animate-pulse text-amber-300' : 'text-white'}`} data-time-left={Math.ceil(left)}>
          {clock(Math.ceil(left))}
        </span>
      </div>
      <div className="mt-1 flex items-center justify-between text-xs text-slate-300">
        <span>
          {t('Score', 'スコア')} <b className="font-mono text-sm text-white">{r.score}</b>/100
        </span>
        <span>
          {t('Mistakes', 'ミス')} <b className="font-mono text-sm text-white">{mistakes}</b>
        </span>
      </div>
      {leg && (
        <div className="mt-1 flex items-center justify-between gap-2 border-t border-white/10 pt-1 text-xs" data-testid="test-goal">
          <span className="min-w-0 truncate text-fuchsia-100">
            {leg.parking ? '🅿' : leg.index < leg.count - 1 ? `${leg.index + 1}/${leg.count - 1} ▸` : '★'} {leg.parking ? t('Park: ', '駐車：') : t('To: ', '目的地：')}
            {t(leg.en, leg.ja)}
          </span>
          {dist !== null && <b className="shrink-0 font-mono text-white">{Math.round(dist)} m</b>}
        </div>
      )}
      <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-white/10">
        <div className="h-full rounded-full bg-gradient-to-r from-fuchsia-400 to-sky-400" style={{ width: `${(100 * left) / test.durationS}%` }} />
      </div>
    </div>
  );
}

const HISTORY_KEY = 'michi.testHistory';
interface TestRecord {
  at: string;
  map: string;
  kind: string;
  minutes: number;
  score: number;
  grade: string;
}

function saveRecord(rec: TestRecord): number | null {
  try {
    const all = JSON.parse(localStorage.getItem(HISTORY_KEY) ?? '[]') as TestRecord[];
    const same = all.filter((x) => x.map === rec.map && x.kind === rec.kind && x.minutes === rec.minutes);
    const best = same.length ? Math.max(...same.map((x) => x.score)) : null;
    all.push(rec);
    localStorage.setItem(HISTORY_KEY, JSON.stringify(all.slice(-100)));
    return best;
  } catch {
    return null;
  }
}

/** Final score, grade, verdict and the list of mistakes. */
export function TestResultOverlay(props: {
  engine: SimulationEngine;
  minutes: number;
  mapName: string;
  onRetry: () => void;
  onMenu: () => void;
  onSummary: () => void;
  onOther: (m: TestMinutes) => void;
}) {
  const t = useT();
  const e = props.engine;
  const [r] = useState<TestResult | null>(() => e.skillTestResult());
  const kind = e.params.kind ?? 'car';
  const noun = vehicleNoun(kind);
  const [prevBest] = useState(() =>
    r ? saveRecord({ at: new Date().toISOString(), map: e.map.id, kind, minutes: props.minutes, score: r.score, grade: r.grade }) : null,
  );
  const [analysis] = useState(() => (r ? analyseTest(r, e.telemetry.samples, kind) : null));
  const [pdfBusy, setPdfBusy] = useState(false);
  if (!r || !analysis) return null;
  const verdict =
    r.verdict === 'ready'
      ? {
          en: `Ready: you can handle a ${noun.en} in Japanese traffic.`,
          ja: `合格レベル：日本の交通で${noun.ja}を安全に運転できます。`,
          colour: 'text-emerald-300 border-emerald-300/40 bg-emerald-300/10',
          icon: '✅',
        }
      : r.verdict === 'almost'
        ? {
            en: `Almost: practise the mistakes below before riding out alone.`,
            ja: `あと少し：下のミスを練習してから一人で走りましょう。`,
            colour: 'text-amber-200 border-amber-300/40 bg-amber-300/10',
            icon: '⚠️',
          }
        : {
            en: `Not ready yet: you are not yet safe on a ${noun.en} in Japan. Take lessons and try again.`,
            ja: `まだ不合格：日本で${noun.ja}を安全に運転するにはまだ練習が必要です。教習を受けてから再挑戦しましょう。`,
            colour: 'text-red-300 border-red-300/40 bg-red-400/10',
            icon: '❌',
          };
  const ended =
    r.endReason === 'wrecked'
      ? t('The test ended early: the vehicle was wrecked.', '車両が大破したため、テストは途中で終了しました。')
      : r.endReason === 'goal'
        ? r.goal?.kind === 'park'
          ? t(`Parked at ${r.goal.en} in ${clock(r.goal.reachedAtS ?? 0)}.`, `${r.goal.ja}に${clock(r.goal.reachedAtS ?? 0)}で駐車しました。`)
          : t(`Reached ${r.goal?.en} in ${clock(r.goal?.reachedAtS ?? 0)}.`, `${r.goal?.ja}に${clock(r.goal?.reachedAtS ?? 0)}で到着しました。`)
      : r.endReason === 'arrested'
        ? t('The test ended early: the police stopped you.', '警察に止められたため、テストは途中で終了しました。')
        : r.endReason === 'quit'
          ? t('You ended the test early.', 'テストを途中で終了しました。')
          : r.goal
            ? t(`Time is up before reaching ${r.goal.en}.`, `${r.goal.ja}に到着する前に時間切れになりました。`)
            : t(`Time is up: ${props.minutes} minutes in the ${props.mapName}.`, `終了：${props.mapName}で${props.minutes}分間。`);
  const downloadPdf = async () => {
    setPdfBusy(true);
    try {
      const { makeTestPdf } = await import('../results/testPdf');
      const bytes = await makeTestPdf({ engine: e, result: r, analysis, vehicleName: e.params.name, placeName: props.mapName, verdict: t(verdict.en, verdict.ja), t });
      downloadText(`michi-driving-test-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}.pdf`, bytes, 'application/pdf');
    } finally {
      setPdfBusy(false);
    }
  };
  return (
    <div className="absolute inset-0 z-20 flex items-center justify-center overflow-y-auto bg-slate-950/75 p-4 backdrop-blur-sm" data-testid="test-result">
      <div className="my-auto w-full max-w-2xl rounded-2xl border border-white/15 bg-slate-900 p-6 text-white shadow-2xl sm:p-8">
        <div className="text-center">
          <div className="text-sm font-semibold tracking-[0.3em] text-fuchsia-300 uppercase">{t('Driving test result', '運転技能チェックの結果')}</div>
          <p className="mt-1 text-sm text-slate-400">{ended}</p>
          <div className="mt-4 flex items-center justify-center gap-6">
            <div>
              <div className="font-mono text-6xl font-bold" data-score={r.score}>
                {r.score}
                <span className="text-2xl text-slate-400">/100</span>
              </div>
              <div className="text-xs text-slate-400">
                {prevBest !== null ? t(`Your best before: ${prevBest}`, `これまでの最高：${prevBest}`) : t('First test with this vehicle here', 'この乗り物・場所で初めてのテスト')}
              </div>
            </div>
            <div
              className={`flex h-24 w-24 items-center justify-center rounded-2xl bg-gradient-to-br ${GRADE_COLOUR[r.grade] ?? GRADE_COLOUR.F} text-4xl font-black text-slate-950 shadow-lg`}
              data-grade={r.grade}
            >
              {r.grade}
            </div>
          </div>
          <div className={`mt-4 rounded-xl border px-4 py-3 text-sm font-medium ${verdict.colour}`}>
            {verdict.icon} {t(verdict.en, verdict.ja)}
          </div>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-3 text-center text-sm sm:grid-cols-4">
          <Stat label={t('Distance', '走行距離')} value={r.distanceM >= 1000 ? `${(r.distanceM / 1000).toFixed(2)} km` : `${Math.round(r.distanceM)} m`} />
          <Stat label={t('Time driven', '走行時間')} value={clock(r.drivenS)} />
          <Stat label={t('Violations', '違反')} value={String(r.violations)} />
          <Stat label={t('Collisions', '衝突')} value={String(r.collisions)} />
        </div>

        <div className="mt-5" data-testid="test-skills">
          <div className="mb-2 text-sm font-semibold text-slate-200">{t('Skills', 'スキル別の評価')}</div>
          <div className="grid gap-x-5 gap-y-2 sm:grid-cols-2">
            {analysis.areas.map((a) => (
              <div key={a.id} title={t(a.noteEn, a.noteJa)}>
                <div className="flex justify-between text-xs">
                  <span className="text-slate-300">{t(a.en, a.ja)}</span>
                  <b className="font-mono">{a.score}</b>
                </div>
                <div className="mt-0.5 h-1.5 overflow-hidden rounded-full bg-white/10">
                  <div className={`h-full rounded-full ${a.score >= 80 ? 'bg-emerald-400' : a.score >= 60 ? 'bg-amber-400' : 'bg-red-400'}`} style={{ width: `${a.score}%` }} />
                </div>
                <div className="mt-0.5 truncate text-[11px] text-slate-500">{t(a.noteEn, a.noteJa)}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-5">
          <div className="mb-2 text-sm font-semibold text-slate-200">{t('Where you lost points', '減点の内訳')}</div>
          {r.mistakes.length === 0 ? (
            <p className="rounded-lg bg-emerald-400/10 px-3 py-2 text-sm text-emerald-200">{t('No mistakes. A clean drive!', 'ミスなし。完璧な運転です！')}</p>
          ) : (
            <ul className="max-h-56 space-y-1 overflow-y-auto pr-1 text-sm">
              {r.mistakes.map((m) => (
                <li key={m.key} className="flex items-center justify-between gap-3 rounded-lg bg-white/5 px-3 py-1.5">
                  <span className="min-w-0">
                    <span className="text-slate-100">{t(m.en, m.ja)}</span>
                    {m.count > 1 && <span className="ml-2 text-xs text-slate-400">×{m.count}</span>}
                  </span>
                  <span className="shrink-0 font-mono text-red-300">−{m.lost}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        {analysis.tips.length > 0 && (
          <div className="mt-5" data-testid="test-tips">
            <div className="mb-2 text-sm font-semibold text-slate-200">💡 {t('How to improve', '上達のためのアドバイス')}</div>
            <ol className="list-decimal space-y-1 pl-5 text-sm text-slate-300">
              {analysis.tips.slice(0, 3).map((tip) => (
                <li key={tip.en}>{t(tip.en, tip.ja)}</li>
              ))}
            </ol>
            {analysis.tips.length > 3 && <p className="mt-1 text-xs text-slate-500">{t(`${analysis.tips.length - 3} more in the PDF report.`, `ほか ${analysis.tips.length - 3} 件は PDF レポートに記載。`)}</p>}
          </div>
        )}

        <p className="mt-4 text-xs leading-5 text-slate-500">
          {t(
            'Grades: A+ 95–100 · A 90 · B 80 · C 70 · D 60 · E 40 · F below 40. 80 or more is a pass. A practice tool, not an official licence test.',
            '評価：A+ 95〜100・A 90・B 80・C 70・D 60・E 40・F 40未満。80点以上で合格レベル。練習用のツールで、公式の運転免許試験ではありません。',
          )}
        </p>

        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <button type="button" onClick={props.onRetry} className="rounded-lg bg-fuchsia-500 px-4 py-2 font-semibold text-white hover:bg-fuchsia-400">
            ↻ {t('New random test', '新しいテスト')}
          </button>
          <button type="button" onClick={downloadPdf} disabled={pdfBusy} data-testid="test-pdf" className="rounded-lg bg-sky-500 px-4 py-2 font-semibold text-white hover:bg-sky-400 disabled:opacity-60">
            ⬇ {pdfBusy ? t('Making PDF…', 'PDF を作成中…') : t('PDF report', 'PDF レポート')}
          </button>
          {TEST_DURATIONS.filter((m) => m !== props.minutes).map((m) => (
            <button key={m} type="button" onClick={() => props.onOther(m)} className="rounded-lg bg-white/10 px-4 py-2 hover:bg-white/20">
              ⏱ {t(`${m}-minute test`, `${m}分テスト`)}
            </button>
          ))}
          <button type="button" onClick={props.onMenu} className="rounded-lg bg-white/10 px-4 py-2 hover:bg-white/20">
            {t('Change vehicle or place', '乗り物・場所を変える')}
          </button>
          <button type="button" onClick={props.onSummary} className="rounded-lg bg-white/10 px-4 py-2 hover:bg-white/20">
            📊 {t('Full report', '詳しい結果')}
          </button>
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-white/5 p-2.5">
      <div className="text-xs text-slate-400">{label}</div>
      <div className="font-mono text-lg">{value}</div>
    </div>
  );
}

import { useEffect, useState } from 'react';
import { useT } from '../../i18n';
import type { SimulationEngine } from '../../simulation/engine/SimulationEngine';
import { HAZARD_COUNT, type HazardRecord } from '../../simulation/skilltest/hazardTest';

const s2 = (v: number | null) => (v === null ? '—' : `${v.toFixed(2)} s`);

/** Small counter while the reaction test runs, with the last reaction time. */
export function HazardPanel({ engine }: { engine: SimulationEngine }) {
  const t = useT();
  const [, tick] = useState(0);
  useEffect(() => {
    const id = setInterval(() => tick((n) => n + 1), 250);
    return () => clearInterval(id);
  }, []);
  const h = engine.hazardTest;
  if (!h) return null;
  const last = h.records.at(-1);
  return (
    <div className="pointer-events-none absolute top-4 left-1/2 w-[320px] max-w-[calc(100vw-2rem)] -translate-x-1/2 translate-y-14 rounded-xl border border-amber-300/40 bg-slate-950/70 px-4 py-2 text-white backdrop-blur-sm" data-testid="hazard-panel">
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold tracking-wider text-amber-300 uppercase">⚡ {t('Reaction test', '危険反応テスト')}</span>
        <span className="font-mono text-lg font-bold">
          {h.records.length}/{HAZARD_COUNT}
        </span>
      </div>
      <div className="text-xs text-slate-300">
        {last
          ? `${t('Last reaction', '直前の反応')}: ${last.response === 'already_braking' ? t('already braking', 'すでに減速中') : s2(last.reactionS)}`
          : t('Drive normally at 30–50 km/h. Brake as soon as something happens.', '時速30〜50 kmでふつうに走り、何か起きたらすぐブレーキ。')}
      </div>
    </div>
  );
}

const advice = (m: number | null, hits: number): [string, string] => {
  if (m === null) return ['No reaction could be measured. Drive a little faster (30–50 km/h) and brake when a hazard appears.', '反応時間を測れませんでした。時速30〜50 kmで走り、危険が現れたらブレーキを踏みましょう。'];
  if (hits) return ['Slow down near parked cars, children and crossings, and leave at least two seconds to the vehicle ahead: that time is what saves you.', '子どもや横断歩道の近くでは速度を落とし、前の車とは2秒以上の間隔を。その余裕が事故を防ぎます。'];
  if (m <= 1) return ['Quick and controlled. Keep that attention in town, where hazards really appear like this.', '素早く落ち着いた反応です。危険が実際に現れる街中でも、この集中を保ちましょう。'];
  return ['You avoided the hazards, but late. Look further ahead and hold your foot over the brake where something could appear (かもしれない運転).', '回避できましたが、反応が遅めです。遠くを見て、何か出てきそうな場所ではブレーキに足を構えましょう（かもしれない運転）。'];
};

export function HazardResult({ engine, onRetry, onMenu, onSummary }: { engine: SimulationEngine; onRetry: () => void; onMenu: () => void; onSummary: () => void }) {
  const t = useT();
  const h = engine.hazardTest!;
  const m = h.medianReactionS;
  const hits = h.records.filter((r) => r.outcome === 'collision').length;
  const [en, ja] = advice(m, hits);
  const outcome = (r: HazardRecord) => ({ stopped: t('Stopped', '停止'), avoided: t('Avoided', '回避'), collision: t('Collision', '衝突') })[r.outcome];
  return (
    <div className="absolute inset-0 z-20 flex items-center justify-center overflow-y-auto bg-slate-950/75 p-4 backdrop-blur-sm" data-testid="hazard-result">
      <div className="my-auto w-full max-w-2xl rounded-2xl border border-white/15 bg-slate-900 p-6 text-white shadow-2xl sm:p-8">
        <div className="text-center">
          <div className="text-sm font-semibold tracking-widest text-amber-300 uppercase">{t('Reaction test result', '危険反応テストの結果')}</div>
          <div className="mt-3 font-mono text-6xl font-bold">{s2(m)}</div>
          <div className="text-sm text-slate-400">{t('median time from the hazard to your brake or steering', '危険の発生からブレーキ・ハンドル操作までの中央値')}</div>
          {m !== null && (
            <p className="mt-3 text-sm text-slate-200">
              {t(`At 40 km/h the car travels ${(m * 11.1).toFixed(0)} m in that time, before the brakes even start to work (空走距離).`, `時速40 kmでは、その間に${(m * 11.1).toFixed(0)} m進みます。ブレーキが効き始める前の「空走距離」です。`)}
            </p>
          )}
          <p className="mt-3 rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm">💡 {t(en, ja)}</p>
        </div>
        <div className="mt-5 overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-white/15 text-left text-xs text-slate-400">
                <th className="py-1.5">{t('Hazard', '危険')}</th>
                <th className="text-right">{t('Speed', '速度')}</th>
                <th className="text-right">{t('Reaction', '反応')}</th>
                <th className="text-right">{t('Closest', '最小距離')}</th>
                <th className="text-right">{t('Result', '結果')}</th>
              </tr>
            </thead>
            <tbody>
              {h.records.map((r, i) => (
                <tr key={i} className="border-b border-white/5">
                  <td className="py-1.5">{r.kind === 'child' ? `🧒 ${t('Child ran out', '子どもの飛び出し')}` : `🚗 ${t('Vehicle ahead braked', '前の車の急ブレーキ')}`}</td>
                  <td className="text-right font-mono">{Math.round(r.speedKmh)} km/h</td>
                  <td className="text-right font-mono">{r.response === 'already_braking' ? t('braking', '減速中') : s2(r.reactionS)}</td>
                  <td className="text-right font-mono">{r.minGapM.toFixed(1)} m</td>
                  <td className={`text-right font-semibold ${r.outcome === 'collision' ? 'text-red-300' : 'text-emerald-300'}`}>{outcome(r)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-4 text-xs leading-5 text-slate-500">
          {t('A practice and research tool, not a medical or licence test. Screen, keyboard and pedals add a little delay. Every hazard is in the events file of the session summary.', '練習・研究用のツールで、医学的検査や免許試験ではありません。画面や入力機器による遅れを含みます。各データは走行結果のイベントファイルに記録されます。')}
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <button type="button" onClick={onRetry} className="rounded-lg bg-amber-400 px-4 py-2 font-semibold text-slate-950 hover:bg-amber-300">
            ↻ {t('Try again', 'もう一度')}
          </button>
          <button type="button" onClick={onSummary} className="rounded-lg bg-white/10 px-4 py-2 hover:bg-white/20">
            {t('Session summary and data', '走行結果とデータ')}
          </button>
          <button type="button" onClick={onMenu} className="rounded-lg bg-white/10 px-4 py-2 hover:bg-white/20">
            {t('Menu', 'メニュー')}
          </button>
        </div>
      </div>
    </div>
  );
}

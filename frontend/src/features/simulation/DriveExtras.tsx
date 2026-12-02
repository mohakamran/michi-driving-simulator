import { useEffect, useState } from 'react';
import type { SimulationEngine } from '../../simulation/engine/SimulationEngine';
import { useSimStore } from '../../stores/simStore';
import { KeyGrid } from './GarageMenu';

/** Mission status: in-game clock, deadline, countdown and rules. */
export function MissionPanel() {
  const m = useSimStore((s) => s.mission);
  if (!m) return null;
  const urgent = m.timeLeftS < 30;
  return (
    <div className="pointer-events-none absolute top-4 left-1/2 w-[340px] -translate-x-1/2 translate-y-14 rounded-xl border border-amber-300/40 bg-slate-950/70 px-4 py-2.5 text-white shadow-lg backdrop-blur-sm">
      <div className="flex items-baseline justify-between">
        <span className="text-xs font-semibold tracking-wider text-amber-300 uppercase">Mission · {m.titleJa}</span>
        <span className="font-mono text-xs text-slate-300">🕘 {m.clock}</span>
      </div>
      <div className="font-semibold">{m.title}</div>
      <div className="mt-0.5 flex items-baseline justify-between text-sm">
        <span className="truncate text-slate-300">→ {m.destination}</span>
        <span className={`font-mono text-lg font-bold ${urgent ? 'animate-pulse text-red-400' : 'text-amber-200'}`}>{m.timeLeft}</span>
      </div>
      <div className="text-xs text-slate-400">
        Arrive by {m.deadline} · {m.rules.join(' · ')}
      </div>
    </div>
  );
}

/** Full list of rule violations with totals (V). */
export function ViolationsPanel({ engine }: { engine: SimulationEngine }) {
  const show = useSimStore((s) => s.showViolations);
  const [, setTick] = useState(0);
  useEffect(() => {
    if (!show) return;
    const t = setInterval(() => setTick((x) => x + 1), 500);
    return () => clearInterval(t);
  }, [show]);
  if (!show) return null;
  const list = engine.penalties.penalties;
  const byRule = new Map<string, { ja: string; en: string; n: number; pts: number; yen: number }>();
  for (const p of list) {
    const r = byRule.get(p.rule.code) ?? { ja: p.rule.nameJa, en: p.rule.nameEn, n: 0, pts: 0, yen: 0 };
    r.n++;
    r.pts += p.rule.points;
    r.yen += p.rule.fineJpy ?? 0;
    byRule.set(p.rule.code, r);
  }
  return (
    <div className="pointer-events-auto absolute top-20 left-4 w-[400px] rounded-xl border border-white/15 bg-slate-950/85 p-4 text-white shadow-2xl backdrop-blur">
      <div className="flex items-baseline justify-between">
        <h3 className="font-semibold">違反記録 Violations</h3>
        <span className="text-xs text-slate-400">V to close</span>
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2 text-center">
        <Stat label="Rules broken" value={String(list.length)} />
        <Stat label="Points 点数" value={String(engine.penalties.points)} warn={engine.penalties.points >= 6} />
        <Stat label="Fines 反則金" value={`¥${engine.penalties.fines.toLocaleString('ja-JP')}`} />
      </div>
      {list.length === 0 ? (
        <p className="mt-3 text-sm text-slate-400">No violations yet — keep it up.</p>
      ) : (
        <table className="mt-3 w-full text-sm">
          <tbody>
            {[...byRule.values()].map((r) => (
              <tr key={r.ja} className="border-t border-white/10">
                <td className="py-1.5">
                  {r.ja}
                  <div className="text-xs text-slate-400">{r.en}</div>
                </td>
                <td className="py-1.5 text-right font-mono text-xs">×{r.n}</td>
                <td className="py-1.5 text-right font-mono text-xs">{r.pts} pt</td>
                <td className="py-1.5 text-right font-mono text-xs">¥{r.yen.toLocaleString('ja-JP')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {engine.penalties.points >= 6 && <p className="mt-2 text-xs text-red-300">6+ points: licence suspension (免許停止) for a first offender.</p>}
    </div>
  );
}

function Stat({ label, value, warn }: { label: string; value: string; warn?: boolean }) {
  return (
    <div className="rounded-lg bg-white/5 px-2 py-2">
      <div className="text-[10px] tracking-wider text-slate-400 uppercase">{label}</div>
      <div className={`font-mono text-lg font-semibold ${warn ? 'text-red-400' : ''}`}>{value}</div>
    </div>
  );
}

/** Key reference (H). */
export function HelpPanel() {
  const show = useSimStore((s) => s.showHelp);
  if (!show) return null;
  return (
    <div className="pointer-events-auto absolute top-1/2 left-1/2 w-[460px] -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-white/15 bg-slate-950/90 p-6 text-white shadow-2xl backdrop-blur">
      <KeyGrid />
      <p className="mt-4 text-xs text-slate-400">Press H to close.</p>
    </div>
  );
}

/** Mission complete / failed screen. */
export function MissionResult(props: { engine: SimulationEngine; onRetry: () => void; onMenu: () => void; onSummary: () => void }) {
  const m = useSimStore((s) => s.mission);
  if (!m) return null;
  const ok = m.status === 'success';
  const e = props.engine;
  return (
    <div className="absolute inset-0 z-20 flex items-center justify-center bg-slate-950/70 p-6 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-2xl border border-white/15 bg-slate-900 p-8 text-center text-white shadow-2xl">
        <div className={`text-sm font-semibold tracking-[0.3em] uppercase ${ok ? 'text-emerald-300' : 'text-red-300'}`}>
          {ok ? 'ミッション成功 Mission complete' : 'ミッション失敗 Mission failed'}
        </div>
        <h2 className="mt-2 text-3xl font-semibold">{m.title}</h2>
        <p className="mt-2 text-slate-300">{m.reason}</p>
        {ok && (
          <div className="mt-4 text-4xl tracking-widest">
            {[0, 1, 2].map((i) => (
              <span key={i} className={i < m.stars ? 'text-amber-300' : 'text-slate-700'}>
                ★
              </span>
            ))}
          </div>
        )}
        <div className="mt-6 grid grid-cols-3 gap-3 text-sm">
          <div className="rounded-lg bg-white/5 p-3">
            <div className="text-xs text-slate-400">Time left</div>
            <div className="font-mono text-lg">{m.timeLeft}</div>
          </div>
          <div className="rounded-lg bg-white/5 p-3">
            <div className="text-xs text-slate-400">Violations</div>
            <div className="font-mono text-lg">
              {e.penalties.penalties.length} · {e.penalties.points} pt
            </div>
          </div>
          <div className="rounded-lg bg-white/5 p-3">
            <div className="text-xs text-slate-400">Fines</div>
            <div className="font-mono text-lg">¥{e.penalties.fines.toLocaleString('ja-JP')}</div>
          </div>
        </div>
        <p className="mt-3 text-xs text-slate-500">★ arrive on time · ★ no penalty points · ★ with at least a quarter of the time to spare</p>
        <div className="mt-6 flex justify-center gap-3">
          <button type="button" onClick={props.onMenu} className="rounded-lg border border-white/20 px-4 py-2 text-sm hover:bg-white/10">
            Garage
          </button>
          <button type="button" onClick={props.onSummary} className="rounded-lg border border-white/20 px-4 py-2 text-sm hover:bg-white/10">
            Session data
          </button>
          <button type="button" autoFocus onClick={props.onRetry} className="rounded-lg bg-sky-600 px-5 py-2 text-sm font-semibold hover:bg-sky-500">
            Retry ↻
          </button>
        </div>
      </div>
    </div>
  );
}

/** Police status banner during a pursuit (siren flashing red/blue). */
export function PoliceBanner() {
  const state = useSimStore((s) => s.hud.police);
  const t = useSimStore((s) => s.hud.simTime);
  if (state !== 'chase') return null;
  const flash = Math.floor(t * 3) % 2 === 0;
  return (
    <div
      className="pointer-events-none absolute top-36 left-1/2 -translate-x-1/2 rounded-xl border-2 px-5 py-2 text-center text-white shadow-2xl"
      style={{ borderColor: flash ? '#ff2a1a' : '#2a6bff', background: 'rgba(10,12,20,0.85)' }}
      role="status"
    >
      <div className="text-lg font-bold">🚓 停止しなさい！ 追跡中</div>
      <div className="text-sm text-slate-200">POLICE PURSUIT — pull over and stop</div>
    </div>
  );
}

/** Game over: the police caught the participant. */
export function ArrestOverlay({ onRestart, onGarage }: { onRestart: () => void; onGarage: () => void }) {
  const a = useSimStore((s) => s.arrest);
  if (!a) return null;
  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center bg-slate-950/75 p-6 backdrop-blur-sm">
      <div className="w-full max-w-lg overflow-hidden rounded-xl bg-white text-slate-900 shadow-2xl ring-4 ring-red-700">
        <div className="bg-gradient-to-r from-red-700 via-slate-900 to-blue-800 px-6 py-4 text-white">
          <div className="text-xs tracking-[0.3em]">GAME OVER</div>
          <div className="text-2xl font-bold">逮捕されました</div>
          <div className="text-sm">The police caught you — restart the drive.</div>
        </div>
        <div className="px-6 py-4 text-sm">
          <p>
            <span className="font-semibold">通報理由 Reason:</span> {a.reasonJa} <span className="text-slate-500">· {a.reasonEn}</span>
          </p>
          <p className="mt-1">
            <span className="font-semibold">確保 Caught:</span> {a.howJa} <span className="text-slate-500">· {a.howEn}</span>
            {a.chaseDurationS > 0 && <span className="text-slate-500"> (chase {a.chaseDurationS} s)</span>}
          </p>
          {a.violations.length > 0 && (
            <table className="mt-3 w-full">
              <tbody>
                {a.violations.map((v, i) => (
                  <tr key={i} className="border-b border-slate-200 last:border-0">
                    <td className="py-1">
                      {v.ja} <span className="text-xs text-slate-500">{v.en}</span>
                    </td>
                    <td className="py-1 text-right font-mono">{v.points} pt</td>
                    <td className="py-1 text-right font-mono">{v.fineJpy === null ? 'court' : `¥${v.fineJpy.toLocaleString('ja-JP')}`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <div className="mt-3 flex items-baseline justify-between border-t-2 border-slate-800 pt-2">
            <span className="font-semibold">合計 Total ({a.incidents} incidents{a.pedestriansHit ? `, ${a.pedestriansHit} pedestrian hit` : ''})</span>
            <span className="font-mono text-lg font-bold">
              {a.points} pt · ¥{a.fineJpy.toLocaleString('ja-JP')}
            </span>
          </div>
          <p className="mt-2 text-xs text-slate-500">Simulated consequence for training only. See the rules manual for when the police are called.</p>
          <div className="mt-4 flex justify-end gap-3">
            <button type="button" onClick={onGarage} className="rounded-lg border border-slate-300 px-4 py-2 font-semibold hover:bg-slate-50">
              Garage
            </button>
            <button type="button" autoFocus onClick={onRestart} className="rounded-lg bg-red-700 px-5 py-2 font-semibold text-white hover:bg-red-800">
              Restart ↻
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

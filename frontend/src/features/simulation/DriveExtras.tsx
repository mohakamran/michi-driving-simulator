import { vehicleNoun } from '../../simulation/vehicles/vehicleModel';
import type { VehicleKind } from '../../simulation/vehicles/params';
import { useEffect, useRef, useState } from 'react';
import { REWARD } from '../../simulation/missions/missions';
import { saveMissionReward, type MissionRecords } from './missionRecords';
import type { SimulationEngine } from '../../simulation/engine/SimulationEngine';
import { useSimStore } from '../../stores/simStore';
import { KeyGrid } from './GarageMenu';
import { useT } from '../../i18n';
import { REVOCATION_POINTS, RULE_ADVICE, SUSPENSION_POINTS } from '../../simulation/rules/japaneseRules';

/** Mission status: in-game clock, deadline, countdown and rules. */
export function MissionPanel() {
  const m = useSimStore((s) => s.mission);
  const t = useT();
  if (!m) return null;
  const urgent = m.timeLeftS < 30;
  return (
    <div className="pointer-events-none absolute top-4 left-1/2 w-[340px] -translate-x-1/2 translate-y-14 rounded-xl border border-amber-300/40 bg-slate-950/70 px-4 py-2.5 text-white shadow-lg backdrop-blur-sm">
      <div className="flex items-baseline justify-between">
        <span className="text-xs font-semibold tracking-wider text-amber-300 uppercase">{t('Mission', 'ミッション')}</span>
        <span className="font-mono text-xs text-slate-300">🕘 {m.clock}</span>
      </div>
      <div className="font-semibold">{t(m.title, m.titleJa)}</div>
      <div className="mt-0.5 flex items-baseline justify-between text-sm">
        <span className="truncate text-slate-300">→ {m.destination}</span>
        <span className={`font-mono text-lg font-bold ${urgent ? 'animate-pulse text-red-400' : 'text-amber-200'}`}>{m.timeLeft}</span>
      </div>
      <div className="text-xs text-slate-400">
        {t(`Arrive by ${m.deadline}`, `${m.deadline} までに到着`)} · {m.rules.join(' · ')}
      </div>
      <div className="mt-1 flex items-baseline justify-between border-t border-white/10 pt-1 text-xs">
        <span className={m.violations + m.collisions === 0 ? 'text-emerald-300' : 'text-amber-300'}>
          {m.violations + m.collisions === 0
            ? t('Clean so far · clean bonus kept', 'ここまで無違反 · 無違反ボーナス維持')
            : t(`${m.violations} violation(s) · ${m.collisions} collision(s)`, `違反 ${m.violations} 件 · 衝突 ${m.collisions} 件`)}
        </span>
        <span className="font-mono text-amber-200">🏅 {m.potential} {t('pts', 'pt')}</span>
      </div>
    </div>
  );
}

/** Full list of rule violations with totals (V). */
export function ViolationsPanel({ engine }: { engine: SimulationEngine }) {
  const show = useSimStore((s) => s.showViolations);
  const [, setTick] = useState(0);
  const t = useT();
  useEffect(() => {
    if (!show) return;
    const iv = setInterval(() => setTick((x) => x + 1), 500);
    return () => clearInterval(iv);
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
        <h3 className="font-semibold">{t('Violations', '違反記録')}</h3>
        <span className="text-xs text-slate-400">{t('V to close', 'V で閉じる')}</span>
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2 text-center">
        <Stat label={t('Rules broken', '違反件数')} value={String(list.length)} />
        <Stat label={t('Points', '点数')} value={String(engine.penalties.points)} warn={engine.penalties.points >= 6} />
        <Stat label={t('Fines', '反則金')} value={`¥${engine.penalties.fines.toLocaleString('ja-JP')}`} />
      </div>
      {list.length === 0 ? (
        <p className="mt-3 text-sm text-slate-400">{t('No violations yet — keep it up.', 'まだ違反はありません。この調子で。')}</p>
      ) : (
        <table className="mt-3 w-full text-sm">
          <tbody>
            {[...byRule.values()].map((r) => (
              <tr key={r.ja} className="border-t border-white/10">
                <td className="py-1.5">
                  {t(r.en, r.ja)}
                </td>
                <td className="py-1.5 text-right font-mono text-xs">×{r.n}</td>
                <td className="py-1.5 text-right font-mono text-xs">{r.pts} {t('pt', '点')}</td>
                <td className="py-1.5 text-right font-mono text-xs">¥{r.yen.toLocaleString('ja-JP')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {engine.penalties.points >= 6 && <p className="mt-2 text-xs text-red-300">{t('6+ points: licence suspension for a first offender.', '6点以上：免許停止（前歴なしの場合）。')}</p>}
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
  const t = useT();
  if (!show) return null;
  return (
    // Never taller or wider than the screen: two columns where there is room, and it scrolls if still too long.
    <div className="pointer-events-auto absolute top-1/2 left-1/2 max-h-[calc(100dvh-2rem)] w-[min(880px,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 overflow-y-auto overscroll-contain rounded-2xl border border-white/15 bg-slate-950/90 p-5 text-white shadow-2xl backdrop-blur md:p-6">
      <KeyGrid wide />
      <p className="mt-4 text-xs text-slate-400">{t('Press H to close.', 'H で閉じる。')}</p>
    </div>
  );
}

/** Mission complete / failed screen. */
export function MissionResult(props: { engine: SimulationEngine; onRetry: () => void; onMenu: () => void; onSummary: () => void }) {
  const m = useSimStore((s) => s.mission);
  const t = useT();
  if (!m) return null;
  const ok = m.status === 'success';
  const e = props.engine;
  const done = useRef(false);
  const [saved, setSaved] = useState<{ newBest: boolean; records: MissionRecords } | null>(null);
  const missionId = e.mission?.def.id;
  const total = m.reward.total;
  useEffect(() => {
    if (!ok || done.current || !missionId) return;
    done.current = true;
    setSaved(saveMissionReward(missionId, total));
  }, [ok, missionId, total]);
  const rw = m.reward;
  return (
    <div className="absolute inset-0 z-20 flex items-center justify-center bg-slate-950/70 p-6 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-2xl border border-white/15 bg-slate-900 p-8 text-center text-white shadow-2xl">
        <div className={`text-sm font-semibold tracking-[0.3em] uppercase ${ok ? 'text-emerald-300' : 'text-red-300'}`}>
          {ok ? t('Mission complete', 'ミッション成功') : t('Mission failed', 'ミッション失敗')}
        </div>
        <h2 className="mt-2 text-3xl font-semibold">{t(m.title, m.titleJa)}</h2>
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
            <div className="text-xs text-slate-400">{t('Time left', '残り時間')}</div>
            <div className="font-mono text-lg">{m.timeLeft}</div>
          </div>
          <div className="rounded-lg bg-white/5 p-3">
            <div className="text-xs text-slate-400">{t('Violations', '違反')}</div>
            <div className="font-mono text-lg">
              {e.penalties.penalties.length} · {e.penalties.points} {t('pt', '点')}
            </div>
          </div>
          <div className="rounded-lg bg-white/5 p-3">
            <div className="text-xs text-slate-400">{t('Fines', '反則金')}</div>
            <div className="font-mono text-lg">¥{e.penalties.fines.toLocaleString('ja-JP')}</div>
          </div>
        </div>
        <div className="mt-5 rounded-xl border border-amber-300/30 bg-amber-300/5 p-4 text-left text-sm">
          <div className="mb-2 flex items-baseline justify-between">
            <span className="font-semibold text-amber-200">🏅 {t('Reward', '報酬')}</span>
            <span className="font-mono text-2xl font-bold text-amber-200" data-reward={rw.total}>
              {rw.total} {t('pts', 'pt')}
            </span>
          </div>
          {ok ? (
            <table className="w-full font-mono text-xs text-slate-300">
              <tbody>
                <tr>
                  <td className="py-0.5 font-sans">{t('Arrived on time', '時間内に到着')}</td>
                  <td className="text-right">+{rw.base}</td>
                </tr>
                <tr>
                  <td className="py-0.5 font-sans">{t('Time bonus (time left)', '時間ボーナス（残り時間）')}</td>
                  <td className="text-right">+{rw.timeBonus}</td>
                </tr>
                <tr className={rw.cleanBonus ? 'text-emerald-300' : 'text-slate-500'}>
                  <td className="py-0.5 font-sans">{t('Clean run — no violations, no collisions', '無違反・無衝突ボーナス')}</td>
                  <td className="text-right">{rw.cleanBonus ? `+${rw.cleanBonus}` : '—'}</td>
                </tr>
                {rw.violations > 0 && (
                  <tr className="text-red-300">
                    <td className="py-0.5 font-sans">{t(`Violations ×${rw.violations} (−${REWARD.perViolation} each)`, `違反 ×${rw.violations}（各 −${REWARD.perViolation}）`)}</td>
                    <td className="text-right">−{rw.violations * REWARD.perViolation}</td>
                  </tr>
                )}
                {rw.collisions > 0 && (
                  <tr className="text-red-300">
                    <td className="py-0.5 font-sans">{t(`Collisions ×${rw.collisions} (−${REWARD.perCollision} each)`, `衝突 ×${rw.collisions}（各 −${REWARD.perCollision}）`)}</td>
                    <td className="text-right">−{rw.collisions * REWARD.perCollision}</td>
                  </tr>
                )}
              </tbody>
            </table>
          ) : (
            <p className="text-xs text-slate-400">{t('No reward — only missions completed on time earn points.', '報酬なし。時間内に達成したミッションだけがポイントを獲得します。')}</p>
          )}
          {ok && saved && (
            <p className="mt-2 text-xs text-slate-400">
              {saved.newBest && <span className="mr-2 font-semibold text-amber-300">{t('New best!', '自己ベスト更新！')}</span>}
              {t(`Total earned: ${saved.records.total} pts`, `累計獲得: ${saved.records.total} pt`)}
            </p>
          )}
        </div>
        <p className="mt-3 text-xs text-slate-500">{t('★ arrive on time · ★ clean run · ★ with at least a quarter of the time to spare', '★ 時間内に到着 · ★ 無違反・無衝突 · ★ 制限時間の4分の1以上を残して到着')}</p>
        <div className="mt-6 flex justify-center gap-3">
          <button type="button" onClick={props.onMenu} className="rounded-lg border border-white/20 px-4 py-2 text-sm hover:bg-white/10">
            {t('Garage', 'ガレージ')}
          </button>
          <button type="button" onClick={props.onSummary} className="rounded-lg border border-white/20 px-4 py-2 text-sm hover:bg-white/10">
            {t('Session data', '走行データ')}
          </button>
          <button type="button" autoFocus onClick={props.onRetry} className="rounded-lg bg-sky-600 px-5 py-2 text-sm font-semibold hover:bg-sky-500">
            {t('Retry', 'もう一度')} ↻
          </button>
        </div>
      </div>
    </div>
  );
}

/** Police status banner during a pursuit (siren flashing red/blue). */
export function PoliceBanner() {
  const state = useSimStore((s) => s.hud.police);
  const simT = useSimStore((s) => s.hud.simTime);
  const t = useT();
  if (state !== 'chase' && state !== 'pullover') return null;
  const stop = state === 'pullover';
  const flash = Math.floor(simT * 3) % 2 === 0;
  return (
    <div
      className="pointer-events-none absolute top-36 left-1/2 -translate-x-1/2 rounded-xl border-2 px-5 py-2 text-center text-white shadow-2xl"
      style={{ borderColor: flash ? '#ff2a1a' : '#2a6bff', background: 'rgba(10,12,20,0.85)' }}
      role="status"
    >
      <div className="text-lg font-bold">🚓 {stop ? t('Police: please pull over to the left', '左に寄せて停止してください') : t('POLICE — pull over and stop!', '停止しなさい！ 追跡中')}</div>
      <div className="text-sm text-slate-200">
        {stop ? t('Indicate left, slow down and stop at the kerb. Driving on becomes a chase.', '左の合図を出し、減速して路肩に停車します。走り続けると追跡になります。') : t('The patrol car is chasing you', 'パトカーが追跡しています')}
      </div>
    </div>
  );
}

/** Traffic stop: the ticket (青切符 / 赤切符) with the law, the fine and what to do next time. */
export function TicketOverlay({ engine }: { engine: SimulationEngine }) {
  const state = useSimStore((s) => s.hud.police);
  const t = useT();
  const k = engine.police.ticket;
  if (state !== 'ticket' || !k) return null;
  const blue = k.colour === 'blue';
  const licence =
    k.totalPoints >= REVOCATION_POINTS
      ? t(`${k.totalPoints} points: your licence would be revoked.`, `累積${k.totalPoints}点：免許取消しの対象です。`)
      : k.totalPoints >= SUSPENSION_POINTS
        ? t(`${k.totalPoints} points: your licence would be suspended (from 6 points).`, `累積${k.totalPoints}点：免許停止の対象です（6点以上）。`)
        : t(`${k.totalPoints} of 6 points before a suspension.`, `累積${k.totalPoints}点（6点で免許停止）。`);
  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center overflow-y-auto bg-slate-950/60 p-3">
      <div className="max-h-full w-full max-w-lg overflow-y-auto rounded-xl bg-white text-slate-900 shadow-2xl" role="alertdialog" aria-labelledby="ticket-title">
        <div className={`px-5 py-3 text-white ${blue ? 'bg-sky-700' : 'bg-red-700'}`}>
          <div className="text-xs opacity-80">{blue ? '交通反則告知書（青切符）' : '告知票（赤切符）'}</div>
          <div id="ticket-title" className="text-xl font-bold">
            🚓 {blue ? t('Blue ticket: traffic fine', '青切符：反則金') : t('Red ticket: criminal case', '赤切符：刑事手続き')}
          </div>
        </div>
        <ul className="divide-y divide-slate-200 px-5">
          {k.violations.map((v, i) => {
            const a = RULE_ADVICE[v.rule.code];
            return (
              <li key={i} className="py-3 text-sm">
                <div className="flex justify-between gap-3 font-semibold">
                  <span>{t(v.rule.nameEn, v.rule.nameJa)}</span>
                  <span className="shrink-0 tabular-nums">
                    {v.rule.fineJpy === null ? t('Court', '裁判') : `¥${v.rule.fineJpy.toLocaleString('ja-JP')}`} · {v.rule.points} {t('pt', '点')}
                  </span>
                </div>
                <div className="text-xs text-slate-500">
                  {t(a.lawEn, a.law)}
                  {v.detail && ` · ${v.detail}`}
                </div>
                <div className="mt-1 text-slate-700">✅ {t(a.en, a.ja)}</div>
              </li>
            );
          })}
        </ul>
        <div className="border-t border-slate-200 bg-slate-50 px-5 py-3 text-sm">
          <div className="flex justify-between text-base font-bold">
            <span>{t('Total', '合計')}</span>
            <span className="tabular-nums">
              ¥{k.fineJpy.toLocaleString('ja-JP')} · {k.points} {t('points', '点')}
            </span>
          </div>
          <p className="mt-1 text-slate-600">{licence}</p>
          <p className="mt-1 text-xs text-slate-500">
            {blue
              ? t('In real life you pay at a bank or post office within 7 days, and the case is closed.', '実際には、告知の翌日から7日以内に銀行か郵便局で納付すると、刑事手続きにはなりません。')
              : t('In real life this goes to the prosecutor and a court, not a simple fine.', '実際には反則金では済まず、検察庁・裁判所での手続きになります。')}
          </p>
          <button type="button" autoFocus onClick={() => engine.police.acceptTicket(engine.simTime)} className="mt-3 w-full rounded-lg bg-slate-900 px-4 py-2.5 font-semibold text-white hover:bg-slate-700">
            {t('I understand, continue driving', '理解しました。運転を続ける')}
          </button>
        </div>
      </div>
    </div>
  );
}

/** Game over: the police caught the participant. Shown in Japanese and English together, whatever the UI language. */
/** Damage reached 100 %: the vehicle (car, motorbike or bicycle) cannot be used any more. */
/** Electric bicycle battery ran out: swap it, ride on without assist, or end the ride. */
export function BatteryEmptyOverlay({ onRecharge, onContinue, onSummary }: { onRecharge: () => void; onContinue: () => void; onSummary: () => void }) {
  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center bg-slate-950/70 p-6 backdrop-blur-sm">
      <div className="w-full max-w-md overflow-hidden rounded-xl bg-white text-slate-900 shadow-2xl ring-4 ring-sky-600" role="alertdialog" aria-labelledby="battery-title">
        <div className="bg-gradient-to-r from-sky-600 to-indigo-700 px-6 py-4 text-white">
          <div className="text-xs tracking-[0.3em]">🔋 BATTERY · バッテリー</div>
          <div id="battery-title" className="text-2xl font-bold">バッテリー切れです</div>
          <div className="text-lg font-semibold text-white/90">Your battery is empty</div>
        </div>
        <div className="space-y-2 px-6 py-4 text-sm">
          <p>
            電動アシストが止まりました。重い自転車を自力でこぐか、充電済みのバッテリーに交換できます。
            <br />
            <span className="text-slate-500">The electric assist has stopped. You can swap in a charged battery, or pedal the heavy bike on your own.</span>
          </p>
          <p className="text-slate-600">
            走行中でも、止まって J キーを押せばいつでも交換できます（約4秒）。
            <br />
            <span className="text-slate-500">Any time during a ride: stop and press J to swap the battery (about 4 s).</span>
          </p>
        </div>
        <div className="flex flex-wrap justify-end gap-2 border-t border-slate-200 bg-slate-50 px-6 py-3">
          <button type="button" onClick={onSummary} className="rounded-lg px-3 py-2 text-sm text-slate-700 ring-1 ring-slate-300 hover:bg-white">
            終了 · End ride
          </button>
          <button type="button" onClick={onContinue} className="rounded-lg px-3 py-2 text-sm text-slate-700 ring-1 ring-slate-300 hover:bg-white">
            アシストなしで続ける · Pedal on
          </button>
          <button type="button" autoFocus onClick={onRecharge} className="rounded-lg bg-sky-700 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-800">
            🔌 充電 · Recharge ▶
          </button>
        </div>
      </div>
    </div>
  );
}

export function WreckedOverlay({ onRestart, onGarage, onSummary, collisions, kind }: { onRestart: () => void; onGarage: () => void; onSummary: () => void; collisions: number; kind?: VehicleKind }) {
  const n = vehicleNoun(kind);
  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center bg-slate-950/75 p-6 backdrop-blur-sm">
      <div className="w-full max-w-md overflow-hidden rounded-xl bg-white text-slate-900 shadow-2xl ring-4 ring-amber-600" role="alertdialog" aria-labelledby="wreck-title">
        <div className="bg-gradient-to-r from-amber-600 to-red-700 px-6 py-4 text-white">
          <div className="text-xs tracking-[0.3em]">GAME OVER · ゲームオーバー</div>
          <div id="wreck-title" className="text-2xl font-bold">{n.ja}が大破しました</div>
          <div className="text-lg font-semibold text-white/90">Your {n.en} is too damaged to {kind && kind !== 'car' ? 'ride' : 'drive'}</div>
        </div>
        <div className="space-y-2 px-6 py-4 text-sm">
          <p>
            損傷が 100% に達しました（衝突 {collisions} 回）。この{n.ja}ではもう{kind && kind !== 'car' ? '走れません' : '運転できません'}。
            <br />
            <span className="text-slate-500">Damage reached 100% after {collisions} collision{collisions === 1 ? '' : 's'}. You can't {kind && kind !== 'car' ? 'ride' : 'drive'} this {n.en} any further.</span>
          </p>
          <p className="text-slate-600">
            速度を落とし、車間距離を保ち、障害物に注意しましょう。
            <br />
            <span className="text-slate-500">Next time: slow down, keep your distance and watch for obstacles.</span>
          </p>
        </div>
        <div className="flex flex-wrap justify-end gap-2 border-t border-slate-200 bg-slate-50 px-6 py-3">
          <button type="button" onClick={onSummary} className="rounded-lg px-3 py-2 text-sm text-slate-700 ring-1 ring-slate-300 hover:bg-white">
            結果 · Summary
          </button>
          <button type="button" onClick={onGarage} className="rounded-lg px-3 py-2 text-sm text-slate-700 ring-1 ring-slate-300 hover:bg-white">
            メニュー · Menu
          </button>
          <button type="button" autoFocus onClick={onRestart} className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800">
            もう一度 · Restart ▶
          </button>
        </div>
      </div>
    </div>
  );
}

export function ArrestOverlay({ onRestart, onGarage }: { onRestart: () => void; onGarage: () => void }) {
  const a = useSimStore((s) => s.arrest);
  if (!a) return null;
  const fine = (v: number | null) => (v === null ? '裁判 / court' : `¥${v.toLocaleString('ja-JP')}`);
  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center bg-slate-950/75 p-6 backdrop-blur-sm">
      <div className="max-h-full w-full max-w-xl overflow-y-auto rounded-xl bg-white text-slate-900 shadow-2xl ring-4 ring-red-700" role="alertdialog" aria-labelledby="arrest-title">
        <div className="bg-gradient-to-r from-red-700 via-slate-900 to-blue-800 px-6 py-4 text-white">
          <div className="text-xs tracking-[0.3em]">GAME OVER · ゲームオーバー</div>
          <div id="arrest-title" className="text-2xl font-bold">逮捕されました</div>
          <div className="text-lg font-semibold text-white/90">You were arrested</div>
          <div className="mt-1 text-sm">警察に確保されました。最初からやり直してください。</div>
          <div className="text-sm text-white/80">The police caught you — restart the drive.</div>
        </div>
        <div className="px-6 py-4 text-sm">
          <Bi label="通報理由 · Reason" ja={a.reasonJa} en={a.reasonEn} />
          <Bi
            label="確保 · Caught"
            ja={a.howJa + (a.chaseDurationS > 0 ? `（追跡 ${a.chaseDurationS} 秒）` : '')}
            en={a.howEn + (a.chaseDurationS > 0 ? ` (chase ${a.chaseDurationS} s)` : '')}
          />
          {a.violations.length > 0 && (
            <table className="mt-3 w-full">
              <thead>
                <tr className="text-left text-xs text-slate-500">
                  <th className="pb-1 font-normal">違反 · Violation</th>
                  <th className="pb-1 text-right font-normal">点数 · Points</th>
                  <th className="pb-1 text-right font-normal">反則金 · Fine</th>
                </tr>
              </thead>
              <tbody>
                {a.violations.map((v, i) => (
                  <tr key={i} className="border-t border-slate-200">
                    <td className="py-1">
                      <div>{v.ja}</div>
                      <div className="text-xs text-slate-500">{v.en}</div>
                    </td>
                    <td className="py-1 text-right font-mono">{v.points} 点 / pt</td>
                    <td className="py-1 text-right font-mono">{fine(v.fineJpy)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <div className="mt-3 flex items-baseline justify-between gap-3 border-t-2 border-slate-800 pt-2">
            <span className="font-semibold">
              <div>
                合計（{a.incidents} 件{a.pedestriansHit ? `、歩行者 ${a.pedestriansHit} 人` : ''}）
              </div>
              <div className="text-xs font-normal text-slate-500">
                Total ({a.incidents} incident{a.incidents === 1 ? '' : 's'}
                {a.pedestriansHit ? `, ${a.pedestriansHit} pedestrian${a.pedestriansHit === 1 ? '' : 's'} hit` : ''})
              </div>
            </span>
            <span className="font-mono text-lg font-bold whitespace-nowrap">
              {a.points} 点 · ¥{a.fineJpy.toLocaleString('ja-JP')}
            </span>
          </div>
          <p className="mt-2 text-xs text-slate-500">
            練習用のシミュレーションです。警察が来る条件は交通ルール手帳をご覧ください。
            <br />
            Simulated consequence for training only. See the rules manual for when the police are called.
          </p>
          <div className="mt-4 flex justify-end gap-3">
            <button type="button" onClick={onGarage} className="rounded-lg border border-slate-300 px-4 py-2 font-semibold hover:bg-slate-50">
              ガレージ · Garage
            </button>
            <button type="button" autoFocus onClick={onRestart} className="rounded-lg bg-red-700 px-5 py-2 font-semibold text-white hover:bg-red-800">
              やり直す · Restart ↻
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/** A labelled line in Japanese with the English underneath. */
function Bi({ label, ja, en }: { label: string; ja: string; en: string }) {
  return (
    <div className="mt-1.5">
      <span className="text-xs font-semibold text-slate-500">{label}</span>
      <div className="font-medium">{ja}</div>
      <div className="text-slate-600">{en}</div>
    </div>
  );
}

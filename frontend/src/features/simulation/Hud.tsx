import { useEffect } from 'react';
import { useSimStore } from '../../stores/simStore';
import { useT } from '../../i18n';

const fmtTime = (s: number) => {
  const m = Math.floor(s / 60);
  const r = Math.floor(s % 60);
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
};

const ASPECT_COLOUR: Record<string, string> = { green: '#14d39a', yellow: '#ffb300', red: '#ff3b2f' };


export function Hud({ scenarioName, onPause, showPenalties }: { scenarioName: string; onPause: () => void; showPenalties: boolean }) {
  const hud = useSimStore((s) => s.hud);
  const cameraMode = useSimStore((s) => s.cameraMode);
  const env = useSimStore((s) => s.environment);
  const blink = Math.floor(hud.simTime * 2.5) % 2 === 0;
  const speed = Math.round(hud.speedKmh);
  const over = hud.limitKmh !== null && hud.speedKmh > hud.limitKmh + 0.5;
  const flash = hud.sinceCollisionS < 1.0;
  const t = useT();
  const TIME_LABEL: Record<string, string> = { day: t('Day', '昼'), dusk: t('Dusk', '夕方'), night: t('Night', '夜') };
  const WEATHER_LABEL: Record<string, string> = { clear: t('Clear', '晴れ'), rain: t('Rain', '雨'), fog: t('Fog', '霧') };
  const CAMERA_LABEL: Record<string, string> = { chase: t('Chase view', '後方視点'), driver: t("Driver's seat", '運転席視点'), overhead: t('Overhead', '真上視点') };

  return (
    <div className="pointer-events-none absolute inset-0 select-none text-white">
      {flash && <div className="absolute inset-0" style={{ boxShadow: 'inset 0 0 140px 30px rgba(220,30,30,0.55)' }} />}

      {/* Session status (moves to the lower left in the driver's view so the rear-view mirror stays clear) */}
      <div className={`absolute left-4 flex items-start gap-2 ${cameraMode === 'driver' ? 'bottom-[84px] max-w-[200px] flex-col-reverse' : 'top-4 flex-col'}`}>
      <div className="rounded-md bg-slate-950/55 px-3 py-2 text-xs leading-5 backdrop-blur-sm">
        <div className="font-semibold tracking-wide text-slate-100">{scenarioName}</div>
        <div className="font-mono text-base tabular-nums">{fmtTime(hud.simTime)}</div>
        <div className="max-w-[260px] truncate text-slate-300">
          {hud.locationLabel}
          {hud.lane !== null ? ` · ${t('lane', '車線')} ${hud.lane}` : ''}
        </div>
        <div className="text-slate-400">
          {TIME_LABEL[env.timeOfDay]} · {WEATHER_LABEL[env.weather]}
        </div>
      </div>

      {showPenalties && (
        <div className="rounded-md bg-slate-950/55 px-3 py-1.5 text-xs leading-5 backdrop-blur-sm">
          <span className="text-slate-300">{t('Violations', '違反')} </span>
          <span className="font-mono font-semibold">{hud.violations}</span>
          <span className="ml-3 text-slate-300">{t('Points', '点数')} </span>
          <span className={`font-mono font-semibold ${hud.penaltyPoints >= 6 ? 'text-red-400' : ''}`}>{hud.penaltyPoints}</span>
          <span className="ml-3 text-slate-300">{t('Fines', '反則金')} </span>
          <span className="font-mono font-semibold">¥{hud.finesJpy.toLocaleString('ja-JP')}</span>
          {cameraMode !== 'driver' && <span className="ml-3 text-slate-500">{t('V details · H keys', 'V 詳細 · H キー')}</span>}
          {hud.penaltyPoints >= 6 && <div className="mt-0.5 text-red-300">{t('6+ points: licence suspension for a first offender', '6点以上：免許停止（前歴なしの場合）')}</div>}
        </div>
      )}
      </div>
      {showPenalties && <PenaltyNotices />}

      {/* Indicators */}
      <div className="absolute bottom-5 left-1/2 flex -translate-x-1/2 gap-24 text-4xl font-bold">
        <span style={{ color: hud.indicator === 'left' && blink ? '#3ddc84' : 'rgba(255,255,255,0.18)' }}>◀</span>
        <span style={{ color: hud.indicator === 'right' && blink ? '#3ddc84' : 'rgba(255,255,255,0.18)' }}>▶</span>
      </div>

      {/* Upcoming control */}
      {hud.control && (
        <div className="absolute left-1/2 top-4 flex -translate-x-1/2 items-center gap-3 rounded-md bg-slate-950/55 px-3 py-2 text-xs backdrop-blur-sm">
          {hud.control.control === 'signal' ? (
            <div className="flex gap-1.5 rounded bg-slate-800 px-1.5 py-1">
              {(['green', 'yellow', 'red'] as const).map((a) => (
                <span
                  key={a}
                  className="h-3.5 w-3.5 rounded-full"
                  style={{ background: hud.control!.aspect === a ? ASPECT_COLOUR[a] : '#2b3036' }}
                />
              ))}
            </div>
          ) : (
            <span className="rounded bg-red-600 px-1.5 py-0.5 font-bold">{t('STOP', '止まれ')}</span>
          )}
          <span className="font-mono tabular-nums">{Math.max(0, Math.round(hud.control.distanceM))} m</span>
        </div>
      )}

      {/* Pause button */}
      <button
        type="button"
        onClick={onPause}
        className="pointer-events-auto absolute right-4 top-4 rounded-md bg-slate-950/55 px-3 py-2 text-xs font-medium backdrop-blur-sm hover:bg-slate-900/80"
        aria-label={t('Pause', '一時停止')}
      >
        ❚❚ {t('Pause', '一時停止')} <span className="text-slate-400">(Esc)</span>
      </button>

      {/* Speed cluster */}
      <div className="absolute bottom-5 right-5 flex items-end gap-3">
        {hud.limitKmh !== null && (
          <div
            className="flex h-14 w-14 items-center justify-center rounded-full border-[6px] border-red-600 bg-white font-bold text-blue-900"
            title={t('Speed limit', '最高速度')}
          >
            {hud.limitKmh}
          </div>
        )}
        <div className="rounded-lg bg-slate-950/60 px-4 py-2 text-right backdrop-blur-sm">
          <div className={`font-mono text-5xl font-semibold leading-none tabular-nums ${over ? 'text-amber-300' : ''}`}>{speed}</div>
          <div className="mt-1 flex items-center justify-end gap-3 text-xs text-slate-300">
            <span>km/h</span>
            <span className="rounded bg-slate-800 px-1.5 font-mono text-sm text-white">{hud.gear}</span>
            {hud.handbrake && <span className="rounded bg-red-700 px-1.5 font-mono text-sm">P</span>}
          </div>
        </div>
      </div>

      {/* Damage + camera */}
      <div className={`absolute bottom-5 left-5 rounded-md bg-slate-950/55 px-3 py-2 text-xs leading-5 backdrop-blur-sm ${cameraMode === 'driver' ? 'max-w-[200px]' : ''}`}>
        <div className="flex items-center gap-2">
          <span className="text-slate-300">{t('Damage', '損傷')}</span>
          <div className="h-1.5 w-24 overflow-hidden rounded bg-slate-700">
            <div className="h-full bg-red-500" style={{ width: `${Math.min(100, hud.damagePct)}%` }} />
          </div>
          <span className="font-mono tabular-nums">{hud.collisions}×</span>
        </div>
        <div className="text-slate-400">
          {CAMERA_LABEL[cameraMode]} · <kbd className="font-mono">C</kbd> {t('camera', '視点')}
          {cameraMode !== 'driver' && (
            <>
              {' '}· <kbd className="font-mono">R</kbd> {t('reset', 'リセット')} · <kbd className="font-mono">Q</kbd>/<kbd className="font-mono">E</kbd> {t('indicators', 'ウインカー')}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function PenaltyNotices() {
  const notices = useSimStore((s) => s.notices);
  const dismiss = useSimStore((s) => s.dismissNotice);
  const tt = useT();
  useEffect(() => {
    if (!notices.length) return;
    const t = setTimeout(() => dismiss(notices[0].id), Math.max(0, 6500 - (performance.now() - notices[0].shownAt)));
    return () => clearTimeout(t);
  }, [notices, dismiss]);
  return (
    <div className="absolute top-16 left-1/2 flex w-[380px] max-w-[calc(100vw-2rem)] -translate-x-1/2 flex-col gap-1.5">
      {notices.slice(-2).map((n) => (
        <div key={n.id} className="rounded-md border border-red-400/50 bg-red-950/80 px-3 py-1.5 text-xs shadow-lg backdrop-blur-sm" role="alert">
          <div className="flex items-baseline justify-between gap-3">
            <span className="truncate text-sm font-semibold">
              <span className="mr-1.5 text-red-300">{tt('Violation', '違反')}</span>
              {tt(n.ruleEn, n.ruleJa)}
            </span>
            <span className="shrink-0 font-mono">
              {n.points} {tt('pt', '点')} · {n.fineJpy === null ? tt('court', '裁判') : `¥${n.fineJpy.toLocaleString('ja-JP')}`}
            </span>
          </div>
          {n.detail && <div className="truncate text-red-100/90">{n.detail}</div>}
        </div>
      ))}
    </div>
  );
}

export function DebugOverlay() {
  const hud = useSimStore((s) => s.hud);
  const events = useSimStore((s) => s.recentEvents);
  return (
    <div className="pointer-events-none absolute right-4 top-16 w-80 rounded-md bg-slate-950/75 p-3 font-mono text-[11px] leading-4 text-slate-200">
      <div className="mb-1 font-sans text-xs font-semibold text-white">Debug (F3)</div>
      <div>fps {hud.fps.toFixed(0)} · samples {hud.samples}</div>
      <div>
        pos x {hud.pos.x.toFixed(2)} z {hud.pos.z.toFixed(2)} · hdg {hud.headingDeg.toFixed(1)}°
      </div>
      <div>
        thr {hud.throttle.toFixed(2)} brk {hud.brake.toFixed(2)} str {hud.steer.toFixed(2)}
      </div>
      <div>dist {hud.distanceM.toFixed(1)} m · dmg {hud.damagePct.toFixed(1)}%</div>
      <div className="mt-2 font-sans text-xs font-semibold text-white">Recent events</div>
      {events.length === 0 && <div className="text-slate-400">none yet</div>}
      {events.map((e) => (
        <div key={e.seq} className="truncate">
          {e.sim_time_s.toFixed(2)}s {e.type}
        </div>
      ))}
    </div>
  );
}

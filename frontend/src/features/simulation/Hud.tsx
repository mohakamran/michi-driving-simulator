import { vehicleNoun } from '../../simulation/vehicles/vehicleModel';
import type { VehicleKind } from '../../simulation/vehicles/params';
import { useEffect, useRef } from 'react';
import { useSimStore } from '../../stores/simStore';
import { useT } from '../../i18n';
import { fullscreenSupported, toggleFullscreen, useFullscreen } from '../../utils/fullscreen';

const fmtTime = (s: number) => {
  const m = Math.floor(s / 60);
  const r = Math.floor(s % 60);
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
};

const ASPECT_COLOUR: Record<string, string> = { green: '#14d39a', yellow: '#ffb300', red: '#ff3b2f' };


export function Hud({ scenarioName, onPause, showPenalties, kind }: { scenarioName: string; onPause: () => void; showPenalties: boolean; kind?: VehicleKind }) {
  const noun = vehicleNoun(kind);
  const hud = useSimStore((s) => s.hud);
  // The speed panel grows when chips (following distance, battery) appear: publish its height so
  // the map above it moves up instead of overlapping.
  const speedRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = speedRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => document.documentElement.style.setProperty('--hud-speed-h', `${Math.round(el.getBoundingClientRect().height)}px`));
    ro.observe(el);
    return () => {
      ro.disconnect();
      document.documentElement.style.removeProperty('--hud-speed-h');
    };
  }, []);
  const rearCam = useSimStore((s) => s.rearCam);
  const cameraMode = useSimStore((s) => s.cameraMode);
  const touch = useSimStore((s) => s.touch);
  const compact = useSimStore((s) => s.compact);
  const env = useSimStore((s) => s.environment);
  const blink = Math.floor(hud.simTime * 2.5) % 2 === 0;
  const speed = Math.round(hud.speedKmh);
  const over = hud.limitKmh !== null && hud.speedKmh > hud.limitKmh + 0.5;
  const flash = hud.sinceCollisionS < 1.0;
  const t = useT();
  const fs = useFullscreen();
  const TIME_LABEL: Record<string, string> = {
    morning: t('Morning', '朝'),
    day: t('Day', '昼'),
    afternoon: t('Afternoon', '午後'),
    dusk: t('Dusk', '夕方'),
    night: t('Night', '夜'),
  };
  const WEATHER_LABEL: Record<string, string> = {
    clear: t('Clear', '晴れ'),
    rain: t('Rain', '雨'),
    fog: t('Fog', '霧'),
    snow: t('Snow', '雪'),
  };
  const CAMERA_LABEL: Record<string, string> = {
    chase: t('Chase view', '後方視点'),
    far: t('Far chase', '遠景視点'),
    passenger: t('Passenger seat', '助手席視点'),
    rear: t('Back seat', '後部座席視点'),
    side: t('Kerb side', '左側面視点'),
    drone: t('Drone', 'ドローン視点'),
    hood: t('Bonnet view', 'ボンネット視点'),
    bumper: t('Bumper view', 'バンパー視点'),
    cinematic: t('Cinematic', 'シネマ視点'),
    driver: t("Driver's seat", '運転席視点'),
    overhead: t('Overhead', '真上視点'),
  };

  return (
    <div className="pointer-events-none absolute inset-0 select-none text-white">
      {flash && <div className="absolute inset-0" style={{ boxShadow: 'inset 0 0 140px 30px rgba(220,30,30,0.55)' }} />}

      {compact ? (
        // Phones: one small chip (time, and violations once there are any).
        <div className="absolute top-2 left-2 rounded-md bg-slate-950/55 px-2 py-1 font-mono text-xs backdrop-blur-sm">
          {fmtTime(hud.simTime)}
          {showPenalties && hud.violations > 0 && <span className="ml-2 text-amber-300">⚠ {hud.violations}</span>}
        </div>
      ) : (
        <>
      {/* Session status, top left. In the driver's view it is narrower, so the rear-view mirror (upper
          centre-left) and the left door mirror (lower left) both stay clear. */}
      <div className={`absolute left-4 top-4 flex flex-col items-start gap-2 ${cameraMode === 'driver' ? 'max-w-[210px]' : ''}`}>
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
        </>
      )}
      {/* Toasts on the left edge, clear of the road ahead: driving tips first, then violations. */}
      <div className={`pointer-events-none absolute left-3 flex flex-col gap-2 ${compact ? 'top-11 w-[min(250px,62vw)] origin-top-left scale-90' : touch ? 'top-[32%] w-[min(280px,40vw)]' : 'top-[42%] w-[min(340px,calc(100vw-1.5rem))]'}`}>
        <DrivePrompts />
        {showPenalties && <PenaltyNotices />}
      </div>

      {/* Indicators (with their keys) and the light tell-tales */}
      <div className={`absolute bottom-4 left-1/2 flex -translate-x-1/2 items-end gap-5 ${touch || hud.onFoot ? 'hidden' : ''}`}>
        <IndicatorLamp side="left" on={hud.indicator === 'left'} blink={blink} keyName="Q" label={t('Left', '左')} />
        <div className="mb-1 flex flex-col items-center gap-1 text-[10px] text-slate-300">
          <span
            className={`rounded px-1.5 py-0.5 font-semibold ${hud.lights === 'high' ? 'bg-blue-500 text-white' : hud.lights === 'low' ? 'bg-emerald-500 text-slate-950' : 'bg-slate-950/55 text-slate-400'}`}
            title={t('Headlights: L on / off, K high beam', 'ライト：L オン / オフ、K ハイビーム')}
          >
            {hud.lights === 'high' ? t('High beam', 'ハイビーム') : hud.lights === 'low' ? t('Lights on', 'ライト点灯') : t('Lights off', 'ライト消灯')}
          </span>
          <span className="rounded bg-slate-950/55 px-1.5 py-0.5">
            <kbd className="font-mono">L</kbd> {t('lights', 'ライト')} · <kbd className="font-mono">K</kbd> {t('high beam', 'ハイビーム')}
          </span>
        </div>
        <IndicatorLamp side="right" on={hud.indicator === 'right'} blink={blink} keyName="E" label={t('Right', '右')} />
        <button
          type="button"
          onClick={() => useSimStore.getState().toggleRearCam()}
          aria-pressed={rearCam}
          title={t('Rear camera: press the letter O (or 0) to switch on, then reverse to see it', 'バックモニター：O（または 0）キーでオン、後退すると表示')}
          className="mb-1 flex flex-col items-center gap-1 text-[10px] text-slate-300"
        >
          <span className={`rounded px-1.5 py-0.5 font-semibold ${rearCam ? 'bg-brand-500 text-slate-950' : 'bg-slate-950/55 text-slate-400'}`}>
            📷 {rearCam ? t('Rear camera on', 'バックモニター オン') : t('Rear camera off', 'バックモニター オフ')}
          </span>
          <span className="rounded bg-slate-950/55 px-1.5 py-0.5">
            <kbd className="font-sans font-bold">O</kbd> {rearCam ? t('shows in reverse (R)', 'R で表示') : t('switch on', 'オンにする')}
          </span>
        </button>
      </div>

      {/* Upcoming control */}
      {hud.control && !hud.onFoot && (
        <div className={`absolute left-1/2 flex -translate-x-1/2 items-center gap-3 rounded-md bg-slate-950/55 px-3 py-2 text-xs backdrop-blur-sm ${compact ? 'top-24 origin-top scale-75' : 'top-4'}`}>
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

      {/* Full screen + pause */}
      <div className={`pointer-events-auto absolute flex gap-2 ${compact ? 'top-2 right-2' : 'top-4 right-4'}`}>
        {fullscreenSupported() && (
          <button
            type="button"
            onClick={() => void toggleFullscreen()}
            className="rounded-md bg-slate-950/55 px-3 py-2 text-xs font-medium backdrop-blur-sm hover:bg-slate-900/80"
            aria-label={fs ? t('Exit full screen', '全画面を終了') : t('Full screen', '全画面')}
            title={`${fs ? t('Exit full screen', '全画面を終了') : t('Full screen', '全画面')} (F2)`}
          >
            {fs ? '🗗' : '⛶'} {!touch && <span className="text-slate-400">(F2)</span>}
          </button>
        )}
        <button
          type="button"
          onClick={onPause}
          className="rounded-md bg-slate-950/55 px-3 py-2 text-xs font-medium backdrop-blur-sm hover:bg-slate-900/80"
          aria-label={t('Pause', '一時停止')}
        >
          ❚❚ {!compact && t('Pause', '一時停止')} {!touch && <span className="text-slate-400">(Esc)</span>}
        </button>
      </div>

      {/* Speed cluster */}
      <div ref={speedRef} className={`absolute ${hud.onFoot ? 'hidden' : 'flex'} items-end gap-3 ${compact ? 'top-10 left-1/2 origin-top -translate-x-1/2 scale-[0.6]' : touch ? 'top-14 left-1/2 origin-top -translate-x-1/2 scale-75' : 'bottom-5 right-5'}`}>
        {(hud.slippery || hud.slip) && (
          <div className="flex flex-col items-end gap-1.5">
            {hud.slip && (
              <div className="animate-pulse rounded-md bg-amber-500 px-2.5 py-1 text-xs font-bold text-slate-950 shadow-lg" role="status">
                {hud.slip === 'skid'
                  ? `⟲ ${t('SKID — ease off, steer gently', 'スリップ — アクセルを緩め、ハンドルは穏やかに')}`
                  : hud.slip === 'abs'
                    ? `ABS ${t('— brakes at the limit', '— ブレーキが限界です')}`
                    : `${t('Wheelspin — less throttle', '空転 — アクセルを緩めて')}`}
              </div>
            )}
            {hud.slippery && (
              <div
                className="flex items-center gap-1.5 rounded-md border border-amber-400/70 bg-slate-950/70 px-2.5 py-1 text-xs text-amber-200 backdrop-blur-sm"
                title={t('Low grip: brake earlier and keep more distance', 'グリップ低下：早めのブレーキと十分な車間距離を')}
              >
                <span className="text-base leading-none">{hud.weather === 'snow' ? '❄' : '⚠'}</span>
                {hud.weather === 'snow' ? t('Icy / snowy road', '路面凍結・積雪注意') : t('Slippery road', 'スリップ注意')}
              </div>
            )}
          </div>
        )}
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
            <GearIndicator gear={hud.gear} manual={!!hud.manual} rpm={hud.rpm ?? 0} />
            {hud.handbrake && <span className="rounded bg-red-700 px-1.5 font-mono text-sm">P</span>}
          </div>
          {hud.battery && (
            // 電動アシスト: battery gauge (G to swap the battery when stopped).
            <button
              type="button"
              // Tap = same as J (phones and tablets have no keyboard).
              onClick={() => {
                window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyJ', key: 'j' }));
                window.dispatchEvent(new KeyboardEvent('keyup', { code: 'KeyJ', key: 'j' }));
              }}
              className={`pointer-events-auto mt-1.5 flex w-full items-center gap-1.5 rounded px-1.5 py-0.5 text-left text-[11px] font-semibold ${
                hud.battery.charging > 0 ? 'bg-brand-600 text-white' : hud.battery.pct <= 0 ? 'bg-red-600 text-white' : hud.battery.pct <= 20 ? 'bg-amber-400 text-slate-900' : 'bg-emerald-700/80 text-white'
              }`}
              title={t('Electric assist battery. Stop and press J (or tap here) to swap in a charged battery.', 'アシスト用バッテリー。止まって J で充電済みバッテリーに交換。')}
            >
              <span aria-hidden>{hud.battery.charging > 0 ? '🔌' : '🔋'}</span>
              <span className="relative h-2 w-12 overflow-hidden rounded-sm bg-black/30">
                <span className="absolute inset-y-0 left-0 bg-current" style={{ width: `${hud.battery.pct}%` }} />
              </span>
              <span className="tabular-nums">
                {hud.battery.charging > 0
                  ? t(`Swapping… ${hud.battery.charging} s`, `交換中… ${hud.battery.charging} 秒`)
                  : hud.battery.pct <= 0
                    ? t('Empty · J', '空 · J')
                    : `${hud.battery.pct}% ${hud.battery.assist ? t('assist', 'アシスト') : ''}`}
              </span>
            </button>
          )}
          {hud.leadGapM != null && hud.guideGapM != null && (
            // 車間距離: live gap to the car ahead against the guideline (speed − 15 m; doubled when wet).
            <div
              className={`mt-1.5 rounded px-1.5 py-0.5 text-left text-[11px] font-semibold ${
                hud.leadGapM < hud.guideGapM * 0.5 ? 'bg-red-600 text-white' : hud.leadGapM < hud.guideGapM ? 'bg-amber-400 text-slate-900' : 'bg-emerald-700/80 text-white'
              }`}
              title={t('Following distance: keep at least speed − 15 m (more when wet)', '車間距離：速度 −15 m 以上（雨・雪の日はさらに長く）')}
            >
              ↔ {t('Gap', '車間')} {Math.round(hud.leadGapM)} m / {t('keep', '目安')} {Math.round(hud.guideGapM)} m
            </div>
          )}
        </div>
      </div>

      {/* Damage + camera */}
      <div className={`absolute bottom-5 left-5 rounded-md ${touch || hud.onFoot ? 'hidden' : ''} bg-slate-950/55 px-3 py-2 text-xs leading-5 backdrop-blur-sm ${cameraMode === 'driver' ? 'max-w-[200px]' : ''}`}>
        <div className="flex items-center gap-2">
          <span className="text-slate-300" title={t(`At 100% your ${noun.en} is out of action and the ${kind && kind !== 'car' ? 'ride' : 'drive'} ends`, `100% になると${noun.ja}は動かなくなり、走行は終了します`)}>
            {t('Damage', '損傷')}
          </span>
          <div className="h-1.5 w-24 overflow-hidden rounded bg-slate-700">
            <div
              className={`h-full ${hud.damagePct >= 75 ? 'bg-red-500' : hud.damagePct >= 40 ? 'bg-amber-400' : 'bg-emerald-400'}`}
              style={{ width: `${Math.min(100, hud.damagePct)}%` }}
            />
          </div>
          <span className={`font-mono tabular-nums ${hud.damagePct >= 75 ? 'text-red-300' : ''}`}>{Math.round(hud.damagePct)}%</span>
          <span className="text-slate-400">
            · {hud.collisions} {t(hud.collisions === 1 ? 'hit' : 'hits', '回')}
          </span>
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

/** Automatic: the P R N D selector with the engaged position lit. Manual: the gear number, tachometer bar and a shift hint. */
function GearIndicator({ gear, manual, rpm }: { gear: string; manual: boolean; rpm: number }) {
  const t = useT();
  if (!manual) {
    return (
      <span className="flex gap-0.5 rounded bg-slate-800 px-1 font-mono text-sm" title={t('Selector: , and . move it (P R N D); to reverse, stop and hold ↓ / S', 'シフト：, と . で操作（P R N D）。後退は停止後 ↓ / S 長押し')}>
        {['P', 'R', 'N', 'D'].map((g) => (
          <span key={g} className={g === gear ? (g === 'R' ? 'font-bold text-amber-300' : 'font-bold text-white') : 'text-slate-500'}>
            {g}
          </span>
        ))}
      </span>
    );
  }
  const hint = gear !== 'N' && gear !== 'R' && rpm > 3600 && gear !== '6' ? '▲' : gear !== 'N' && gear !== 'R' && gear !== '1' && rpm < 1300 ? '▼' : '';
  return (
    <span className="flex items-center gap-1.5" title={t('Manual: . = shift up, , = shift down (R N 1–6)', 'マニュアル：. でシフトアップ、, でシフトダウン（R N 1〜6）')}>
      <span className="h-1.5 w-12 overflow-hidden rounded bg-slate-800">
        <span className={`block h-full ${rpm > 6000 ? 'bg-red-500' : rpm > 4500 ? 'bg-amber-400' : 'bg-emerald-400'}`} style={{ width: `${Math.min(100, (rpm / 7000) * 100)}%` }} />
      </span>
      <span className={`rounded bg-slate-800 px-1.5 font-mono text-lg font-bold leading-tight ${gear === 'R' ? 'text-amber-300' : 'text-white'}`}>{gear}</span>
      {hint && <span className={`text-sm ${hint === '▲' ? 'text-emerald-300' : 'text-amber-300'}`}>{hint}</span>}
    </span>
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
    <div className="pointer-events-auto flex flex-col gap-1.5">
      {notices.slice(-2).map((n) => (
        <div key={n.id} className="rounded-md border border-red-400/50 bg-red-950/80 px-3 py-1.5 text-xs shadow-lg backdrop-blur-sm" role="alert">
          <div className="flex items-baseline justify-between gap-3">
            <span className="truncate text-sm font-semibold">
              <span className="mr-1.5 text-red-300">{tt('Violation', '違反')}</span>
              {n.severity && (
                <span
                  className={`mr-1.5 rounded px-1 text-[10px] font-bold ${n.severity === 'serious' ? 'bg-red-500 text-white' : n.severity === 'standard' ? 'bg-amber-400 text-slate-950' : 'bg-slate-300 text-slate-900'}`}
                >
                  {n.severity === 'serious' ? tt('SERIOUS', '重大') : n.severity === 'standard' ? tt('STANDARD', '一般') : tt('MINOR', '軽微')}
                </span>
              )}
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

function IndicatorLamp({ side, on, blink, keyName, label }: { side: 'left' | 'right'; on: boolean; blink: boolean; keyName: string; label: string }) {
  const lit = on && blink;
  return (
    <div className="flex flex-col items-center">
      <span
        className="text-4xl leading-none font-bold"
        style={{
          color: lit ? '#3ddc84' : on ? 'rgba(61,220,132,0.45)' : 'rgba(255,255,255,0.22)',
          textShadow: lit ? '0 0 12px #3ddc84' : 'none',
        }}
      >
        {side === 'left' ? '◀' : '▶'}
      </span>
      <span className={`mt-0.5 rounded px-1.5 py-0.5 text-[10px] ${on ? 'bg-emerald-500/30 text-emerald-100' : 'bg-slate-950/55 text-slate-300'}`}>
        <kbd className="font-mono font-semibold">{keyName}</kbd> {label}
      </span>
    </div>
  );
}

/** Big, short-lived prompts: indicator reminders, headlights, weather advice. */
function DrivePrompts() {
  const prompts = useSimStore((s) => s.prompts);
  const dismiss = useSimStore((s) => s.dismissPrompt);
  const t = useT();
  useEffect(() => {
    if (!prompts.length) return;
    const timers = prompts.map((p) => setTimeout(() => dismiss(p.id), Math.max(0, p.shownAt + p.durationMs - performance.now())));
    return () => timers.forEach(clearTimeout);
  }, [prompts, dismiss]);
  if (!prompts.length) return null;
  return (
    <div className="flex flex-col gap-2" role="status" aria-live="polite">
      {prompts.map((p) => (
        <div
          key={p.id}
          className={`pointer-events-auto flex items-start gap-2.5 rounded-lg border-l-4 px-3 py-2 text-xs font-semibold leading-snug shadow-xl backdrop-blur ${p.tone === 'warn' ? 'border-amber-400 bg-slate-950/85 text-amber-100' : 'border-brand-400 bg-slate-950/80 text-white'}`}
        >
          <span className="text-lg leading-none">{p.icon}</span>
          <span>{t(p.en, p.ja)}</span>
        </div>
      ))}
    </div>
  );
}

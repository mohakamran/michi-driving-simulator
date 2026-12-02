import { useEffect, useRef, useState } from 'react';
import { useSettings } from '../../stores/settingsStore';
import { pedal, type WheelConfig } from '../../simulation/controls/GamepadControls';
import { useT, type T } from '../../i18n';

type WizardStep =
  | { kind: 'idle' }
  | { kind: 'steer'; base: number[] }
  | { kind: 'release'; next: 'throttle' | 'brake' }
  | { kind: 'pedal'; which: 'throttle' | 'brake'; base: number[] }
  | { kind: 'button'; which: keyof WheelConfig['buttons']; base: boolean[] };

const BUTTON_ORDER: [keyof WheelConfig['buttons'], string, string][] = [
  ['indicatorLeft', 'Left indicator', '左ウインカー'],
  ['indicatorRight', 'Right indicator', '右ウインカー'],
  ['drive', 'Drive (D)', 'ドライブ (D)'],
  ['reverse', 'Reverse (R)', 'リバース (R)'],
  ['handbrake', 'Handbrake', 'サイドブレーキ'],
  ['camera', 'Change camera', '視点の切替'],
  ['pause', 'Pause', '一時停止'],
];
const buttonName = (t: T, w: keyof WheelConfig['buttons']) => {
  const b = BUTTON_ORDER.find(([n]) => n === w);
  return b ? t(b[1], b[2]) : '';
};

function Bar({ value, min = -1, label }: { value: number; min?: number; label: string }) {
  const pct = ((value - min) / (1 - min)) * 100;
  return (
    <div className="flex items-center gap-2 text-xs">
      <span className="w-20 text-slate-400">{label}</span>
      <div className="relative h-2 flex-1 overflow-hidden rounded bg-white/10">
        {min < 0 && <div className="absolute top-0 left-1/2 h-full w-px bg-white/30" />}
        <div className="absolute top-0 h-full bg-sky-400" style={min < 0 ? { left: `${Math.min(pct, 50)}%`, width: `${Math.abs(pct - 50)}%` } : { left: 0, width: `${pct}%` }} />
      </div>
      <span className="w-12 text-right font-mono">{value.toFixed(2)}</span>
    </div>
  );
}

/**
 * Steering wheel / pedals setup: device selection, live input view and a
 * calibration wizard that maps the steering axis, both pedals and buttons.
 */
export function WheelSetup() {
  const cfg = useSettings((s) => s.wheel);
  const setCfg = useSettings((s) => s.setWheel);
  const [pads, setPads] = useState<Gamepad[]>([]);
  const [wiz, setWiz] = useState<WizardStep>({ kind: 'idle' });
  const draft = useRef<WheelConfig>(cfg);
  const [, force] = useState(0);
  const t = useT();

  useEffect(() => {
    let raf = 0;
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const list = (navigator.getGamepads?.() ?? []).filter((p): p is Gamepad => !!p);
      setPads(list);
      const pad = list.find((p) => p.id === draft.current.deviceId) ?? list[0];
      if (!pad) return;
      setWiz((w) => {
        if (w.kind === 'steer') {
          let best = -1;
          let bestD = 0.5;
          pad.axes.forEach((v, i) => {
            const d = Math.abs(v - (w.base[i] ?? 0));
            if (d > bestD) {
              bestD = d;
              best = i;
            }
          });
          if (best >= 0) {
            // Turned fully left: if the axis went negative, the default sign is right.
            draft.current = { ...draft.current, steerAxis: best, steerInvert: pad.axes[best] > (w.base[best] ?? 0), steerRange: Math.max(0.2, Math.abs(pad.axes[best] - (w.base[best] ?? 0))) };
            return { kind: 'release', next: 'throttle' };
          }
        } else if (w.kind === 'pedal') {
          let best = -1;
          let bestD = 0.6;
          pad.axes.forEach((v, i) => {
            if (i === draft.current.steerAxis) return;
            const d = Math.abs(v - (w.base[i] ?? 0));
            if (d > bestD) {
              bestD = d;
              best = i;
            }
          });
          if (best >= 0 && bestD > 1.2) {
            draft.current = { ...draft.current, [w.which]: { axis: best, rest: w.base[best] ?? 0, full: pad.axes[best] } };
            return w.which === 'throttle' ? { kind: 'release', next: 'brake' } : { kind: 'button', which: BUTTON_ORDER[0][0], base: pad.buttons.map((b) => b.pressed) };
          }
        } else if (w.kind === 'button') {
          const idx = pad.buttons.findIndex((b, i) => b.pressed && !w.base[i]);
          if (idx >= 0) {
            draft.current = { ...draft.current, buttons: { ...draft.current.buttons, [w.which]: idx } };
            const k = BUTTON_ORDER.findIndex(([n]) => n === w.which);
            const nextBtn = BUTTON_ORDER[k + 1];
            if (!nextBtn) {
              setCfg({ ...draft.current, enabled: true });
              return { kind: 'idle' };
            }
            return { kind: 'button', which: nextBtn[0], base: pad.buttons.map((b) => b.pressed) };
          }
          // Allow re-pressing the same button after release.
          if (pad.buttons.some((b, i) => !b.pressed && w.base[i])) return { ...w, base: pad.buttons.map((b) => b.pressed) };
        }
        return w;
      });
      force((x) => (x + 1) % 1000);
    };
    loop();
    return () => cancelAnimationFrame(raf);
  }, [setCfg]);

  const pad = pads.find((p) => p.id === cfg.deviceId) ?? pads[0];
  const axes = pad ? [...pad.axes] : [];
  const steerNorm = pad ? Math.max(-1, Math.min(1, (axes[cfg.steerAxis] ?? 0) / cfg.steerRange)) * (cfg.steerInvert ? -1 : 1) : 0;

  const startWizard = () => {
    if (!pad) return;
    draft.current = { ...cfg, deviceId: pad.id };
    setWiz({ kind: 'steer', base: [...pad.axes] });
  };
  const nextFromRelease = () => {
    if (!pad || wiz.kind !== 'release') return;
    setWiz({ kind: 'pedal', which: wiz.next, base: [...pad.axes] });
  };

  const prompt =
    wiz.kind === 'steer'
      ? t('Centre the wheel, then turn it fully LEFT.', 'ハンドルを中央にしてから、左いっぱいまで回してください。')
      : wiz.kind === 'release'
        ? t('Release all pedals, then press Next.', 'ペダルをすべて離して「次へ」を押してください。')
        : wiz.kind === 'pedal'
          ? wiz.which === 'throttle'
            ? t('Press the ACCELERATOR pedal fully.', 'アクセルペダルを奥まで踏んでください。')
            : t('Press the BRAKE pedal fully.', 'ブレーキペダルを奥まで踏んでください。')
          : wiz.kind === 'button'
            ? `${t('Press the button for', '次の機能のボタンを押してください')}: ${buttonName(t, wiz.which)}`
            : '';

  return (
    <div className="mt-6 rounded-xl border border-white/10 bg-white/[0.03] p-4">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold">{t('Steering wheel & pedals', 'ハンドル・ペダル')}</h3>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={cfg.enabled} onChange={(e) => setCfg({ ...cfg, enabled: e.target.checked, deviceId: cfg.deviceId || pad?.id || '' })} />
          {t('Use wheel', 'ハンドルを使う')}
        </label>
      </div>
      {!pad ? (
        <p className="mt-2 text-sm text-slate-400">
          {t(
            'No wheel detected. Plug in a USB steering wheel (e.g. Logitech G29/G923, Thrustmaster) and press any button or turn the wheel — browsers only report a device after it has been used once.',
            'ハンドルが見つかりません。USBハンドル（例：Logitech G29/G923、Thrustmaster）を接続し、ボタンを押すかハンドルを回してください。ブラウザは一度操作されたデバイスのみ認識します。',
          )}
        </p>
      ) : (
        <>
          <p className="mt-1 truncate text-xs text-slate-400">{t('Device', 'デバイス')}: {pad.id}</p>
          <div className="mt-3 space-y-1.5">
            <Bar label={t('Steering', 'ハンドル')} value={steerNorm} />
            <Bar label={t('Accelerator', 'アクセル')} min={0} value={pedal(axes[cfg.throttle.axis] ?? 0, cfg.throttle)} />
            <Bar label={t('Brake', 'ブレーキ')} min={0} value={pedal(axes[cfg.brake.axis] ?? 0, cfg.brake)} />
          </div>
          <div className="mt-3 flex items-center gap-2 text-xs text-slate-400">
            {t('Steering sensitivity', 'ハンドル感度')}
            <input
              type="range"
              min={0.3}
              max={1}
              step={0.05}
              value={cfg.steerRange}
              onChange={(e) => setCfg({ ...cfg, steerRange: Number(e.target.value) })}
            />
            <span className="font-mono">{Math.round((1 / cfg.steerRange) * 100)}%</span>
          </div>
          {wiz.kind === 'idle' ? (
            <button type="button" onClick={startWizard} className="mt-3 rounded-lg bg-sky-600 px-3 py-1.5 text-sm font-semibold hover:bg-sky-500">
              {t('Calibrate wheel & pedals', 'ハンドルとペダルを設定')}
            </button>
          ) : (
            <div className="mt-3 rounded-lg bg-sky-500/10 p-3 text-sm ring-1 ring-sky-400/40">
              <div className="font-semibold text-sky-200">{prompt}</div>
              <div className="mt-2 flex gap-2">
                {wiz.kind === 'release' && (
                  <button type="button" onClick={nextFromRelease} className="rounded bg-sky-600 px-3 py-1 text-xs">
                    {t('Next', '次へ')}
                  </button>
                )}
                {wiz.kind === 'button' && (
                  <button
                    type="button"
                    onClick={() => {
                      const k = BUTTON_ORDER.findIndex(([n]) => n === wiz.which);
                      const nb = BUTTON_ORDER[k + 1];
                      if (nb) setWiz({ kind: 'button', which: nb[0], base: pad.buttons.map((b) => b.pressed) });
                      else {
                        setCfg({ ...draft.current, enabled: true });
                        setWiz({ kind: 'idle' });
                      }
                    }}
                    className="rounded border border-white/20 px-3 py-1 text-xs"
                  >
                    {t('Skip', 'スキップ')}
                  </button>
                )}
                <button type="button" onClick={() => setWiz({ kind: 'idle' })} className="rounded border border-white/20 px-3 py-1 text-xs">
                  {t('Cancel', 'キャンセル')}
                </button>
              </div>
            </div>
          )}
          <p className="mt-3 text-xs text-slate-500">
            {t(
              'With a wheel, gears are selected with buttons (D / R) like an automatic, the brake pedal never engages reverse, and indicators are on the mapped buttons. Force feedback is not available in browsers.',
              'ハンドル使用時は、AT車のようにボタンで D / R を選びます。ブレーキで後退に切り替わることはなく、ウインカーは割り当てたボタンで操作します。ブラウザではフォースフィードバックは使えません。',
            )}
          </p>
        </>
      )}
    </div>
  );
}

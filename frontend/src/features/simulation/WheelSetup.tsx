import { useEffect, useRef, useState } from 'react';
import { useSettings } from '../../stores/settingsStore';
import { WheelLearner } from '../../simulation/controls/calibrate';
import { connectedPads, type Pad } from '../../simulation/controls/pads';
import { canSearchUsb, searchUsb } from '../../simulation/controls/wheelLink';
import { pedal, read, type WheelConfig } from '../../simulation/controls/GamepadControls';
import { WHEEL_PROFILES, configFromProfile, profileFor } from '../../simulation/controls/wheelProfiles';
import { useT } from '../../i18n';

type ButtonName = Exclude<keyof WheelConfig['buttons'], 'gears'>;
/** Which button is being assigned (index into BUTTON_ORDER) and the buttons held when it was asked for. */
type ButtonStep = { k: number; base: boolean[] };

const BUTTON_ORDER: [ButtonName, string, string][] = [
  ['indicatorLeft', 'Left indicator', '左ウインカー'],
  ['indicatorRight', 'Right indicator', '右ウインカー'],
  ['drive', 'Drive (D)', 'ドライブ (D)'],
  ['reverse', 'Reverse (R)', 'リバース (R)'],
  ['handbrake', 'Handbrake', 'サイドブレーキ'],
  ['camera', 'Change camera', '視点の切替'],
  ['pause', 'Pause', '一時停止'],
  ['autostart', 'Start the car (lesson start-up)', '発進準備（教習の乗車手順）'],
  ['horn', 'Horn (bell on a bicycle)', 'クラクション（自転車はベル）'],
  ['gearUp', 'Gear up (manual car)', 'シフトアップ（MT車）'],
  ['gearDown', 'Gear down (manual car)', 'シフトダウン（MT車）'],
];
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

/** The guided set-up: wheel left, wheel straight, accelerator, brake. Moves on by itself. */
export function LearnWheel({ deviceId, onDone, onCancel }: { deviceId: string; onDone: (c: WheelConfig) => void; onCancel: () => void }) {
  const t = useT();
  const learner = useRef<WheelLearner | null>(null);
  const done = useRef(onDone);
  const [step, setStep] = useState<WheelLearner['step']>('steer');
  useEffect(() => {
    done.current = onDone;
  });
  useEffect(() => {
    learner.current = new WheelLearner(deviceId);
    let raf = 0;
    let last = performance.now();
    const loop = (now: number) => {
      const l = learner.current!;
      l.update(connectedPads(), Math.min(0.1, (now - last) / 1000));
      last = now;
      setStep(l.step);
      if (l.step === 'done') done.current(l.apply(useSettings.getState().wheel));
      else raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [deviceId]);
  const steps: [WheelLearner['step'], string, string][] = [
    ['steer', 'Turn the wheel all the way LEFT and hold it there', 'ハンドルを左いっぱいまで回し、そのまま止めてください'],
    ['centre', 'Turn the wheel back to straight ahead', 'ハンドルをまっすぐに戻してください'],
    ['throttle', 'Press the ACCELERATOR (right pedal) all the way, then let go', 'アクセル（右のペダル）を奥まで踏んで、離してください'],
    ['brake', 'Press the BRAKE firmly, then let go', 'ブレーキをしっかり踏んで、離してください'],
  ];
  const at = steps.findIndex(([s]) => s === step);
  return (
    <div className="rounded-lg bg-sky-500/10 p-3 text-sm ring-1 ring-sky-400/40">
      <ol className="space-y-1.5">
        {steps.map(([s, en, ja], i) => (
          <li key={s} className={i === at ? 'font-semibold text-sky-100' : i < at || at < 0 ? 'text-emerald-300' : 'text-slate-500'}>
            {i < at || at < 0 ? '✓' : `${i + 1}.`} {t(en, ja)}
          </li>
        ))}
      </ol>
      <button type="button" onClick={onCancel} className="mt-3 rounded border border-white/20 px-3 py-1 text-xs">
        {t('Cancel', 'キャンセル')}
      </button>
    </div>
  );
}

/** Steering wheel / pedals settings: device, live view of the inputs, guided set-up and buttons. */
export function WheelSetup() {
  const cfg = useSettings((s) => s.wheel);
  const setCfg = useSettings((s) => s.setWheel);
  const [pads, setPads] = useState<Pad[]>([]);
  const [learning, setLearning] = useState(false);
  const [assign, setAssign] = useState<ButtonStep | null>(null);
  const t = useT();

  useEffect(() => {
    let raf = 0;
    const loop = () => {
      raf = requestAnimationFrame(loop);
      // Copies: some browsers keep changing the same object, which React would not notice.
      setPads(connectedPads().map((p) => ({ id: p.id, axes: [...p.axes], buttons: p.buttons.map((b) => ({ pressed: b.pressed, value: b.value })) })));
    };
    loop();
    return () => cancelAnimationFrame(raf);
  }, []);

  const pad = pads.find((p) => p.id === cfg.deviceId) ?? pads[0];
  const feet = (cfg.pedalsId && pads.find((p) => p.id === cfg.pedalsId)) || pad;
  const profile = pad ? profileFor(pad.id) : null;
  const steerNorm = pad ? Math.max(-1, Math.min(1, (pad.axes[cfg.steerAxis] ?? 0) / cfg.steerRange)) * (cfg.steerInvert ? -1 : 1) : 0;

  const nextButton = (k: number) => setAssign(pad && k < BUTTON_ORDER.length ? { k, base: pad.buttons.map((b) => b.pressed) } : null);
  useEffect(() => {
    if (!assign || !pad) return;
    const hit = pad.buttons.findIndex((b, i) => b.pressed && !assign.base[i]);
    if (hit >= 0) {
      setCfg({ ...cfg, buttons: { ...cfg.buttons, [BUTTON_ORDER[assign.k][0]]: hit } });
      nextButton(assign.k + 1);
    } else if (pad.buttons.some((b, i) => !b.pressed && assign.base[i])) setAssign({ ...assign, base: pad.buttons.map((b) => b.pressed) });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs on every new reading of the wheel
  }, [pads]);

  return (
    <div className="mt-6 rounded-xl border border-white/10 bg-white/[0.03] p-4">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold">{t('Steering wheel & pedals', 'ハンドル・ペダル')}</h3>
        <label className="flex items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={cfg.enabled}
            onChange={(e) => {
              // First time on a recognised device: start from its profile.
              if (e.target.checked && pad && profile && cfg.deviceId !== pad.id) setCfg(configFromProfile(profile, pad.id, cfg));
              else
                setCfg({
                  ...cfg,
                  enabled: e.target.checked,
                  deviceId: cfg.deviceId || pad?.id || '',
                });
            }}
          />
          {t('Use wheel', 'ハンドルを使う')}
        </label>
      </div>
      {!pad ? (
        <>
          <p className="mt-2 text-sm text-slate-400">
            {t(
              'No wheel detected. Plug in a USB steering wheel (e.g. Logitech G29/G923, Thrustmaster) and press any button or turn the wheel — browsers only report a device after it has been used once.',
              'ハンドルが見つかりません。USBハンドル（例：Logitech G29/G923、Thrustmaster）を接続し、ボタンを押すかハンドルを回してください。ブラウザは一度操作されたデバイスのみ認識します。',
            )}
          </p>
          {canSearchUsb() && (
            <button type="button" onClick={() => void searchUsb().catch(() => undefined)} className="mt-3 rounded-lg bg-sky-600 px-3 py-1.5 text-sm font-semibold hover:bg-sky-500">
              {t('My wheel is plugged in but not found', '接続したのに見つからない')}
            </button>
          )}
          <ConnectGuide />
          <SupportedDevices />
        </>
      ) : (
        <>
          <p className="mt-1 truncate text-xs text-slate-400">
            {t('Device', 'デバイス')}: {pad.id}
          </p>
          {profile ? (
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-emerald-500/10 px-3 py-2 text-xs ring-1 ring-emerald-400/30">
              <span>
                ✓ {t('Recognised', '認識しました')}: <b>{profile.brand}</b> · {profile.models}
                {profile.rotationDeg ? ` · ${t('set the wheel to', 'ハンドル回転角')} ${profile.rotationDeg}°` : ''}
                {cfg.profileId === profile.id && cfg.deviceId === pad.id && <span className="ml-1 text-emerald-300">({t('applied', '適用済み')})</span>}
              </span>
              <button
                type="button"
                onClick={() => setCfg(configFromProfile(profile, pad.id, cfg))}
                className="rounded bg-emerald-600 px-2.5 py-1 font-semibold text-white hover:bg-emerald-500"
              >
                {t('Use recommended settings', '推奨設定を使う')}
              </button>
            </div>
          ) : (
            <p className="mt-2 text-xs text-amber-200">
              {t('Unknown device — use “Set up wheel & pedals” below to map it.', '未登録のデバイスです。下の「ハンドルとペダルを設定」で割り当ててください。')}
            </p>
          )}
          <div className="mt-3 space-y-1.5">
            <Bar label={t('Steering', 'ハンドル')} value={steerNorm} />
            <Bar label={t('Accelerator', 'アクセル')} min={0} value={pedal(read(feet, cfg.throttle), cfg.throttle)} />
            <Bar label={t('Brake', 'ブレーキ')} min={0} value={pedal(read(feet, cfg.brake), cfg.brake)} />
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
          <div className="mt-3">
            {learning ? (
              <LearnWheel
                deviceId={pad.id}
                onCancel={() => setLearning(false)}
                onDone={(c) => {
                  setCfg(c);
                  setLearning(false);
                }}
              />
            ) : assign ? (
              <div className="rounded-lg bg-sky-500/10 p-3 text-sm ring-1 ring-sky-400/40">
                <div className="font-semibold text-sky-200">
                  {t('Press the button for', '次の機能のボタンを押してください')}: {t(BUTTON_ORDER[assign.k][1], BUTTON_ORDER[assign.k][2])} ({assign.k + 1}/{BUTTON_ORDER.length})
                </div>
                <div className="mt-2 flex gap-2">
                  <button type="button" onClick={() => nextButton(assign.k + 1)} className="rounded border border-white/20 px-3 py-1 text-xs">
                    {t('Keep as it is', '変更しない')}
                  </button>
                  <button type="button" onClick={() => setAssign(null)} className="rounded border border-white/20 px-3 py-1 text-xs">
                    {t('Finish', '終わる')}
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => setLearning(true)} className="rounded-lg bg-sky-600 px-3 py-1.5 text-sm font-semibold hover:bg-sky-500">
                  {t('Set up wheel & pedals', 'ハンドルとペダルを設定')}
                </button>
                <button type="button" onClick={() => nextButton(0)} className="rounded-lg px-3 py-1.5 text-sm font-semibold ring-1 ring-white/20 hover:bg-white/10">
                  {t('Assign buttons', 'ボタンを割り当てる')}
                </button>
              </div>
            )}
          </div>
          <ConnectGuide />
          <SupportedDevices />
          <p className="mt-3 text-xs text-slate-500">
            {t(
              'With a wheel, D and R are on buttons in an automatic; in a manual car the paddles (or an H-pattern shifter) change gear and the indicators move to other buttons. The brake pedal never engages reverse, and indicators are on the mapped buttons. Force feedback is not available in browsers.',
              'AT車ではボタンで D / R を選びます。MT車ではパドル（またはHパターンのシフター）で変速し、ウインカーは別のボタンになります。ブレーキで後退に切り替わることはなく、ウインカーは割り当てたボタンで操作します。ブラウザではフォースフィードバックは使えません。',
            )}
          </p>
        </>
      )}
    </div>
  );
}

/** Step-by-step connection guide for sim wheels and pedals (open by default until a wheel is found). */
function ConnectGuide() {
  const t = useT();
  const steps: [string, string][] = [
    [
      'Plug the wheel into a USB port on the computer and plug the pedals into the wheel base (Logitech G29 / G920 / G923: the pedal cable goes into the back of the wheel). Connect the wheel’s power supply if it has one, then let it finish its self-calibration spin.',
      'ハンドルをパソコンのUSBポートに接続し、ペダルはハンドル本体に接続します（Logitech G29 / G920 / G923 はハンドル背面にペダルのケーブルを差します）。電源アダプターがある場合はつなぎ、起動時のキャリブレーション回転が終わるまで待ちます。',
    ],
    [
      'Install the maker’s software and set rotation to 900° (Logitech G HUB, Thrustmaster Control Panel, Fanatec App, MOZA Pit House, Simagic SimPro). Use PC mode, not console mode (G29: either; G923 PlayStation: PC works; Thrustmaster: PC / PS mode switch on the base).',
      'メーカーのソフトをインストールし、回転角を 900° に設定します（Logitech G HUB、Thrustmaster Control Panel、Fanatec App、MOZA Pit House、Simagic SimPro）。コンソールモードではなく PC モードで使います（Thrustmaster はベースの切替スイッチで PC / PS を選択）。',
    ],
    [
      'Use the MICHI app for Mac or Windows, or open MICHI in Google Chrome or Microsoft Edge. Safari does not report most wheels; Firefox works for some.',
      'Mac / Windows 版の MICHI アプリを使うか、Google Chrome または Microsoft Edge で開きます。Safari では多くのハンドルが認識されません。Firefox は一部のみ対応です。',
    ],
    [
      'Press any button on the wheel or turn it a little. Browsers only reveal a controller after you use it once (a privacy rule), so it is normal for nothing to show until you do.',
      'ハンドルのボタンを押すか、少し回してください。ブラウザーはプライバシー保護のため、一度操作するまでコントローラーを表示しません。',
    ],
    [
      'MICHI then sets up known wheels by itself, and asks you to show it the wheel and pedals once (about 20 seconds) for the others, Fanatec included. Then turn the wheel and press each pedal: the bars should move smoothly from end to end.',
      '対応機種は自動で設定されます。それ以外（Fanatec を含む）は、最初に一度だけハンドルとペダルを動かして設定します（約20秒）。最後にハンドルを回し、各ペダルを踏んで、バーが端から端まで動くことを確認します。',
    ],
    [
      'Drive: steer with the wheel, accelerator and brake pedals; the paddles / buttons work the indicators. Keyboard keys still work alongside (L lights, Z / X look, Enter start-up).',
      '運転：ハンドルとアクセル・ブレーキペダルで操作し、パドルやボタンでウインカーを出せます。キーボードも同時に使えます（L ライト、Z / X 目視、Enter 発進準備）。',
    ],
  ];
  const fixes: [string, string][] = [
    ['Not detected: press a wheel button, re-plug the USB cable, try another port, and close other games or apps that use the wheel.', '認識されない：ハンドルのボタンを押す、USBを差し直す、別のポートを試す、ハンドルを使う他のゲームやアプリを閉じる。'],
    ['Pedal works backwards or the car moves by itself: run the guided set-up (it detects inverted and combined pedals).', 'ペダルが逆、または勝手に動く：ガイド付き設定を実行してください（反転・合成ペダルを自動判別します）。'],
    ['Steering too quick or slow: check the 900° rotation in the maker’s software, then adjust the steering sensitivity above.', 'ハンドルが速すぎる・遅すぎる：メーカーソフトで回転角 900° を確認し、上の「ハンドル感度」を調整。'],
    ['Force feedback (wheel resistance) is not available in web browsers: the wheel’s own centring spring is used.', 'フォースフィードバック（手応え）はブラウザーでは使えません。ハンドル本体のセンタリングを使います。'],
  ];
  return (
    <details className="mt-3 rounded-lg border border-white/10 bg-white/[0.03] p-3 text-xs text-slate-300" open>
      <summary className="cursor-pointer text-sm font-semibold text-slate-100">🛞 {t('How to connect your wheel and pedals', 'ハンドル・ペダルの接続方法')}</summary>
      <ol className="mt-2 list-decimal space-y-1.5 pl-5">
        {steps.map(([en, ja], i) => (
          <li key={i}>{t(en, ja)}</li>
        ))}
      </ol>
      <div className="mt-3 font-semibold text-slate-200">{t('If something is wrong', 'うまくいかないとき')}</div>
      <ul className="mt-1 list-disc space-y-1 pl-5 text-slate-400">
        {fixes.map(([en, ja], i) => (
          <li key={i}>{t(en, ja)}</li>
        ))}
      </ul>
    </details>
  );
}

/** The device families with built-in settings. */
function SupportedDevices() {
  const t = useT();
  return (
    <details className="mt-3 text-xs text-slate-400">
      <summary className="cursor-pointer text-slate-300">{t('Supported wheels, pedals and controllers', '対応するハンドル・ペダル・コントローラー')}</summary>
      <ul className="mt-2 space-y-1">
        {WHEEL_PROFILES.map((p) => (
          <li key={p.id}>
            <span className="text-slate-200">{p.brand}</span> — {p.models}
            {p.rotationDeg ? ` (${p.rotationDeg}°)` : ''}
          </li>
        ))}
        <li>{t('Any other USB wheel or pedal set: map it with the guided set-up.', 'その他のUSBハンドル・ペダル：ガイド付き設定で割り当てられます。')}</li>
      </ul>
      <p className="mt-2">
        {t(
          'Tip: set the wheel’s rotation in its driver software (e.g. Logitech G HUB, Thrustmaster Control Panel, Fanatec App, MOZA Pit House) to 900°, close to a real car. Works in Chrome and Edge on Windows and macOS; use the wheel’s PC / PlayStation mode, not console mode.',
          'コツ：ハンドルの回転角はドライバーソフト（Logitech G HUB、Thrustmaster Control Panel、Fanatec App、MOZA Pit House など）で実車に近い 900° に設定しましょう。Windows・macOS の Chrome / Edge で使えます。ハンドルは PC / PlayStation モードで接続してください。',
        )}
      </p>
    </details>
  );
}

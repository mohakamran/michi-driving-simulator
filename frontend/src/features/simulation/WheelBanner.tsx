import { useEffect, useState } from 'react';
import { useT } from '../../i18n';
import { useWheelLink, watchWheels } from '../../simulation/controls/wheelLink';
import { useSettings } from '../../stores/settingsStore';
import { useSimStore } from '../../stores/simStore';
import { LearnWheel } from './WheelSetup';

/** Tells the player what happened with the steering wheel: connected, show me the pedals, install the driver, unplugged. */
export function WheelBanner() {
  const t = useT();
  const { state, hidden, hide } = useWheelLink();
  const [learning, setLearning] = useState(false);
  useEffect(
    () =>
      watchWheels(() => {
        // Never leave a moving car without its controls.
        if (useSimStore.getState().phase === 'driving') useSimStore.getState().setPhase('paused');
      }),
    [],
  );
  if (!state || (hidden && !learning)) return null;
  const { name } = state;
  const button = 'pointer-events-auto rounded-lg bg-brand-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-brand-500';
  const warn = state.kind === 'driver' || state.kind === 'lost';
  return (
    <div role="status" className={`fixed top-4 left-1/2 z-[60] w-[min(30rem,calc(100vw-2rem))] -translate-x-1/2 rounded-xl bg-slate-950/90 p-4 text-sm text-slate-200 shadow-2xl ring-1 ${warn ? 'ring-amber-400/60' : 'ring-brand-400/50'}`}>
      <button type="button" aria-label={t('Close', '閉じる')} onClick={() => { setLearning(false); hide(); }} className="absolute top-2 right-3 text-lg text-slate-400 hover:text-white">
        ×
      </button>
      {state.kind === 'ready' && (
        <>
          <b className="text-emerald-300">✓ {t(`${name} connected`, `${name} を接続しました`)}</b>
          <p className="mt-1 pr-4">{t('Steering and pedals are ready. Buttons and sensitivity: Settings → Controls.', 'ハンドルとペダルが使えます。ボタンと感度は「設定」→「操作」で変えられます。')}</p>
        </>
      )}
      {state.kind === 'setup' && (
        <>
          <b className="text-white">{t(`${name} found. Show me your wheel and pedals once.`, `${name} を見つけました。最初に一度だけ設定します。`)}</b>
          {learning ? (
            <div className="mt-3">
              <LearnWheel
                deviceId={useSettings.getState().wheel.deviceId}
                onCancel={() => setLearning(false)}
                onDone={(c) => {
                  setLearning(false);
                  useSettings.getState().setWheel(c);
                }}
              />
            </div>
          ) : (
            <>
              <p className="mt-1 mb-3">{t('It takes about 20 seconds and is remembered for this wheel.', '約20秒で終わり、このハンドルの設定として保存されます。')}</p>
              <button
                type="button"
                className={button}
                onClick={() => {
                  if (useSimStore.getState().phase === 'driving') useSimStore.getState().setPhase('paused');
                  setLearning(true);
                }}
              >
                {t('Set up now', '設定する')}
              </button>
            </>
          )}
        </>
      )}
      {state.kind === 'wake' && (
        <>
          <b className="text-white">{t(`${name} is plugged in. Press any button on the wheel.`, `${name} が接続されています。ハンドルのボタンを押してください。`)}</b>
          <p className="mt-1">
            {t(`Still nothing? Install ${state.maker.software}, choose PC mode on the wheel base, and close other games.`, `反応しない場合は、${state.maker.software} をインストールし、本体を PC モードにして、他のゲームを閉じてください。`)}{' '}
            <a className="text-brand-300 underline" href={state.maker.url} target="_blank" rel="noreferrer">
              {state.maker.software}
            </a>
          </p>
        </>
      )}
      {state.kind === 'driver' && (
        <>
          <b className="text-amber-200">
            {state.consoleMode ? t(`${name} is not in PC mode yet`, `${name} が PC モードになっていません`) : t(`${name}: driver not installed`, `${name}：ドライバーがインストールされていません`)}
          </b>
          <p className="mt-1 mb-3">
            {state.maker
              ? t(`Install ${state.maker.software} from the maker’s website, then unplug the wheel and plug it in again. MICHI finds it by itself.`, `メーカーのサイトから ${state.maker.software} をインストールし、ハンドルを差し直してください。MICHI が自動で認識します。`)
              : t('Install the software from the maker of your wheel, then plug it in again.', 'メーカーのソフトをインストールし、ハンドルを差し直してください。')}
          </p>
          {state.maker && (
            <a className={`${button} inline-block`} href={state.maker.url} target="_blank" rel="noreferrer">
              {t(`Get ${state.maker.software}`, `${state.maker.software} を入手`)}
            </a>
          )}
        </>
      )}
      {state.kind === 'lost' && (
        <>
          <b className="text-amber-200">{t(`${name} was unplugged`, `${name} の接続が切れました`)}</b>
          <p className="mt-1">{t('Plug it in again, or continue with the keyboard.', 'もう一度接続するか、キーボードで続けてください。')}</p>
        </>
      )}
    </div>
  );
}

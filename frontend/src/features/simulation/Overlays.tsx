import type { ReactNode } from 'react';
import { useSettings, type Quality } from '../../stores/settingsStore';
import { isDaylight, envDarkness, envIntensity, envStreetLights, type EnvironmentConfig, type TimeOfDay, type Weather } from '../../simulation/scenarios/types';
import { SoundPanel } from './SoundPanel';
import { MirrorPanel } from './MirrorPanel';
import { Credit } from '../../components/Credit';
import { useT, type T } from '../../i18n';
import { LanguageSwitch } from '../../i18n/LanguageSwitch';
import { fullscreenSupported, toggleFullscreen, useFullscreen } from '../../utils/fullscreen';

function Panel({ children, wide }: { children: ReactNode; wide?: boolean }) {
  return (
    <div className="absolute inset-0 z-20 flex items-center justify-center bg-slate-950/60 p-6 backdrop-blur-sm">
      <div className={`max-h-full w-full overflow-auto rounded-xl bg-white p-7 text-slate-900 shadow-2xl ${wide ? 'max-w-3xl' : 'max-w-xl'}`}>
        {children}
      </div>
    </div>
  );
}

export const controls = (t: T): [string, string][] => [
  ['W / ↑', t('Accelerate', 'アクセル')],
  ['S / ↓', t('Brake · hold at a stop to reverse', 'ブレーキ・停止中に長押しで後退')],
  ['A / ←  D / →', t('Steer left / right', 'ハンドル 左 / 右')],
  ['Space', t('Handbrake', 'サイドブレーキ')],
  ['Q / E', t('Left / right indicator (self-cancels after a turn)', '左 / 右ウインカー（曲がると自動で戻ります）')],
  ['U ' + t('(hold)', '(長押し)'), t('Horn — a bell on a bicycle. Only to warn of danger (Japanese law limits horn use)', 'クラクション（自転車はベル）。危険を知らせるときだけ（警音器の使用は法律で制限されています）')],
  ['L', t('Headlights on / off (tail lights too) — required at night', 'ライト（前照灯・尾灯）のオン / オフ — 夜間は必須')],
  ['K', t('High beam on / off — dip it for oncoming cars', 'ハイビーム切替 — 対向車がいるときは下向きに')],
  [', / .', t('Shift down / up — automatic: P R N D selector; manual: R N 1–6', 'シフトダウン / アップ — AT：P R N D、MT：R N 1〜6')],
  ['↓ / S (hold)', t('Reverse — every car: stop, keep holding ↓ / S and the car backs up. ↑ / W stops it and drives forward again', '後退（全車共通）：停止後も ↓ / S を押し続けると後退。↑ / W で止まり、再び前進')],
  ['J', t('Electric bicycle: swap the battery (stop first, ~4 s)', '電動アシスト自転車：バッテリー交換（停止してから・約4秒）')],
  ['Backspace', t('Reverse gear (R) straight away when stopped (then ↓ / S backs up); press again for D / 1st', '停止中にすぐ R へ（その後 ↓ / S で後退）。もう一度押すと D / 1速')],
  ['O', t('Rear camera (バックモニター) on / off — it shows while reversing', 'バックモニター オン / オフ — 後退時に表示')],
  ['R', t('Reset vehicle to nearest lane', '車を近くの車線に戻す')],
  ['M', t('Enlarge / shrink the map', '地図の拡大 / 縮小')],
  ['T', t('Change time of day (morning → day → afternoon → dusk → night)', '時間帯の切替（朝 → 昼 → 午後 → 夕方 → 夜）')],
  ['Y', t('Change weather (clear → rain → snow → fog)', '天気の切替（晴れ → 雨 → 雪 → 霧）')],
  ['V', t('Show violations and fines', '違反と反則金を表示')],
  ['Z / X ' + t('(hold)', '(長押し)'), t('Look left / right through the side windows', '左 / 右の窓から確認')],
  ['G ' + t('(hold)', '(長押し)'), t('Look back over your left shoulder', '左肩越しに後方を確認')],
  ['G + X ' + t('(hold)', '(長押し)'), t('Look back over your right shoulder', '右肩越しに後方を確認')],
  [t('Mouse drag', 'マウスドラッグ'), t('Look around in the driver view', '運転席から見回す')],
  ['B', t('Rules manual (traffic rules, fines, police)', '交通ルール手帳（ルール・反則金・警察）')],
  ['N', t('Mute / unmute all sound', '音のオン / オフ')],
  ['F', t('Get out of the vehicle (stopped, free drive and missions only) · on foot: enter a shop, take, pay, get back in', '車を降りる（停止中・自由走行とミッションのみ）· 徒歩中：店に入る・取る・支払う・車に乗る')],
  [t('On foot', '徒歩'), t('W / S walk · A / D turn · Space run · C view', 'W / S 歩く · A / D 向きを変える · スペース 走る · C 視点')],
  ['F · I · Shift', t('Starting the car (lessons, and after getting back in): seatbelt · engine (brake held) · P → D', '発進準備（教習、乗り直したとき）：シートベルト · エンジン（ブレーキを踏んで） · P → D')],
  ['Enter', t('Starting the car: do it all for me (skip the checklist)', '発進準備：自動で行う（手順を省略）')],
  ['H', t('Show all keys', 'キー一覧を表示')],
  ['C', t('Change camera', '視点の切替')],
  ['Esc / P', t('Pause', '一時停止')],
  ['F2', t('Full screen on / off', '全画面のオン / オフ')],
  ['F3', t('Debug overlay', 'デバッグ表示')],
];

export function ControlsTable() {
  const t = useT();
  return (
    <table className="w-full text-sm">
      <tbody>
        {controls(t).map(([k, v]) => (
          <tr key={k} className="border-b border-slate-100 last:border-0">
            <td className="py-1.5 pr-4 font-mono text-xs whitespace-nowrap text-slate-700">{k}</td>
            <td className="py-1.5 text-slate-600">{v}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function QualityPicker() {
  const quality = useSettings((s) => s.quality);
  const setQuality = useSettings((s) => s.setQuality);
  const t = useT();
  const names: Record<Quality, string> = { low: t('Low', '低'), medium: t('Medium', '中'), high: t('High', '高') };
  return (
    <div className="flex items-center gap-2 text-sm">
      <span className="text-slate-600">{t('Graphics quality', '画質')}</span>
      {(['low', 'medium', 'high'] as Quality[]).map((q) => (
        <button
          key={q}
          type="button"
          onClick={() => setQuality(q)}
          className={`rounded-md border px-2.5 py-1 capitalize ${quality === q ? 'border-blue-700 bg-blue-50 text-blue-900' : 'border-slate-300 text-slate-600 hover:bg-slate-50'}`}
        >
          {names[q]}
        </button>
      ))}
    </div>
  );
}

function Segmented<T extends string>(props: { label: string; value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <span className="w-28 text-slate-600">{props.label}</span>
      {props.options.map(([v, text]) => (
        <button
          key={v}
          type="button"
          onClick={() => props.onChange(v)}
          className={`rounded-md border px-2.5 py-1 ${props.value === v ? 'border-blue-700 bg-blue-50 text-blue-900' : 'border-slate-300 text-slate-600 hover:bg-slate-50'}`}
        >
          {text}
        </button>
      ))}
    </div>
  );
}

/** Lighter / normal / very dark, or light / medium / heavy, for a 0..1 slider value. */
export const levelLabel = (t: T, v: number, kind: 'dark' | 'weather') =>
  kind === 'dark'
    ? v < 0.34
      ? t('Lighter', '明るめ')
      : v < 0.67
        ? t('Normal', 'ふつう')
        : t('Very dark', 'とても暗い')
    : v < 0.34
      ? t('Light', '弱い')
      : v < 0.67
        ? t('Medium', 'ふつう')
        : t('Heavy', '強い');

/** Street-lighting level label. */
export const lightsLabel = (t: T, v: number) => (v < 0.05 ? t('Off', '消灯') : v < 0.34 ? t('Dim', '暗め') : v < 0.67 ? t('Standard', '標準') : t('Bright', '明るい'));

function LevelSlider(props: { label: string; value: number; text: string; onChange: (v: number) => void }) {
  return (
    <label className="flex flex-wrap items-center gap-2 text-sm">
      <span className="w-28 text-slate-600">{props.label}</span>
      <input
        type="range"
        min={0}
        max={100}
        step={5}
        value={Math.round(props.value * 100)}
        onChange={(e) => props.onChange(Number(e.target.value) / 100)}
        className="w-44 accent-blue-700"
      />
      <span className="text-xs text-slate-500">
        {props.text} · {Math.round(props.value * 100)}%
      </span>
    </label>
  );
}

export function EnvironmentPicker({ value, onChange }: { value: EnvironmentConfig; onChange: (e: EnvironmentConfig) => void }) {
  const t = useT();
  const times: [TimeOfDay, string][] = [
    ['morning', t('Morning', '朝')],
    ['day', t('Day', '昼')],
    ['afternoon', t('Afternoon', '午後')],
    ['dusk', t('Dusk', '夕方')],
    ['night', t('Night', '夜')],
  ];
  const weathers: [Weather, string][] = [
    ['clear', t('Clear', '晴れ')],
    ['rain', t('Rain', '雨')],
    ['snow', t('Snow', '雪')],
    ['fog', t('Fog', '霧')],
  ];
  const dark = envDarkness(value);
  const amount = envIntensity(value);
  return (
    <div className="space-y-2">
      <Segmented label={t('Time of day', '時間帯')} value={value.timeOfDay} options={times} onChange={(timeOfDay) => onChange({ ...value, timeOfDay })} />
      {!isDaylight(value.timeOfDay) && (
        <LevelSlider label={t('How dark', '暗さ')} value={dark} text={levelLabel(t, dark, 'dark')} onChange={(darkness) => onChange({ ...value, darkness })} />
      )}
      {!isDaylight(value.timeOfDay) && (
        <LevelSlider
          label={t('Street lighting', '街路灯')}
          value={envStreetLights(value)}
          text={lightsLabel(t, envStreetLights(value))}
          onChange={(streetLights) => onChange({ ...value, streetLights })}
        />
      )}
      <Segmented label={t('Weather', '天気')} value={value.weather} options={weathers} onChange={(weather) => onChange({ ...value, weather })} />
      {value.weather !== 'clear' && (
        <LevelSlider
          label={value.weather === 'rain' ? t('Rain strength', '雨の強さ') : value.weather === 'snow' ? t('Snowfall', '雪の強さ') : t('Fog density', '霧の濃さ')}
          value={amount}
          text={levelLabel(t, amount, 'weather')}
          onChange={(intensity) => onChange({ ...value, intensity })}
        />
      )}
    </div>
  );
}

export function PauseOverlay(props: {
  onResume: () => void;
  onReset: () => void;
  onCamera: () => void;
  onEnd: () => void;
  environment: EnvironmentConfig;
  onEnvironment: ((e: EnvironmentConfig) => void) | null;
  onManual: () => void;
  onExitGarage: () => void;
  onExitHome: () => void;
}) {
  const t = useT();
  const fs = useFullscreen();
  return (
    <Panel>
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-xl font-semibold">{t('Paused', '一時停止中')}</h2>
          <p className="mt-1 text-sm text-slate-500">{t('Time is frozen; nothing is recorded while paused.', '時間は止まっています。一時停止中は記録されません。')}</p>
        </div>
        <LanguageSwitch dark={false} />
      </div>
      <div className="mt-5 grid grid-cols-2 gap-3">
        <button type="button" onClick={props.onResume} autoFocus className="rounded-md bg-blue-800 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-900">
          {t('Resume', '再開')}
        </button>
        <button type="button" onClick={props.onReset} className="rounded-md border border-slate-300 px-4 py-2.5 text-sm hover:bg-slate-50">
          {t('Reset vehicle', '車を戻す')}
        </button>
        <button type="button" onClick={props.onCamera} className="rounded-md border border-slate-300 px-4 py-2.5 text-sm hover:bg-slate-50">
          {t('Change camera', '視点を切替')}
        </button>
        <button type="button" onClick={props.onManual} className="rounded-md border border-slate-300 px-4 py-2.5 text-sm hover:bg-slate-50">
          📖 {t('Rules manual', '交通ルール手帳')} (B)
        </button>
        <button type="button" onClick={props.onEnd} className="rounded-md border border-slate-300 px-4 py-2.5 text-sm hover:bg-slate-50">
          {t('End drive', '運転を終了')}
        </button>
        {fullscreenSupported() && (
          <button type="button" onClick={() => void toggleFullscreen()} className="rounded-md border border-slate-300 px-4 py-2.5 text-sm hover:bg-slate-50">
            {fs ? `🗗 ${t('Exit full screen', '全画面を終了')}` : `⛶ ${t('Full screen', '全画面')}`} (F2)
          </button>
        )}
      </div>
      <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-3">
        <div className="text-xs font-semibold tracking-wide text-slate-500 uppercase">{t('Exit', '終了')}</div>
        <p className="mt-0.5 text-xs text-slate-500">{t('Leaves this drive without saving results.', '結果を保存せずにこの運転を終了します。')}</p>
        <div className="mt-2 flex flex-wrap gap-2">
          <button type="button" onClick={props.onExitGarage} className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm hover:bg-slate-100">
            ← {t('Exit to garage', 'ガレージに戻る')}
          </button>
          <button type="button" onClick={props.onExitHome} className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm hover:bg-slate-100">
            ⌂ {t('Exit to home page', 'ホームに戻る')}
          </button>
        </div>
      </div>
      <div className="mt-5">
        <MirrorPanel />
      </div>
      <div className="mt-5">
        <SoundPanel />
      </div>
      <Credit variant="footer" className="mt-4 border-slate-200 text-[11px] text-slate-400" />
      {props.onEnvironment && (
        <div className="mt-5">
          <EnvironmentPicker value={props.environment} onChange={props.onEnvironment} />
        </div>
      )}
      <div className="mt-3">
        <QualityPicker />
      </div>
      <div className="mt-5">
        <ControlsTable />
      </div>
    </Panel>
  );
}

import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useSettings, type Quality } from '../../stores/settingsStore';
import type { SessionSummary } from '../../simulation/telemetry/summary';
import type { EnvironmentConfig, TimeOfDay, Weather } from '../../simulation/scenarios/types';
import { SoundPanel } from './SoundPanel';
import { useT, type T } from '../../i18n';
import { LanguageSwitch } from '../../i18n/LanguageSwitch';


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
  ['R', t('Reset vehicle to nearest lane', '車を近くの車線に戻す')],
  ['M', t('Enlarge / shrink the map', '地図の拡大 / 縮小')],
  ['T', t('Change time of day (day → dusk → night)', '時間帯の切替（昼 → 夕方 → 夜）')],
  ['Y', t('Change weather (clear → rain → fog)', '天気の切替（晴れ → 雨 → 霧）')],
  ['V', t('Show violations and fines', '違反と反則金を表示')],
  ['Z / X ' + t('(hold)', '(長押し)'), t('Look left / right through the side windows', '左 / 右の窓から確認')],
  ['G ' + t('(hold)', '(長押し)'), t('Look back over your shoulder', '後方を振り返って確認')],
  [t('Mouse drag', 'マウスドラッグ'), t('Look around in the driver view', '運転席から見回す')],
  ['B', t('Rules manual (traffic rules, fines, police)', '交通ルール手帳（ルール・反則金・警察）')],
  ['N', t('Mute / unmute all sound', '音のオン / オフ')],
  ['F · I · Shift', t('Lessons that start parked: seatbelt · engine (brake held) · P → D', '駐車状態から始まる教習：シートベルト · エンジン（ブレーキを踏んで） · P → D')],
  ['H', t('Show all keys', 'キー一覧を表示')],
  ['C', t('Change camera', '視点の切替')],
  ['Esc / P', t('Pause', '一時停止')],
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

function FovPicker() {
  const fov = useSettings((s) => s.driverFov);
  const setFov = useSettings((s) => s.setDriverFov);
  const t = useT();
  return (
    <label className="flex items-center gap-3 text-sm">
      <span className="text-slate-600">{t('Driver view width', '運転席の視野')}</span>
      <input type="range" min={55} max={95} step={1} value={fov} onChange={(e) => setFov(Number(e.target.value))} className="w-40" />
      <span className="font-mono text-xs text-slate-500">{fov}°</span>
    </label>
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

export function EnvironmentPicker({ value, onChange }: { value: EnvironmentConfig; onChange: (e: EnvironmentConfig) => void }) {
  const t = useT();
  const times: [TimeOfDay, string][] = [
    ['day', t('Day', '昼')],
    ['dusk', t('Dusk', '夕方')],
    ['night', t('Night', '夜')],
  ];
  const weathers: [Weather, string][] = [
    ['clear', t('Clear', '晴れ')],
    ['rain', t('Rain', '雨')],
    ['fog', t('Fog', '霧')],
  ];
  return (
    <div className="space-y-2">
      <Segmented label={t('Time of day', '時間帯')} value={value.timeOfDay} options={times} onChange={(timeOfDay) => onChange({ ...value, timeOfDay })} />
      <Segmented label={t('Weather', '天気')} value={value.weather} options={weathers} onChange={(weather) => onChange({ ...value, weather })} />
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
}) {
  const t = useT();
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
      </div>
      <div className="mt-5">
        <SoundPanel />
      </div>
      {props.onEnvironment && (
        <div className="mt-5">
          <EnvironmentPicker value={props.environment} onChange={props.onEnvironment} />
        </div>
      )}
      <div className="mt-3">
        <QualityPicker />
      </div>
      <div className="mt-3">
        <FovPicker />
      </div>
      <div className="mt-5">
        <ControlsTable />
      </div>
    </Panel>
  );
}

const fmt = (v: number, dp = 1) => v.toFixed(dp);

export function SummaryOverlay(props: {
  summary: SessionSummary;
  onDownloadTelemetry: () => void;
  onDownloadEvents: () => void;
  onDownloadMetadata: () => void;
  onRestart: () => void;
}) {
  const s = props.summary;
  const t = useT();
  const rows: [string, string][] = [
    [t('Duration', '走行時間'), `${fmt(s.duration_s)} s`],
    [t('Distance', '走行距離'), `${fmt(s.distance_m)} m`],
    [t('Mean speed', '平均速度'), `${fmt(s.mean_speed_kmh)} km/h`],
    [t('Max speed', '最高速度'), `${fmt(s.max_speed_kmh)} km/h`],
    [t('Mean |longitudinal accel.|', '平均 前後加速度'), `${fmt(s.mean_abs_accel_long_mps2, 2)} m/s²`],
    [t('Collisions', '衝突'), String(s.collisions)],
    [t('Red-light violations', '信号無視'), String(s.red_light_violations)],
    [t('Entered on yellow', '黄信号で進入'), String(s.entered_on_yellow)],
    [t('Stop-sign violations', '一時不停止'), String(s.stop_sign_violations)],
    [t('Hard-braking events', '急ブレーキ'), String(s.hard_braking)],
    [t('Sudden-acceleration events', '急発進'), String(s.sudden_acceleration)],
    [t('Speeding episodes', '速度超過'), String(s.speeding_episodes)],
    [t('Off-road episodes', '路外逸脱'), String(s.off_road_episodes)],
    [t('Wrong-side episodes', '右側通行'), String(s.wrong_side_episodes)],
    [t('Lane changes (without indicator)', '車線変更（合図なし）'), `${s.lane_changes} (${s.lane_changes_without_signal})`],
    [t('Turns (without indicator)', '右左折（合図なし）'), `${s.turns} (${s.turns_without_signal})`],
    [t('Following-too-closely episodes', '車間距離不保持'), String(s.tailgating_episodes)],
    [t('Pedestrian encounters', '歩行者との遭遇'), String(s.pedestrian_encounters)],
    [t('Failures to yield to pedestrians', '歩行者妨害'), String(s.pedestrian_yield_violations)],
    [t('Pedestrian near misses / collisions', '歩行者ヒヤリ / 接触'), `${s.pedestrian_near_misses} / ${s.pedestrian_collisions}`],
    [t('Collisions with vehicles', '車両との衝突'), String(s.vehicle_collisions)],
    [t('Destinations reached', '目的地到着'), String(s.destinations_reached)],
    [t('Vehicle resets', 'リセット回数'), String(s.vehicle_resets)],
    [t('Telemetry samples / events', '記録サンプル / イベント'), `${s.samples} / ${s.events}`],
  ];
  return (
    <Panel wide>
      <p className="text-xs font-semibold tracking-widest text-blue-800 uppercase">{t('Session complete', '走行終了')}</p>
      <h2 className="mt-1 text-2xl font-semibold">{t('Drive finished — well done', 'おつかれさまでした')}</h2>
      <p className="mt-2 text-sm text-slate-600">
        {t('Counts from this drive. They are raw observations, not validated psychological scores.', 'この走行の記録です。心理学的に検証された評価ではありません。')}
      </p>
      <table className="mt-5 w-full text-sm">
        <tbody>
          {rows.map(([k, v]) => (
            <tr key={k} className="border-b border-slate-100 last:border-0">
              <td className="py-1.5 text-slate-600">{k}</td>
              <td className="py-1.5 text-right font-mono tabular-nums">{v}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <h3 className="mt-6 text-sm font-semibold">
        {t('Japanese rule violations', '交通違反')} — {s.penalty_points} {t('points', '点')}, ¥{s.penalty_fines_jpy.toLocaleString('ja-JP')}
      </h3>
      {s.penalties.length === 0 ? (
        <p className="mt-1 text-sm text-slate-500">{t('No violations recorded.', '違反はありませんでした。')}</p>
      ) : (
        <table className="mt-2 w-full text-sm">
          <tbody>
            {s.penalties.map((p, i) => (
              <tr key={i} className="border-b border-slate-100 last:border-0">
                <td className="py-1 pr-3 font-mono text-xs text-slate-500">{p.sim_time_s.toFixed(1)} s</td>
                <td className="py-1">
                  {t(p.rule_en, p.rule_ja)}
                </td>
                <td className="py-1 text-right font-mono">
                  {p.points} {t('pt', '点')} · {p.fine_jpy === null ? t('court', '裁判') : `¥${p.fine_jpy.toLocaleString('ja-JP')}`}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p className="mt-2 text-xs text-slate-500">
        {t(
          'Points and fines follow the published schedule for ordinary cars on general roads and are shown for education only; check current law before relying on them.',
          '点数と反則金は一般道路の普通車の基準に基づく教育用の参考値です。最新の法令をご確認ください。',
        )}
      </p>
      <div className="mt-6 flex flex-wrap gap-3">
        <button type="button" onClick={props.onDownloadTelemetry} className="rounded-md border border-slate-300 px-3 py-2 text-sm hover:bg-slate-50">
          {t('Telemetry CSV', '走行データ CSV')}
        </button>
        <button type="button" onClick={props.onDownloadEvents} className="rounded-md border border-slate-300 px-3 py-2 text-sm hover:bg-slate-50">
          {t('Events CSV', 'イベント CSV')}
        </button>
        <button type="button" onClick={props.onDownloadMetadata} className="rounded-md border border-slate-300 px-3 py-2 text-sm hover:bg-slate-50">
          {t('Session metadata JSON', 'セッション情報 JSON')}
        </button>
        <div className="flex-1" />
        <Link to="/" className="rounded-md px-3 py-2 text-sm text-slate-600 hover:text-slate-900">
          {t('Home', 'ホーム')}
        </Link>
        <button type="button" onClick={props.onRestart} className="rounded-md bg-blue-800 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-900">
          {t('Drive again', 'もう一度運転する')}
        </button>
      </div>
    </Panel>
  );
}

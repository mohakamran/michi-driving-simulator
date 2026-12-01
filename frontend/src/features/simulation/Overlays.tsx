import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useSettings, type Quality } from '../../stores/settingsStore';
import type { SessionSummary } from '../../simulation/telemetry/summary';
import type { Density, EnvironmentConfig, TimeOfDay, Weather } from '../../simulation/scenarios/types';

export interface SessionSetup {
  traffic: Density;
  pedestrians: Density;
  environment: EnvironmentConfig;
  penaltyFeedback: boolean;
}

function Panel({ children, wide }: { children: ReactNode; wide?: boolean }) {
  return (
    <div className="absolute inset-0 z-20 flex items-center justify-center bg-slate-950/60 p-6 backdrop-blur-sm">
      <div className={`max-h-full w-full overflow-auto rounded-xl bg-white p-7 text-slate-900 shadow-2xl ${wide ? 'max-w-3xl' : 'max-w-xl'}`}>
        {children}
      </div>
    </div>
  );
}

export const CONTROLS: [string, string][] = [
  ['W / ↑', 'Accelerate'],
  ['S / ↓', 'Brake · hold at a stop to reverse'],
  ['A / ←  D / →', 'Steer left / right'],
  ['Space', 'Handbrake'],
  ['Q / E', 'Left / right indicator (self-cancels after a turn)'],
  ['R', 'Reset vehicle to nearest lane'],
  ['M', 'Enlarge / shrink the map'],
  ['C', 'Change camera'],
  ['Esc / P', 'Pause'],
  ['F3', 'Debug overlay'],
];

export function ControlsTable() {
  return (
    <table className="w-full text-sm">
      <tbody>
        {CONTROLS.map(([k, v]) => (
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
  return (
    <div className="flex items-center gap-2 text-sm">
      <span className="text-slate-600">Graphics quality</span>
      {(['low', 'medium', 'high'] as Quality[]).map((q) => (
        <button
          key={q}
          type="button"
          onClick={() => setQuality(q)}
          className={`rounded-md border px-2.5 py-1 capitalize ${quality === q ? 'border-blue-700 bg-blue-50 text-blue-900' : 'border-slate-300 text-slate-600 hover:bg-slate-50'}`}
        >
          {q}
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

const DENSITY: [Density, string][] = [
  ['none', 'None'],
  ['low', 'Low'],
  ['medium', 'Medium'],
  ['high', 'High'],
];
const TIMES: [TimeOfDay, string][] = [
  ['day', 'Day'],
  ['dusk', 'Dusk'],
  ['night', 'Night'],
];
const WEATHERS: [Weather, string][] = [
  ['clear', 'Clear'],
  ['rain', 'Rain'],
  ['fog', 'Fog'],
];

export function EnvironmentPicker({ value, onChange }: { value: EnvironmentConfig; onChange: (e: EnvironmentConfig) => void }) {
  return (
    <div className="space-y-2">
      <Segmented label="Time of day" value={value.timeOfDay} options={TIMES} onChange={(timeOfDay) => onChange({ ...value, timeOfDay })} />
      <Segmented label="Weather" value={value.weather} options={WEATHERS} onChange={(weather) => onChange({ ...value, weather })} />
    </div>
  );
}

export function BriefingOverlay({ onStart, setup, onSetup }: { onStart: () => void; setup: SessionSetup; onSetup: (s: SessionSetup) => void }) {
  return (
    <Panel wide>
      <p className="text-xs font-semibold tracking-widest text-blue-800 uppercase">Practice drive</p>
      <h1 className="mt-1 text-2xl font-semibold text-slate-900">Japanese urban neighbourhood</h1>
      <p className="mt-3 text-sm leading-6 text-slate-600">
        Drive around Sakuragaoka among other traffic and pedestrians. Traffic in Japan keeps to the <strong>left</strong>, and
        this car is right-hand drive. Obey the signals, the 止まれ (stop) signs and the posted speed limits, give way to
        pedestrians at crossings, and indicate before turning. Violations are scored with Japanese demerit points (違反点数)
        and fines (反則金).
      </p>
      <div className="mt-5 grid gap-6 md:grid-cols-2">
        <div>
          <h3 className="mb-2 text-sm font-semibold text-slate-800">Session</h3>
          <div className="space-y-2">
            <Segmented label="Traffic" value={setup.traffic} options={DENSITY} onChange={(traffic) => onSetup({ ...setup, traffic })} />
            <Segmented label="Pedestrians" value={setup.pedestrians} options={DENSITY} onChange={(pedestrians) => onSetup({ ...setup, pedestrians })} />
            <EnvironmentPicker value={setup.environment} onChange={(environment) => onSetup({ ...setup, environment })} />
            <Segmented
              label="Penalty notices"
              value={setup.penaltyFeedback ? 'on' : 'off'}
              options={[
                ['on', 'Show'],
                ['off', 'Hide'],
              ]}
              onChange={(v) => onSetup({ ...setup, penaltyFeedback: v === 'on' })}
            />
          </div>
        </div>
        <div>
          <h3 className="mb-2 text-sm font-semibold text-slate-800">Controls</h3>
          <ControlsTable />
        </div>
      </div>
      <div className="mt-5 flex flex-wrap items-center justify-between gap-4">
        <QualityPicker />
        <button
          type="button"
          onClick={onStart}
          autoFocus
          className="rounded-md bg-blue-800 px-5 py-2.5 text-sm font-semibold text-white hover:bg-blue-900"
        >
          Start driving
        </button>
      </div>
      <p className="mt-4 text-xs text-slate-500">
        Driving data from this practice session stays in this browser tab; nothing is uploaded.
      </p>
    </Panel>
  );
}

export function PauseOverlay(props: {
  onResume: () => void;
  onReset: () => void;
  onCamera: () => void;
  onEnd: () => void;
  environment: EnvironmentConfig;
  onEnvironment: ((e: EnvironmentConfig) => void) | null;
}) {
  return (
    <Panel>
      <h2 className="text-xl font-semibold">Paused</h2>
      <p className="mt-1 text-sm text-slate-500">Simulation time is frozen; no data is recorded while paused.</p>
      <div className="mt-5 grid grid-cols-2 gap-3">
        <button type="button" onClick={props.onResume} autoFocus className="rounded-md bg-blue-800 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-900">
          Resume
        </button>
        <button type="button" onClick={props.onReset} className="rounded-md border border-slate-300 px-4 py-2.5 text-sm hover:bg-slate-50">
          Reset vehicle
        </button>
        <button type="button" onClick={props.onCamera} className="rounded-md border border-slate-300 px-4 py-2.5 text-sm hover:bg-slate-50">
          Change camera
        </button>
        <button type="button" onClick={props.onEnd} className="rounded-md border border-slate-300 px-4 py-2.5 text-sm hover:bg-slate-50">
          End session
        </button>
      </div>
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

const fmt = (v: number, dp = 1) => v.toFixed(dp);

export function SummaryOverlay(props: {
  summary: SessionSummary;
  onDownloadTelemetry: () => void;
  onDownloadEvents: () => void;
  onDownloadMetadata: () => void;
  onRestart: () => void;
}) {
  const s = props.summary;
  const rows: [string, string][] = [
    ['Duration', `${fmt(s.duration_s)} s`],
    ['Distance', `${fmt(s.distance_m)} m`],
    ['Mean speed', `${fmt(s.mean_speed_kmh)} km/h`],
    ['Max speed', `${fmt(s.max_speed_kmh)} km/h`],
    ['Mean |longitudinal accel.|', `${fmt(s.mean_abs_accel_long_mps2, 2)} m/s²`],
    ['Collisions', String(s.collisions)],
    ['Red-light violations', String(s.red_light_violations)],
    ['Entered on yellow', String(s.entered_on_yellow)],
    ['Stop-sign violations', String(s.stop_sign_violations)],
    ['Hard-braking events', String(s.hard_braking)],
    ['Sudden-acceleration events', String(s.sudden_acceleration)],
    ['Speeding episodes', String(s.speeding_episodes)],
    ['Off-road episodes', String(s.off_road_episodes)],
    ['Wrong-side episodes', String(s.wrong_side_episodes)],
    ['Lane changes (without indicator)', `${s.lane_changes} (${s.lane_changes_without_signal})`],
    ['Turns (without indicator)', `${s.turns} (${s.turns_without_signal})`],
    ['Following-too-closely episodes', String(s.tailgating_episodes)],
    ['Pedestrian encounters', String(s.pedestrian_encounters)],
    ['Failures to yield to pedestrians', String(s.pedestrian_yield_violations)],
    ['Pedestrian near misses / collisions', `${s.pedestrian_near_misses} / ${s.pedestrian_collisions}`],
    ['Collisions with vehicles', String(s.vehicle_collisions)],
    ['Destinations reached', String(s.destinations_reached)],
    ['Vehicle resets', String(s.vehicle_resets)],
    ['Telemetry samples / events', `${s.samples} / ${s.events}`],
  ];
  return (
    <Panel wide>
      <p className="text-xs font-semibold tracking-widest text-blue-800 uppercase">Session complete</p>
      <h2 className="mt-1 text-2xl font-semibold">Thank you — practice drive finished</h2>
      <p className="mt-2 text-sm text-slate-600">
        Descriptive counts from this session. They are raw behavioural observations, not validated psychological scores.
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
        Japanese rule violations — {s.penalty_points} points, ¥{s.penalty_fines_jpy.toLocaleString('ja-JP')}
      </h3>
      {s.penalties.length === 0 ? (
        <p className="mt-1 text-sm text-slate-500">No violations recorded.</p>
      ) : (
        <table className="mt-2 w-full text-sm">
          <tbody>
            {s.penalties.map((p, i) => (
              <tr key={i} className="border-b border-slate-100 last:border-0">
                <td className="py-1 pr-3 font-mono text-xs text-slate-500">{p.sim_time_s.toFixed(1)} s</td>
                <td className="py-1">
                  {p.rule_ja} <span className="text-slate-500">· {p.rule_en}</span>
                </td>
                <td className="py-1 text-right font-mono">
                  {p.points} pt · {p.fine_jpy === null ? 'court' : `¥${p.fine_jpy.toLocaleString('ja-JP')}`}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      <p className="mt-2 text-xs text-slate-500">
        Points and fines follow the published schedule for ordinary cars on general roads and are shown for education/feedback
        only; verify against current law before treating them as authoritative.
      </p>
      <div className="mt-6 flex flex-wrap gap-3">
        <button type="button" onClick={props.onDownloadTelemetry} className="rounded-md border border-slate-300 px-3 py-2 text-sm hover:bg-slate-50">
          Telemetry CSV
        </button>
        <button type="button" onClick={props.onDownloadEvents} className="rounded-md border border-slate-300 px-3 py-2 text-sm hover:bg-slate-50">
          Events CSV
        </button>
        <button type="button" onClick={props.onDownloadMetadata} className="rounded-md border border-slate-300 px-3 py-2 text-sm hover:bg-slate-50">
          Session metadata JSON
        </button>
        <div className="flex-1" />
        <Link to="/" className="rounded-md px-3 py-2 text-sm text-slate-600 hover:text-slate-900">
          Home
        </Link>
        <button type="button" onClick={props.onRestart} className="rounded-md bg-blue-800 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-900">
          New practice drive
        </button>
      </div>
    </Panel>
  );
}

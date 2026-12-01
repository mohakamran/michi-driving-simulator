import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useSettings, type Quality } from '../../stores/settingsStore';
import type { SessionSummary } from '../../simulation/telemetry/summary';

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
  ['R', 'Reset vehicle to nearest lane'],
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

export function BriefingOverlay({ onStart }: { onStart: () => void }) {
  return (
    <Panel>
      <p className="text-xs font-semibold tracking-widest text-blue-800 uppercase">Practice drive</p>
      <h1 className="mt-1 text-2xl font-semibold text-slate-900">Japanese urban neighbourhood</h1>
      <p className="mt-3 text-sm leading-6 text-slate-600">
        Drive freely around Sakuragaoka to get used to the vehicle. Traffic in Japan keeps to the{' '}
        <strong>left</strong>, and this car is right-hand drive. Obey the signals, the 止まれ (stop) signs and the posted
        speed limits. This practice session has no other traffic yet.
      </p>
      <div className="mt-5">
        <ControlsTable />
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

export function PauseOverlay(props: { onResume: () => void; onReset: () => void; onCamera: () => void; onEnd: () => void }) {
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
      <div className="mt-5">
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
    ['Lane changes', String(s.lane_changes)],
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

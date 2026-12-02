import { useSettings } from '../../stores/settingsStore';
import type { SoundSettings } from './sound';

const CATS: [keyof SoundSettings, string, string][] = [
  ['signals', '🚥 Traffic-light sounds', '信号の誘導音 (カッコー / ピヨピヨ)'],
  ['pedestrians', '🚶 Pedestrian sounds', 'Footsteps and voices 足音・話し声'],
  ['engine', '🚗 Engine & traffic', 'Your engine, tyres, other cars'],
  ['effects', '🔔 Effects', 'Indicator, collisions, rain'],
  ['siren', '🚨 Police siren', 'Town map only'],
];

/** Sound on/off switches (persisted). `dark` styles it for the garage. */
export function SoundPanel({ dark = false }: { dark?: boolean }) {
  const sound = useSettings((s) => s.sound);
  const setSound = useSettings((s) => s.setSound);
  const box = dark ? 'border-white/10 bg-white/[0.03]' : 'border-slate-200 bg-slate-50';
  const sub = dark ? 'text-slate-400' : 'text-slate-500';
  return (
    <div className="space-y-2 text-sm">
      <div className={`flex items-center justify-between rounded-lg border px-3 py-2 ${box}`}>
        <label className="flex items-center gap-2 font-semibold">
          <Switch on={sound.enabled} onChange={(enabled) => setSound({ enabled })} />
          {sound.enabled ? '🔊 Sound on' : '🔇 Sound off'} <span className={`font-normal ${sub}`}>(N)</span>
        </label>
        <input
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={sound.volume}
          disabled={!sound.enabled}
          onChange={(e) => setSound({ volume: Number(e.target.value) })}
          aria-label="Volume"
          className="w-32 accent-sky-500"
        />
      </div>
      {CATS.map(([k, label, hint]) => (
        <label key={k} className={`flex items-center gap-3 rounded-lg border px-3 py-1.5 ${box} ${sound.enabled ? '' : 'opacity-50'}`}>
          <Switch on={Boolean(sound[k])} onChange={(v) => setSound({ [k]: v })} />
          <span>
            {label} <span className={`text-xs ${sub}`}>{hint}</span>
          </span>
        </label>
      ))}
      <p className={`text-xs ${sub}`}>All sounds are synthesised in the browser; nothing is recorded.</p>
    </div>
  );
}

function Switch({ on, onChange }: { on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={() => onChange(!on)}
      className={`relative h-5 w-9 shrink-0 rounded-full transition ${on ? 'bg-sky-500' : 'bg-slate-400/60'}`}
    >
      <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all ${on ? 'left-[18px]' : 'left-0.5'}`} />
    </button>
  );
}

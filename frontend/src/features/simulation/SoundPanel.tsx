import { useSettings } from '../../stores/settingsStore';
import type { SoundSettings } from './sound';
import { useT } from '../../i18n';

const CATS: [keyof SoundSettings, string, string, string, string][] = [
  ['signals', '🚥 Traffic-light sounds', '🚥 信号の誘導音', 'Crossing tones (cuckoo / piyo-piyo)', 'カッコー / ピヨピヨ'],
  ['pedestrians', '🚶 Pedestrian sounds', '🚶 歩行者の音', 'Footsteps and voices', '足音・話し声'],
  ['engine', '🚗 Engine & traffic', '🚗 エンジン・交通', 'Your engine, tyres, other cars', '自分のエンジン・タイヤ・他の車'],
  ['effects', '🔔 Effects', '🔔 効果音', 'Indicator, collisions, rain', 'ウインカー・衝突・雨'],
  ['siren', '🚨 Police siren', '🚨 パトカーのサイレン', 'Town map only', '市街地マップのみ'],
];

/** Sound on/off switches (persisted). `dark` styles it for the garage. */
export function SoundPanel({ dark = false }: { dark?: boolean }) {
  const sound = useSettings((s) => s.sound);
  const setSound = useSettings((s) => s.setSound);
  const t = useT();
  const box = dark ? 'border-white/10 bg-white/[0.03]' : 'border-slate-200 bg-slate-50';
  const sub = dark ? 'text-slate-400' : 'text-slate-500';
  return (
    <div className="space-y-2 text-sm">
      <div className={`flex items-center justify-between rounded-lg border px-3 py-2 ${box}`}>
        <label className="flex items-center gap-2 font-semibold">
          <Switch on={sound.enabled} onChange={(enabled) => setSound({ enabled })} />
          {sound.enabled ? `🔊 ${t('Sound on', 'サウンド オン')}` : `🔇 ${t('Sound off', 'サウンド オフ')}`} <span className={`font-normal ${sub}`}>(N)</span>
        </label>
        <input
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={sound.volume}
          disabled={!sound.enabled}
          onChange={(e) => setSound({ volume: Number(e.target.value) })}
          aria-label={t('Volume', '音量')}
          className="w-32 accent-sky-500"
        />
      </div>
      {CATS.map(([k, en, ja, hintEn, hintJa]) => (
        <label key={k} className={`flex items-center gap-3 rounded-lg border px-3 py-1.5 ${box} ${sound.enabled ? '' : 'opacity-50'}`}>
          <Switch on={Boolean(sound[k])} onChange={(v) => setSound({ [k]: v })} />
          <span>
            {t(en, ja)} <span className={`text-xs ${sub}`}>{t(hintEn, hintJa)}</span>
          </span>
        </label>
      ))}
      <p className={`text-xs ${sub}`}>{t('All sounds are synthesised in the browser; nothing is recorded.', '音はすべてブラウザ内で合成しています。録音はしません。')}</p>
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

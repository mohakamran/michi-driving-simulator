import { MIRROR_PITCH_MAX, MIRROR_YAW_MAX, useSettings } from '../../stores/settingsStore';
import { useT } from '../../i18n';

/**
 * Door-mirror adjustment, like the electric mirror switch in a real car: each mirror can be turned
 * outward / inward and tilted up / down. Saved, and applied live to the mirror views.
 */
export function MirrorPanel({ dark = false }: { dark?: boolean }) {
  const t = useT();
  const mirrors = useSettings((s) => s.mirrors);
  const setMirror = useSettings((s) => s.setMirror);
  const reset = useSettings((s) => s.resetMirrors);
  const box = dark ? 'border-white/10 bg-white/[0.03]' : 'border-slate-200 bg-slate-50';
  const sub = dark ? 'text-slate-400' : 'text-slate-500';
  const sides = [
    ['left', t('Left door mirror', '左ドアミラー')],
    ['right', t('Right door mirror', '右ドアミラー')],
  ] as const;
  const row = (side: 'left' | 'right', key: 'yaw' | 'pitch', label: string, lo: string, hi: string, max: number) => (
    <div>
      <div className="flex items-baseline justify-between text-xs">
        <span className={sub}>{label}</span>
        <span className="font-mono text-sky-600">
          {mirrors[side][key] > 0 ? '+' : ''}
          {mirrors[side][key]}°
        </span>
      </div>
      <input
        type="range"
        min={-max}
        max={max}
        step={1}
        value={mirrors[side][key]}
        aria-label={`${sides.find((x) => x[0] === side)![1]}: ${label}`}
        onChange={(e) => setMirror(side, { [key]: Number(e.target.value) })}
        className="w-full accent-sky-500"
      />
      <div className={`flex justify-between text-[11px] ${sub}`}>
        <span>{lo}</span>
        <span>{hi}</span>
      </div>
    </div>
  );
  return (
    <div className="space-y-2 text-sm">
      <div className="flex items-center justify-between">
        <span className="font-semibold">🪞 {t('Door mirrors', 'ドアミラー調整')}</span>
        <button type="button" onClick={reset} className={`rounded border px-2 py-0.5 text-xs ${box}`}>
          {t('Reset', 'リセット')}
        </button>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        {sides.map(([side, name]) => (
          <div key={side} className={`space-y-1 rounded-lg border px-3 py-2 ${box}`}>
            <div className="text-xs font-semibold">{name}</div>
            {row(side, 'yaw', t('Left / right', '左右'), t('inward', '内側'), t('outward', '外側'), MIRROR_YAW_MAX)}
            {row(side, 'pitch', t('Up / down', '上下'), t('down', '下'), t('up', '上'), MIRROR_PITCH_MAX)}
          </div>
        ))}
      </div>
      <p className={`text-xs ${sub}`}>
        {t(
          'Set them so your own car just shows at the inner edge and the lane behind fills the rest. Changes show live in the mirrors.',
          '自車の側面が内側の端に少し映り、後方の車線が残りに映るように合わせます。変更はすぐミラーに反映されます。',
        )}
      </p>
    </div>
  );
}

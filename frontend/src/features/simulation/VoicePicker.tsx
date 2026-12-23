import { useEffect, useState } from 'react';
import { useT } from '../../i18n';
import { chooseVoice, chosenVoice, DEVICE_VOICE, hasNaturalVoice, onVoicesChanged, speak, stopSpeaking, VOICE_SAMPLE as SAMPLE, voicesFor, type SpeechLang } from './voice';

/** Choose and try the instructor's voice, per language. */
export function VoicePicker() {
  const t = useT();
  const [, redraw] = useState(0);
  useEffect(() => onVoicesChanged(() => redraw((n) => n + 1)), []);
  return (
    <div className="mt-4 space-y-2 text-sm" data-testid="voice-picker">
      <div className="font-semibold">🗣 {t('Instructor voice', '教官の声')}</div>
      {(['en', 'ja'] as SpeechLang[]).map((l) => {
        const voices = voicesFor(l);
        return (
          <div key={l} className="flex flex-wrap items-center gap-2">
            <span className="w-16 text-slate-300">{l === 'en' ? 'English' : '日本語'}</span>
            <select
              aria-label={`${t('Voice', '声')} ${l}`}
              className="min-w-0 flex-1 rounded-lg bg-slate-800 px-2 py-1.5 text-white ring-1 ring-white/15"
              value={chosenVoice(l) === DEVICE_VOICE || voices.some((v) => v.name === chosenVoice(l)) ? chosenVoice(l) : ''}
              onChange={(e) => {
                chooseVoice(l, e.target.value);
                redraw((n) => n + 1);
              }}
            >
              <option value="">{t('Recorded instructor (recommended)', '収録した教官の声（おすすめ）')}</option>
              {voices.length > 0 && <option value={DEVICE_VOICE}>{`${t('This computer', 'このPCの声')}: ${voices[0].name}`}</option>}
              {voices.map((v) => (
                <option key={v.name} value={v.name}>
                  {v.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => {
                stopSpeaking();
                speak(SAMPLE[l], l);
              }}
              className="rounded-lg bg-white/10 px-3 py-1.5 hover:bg-white/20 disabled:opacity-40"
            >
              ▶ {t('Try', '試聴')}
            </button>
          </div>
        );
      })}
      {(['en', 'ja'] as SpeechLang[]).some((l) => chosenVoice(l) && !hasNaturalVoice(l)) && (
        <p className="text-xs leading-5 text-slate-400">
          {t(
            'You chose a voice of this computer. For a natural, human-like voice use Microsoft Edge (choose a voice marked “Natural”), or on a Mac download an “Enhanced” or “Premium” voice in System Settings → Accessibility → Spoken Content.',
            'このPCの声が選ばれています。より自然な声には Microsoft Edge（「Natural」の付いた声）を使うか、Mac では「システム設定」→「アクセシビリティ」→「読み上げコンテンツ」で「拡張」「プレミアム」の声を追加してください。',
          )}
        </p>
      )}
    </div>
  );
}

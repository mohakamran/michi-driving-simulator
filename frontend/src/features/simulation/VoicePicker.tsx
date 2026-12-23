import { useEffect, useState } from 'react';
import { useT } from '../../i18n';
import { chooseVoice, chosenVoice, hasNaturalVoice, onVoicesChanged, speak, voicesFor, type SpeechLang } from './voice';

const SAMPLE = {
  en: 'Check your mirrors. At the next junction, turn left, and look over your shoulder for bicycles.',
  ja: 'ミラーを確認しましょう。次の交差点を左です。左後ろの自転車に気をつけてください。',
};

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
              value={voices.some((v) => v.name === chosenVoice(l)) ? chosenVoice(l) : ''}
              onChange={(e) => {
                chooseVoice(l, e.target.value);
                redraw((n) => n + 1);
              }}
            >
              <option value="">{voices.length ? `${t('Most natural', '最も自然な声')}: ${voices[0].name}` : t('No voice installed', '音声がありません')}</option>
              {voices.map((v) => (
                <option key={v.name} value={v.name}>
                  {v.name}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={!voices.length}
              onClick={() => {
                window.speechSynthesis.cancel();
                speak(SAMPLE[l], l);
              }}
              className="rounded-lg bg-white/10 px-3 py-1.5 hover:bg-white/20 disabled:opacity-40"
            >
              ▶ {t('Try', '試聴')}
            </button>
          </div>
        );
      })}
      {!(hasNaturalVoice('en') && hasNaturalVoice('ja')) && (
        <p className="text-xs leading-5 text-slate-400">
          {t(
            'Voices come from your computer. For a natural, human-like voice use Microsoft Edge (choose a voice marked “Natural”), or on a Mac download an “Enhanced” or “Premium” voice in System Settings → Accessibility → Spoken Content.',
            '音声はお使いのPCのものです。より自然な声には Microsoft Edge（「Natural」の付いた声）を使うか、Mac では「システム設定」→「アクセシビリティ」→「読み上げコンテンツ」で「拡張」「プレミアム」の声を追加してください。',
          )}
        </p>
      )}
    </div>
  );
}

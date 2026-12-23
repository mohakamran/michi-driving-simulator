import { useState } from 'react';
import { useT } from '../../i18n';
import { downloadText } from '../../utils/download';
import { clearAttempts, learnerName, loadAttempts, saveLearnerName } from '../results/learnerLog';
import { loadPassed } from './lessonProgress';

/** Garage card: the learner's whole progress as a PDF to hand to a driving school. */
export function LearnerReport() {
  const t = useT();
  const [name, setName] = useState(learnerName);
  const [count, setCount] = useState(() => loadAttempts().length);
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const make = async () => {
    setBusy(true);
    try {
      const { makeLearnerPdf } = await import('../results/learnerPdf');
      const bytes = await makeLearnerPdf({ name: name.trim(), attempts: loadAttempts(), passed: loadPassed(), t });
      downloadText(`michi_progress_${new Date().toISOString().slice(0, 10)}.pdf`, bytes, 'application/pdf');
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="mb-4 rounded-xl border border-white/15 bg-white/5 p-3 text-sm">
      <h3 className="font-semibold">📄 {t('Progress report for your driving school', '教習所に見せる進度レポート')}</h3>
      <p className="mt-0.5 text-slate-300">
        {t('A PDF of every lesson, test and drive: what you have passed, which faults keep coming back and whether they are getting fewer.', 'すべての教習・テスト・走行をまとめたPDF。合格した教習、繰り返すミス、その増減がわかります。')}
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <input
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            saveLearnerName(e.target.value);
          }}
          maxLength={60}
          placeholder={t('Your name (optional)', 'お名前（任意）')}
          aria-label={t('Your name, printed on the report', 'レポートに印刷するお名前')}
          className="min-w-0 flex-1 rounded-md border border-white/20 bg-slate-950/50 px-3 py-2 text-white placeholder:text-slate-500"
        />
        <button type="button" disabled={busy} onClick={() => void make()} className="rounded-md bg-sky-600 px-4 py-2 font-semibold hover:bg-sky-500 disabled:opacity-50">
          {busy ? t('Writing…', '作成中…') : t('Save PDF', 'PDFを保存')}
        </button>
      </div>
      <p className="mt-2 text-xs text-slate-400">
        {t(`${count} drives recorded. The record and your name stay in this browser.`, `記録：${count}回の走行。記録とお名前はこのブラウザの中だけに保存されます。`)}{' '}
        {count > 0 &&
          (asking ? (
            <>
              {t('Delete the record for good?', '記録を完全に消しますか？')}{' '}
              <button type="button" className="text-red-300 underline" onClick={() => { clearAttempts(); setCount(0); setAsking(false); }}>{t('Delete', '消す')}</button>{' '}
              <button type="button" className="underline" onClick={() => setAsking(false)}>{t('Keep', '残す')}</button>
            </>
          ) : (
            <button type="button" className="underline" onClick={() => setAsking(true)}>{t('Clear', '記録を消す')}</button>
          ))}
      </p>
    </section>
  );
}

import { useT } from '../i18n';
import { MODEL_CREDITS } from '../simulation/vehicles/credits';

/** Table of the downloaded 3D vehicle models: model, where it is used, author and licence (with links). */
export function ModelCreditsTable() {
  const t = useT();
  return (
    <div className="overflow-x-auto">
      <table className="w-full border border-slate-200 text-sm">
        <thead>
          <tr className="bg-slate-50 text-left text-slate-800">
            <th className="border-b border-slate-200 px-3 py-2 font-semibold">{t('Model', 'モデル')}</th>
            <th className="border-b border-slate-200 px-3 py-2 font-semibold">{t('Used for', '使用箇所')}</th>
            <th className="border-b border-slate-200 px-3 py-2 font-semibold">{t('Author', '作者')}</th>
            <th className="border-b border-slate-200 px-3 py-2 font-semibold">{t('Licence', 'ライセンス')}</th>
          </tr>
        </thead>
        <tbody>
          {MODEL_CREDITS.map((c) => (
            <tr key={c.url} className="align-top">
              <td className="border-b border-slate-100 px-3 py-2">
                <a href={c.url} target="_blank" rel="noreferrer" className="text-blue-800 underline hover:no-underline">
                  {c.model}
                </a>
              </td>
              <td className="border-b border-slate-100 px-3 py-2">{t(...c.usedFor)}</td>
              <td className="border-b border-slate-100 px-3 py-2">{c.author}</td>
              <td className="border-b border-slate-100 px-3 py-2">
                {c.licence}
                {c.note && <div className="mt-1 text-xs text-amber-700">{t(...c.note)}</div>}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

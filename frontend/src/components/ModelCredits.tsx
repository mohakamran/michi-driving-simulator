import { useT } from '../i18n';
import { VEHICLES } from '../data';
import makers from '../data/makers.json';

/** Pictures of every vehicle you can drive, taken from the game (public/img/showroom). */
export function VehicleGallery() {
  const t = useT();
  return (
    <ul className="not-prose grid list-none grid-cols-2 gap-4 pl-0 sm:grid-cols-3 lg:grid-cols-4">
      {VEHICLES.map((m) => (
        <li key={m.id} className="border border-line bg-raised m-0 overflow-hidden rounded-xl">
          <img src={`/img/showroom/${m.id}.jpg`} alt={t(m.name, m.nameJa)} loading="lazy" className="aspect-[4/3] w-full object-cover" />
          <div className="px-3 py-2">
            <div className="text-sm font-semibold">{t(m.name, m.nameJa)}</div>
            <div className="text-xs text-muted ">{t(m.category, m.categoryJa)}</div>
          </div>
        </li>
      ))}
    </ul>
  );
}

/** One plain line naming the makers of the downloaded 3D models: their licences ask for it. No links (see CREDITS.md). */
export function ModelMakers() {
  const t = useT();
  return (
    <p className="text-xs leading-5 text-muted ">
      {t('3D models adapted from work by ', '3Dモデルの原作者（一部を変更して使用）：')}
      {makers.join(t(', ', '、'))}
      {t('.', '。')}
    </p>
  );
}

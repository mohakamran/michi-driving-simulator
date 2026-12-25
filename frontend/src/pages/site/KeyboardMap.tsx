import { useT } from '../../i18n';

const ROWS = ['` 1 2 3 4 5 6 7 8 9 0 - =', 'Q W E R T Y U I O P [ ]', 'A S D F G H J K L ; Enter', 'Shift Z X C V B N M , . /', 'Space'];
const WIDE: Record<string, string> = { Enter: 'flex-[2]', Shift: 'flex-[2]', Space: 'flex-[1]' };
const HOME = ['pl-0', 'pl-[3%]', 'pl-[5%]', 'pl-0', 'px-[24%]'];

/** A keyboard with the driving keys marked. `keys`: key → what it does, in a word or two. */
export function KeyboardMap({ keys }: { keys: Record<string, string> }) {
  const t = useT();
  return (
    <div className="mt-8 overflow-x-auto">
      <div role="img" aria-label={t('Keyboard with the driving keys marked. The list below names each one.', '運転に使うキーを示したキーボード。下の一覧に各キーの説明があります。')} className="min-w-[52rem] space-y-2 rounded-2xl bg-night p-4 sm:p-5">
        {ROWS.map((row, i) => (
          <div key={row} className={`flex gap-2 ${HOME[i]}`}>
            {row.split(' ').map((k) => (
              <div
                key={k}
                className={`flex h-16 min-w-0 flex-col justify-between rounded-md px-2 py-1.5 ${WIDE[k] ?? 'flex-1'} ${keys[k] ? 'bg-brand-700 text-white' : 'bg-night-2 text-white/65'}`}
              >
                <span className="text-sm font-semibold">{k}</span>
                {keys[k] && <span className="text-xs leading-tight">{keys[k]}</span>}
              </div>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

import { useState } from 'react';
import { useT } from '../i18n';
import { Icon } from './Icon';

/** Commands or code to copy. */
export function Code({ children }: { children: string }) {
  const t = useT();
  const [done, setDone] = useState(false);
  const copy = () =>
    void navigator.clipboard?.writeText(children).then(() => {
      setDone(true);
      setTimeout(() => setDone(false), 1500);
    });
  return (
    <div className="relative my-4 rounded-lg bg-night text-slate-100">
      <pre className="overflow-x-auto py-4 pr-14 pl-5 text-sm leading-6">
        <code>{children}</code>
      </pre>
      <button type="button" onClick={copy} aria-label={done ? t('Copied', 'コピーしました') : t('Copy', 'コピー')} title={t('Copy', 'コピー')} className="absolute top-2.5 right-2.5 flex h-9 w-9 items-center justify-center rounded-md bg-night-2 text-white/80 transition-colors hover:text-white">
        <Icon name={done ? 'check' : 'copy'} className="h-4.5 w-4.5" />
      </button>
    </div>
  );
}

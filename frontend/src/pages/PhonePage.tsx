import { Link } from 'react-router-dom';
import { useT } from '../i18n';
import { Icon } from '../components/Icon';
import { SiteFrame } from './site/SiteLayout';

/** Shown instead of the game on a phone: the screen is too small for the mirrors, signs and wheel. */
export function PhonePage() {
  const t = useT();
  return (
    <SiteFrame>
      <main className="relative isolate flex min-h-[100svh] flex-col justify-end overflow-hidden bg-night px-5 pt-24 pb-14 text-white">
        <img src="/img/town-cockpit.jpg" alt="" className="absolute inset-0 -z-20 h-full w-full object-cover object-[60%_50%]" />
        <div className="absolute inset-0 -z-10 bg-linear-to-t from-night via-night/80 to-night/20" />
        <h1 className="display text-4xl font-bold">{t('Play MICHI on a computer or tablet', 'MICHIはパソコンかタブレットで')}</h1>
        <p className="mt-4 max-w-md text-lg leading-8">
          {t(
            'Driving needs a screen big enough for the mirrors, the signs and the steering wheel. Open this site on a Windows or Mac computer, or on an iPad or other tablet.',
            '運転には、ミラー・標識・ハンドルが見える大きさの画面が必要です。Windows・Macのパソコン、またはiPadなどのタブレットでこのサイトを開いてください。',
          )}
        </p>
        <p className="mt-5 text-xl font-bold">michi-driving-sim.vercel.app</p>
        <Link to="/tutorials" className="mt-8 inline-flex items-center gap-3 self-start rounded-md bg-sign px-6 py-4 text-lg font-semibold">
          {t('Read the tutorials meanwhile', 'チュートリアルを読む')} <Icon name="arrow" className="h-5 w-5" />
        </Link>
      </main>
    </SiteFrame>
  );
}

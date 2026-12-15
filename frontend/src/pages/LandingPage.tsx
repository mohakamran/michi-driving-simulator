import { Link } from 'react-router-dom';
import { useT } from '../i18n';
import { LanguageSwitch } from '../i18n/LanguageSwitch';
import { Credit } from '../components/Credit';

export function LandingPage() {
  const t = useT();
  const features: [string, string, string][] = [
    ['🏫', t('Driving-school course', '教習所コース'), t('S-curve, crank, hill start, level crossing, parking — with an instructor who scores you out of 100.', 'S字・クランク・坂道発進・踏切・駐車。教官が100点満点で採点します。')],
    ['🏙', t('Japanese town', '日本の街'), t('Left-hand traffic, signals, 止まれ, school zones, pedestrians and AI cars.', '左側通行、信号、止まれ、スクールゾーン、歩行者、他の車。')],
    ['🚓', t('Japanese rules', '日本の交通ルール'), t('Demerit points and fines; serious offences bring a police pursuit.', '違反点数と反則金。重大な違反ではパトカーが追跡します。')],
    ['🎛', t('Real cockpit', 'リアルな運転席'), t('Right-hand drive, live mirrors, a dashboard for each car, steering wheel support.', '右ハンドル、ミラー、車種ごとのメーター、ハンコン対応。')],
    ['🌧', t('Day, night, rain, fog', '昼・夜・雨・霧'), t('Lighting and weather change visibility and tyre grip.', '明るさと天候で視界やタイヤのグリップが変わります。')],
    ['📊', t('Results and reports', '結果とレポート'), t('Telemetry and events for every drive, downloadable as CSV.', '走行データとイベントを記録し、CSVで保存できます。')],
  ];
  return (
    <div className="min-h-screen bg-[radial-gradient(ellipse_at_top,#16233d,#070b14_70%)] text-white">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-6 py-5">
        <div className="flex items-center gap-3">
          <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-sky-500/20 text-xl font-bold text-sky-200 ring-1 ring-sky-400/40">道</span>
          <div>
            <div className="text-sm font-semibold tracking-[0.25em]">MICHI</div>
            <div className="text-xs text-slate-400">{t('Japanese driving simulator', '日本の運転シミュレーター')}</div>
          </div>
        </div>
        <nav className="flex items-center gap-4 text-sm text-slate-300">
          <Link to="/docs" className="hover:text-white">
            {t('Guide', 'ガイド')}
          </Link>
          <LanguageSwitch />
        </nav>
      </header>

      <main className="mx-auto max-w-6xl px-6 pb-16">
        <section className="grid items-center gap-10 py-10 lg:grid-cols-[1fr_1.1fr]">
          <div>
            <Credit variant="badge" className="mb-4" />
            <p className="text-xs font-semibold tracking-widest text-sky-300 uppercase">{t('Learn to drive in Japan — in your browser', 'ブラウザで学ぶ、日本の運転')}</p>
            <h1 className="mt-3 text-4xl leading-tight font-bold sm:text-5xl">
              {t('Practise like at a Japanese driving school.', '教習所のように、安全運転を練習しよう。')}
            </h1>
            <p className="mt-5 max-w-xl text-base leading-7 text-slate-300">
              {t(
                'Drive a right-hand-drive car on a driving-school course and through a Japanese town. Follow the instructor, keep to the rules and review your results after every drive.',
                '右ハンドルの車で、教習所のコースや日本の街を走ります。教官の指示に従い、ルールを守り、走行後に結果を振り返りましょう。',
              )}
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to="/drive" className="rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 px-6 py-3 text-base font-semibold shadow-lg shadow-sky-900/40 hover:brightness-110">
                {t('Start driving ▶', '運転をはじめる ▶')}
              </Link>
              <Link to="/docs" className="rounded-xl px-6 py-3 text-base text-slate-200 ring-1 ring-white/20 hover:bg-white/10">
                {t('How to play', '遊び方')}
              </Link>
            </div>
            <p className="mt-4 text-xs text-slate-500">{t('Works best on a desktop PC (Chrome or Edge) or a tablet. Phones may lag. Keyboard, touch or steering wheel.', 'PC（Chrome / Edge）またはタブレット推奨。スマホでは重くなることがあります。キーボード・タッチ・ハンドルコントローラーで操作。')}</p>
          </div>
          <div className="relative">
            <img src="/img/town-cockpit.jpg" alt={t("Driver's view in the town", '街での運転席からの眺め')} className="rounded-2xl shadow-2xl ring-1 ring-white/10" />
            <img src="/img/school-course.jpg" alt={t('Driving-school course', '教習所コース')} className="absolute -bottom-8 -left-6 hidden w-1/2 rounded-xl shadow-2xl ring-1 ring-white/20 sm:block" />
          </div>
        </section>

        <section className="mt-16 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {features.map(([icon, title, body]) => (
            <div key={title} className="rounded-2xl border border-white/10 bg-white/[0.04] p-5">
              <div className="text-2xl">{icon}</div>
              <h2 className="mt-2 font-semibold">{title}</h2>
              <p className="mt-1 text-sm leading-6 text-slate-300">{body}</p>
            </div>
          ))}
        </section>

        <p className="mt-12 text-xs leading-5 text-slate-500">
          {t(
            'An independent, original project for education and research. Rules and fines are a simplified reference, not legal advice; the simulator has not been validated against real-world driving.',
            '教育・研究のための独立したオリジナル作品です。ルールや反則金は簡略化した参考情報であり、法的助言ではありません。実車での運転との妥当性は検証されていません。',
          )}
        </p>
        <Credit variant="footer" className="mt-6 border-white/10 text-slate-400" />
      </main>
    </div>
  );
}

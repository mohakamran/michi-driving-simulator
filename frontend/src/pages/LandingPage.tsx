import { Link } from 'react-router-dom';
import { useT } from '../i18n';
import { Credit } from '../components/Credit';
import { SiteTopBar } from './site/SiteLayout';

/** Release trailer (recorded from the simulator itself) and its poster frame. */
export const TRAILER_WEBM = '/video/michi-release.webm';
export const TRAILER_MP4 = '/video/michi-release.mp4';
export const TRAILER_POSTER = '/img/town-cockpit.jpg';

export function LandingPage() {
  const t = useT();
  const features: [string, string, string][] = [
    ['🎯', t('Test my driving', '運転技能チェック'), t('Drive 2 or 5 minutes in any vehicle and get a score out of 100, a grade from A+ to F and whether you are ready for Japanese roads.', '好きな乗り物で2分または5分走り、100点満点のスコア、A+〜Fの評価、日本の道路を走れるかの判定が出ます。')],
    ['🏫', t('Driving-school course', '教習所コース'), t('S-curve, crank, hill start, level crossing, canal bridges and parking — with an instructor who scores you out of 100.', 'S字・クランク・坂道発進・踏切・水路の橋・駐車。教官が100点満点で採点します。')],
    ['🏙', t('A real Japanese town', '本物らしい日本の街'), t('Left-hand traffic, signals with arrow lights and push-button crossings, 止まれ, school zones, a river, a hospital, a university and a warehouse store.', '左側通行、矢印信号、押しボタン式横断歩道、止まれ、スクールゾーン、川、病院、大学、倉庫型店舗。')],
    ['🚲', t('Car, motorbike or bicycle', '車・バイク・自転車'), t('Cars, 50 cc to 1300 cc motorbikes, a city bicycle and an e-bike — each with its own view, arms, mirrors and Japanese rules.', '自動車、50cc〜1300ccのバイク、ママチャリ、電動アシスト自転車。それぞれの視点・腕・ミラーと日本のルール。')],
    ['🚶', t('Living streets', '生きている街'), t('Children, students, office workers and older people; AI cars that park at the hospital and drive off again; cyclists and riders everywhere.', '子ども・学生・会社員・高齢者。病院に駐車してまた走り出すAIの車、たくさんの自転車とバイク。')],
    ['🚓', t('Japanese rules and police', '日本の交通ルールと警察'), t('Demerit points and fines by severity; serious offences or a fatal accident bring a police pursuit.', '違反点数と重さに応じた反則金。重大な違反や死亡事故ではパトカーが追跡。')],
    ['🌙', t('Day, night, rain, snow, fog', '昼・夜・雨・雪・霧'), t('Lighting and weather change what you can see and how much grip the tyres have.', '明るさと天候で、見え方とタイヤのグリップが変わります。')],
    ['📊', t('Research-ready data', '研究用データ'), t('Telemetry, events, violations and a PDF report for every drive — CSV and JSON with a codebook.', '走行ごとにテレメトリ・イベント・違反・PDFレポート。CSVとJSON、コードブック付き。')],
    ['⬇', t('Free, even offline', '無料・オフラインでも'), t('Play in the browser or download one zip and double-click — no install, no account, open source.', 'ブラウザで遊ぶか、zipをダウンロードしてダブルクリック。インストール・アカウント不要、オープンソース。')],
  ];
  const rides: [string, string, string][] = [
    ['/img/town-cockpit.jpg', t('Car', '自動車'), t('Right-hand drive, live mirrors, manual or automatic', '右ハンドル、リアルタイムのミラー、MT / AT')],
    ['/img/features/motorbike-rider-view.jpg', t('Motorbike', 'バイク'), t('Gloved hands on the bars, live bar mirrors', 'グローブの手、リアルタイムのミラー')],
    ['/img/features/bicycle-rider-view.jpg', t('Bicycle & e-bike', '自転車・電動アシスト'), t('Basket, bell, assist display and battery', 'カゴ、ベル、アシスト表示とバッテリー')],
  ];
  const stats: [string, string][] = [
    ['2', t('maps: town & school', 'マップ：街と教習所')],
    ['10+', t('vehicles to drive or ride', '運転できる乗り物')],
    ['120 Hz', t('vehicle physics', '車両物理演算')],
    ['0', t('installs — runs in the browser', 'インストール不要')],
  ];
  return (
    <div className="site site-bg min-h-screen">
      <SiteTopBar />
      <main className="mx-auto max-w-6xl px-6 pb-16">
        <section className="grid items-center gap-10 py-10 lg:grid-cols-[1fr_1.15fr] lg:py-16">
          <div>
            <Credit variant="badge" className="mb-4" />
            <p className="text-xs font-semibold tracking-widest text-sky-700 uppercase dark:text-sky-300">{t('Learn to drive in Japan — in your browser', 'ブラウザで学ぶ、日本の運転')}</p>
            <h1 className="mt-3 text-4xl leading-tight font-extrabold tracking-tight sm:text-6xl">
              <span className="bg-gradient-to-r from-sky-600 via-indigo-600 to-fuchsia-600 bg-clip-text text-transparent dark:from-sky-300 dark:via-indigo-300 dark:to-fuchsia-300">MICHI 道</span>
              <span className="mt-2 block text-3xl font-bold text-slate-900 sm:text-4xl dark:text-white">{t('Practise like at a Japanese driving school.', '教習所のように、安全運転を練習しよう。')}</span>
            </h1>
            <p className="mt-5 max-w-xl text-base leading-7 text-slate-600 dark:text-slate-300">
              {t(
                'Drive a car, ride a motorbike or pedal a bicycle on a driving-school course and through a Japanese town. Follow the instructor, keep to the rules and review your results after every drive.',
                '車・バイク・自転車で、教習所のコースや日本の街を走ります。教官の指示に従い、ルールを守り、走行後に結果を振り返りましょう。',
              )}
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to="/drive" className="rounded-xl bg-gradient-to-r from-sky-500 to-blue-600 px-6 py-3 text-base font-semibold text-white shadow-lg shadow-sky-900/30 transition hover:-translate-y-0.5 hover:brightness-110">
                {t('Start driving ▶', '運転をはじめる ▶')}
              </Link>
              <Link to="/downloads" className="rounded-xl bg-slate-900 px-6 py-3 text-base font-semibold text-white transition hover:-translate-y-0.5 dark:bg-white dark:text-slate-900">
                ⬇ {t('Download (free)', 'ダウンロード（無料）')}
              </Link>
              <Link to="/features" className="rounded-xl px-6 py-3 text-base text-slate-700 ring-1 ring-slate-900/15 transition hover:bg-slate-900/5 dark:text-slate-200 dark:ring-white/20 dark:hover:bg-white/10">
                {t('All features', '機能一覧')}
              </Link>
            </div>
            <p className="mt-4 text-xs text-slate-500">{t('Works best on a desktop PC (Chrome or Edge) or a tablet. Keyboard, touch or steering wheel.', 'PC（Chrome / Edge）またはタブレット推奨。キーボード・タッチ・ハンドルコントローラーで操作。')}</p>
          </div>
          <div className="relative">
            <div className="absolute -inset-3 rounded-3xl bg-gradient-to-tr from-sky-400/30 via-indigo-400/20 to-fuchsia-400/30 blur-2xl" aria-hidden />
            <video
              className="relative aspect-video w-full rounded-2xl bg-slate-900 object-cover shadow-2xl ring-1 ring-slate-900/10 dark:ring-white/10"
              poster={TRAILER_POSTER}
              autoPlay
              muted
              loop
              playsInline
              controls
              preload="metadata"
              aria-label={t('MICHI release trailer', 'MICHI 紹介映像')}
            >
              <source src={TRAILER_MP4} type="video/mp4" />
              <source src={TRAILER_WEBM} type="video/webm" />
            </video>
            <p className="relative mt-2 text-center text-xs text-slate-500">{t('Release trailer — recorded in the simulator (sound on for music)', '紹介映像（シミュレーター内で収録・音声付き）')}</p>
          </div>
        </section>

        <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {stats.map(([n, label]) => (
            <div key={label} className="site-card rounded-2xl px-4 py-5 text-center">
              <div className="text-3xl font-extrabold text-slate-900 dark:text-white">{n}</div>
              <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">{label}</div>
            </div>
          ))}
        </section>

        <section className="mt-16">
          <h2 className="text-2xl font-bold">{t('Three ways to ride', '3つの乗り方')}</h2>
          <div className="mt-5 grid gap-5 md:grid-cols-3">
            {rides.map(([img, title, body]) => (
              <figure key={title} className="site-card group overflow-hidden rounded-2xl">
                <img src={img} alt={title} loading="lazy" className="aspect-video w-full object-cover transition duration-500 group-hover:scale-105" />
                <figcaption className="p-4">
                  <div className="font-semibold">{title}</div>
                  <div className="mt-1 text-sm text-slate-500 dark:text-slate-400">{body}</div>
                </figcaption>
              </figure>
            ))}
          </div>
        </section>

        <section className="mt-16 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {features.map(([icon, title, body]) => (
            <div key={title} className="site-card rounded-2xl p-5 transition hover:-translate-y-0.5">
              <div className="text-2xl">{icon}</div>
              <h2 className="mt-2 font-semibold">{title}</h2>
              <p className="mt-1 text-sm leading-6 text-slate-600 dark:text-slate-300">{body}</p>
            </div>
          ))}
        </section>

        <section className="mt-16 overflow-hidden rounded-3xl bg-gradient-to-r from-sky-600 via-indigo-600 to-fuchsia-600 p-8 text-white shadow-xl sm:p-10">
          <div className="grid items-center gap-6 md:grid-cols-[1fr_auto]">
            <div>
              <h2 className="text-2xl font-bold sm:text-3xl">{t('Play without the internet', 'インターネットなしで遊ぶ')}</h2>
              <p className="mt-2 max-w-xl text-sm leading-6 text-white/85">
                {t('Download one file, unzip it and double-click “Play MICHI”. No installation, no account — always the latest version.', 'ファイルを1つダウンロードして展開し、「Play MICHI」をダブルクリック。インストールもアカウントも不要、いつでも最新版です。')}
              </p>
            </div>
            <Link to="/downloads" className="rounded-xl bg-[#fff] px-6 py-3 text-center font-semibold text-indigo-700 shadow-lg transition hover:-translate-y-0.5">
              ⬇ {t('Go to Download', 'ダウンロードへ')}
            </Link>
          </div>
        </section>

        <p className="mt-12 text-xs leading-5 text-slate-500">
          {t(
            'An independent, original project for education and research. Rules and fines are a simplified reference, not legal advice; the simulator has not been validated against real-world driving.',
            '教育・研究のための独立したオリジナル作品です。ルールや反則金は簡略化した参考情報であり、法的助言ではありません。実車での運転との妥当性は検証されていません。',
          )}
        </p>
        <Credit variant="footer" className="mt-6 border-slate-200 text-slate-500 dark:border-white/10 dark:text-slate-400" />
      </main>
    </div>
  );
}

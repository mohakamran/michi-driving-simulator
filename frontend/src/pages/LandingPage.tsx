import { Link } from 'react-router-dom';
import { useT } from '../i18n';
import { Credit } from '../components/Credit';
import { COURSE } from '../features/simulation/lessonProgress';
import { MAP_LIST } from '../simulation/maps/registry';
import { MISSIONS } from '../simulation/missions/missions';
import { VEHICLE_MODELS } from '../simulation/vehicles/catalog';
import { SiteTopBar } from './site/SiteLayout';

/** Release trailer (recorded from the simulator itself) and its poster frame. */
export const TRAILER_WEBM = '/video/michi-release.webm';
export const TRAILER_MP4 = '/video/michi-release.mp4';
export const TRAILER_POSTER = '/img/town-cockpit.jpg';

/** Picture and one-line character of each map; name and order come from the map registry. */
const MAP_CARDS: Record<string, { img: string; tag: [string, string]; body: [string, string] }> = {
  'jp-school-01': { img: '/img/school-course.jpg', tag: ['Start here', 'はじめての方に'], body: ['A closed course with S-curve, crank, hill, level crossing and parking bays.', 'S字・クランク・坂道・踏切・駐車がそろった場内コース。'] },
  'jp-urban-01': { img: '/img/features/river-bridge.jpg', tag: ['Everyday driving', '日常の運転'], body: ['Shops, schools, a hospital and a river. Watch for cyclists and children.', '商店・学校・病院・川のある街。自転車と子どもに注意。'] },
  'jp-country-01': { img: '/img/maps/countryside.jpg', tag: ['Quiet roads', '静かな道'], body: ['Rice fields, farmhouses and narrow lanes with little traffic.', '田んぼと農家、交通量の少ない細い道。'] },
  'jp-city-01': { img: '/img/maps/mega-city.jpg', tag: ['Busy', '交通量が多い'], body: ['Skyscrapers, wide avenues, buses and crowds at every crossing.', '高層ビル、広い大通り、バス、横断歩道の人混み。'] },
};

export function LandingPage() {
  const t = useT();
  const ways: { icon: string; title: string; who: string; points: string[]; to: string; go: string }[] = [
    {
      icon: '🔰',
      title: t('Learn to drive', '運転を学ぶ'),
      who: t('New to driving, or new to Japan', '初めての方、日本で運転する方'),
      points: [
        t(`${COURSE.length} lessons in order, from starting the engine to the final test`, `エンジンのかけ方から卒業検定まで、順番に${COURSE.length}の教習`),
        t('An instructor sits beside you and explains each step', '教官が隣に座り、一つずつ説明'),
        t('Judged on how you drive: repeat a bad habit and you take the lesson again', '運転のしかたで評価。悪いくせが続くと、もう一度'),
      ],
      to: '/docs#lessons',
      go: t('How lessons work', '教習のしくみ'),
    },
    {
      icon: '🚦',
      title: t('Drive freely', '自由に走る'),
      who: t('Practise, or just enjoy the roads', '練習にも、気分転換にも'),
      points: [
        t('Four Japanese maps, day or night, rain or snow', '日本の4つのマップ。昼夜・雨・雪も選べます'),
        t(`${MISSIONS.length} timed missions, parking challenges and a reaction test`, `${MISSIONS.length}のミッション、駐車チャレンジ、反応テスト`),
        t('Real fine amounts for every mistake', '違反には実際と同じ反則金'),
      ],
      to: '/features',
      go: t('See all features', '機能を見る'),
    },
    {
      icon: '📊',
      title: t('Study behaviour', '行動を研究する'),
      who: t('Teachers and traffic researchers', '教育・交通研究の方'),
      points: [
        t('The same traffic for every participant', '全参加者に同じ交通条件'),
        t('Speed, pedals, gaps and events as CSV, plus a PDF report', '速度・ペダル・車間・イベントのCSVとPDFレポート'),
        t('Open source: change anything', 'オープンソースで自由に変更可能'),
      ],
      to: '/developers',
      go: t('Developer guide', '開発者ガイド'),
    },
  ];
  const rides: [string, string, string][] = [
    ['/img/town-cockpit.jpg', t('Car', '自動車'), t('Right-hand drive, live mirrors, manual or automatic', '右ハンドル、リアルタイムのミラー、MT / AT')],
    ['/img/features/motorbike-rider-view.jpg', t('Motorbike', 'バイク'), t('50 cc scooter to 1300 cc, with live bar mirrors', '50ccスクーターから1300ccまで、ミラーも本物どおり')],
    ['/img/features/bicycle-rider-view.jpg', t('Bicycle and e-bike', '自転車・電動アシスト'), t('Basket, bell, and a battery that runs down', 'カゴ、ベル、減っていくバッテリー')],
  ];
  const features: [string, string, string][] = [
    ['🚗', t('Traffic with people in it', '人が乗っている交通'), t('Cars, buses, trucks, motorbikes and bicycles, each with a visible driver or rider who keeps a safe distance.', '車・バス・トラック・バイク・自転車。すべてに運転者が乗り、車間距離を守って走ります。')],
    ['🚶', t('Pedestrians of every age', 'あらゆる年齢の歩行者'), t('Children run out, older people need more time, teenagers look at their phones.', '飛び出す子ども、ゆっくり渡る高齢者、スマホを見る10代。')],
    ['⚖️', t('Real Japanese rules', '日本の本当のルール'), t('Points and fines as the police publish them, for cars, motorbikes and bicycles.', '警察が公表する点数と反則金を、車・バイク・自転車ごとに再現。')],
    ['🌙', t('Any time, any weather', 'どんな時間も天気も'), t('Day, night, rain, snow and fog change what you see and how the tyres grip.', '昼・夜・雨・雪・霧で、見え方もタイヤのグリップも変わります。')],
    ['🔊', t('Engines you can tell apart', '車種ごとのエンジン音'), t('Three-cylinder kei, hybrid, truck diesel, V-twin: each has its own sound.', '軽の3気筒、ハイブリッド、ディーゼル、Vツイン。それぞれの音がします。')],
    ['🎮', t('Your controls', '好きな操作方法で'), t('Keyboard, touch screen, game controller or a steering wheel with pedals.', 'キーボード、タッチ、ゲームパッド、ハンドルコントローラー。')],
  ];
  const stats: [string, string][] = [
    [String(MAP_LIST.length), t('Japanese maps', '日本のマップ')],
    [String(VEHICLE_MODELS.length), t('vehicles to drive or ride', '運転できる乗り物')],
    [String(COURSE.length), t('driving lessons', 'の教習')],
    ['¥0', t('free and open source', '無料・オープンソース')],
  ];
  const h2 = 'text-2xl font-bold sm:text-3xl';
  return (
    <div className="site site-bg min-h-screen">
      <SiteTopBar />
      <section className="relative isolate overflow-hidden bg-slate-950 text-white">
        <video className="absolute inset-0 -z-20 h-full w-full object-cover motion-reduce:hidden" poster={TRAILER_POSTER} autoPlay muted loop playsInline preload="metadata" aria-hidden>
          <source src={TRAILER_MP4} type="video/mp4" />
          <source src={TRAILER_WEBM} type="video/webm" />
        </video>
        <div className="absolute inset-0 -z-10 bg-gradient-to-r from-slate-950/90 via-slate-950/65 to-slate-950/20" aria-hidden />
        <div className="mx-auto flex min-h-[34rem] max-w-6xl flex-col justify-center px-6 py-16 sm:min-h-[40rem]">
          <Credit variant="badge" className="mb-4 self-start" />
          <h1 className="max-w-2xl text-4xl leading-tight font-extrabold tracking-tight text-white sm:text-6xl">{t('Learn to drive in Japan.', '日本の運転を、ここで学ぶ。')}</h1>
          <p className="mt-5 max-w-xl text-lg leading-8 text-white/85">
            {t(
              'MICHI 道 is a free 3-D driving simulator with real Japanese roads, rules and fines. Take lessons with an instructor, then drive in the town, the country and the big city.',
              'MICHI 道は、日本の道路・ルール・反則金を再現した無料の3D運転シミュレーター。教官と教習を受けたら、街・田舎・大都市へ。',
            )}
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link to="/drive" className="rounded-xl bg-sky-500 px-7 py-3.5 text-base font-semibold text-white shadow-lg transition hover:-translate-y-0.5 hover:brightness-110">
              {t('Start driving', '運転をはじめる')} ▶
            </Link>
            <Link to="/downloads" className="rounded-xl bg-[#fff] px-7 py-3.5 text-base font-semibold text-[#0f172a] shadow-lg transition hover:-translate-y-0.5">
              ⬇ {t('Windows and Mac app', 'Windows・Mac版')}
            </Link>
          </div>
          <p className="mt-4 text-sm text-white/70">{t('No account. Best on a computer or tablet.', 'アカウント不要。パソコンかタブレットがおすすめです。')}</p>
        </div>
      </section>

      <main className="mx-auto max-w-6xl px-6 pb-16">
        <section className="grid grid-cols-2 gap-3 pt-10 sm:grid-cols-4">
          {stats.map(([n, label]) => (
            <div key={label} className="site-card rounded-2xl px-4 py-5 text-center">
              <div className="text-3xl font-extrabold text-slate-900 dark:text-white">{n}</div>
              <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">{label}</div>
            </div>
          ))}
        </section>

        <section className="mt-16">
          <h2 className={h2}>{t('What would you like to do?', '何をしますか？')}</h2>
          <div className="mt-6 grid gap-5 md:grid-cols-3">
            {ways.map((w) => (
              <div key={w.title} className="site-card flex flex-col rounded-2xl p-6">
                <div className="text-3xl">{w.icon}</div>
                <h3 className="mt-3 text-lg font-semibold">{w.title}</h3>
                <p className="text-sm text-slate-500 dark:text-slate-400">{w.who}</p>
                <ul className="mt-4 flex-1 list-disc space-y-2 pl-5 text-sm leading-6 text-slate-600 dark:text-slate-300">
                  {w.points.map((p) => (
                    <li key={p}>{p}</li>
                  ))}
                </ul>
                <Link to={w.to} className="mt-5 font-semibold text-blue-800 underline-offset-4 hover:underline dark:text-sky-300">
                  {w.go} →
                </Link>
              </div>
            ))}
          </div>
        </section>

        <section className="mt-16">
          <h2 className={h2}>{t('Four places to drive', '走れる4つの場所')}</h2>
          <div className="mt-6 grid gap-5 sm:grid-cols-2">
            {MAP_LIST.map((m) => {
              const c = MAP_CARDS[m.id];
              return (
                <Link key={m.id} to="/drive" className="group relative block overflow-hidden rounded-2xl bg-slate-900 shadow-lg">
                  {c && <img src={c.img} alt="" loading="lazy" className="aspect-video w-full object-cover transition duration-500 group-hover:scale-105" />}
                  <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/25 to-transparent" />
                  <div className="absolute inset-x-0 bottom-0 p-5 text-white">
                    {c && <span className="rounded-full bg-white/20 px-2.5 py-1 text-xs font-medium backdrop-blur">{t(...c.tag)}</span>}
                    <h3 className="mt-2 text-xl font-bold text-white">{t(m.name, m.nameJa)}</h3>
                    <p className="mt-1 text-sm text-white/85">{c ? t(...c.body) : m.description}</p>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>

        <section className="mt-16">
          <h2 className={h2}>{t('Car, motorbike or bicycle', '車でも、バイクでも、自転車でも')}</h2>
          <div className="mt-6 grid gap-5 md:grid-cols-3">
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

        <section className="mt-16">
          <h2 className={h2}>{t('Made to feel like Japan', '日本らしさへのこだわり')}</h2>
          <div className="mt-6 grid gap-x-8 gap-y-6 sm:grid-cols-2 lg:grid-cols-3">
            {features.map(([icon, title, body]) => (
              <div key={title} className="flex gap-4">
                <div className="text-2xl">{icon}</div>
                <div>
                  <h3 className="font-semibold">{title}</h3>
                  <p className="mt-1 text-sm leading-6 text-slate-600 dark:text-slate-300">{body}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="relative mt-16 overflow-hidden rounded-3xl bg-slate-900 text-white shadow-xl">
          <img src="/img/maps/city-night.jpg" alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover opacity-45" />
          <div className="relative grid items-center gap-6 p-8 sm:p-12 md:grid-cols-[1fr_auto]">
            <div>
              <h2 className={`${h2} text-white`}>{t('Install it like a game', 'ゲームのようにインストール')}</h2>
              <p className="mt-2 max-w-xl text-sm leading-6 text-white/85">
                {t('An app for Windows and Mac that runs without the internet. The page shows what your computer needs and each installation step.', 'インターネットなしで動くWindows・Mac用アプリです。必要な性能とインストール手順もご案内します。')}
              </p>
            </div>
            <Link to="/downloads" className="rounded-xl bg-[#fff] px-6 py-3 text-center font-semibold text-[#0f172a] shadow-lg transition hover:-translate-y-0.5">
              ⬇ {t('Go to Download', 'ダウンロードへ')}
            </Link>
          </div>
        </section>

        <p className="mt-12 text-xs leading-5 text-slate-500">
          {t(
            'An independent project for education and research. Rules and fines are a simplified reference, not legal advice; the simulator has not been validated against real-world driving.',
            '教育・研究のための独立した作品です。ルールや反則金は簡略化した参考情報であり、法的助言ではありません。実車での運転との妥当性は検証されていません。',
          )}
        </p>
        <Credit variant="footer" className="mt-6 border-slate-200 text-slate-500 dark:border-white/10 dark:text-slate-400" />
      </main>
    </div>
  );
}

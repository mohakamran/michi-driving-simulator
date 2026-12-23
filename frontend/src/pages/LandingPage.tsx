import { Link } from 'react-router-dom';
import { useT } from '../i18n';
import { Credit } from '../components/Credit';
import { COURSE } from '../features/simulation/lessonProgress';
import { MAP_LIST } from '../simulation/maps/registry';
import { MISSIONS } from '../simulation/missions/missions';
import { VEHICLE_MODELS } from '../simulation/vehicles/catalog';
import { SiteTopBar } from './site/SiteLayout';

/** Release trailer (recorded from the simulator itself) and its poster frame. */
const TRAILER = '/video/michi-release.mp4';
const TRAILER_POSTER = '/img/town-cockpit.jpg';
/** The part shown on this page, in seconds: driving by day, without the title cards. */
const CLIP = { from: 4, to: 34 };

/** Picture and one-line character of each map; name and order come from the map registry. */
const MAP_CARDS: Record<string, { img: string; tag: [string, string]; body: [string, string] }> = {
  'jp-school-01': { img: '/img/school-course.jpg', tag: ['Start here', 'はじめての方に'], body: ['A closed course with S-curve, crank, hill, level crossing and parking bays.', 'S字・クランク・坂道・踏切・駐車がそろった場内コース。'] },
  'jp-urban-01': { img: '/img/features/river-bridge.jpg', tag: ['Everyday driving', '日常の運転'], body: ['Shops, schools, a hospital and a river. Watch for cyclists and children.', '商店・学校・病院・川のある街。自転車と子どもに注意。'] },
  'jp-country-01': { img: '/img/maps/countryside.jpg', tag: ['Quiet roads', '静かな道'], body: ['Rice fields, farmhouses and narrow lanes with little traffic.', '田んぼと農家、交通量の少ない細い道。'] },
  'jp-city-01': { img: '/img/maps/mega-city.jpg', tag: ['Busy', '交通量が多い'], body: ['Skyscrapers, wide avenues, buses and crowds at every crossing.', '高層ビル、広い大通り、バス、横断歩道の人混み。'] },
};

/** Arrows as on Japanese direction signs. */
const TURN = { left: '-rotate-90', ahead: '', right: 'rotate-90' };
function Arrow({ turn }: { turn: keyof typeof TURN }) {
  return (
    <svg viewBox="0 0 40 48" aria-hidden className={`h-14 w-12 shrink-0 fill-white ${TURN[turn]}`}>
      <path d="M20 0 38 21H26V48H14V21H2z" />
    </svg>
  );
}

export function LandingPage() {
  const t = useT();
  const ways: { turn: keyof typeof TURN; title: [string, string]; who: string; points: string[]; to: string; go: string }[] = [
    {
      turn: 'left',
      title: ['Learn to drive', '運転を学ぶ'],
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
      turn: 'ahead',
      title: ['Drive freely', '自由に走る'],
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
      turn: 'right',
      title: ['Study behaviour', '行動を研究する'],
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
  const features: [string, string][] = [
    [t('Traffic with people in it', '人が乗っている交通'), t('Cars, buses, trucks, motorbikes and bicycles, each with a visible driver or rider who keeps a safe distance.', '車・バス・トラック・バイク・自転車。すべてに運転者が乗り、車間距離を守って走ります。')],
    [t('Pedestrians of every age', 'あらゆる年齢の歩行者'), t('Children run out, older people need more time, teenagers look at their phones.', '飛び出す子ども、ゆっくり渡る高齢者、スマホを見る10代。')],
    [t('Real Japanese rules', '日本の本当のルール'), t('Points and fines as the police publish them, for cars, motorbikes and bicycles.', '警察が公表する点数と反則金を、車・バイク・自転車ごとに再現。')],
    [t('Any time, any weather', 'どんな時間も天気も'), t('Day, night, rain, snow and fog change what you see and how the tyres grip.', '昼・夜・雨・雪・霧で、見え方もタイヤのグリップも変わります。')],
    [t('Engines you can tell apart', '車種ごとのエンジン音'), t('Three-cylinder kei, hybrid, truck diesel, V-twin: each has its own sound.', '軽の3気筒、ハイブリッド、ディーゼル、Vツイン。それぞれの音がします。')],
    [t('Your controls', '好きな操作方法で'), t('Keyboard, touch screen, game controller or a steering wheel with pedals.', 'キーボード、タッチ、ゲームパッド、ハンドルコントローラー。')],
  ];
  const stats: [string, string][] = [
    [String(MAP_LIST.length), t('Japanese maps', '日本のマップ')],
    [String(VEHICLE_MODELS.length), t('vehicles to drive or ride', '運転できる乗り物')],
    [String(COURSE.length), t('driving lessons', 'の教習')],
    ['¥0', t('free and open source', '無料・オープンソース')],
  ];
  const h2 = 'text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl';
  const en = t('en', 'ja') === 'en';
  return (
    <div className="site site-bg min-h-screen">
      <SiteTopBar />
      <main className="mx-auto max-w-6xl px-6 pb-20">
        <section className="pt-12 sm:pt-16">
          <Credit variant="badge" className="mb-4" />
          <div className="grid items-end gap-x-14 gap-y-6 lg:grid-cols-[1.15fr_1fr]">
            <h1 className="text-5xl leading-[1.05] font-extrabold tracking-tight text-slate-900 sm:text-7xl">{t('Learn to drive in Japan.', '日本の運転を、ここで学ぶ。')}</h1>
            <div>
              <p className="text-lg leading-8 text-slate-700">
                {t(
                  'MICHI 道 is a free 3-D driving simulator with real Japanese roads, rules and fines. Take lessons with an instructor, then drive in the town, the country and the big city.',
                  'MICHI 道は、日本の道路・ルール・反則金を再現した無料の3D運転シミュレーター。教官と教習を受けたら、街・田舎・大都市へ。',
                )}
              </p>
              <div className="mt-6 flex flex-wrap gap-3">
                <Link to="/drive" className="rounded-lg bg-sign px-7 py-3.5 text-base font-semibold text-white hover:brightness-110">
                  {t('Start driving', '運転をはじめる')}
                </Link>
                <Link to="/downloads" className="rounded-lg border-2 border-slate-900 px-7 py-3 text-base font-semibold text-slate-900 hover:bg-slate-50 dark:border-white/60">
                  {t('Get the Windows or Mac app', 'Windows・Mac版を入手')}
                </Link>
              </div>
              <p className="mt-3 text-sm text-slate-500">{t('No account. Best on a computer or tablet.', 'アカウント不要。パソコンかタブレットがおすすめです。')}</p>
            </div>
          </div>
          {/* Slightly enlarged: the film has black bars above and below. */}
          <div className="mt-10 overflow-hidden rounded-xl motion-reduce:hidden">
            <video
              className="aspect-[16/8.2] w-full scale-[1.08] object-cover"
              poster={TRAILER_POSTER}
              src={`${TRAILER}#t=${CLIP.from}`}
              onTimeUpdate={(e) => {
                const v = e.currentTarget;
                if (v.currentTime > CLIP.to || v.currentTime < CLIP.from - 0.5) v.currentTime = CLIP.from;
              }}
              autoPlay
              muted
              loop
              playsInline
              preload="metadata"
              aria-hidden
            />
          </div>
          <img src={TRAILER_POSTER} alt="" className="mt-10 hidden aspect-video max-h-[36rem] w-full rounded-xl object-cover motion-reduce:block" />
          <dl className="mt-8 grid grid-cols-2 gap-x-8 gap-y-4 sm:grid-cols-4">
            {stats.map(([n, label]) => (
              <div key={label} className="flex items-baseline gap-2.5">
                <dt className="order-last text-base text-slate-600">{label}</dt>
                <dd className="text-3xl font-bold text-slate-900">{n}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="mt-24">
          <h2 className={h2}>{t('What would you like to do?', '何をしますか？')}</h2>
          {/* A Japanese direction sign: blue, a white line inside the edge, both languages, one arrow each. */}
          <div className="mt-8 rounded-2xl bg-sign p-2">
            <div className="grid rounded-xl border-[3px] border-white md:grid-cols-3 md:py-8">
              {ways.map((w, i) => (
                <Link key={w.to} to={w.to} className={`flex items-center gap-5 px-6 py-6 text-white hover:underline md:flex-col md:py-0 md:text-center ${i ? 'border-t-[3px] border-white md:border-t-0 md:border-l-[3px]' : ''}`}>
                  <Arrow turn={w.turn} />
                  <span>
                    <span className="block text-2xl font-bold sm:text-3xl">{t(...w.title)}</span>
                    <span lang={en ? 'ja' : 'en'} className="mt-1 block text-lg font-medium">{w.title[en ? 1 : 0]}</span>
                  </span>
                </Link>
              ))}
            </div>
          </div>
          <div className="mt-8 grid gap-x-12 gap-y-10 md:grid-cols-3">
            {ways.map((w) => (
              <div key={w.to} className="flex flex-col">
                <h3 className="text-lg font-semibold text-slate-900">{w.who}</h3>
                <ul className="mt-3 flex-1 list-disc space-y-2 pl-5 text-base leading-7 text-slate-700">
                  {w.points.map((p) => (
                    <li key={p}>{p}</li>
                  ))}
                </ul>
                <Link to={w.to} className="mt-4 font-semibold text-sign underline underline-offset-4">
                  {w.go}
                </Link>
              </div>
            ))}
          </div>
        </section>

        <section className="mt-24">
          <h2 className={h2}>{t('Four places to drive', '走れる4つの場所')}</h2>
          <div className="mt-8 grid gap-x-8 gap-y-10 sm:grid-cols-2">
            {MAP_LIST.map((m) => {
              const c = MAP_CARDS[m.id];
              return (
                <Link key={m.id} to="/drive" className="group block">
                  {c && <img src={c.img} alt="" loading="lazy" className="aspect-video w-full rounded-lg object-cover" />}
                  <h3 className="mt-4 text-xl font-bold text-slate-900 group-hover:underline">{t(m.name, m.nameJa)}</h3>
                  <p className="mt-1 text-base leading-7 text-slate-700">
                    {c && <span className="font-semibold">{t(...c.tag)}{t('. ', '。')}</span>}
                    {c ? t(...c.body) : m.description}
                  </p>
                </Link>
              );
            })}
          </div>
        </section>

        <section className="mt-24">
          <h2 className={h2}>{t('Car, motorbike or bicycle', '車でも、バイクでも、自転車でも')}</h2>
          <div className="mt-8 grid gap-x-8 gap-y-10 md:grid-cols-3">
            {rides.map(([img, title, body]) => (
              <figure key={title}>
                <img src={img} alt={title} loading="lazy" className="aspect-video w-full rounded-lg object-cover" />
                <figcaption className="mt-4">
                  <div className="text-lg font-semibold text-slate-900">{title}</div>
                  <div className="mt-1 text-base leading-7 text-slate-700">{body}</div>
                </figcaption>
              </figure>
            ))}
          </div>
          <Link to="/features#realvehicles" className="mt-8 inline-block font-semibold text-sign underline underline-offset-4">
            {t(`See all ${VEHICLE_MODELS.length} vehicles`, `全${VEHICLE_MODELS.length}台を見る`)}
          </Link>
        </section>

        <section className="mt-24">
          <h2 className={h2}>{t('Made to feel like Japan', '日本らしさへのこだわり')}</h2>
          <dl className="mt-8 grid gap-x-12 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
            {features.map(([title, body]) => (
              <div key={title} className="border-t-2 border-slate-900 pt-4 dark:border-white/40">
                <dt className="text-lg font-semibold text-slate-900">{title}</dt>
                <dd className="mt-1 text-base leading-7 text-slate-700">{body}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="mt-24 grid items-center gap-x-12 gap-y-6 md:grid-cols-2">
          <img src="/img/features/school-campus.jpg" alt={t('The driving school from above', '上から見た教習所')} loading="lazy" className="aspect-video w-full rounded-lg object-cover" />
          <div>
            <h2 className={h2}>{t('Install it like a game', 'ゲームのようにインストール')}</h2>
            <p className="mt-4 text-base leading-7 text-slate-700">
              {t('An app for Windows and Mac that runs without the internet. The page shows what your computer needs and each installation step.', 'インターネットなしで動くWindows・Mac用アプリです。必要な性能とインストール手順もご案内します。')}
            </p>
            <Link to="/downloads" className="mt-6 inline-block rounded-lg bg-sign px-6 py-3 font-semibold text-white hover:brightness-110">
              {t('Go to Download', 'ダウンロードへ')}
            </Link>
          </div>
        </section>

        <p className="mt-20 border-t border-slate-200 pt-6 text-sm leading-6 text-slate-500">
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

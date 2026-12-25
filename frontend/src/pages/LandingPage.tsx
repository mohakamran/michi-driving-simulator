import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useT } from '../i18n';
import { Credit } from '../components/Credit';
import { Icon, type IconName } from '../components/Icon';
import { COURSE } from '../features/simulation/lessonProgress';
import { MAP_LIST } from '../simulation/maps/registry';
import { MISSIONS } from '../simulation/missions/missions';
import { kindOf, VEHICLE_MODELS } from '../simulation/vehicles/catalog';
import { SiteFrame } from './site/SiteLayout';

/** Picture and one-line character of each map; name and order come from the map registry. */
const MAP_CARDS: Record<string, { img: string; tag: [string, string]; body: [string, string] }> = {
  'jp-school-01': { img: '/img/maps/school.jpg', tag: ['Start here', 'はじめての方に'], body: ['S-curve, crank, hill, level crossing and parking bays, with a campus and a small town around the course.', 'S字・クランク・坂道・踏切・駐車がそろったコース。校舎や寮、まわりには小さな町も。'] },
  'jp-urban-01': { img: '/img/maps/town.jpg', tag: ['Everyday driving', '日常の運転'], body: ['Shops, schools, a hospital, two rivers with bridges and homes on the hillside. Watch for cyclists and children.', '商店・学校・病院、橋のかかる2本の川、丘の住宅地。自転車と子どもに注意。'] },
  'jp-country-01': { img: '/img/maps/countryside.jpg', tag: ['Quiet roads', '静かな道'], body: ['Rice fields, farmhouses, rivers and a mountain road with a tunnel.', '田んぼと農家、川、そしてトンネルのある山道。'] },
  'jp-city-01': { img: '/img/maps/mega-city.jpg', tag: ['Busy', '交通量が多い'], body: ['Skyscrapers, wide avenues, buses and crowds, a canal and a long bridge to the next district.', '高層ビル、広い大通り、バスと人混み、運河、隣の街へ渡る大きな橋。'] },
};

type Sky = 'day' | 'dusk' | 'night' | 'rain' | 'snow';

/** Arrows as on Japanese direction signs. */
const TURN = { left: '-rotate-90', ahead: '', right: 'rotate-90' };
function Arrow({ turn }: { turn: keyof typeof TURN }) {
  return (
    <svg viewBox="0 0 40 48" aria-hidden className={`h-12 w-10 shrink-0 fill-white transition-transform duration-300 group-hover:scale-110 ${TURN[turn]}`}>
      <path d="M20 0 38 21H26V48H14V21H2z" />
    </svg>
  );
}

/** The opening picture: one street in the game, in the light and weather the visitor picks. */
function Hero() {
  const t = useT();
  const [sky, setSky] = useState<Sky>('dusk');
  // Pictures are fetched when first asked for, and then stay for the cross-fade.
  const [seen, setSeen] = useState<Sky[]>(['dusk']);
  const skies: [Sky, IconName, string][] = [
    ['day', 'sun', t('Day', '昼')],
    ['dusk', 'sunset', t('Dusk', '夕方')],
    ['night', 'moon', t('Night', '夜')],
    ['rain', 'rain', t('Rain', '雨')],
    ['snow', 'snow', t('Snow', '雪')],
  ];
  const pick = (s: Sky) => {
    setSeen((a) => (a.includes(s) ? a : [...a, s]));
    setSky(s);
  };
  return (
    <section className="relative isolate flex min-h-[40rem] flex-col justify-end overflow-hidden bg-night text-white sm:h-[min(100svh,60rem)]">
      {seen.map((s) => (
        <img
          key={s}
          src={`/img/hero/${s}.jpg`}
          alt={s === sky ? t('A red coupé on a city avenue beside a red and white tower and cherry trees, inside MICHI', 'MICHIの大都市。桜と赤白のタワーのそばを走る赤いクーペ') : ''}
          fetchPriority={s === 'dusk' ? 'high' : undefined}
          className={`absolute inset-0 -z-20 h-full w-full object-cover object-[72%_60%] transition-opacity duration-700 motion-reduce:transition-none ${s === sky ? 'opacity-100' : 'opacity-0'}`}
        />
      ))}
      {/* Shade under the words, so they read on every sky. */}
      <div className="absolute inset-0 -z-10 bg-[linear-gradient(180deg,rgb(12_21_19/.8),rgb(12_21_19/.55)_20%,rgb(12_21_19/.62)_45%,rgb(12_21_19/.94))] md:bg-[linear-gradient(180deg,rgb(12_21_19/.7),rgb(12_21_19/0)_20%),linear-gradient(75deg,rgb(12_21_19/.93),rgb(12_21_19/.72)_34%,rgb(12_21_19/0)_64%)]" />
      <div className="mx-auto w-full max-w-7xl px-5 pt-28 pb-8 sm:px-8 sm:pb-10">
        <Credit variant="badge" className="mb-5" />
        <h1 className="display max-w-[11ch] text-[clamp(3rem,8.2vw,7rem)] leading-[0.98] font-bold">{t('Learn to drive in Japan.', '日本の運転を、ここで学ぶ。')}</h1>
        <p className="mt-6 max-w-lg text-lg leading-8 text-white/90">
          {t(
            'A free 3-D driving game with real Japanese roads, rules and fines. Take lessons with an instructor, then drive in the town, the country and the big city.',
            '日本の道路・ルール・反則金を再現した無料の3Dドライブゲーム。教官と教習を受けたら、街・田舎・大都市へ。',
          )}
        </p>
        <div className="mt-8 flex flex-wrap items-center gap-3">
          <Link to="/drive" className="group flex items-center gap-3 rounded-md bg-sign px-7 py-4 text-lg font-semibold text-white transition-colors hover:bg-sign-bright">
            {t('Start driving', '運転をはじめる')}
            <Icon name="arrow" className="h-5 w-5 transition-transform group-hover:translate-x-1" />
          </Link>
          <Link to="/downloads" className="rounded-md border border-white/60 bg-night/40 px-7 py-4 text-lg font-semibold transition-colors hover:border-white hover:bg-night/70">
            {t('Get the game for Windows or Mac', 'ゲームをダウンロード')}
          </Link>
        </div>
        <div className="mt-10 flex flex-wrap items-center justify-between gap-x-8 gap-y-4 border-t border-white/25 pt-5">
          <p className="text-white/85">{t('No account needed. For computers and tablets.', 'アカウント不要。パソコンとタブレット用です。')}</p>
          <div role="radiogroup" aria-label={t('Try the light and weather', '時間帯と天気をためす')} className="no-scrollbar -mx-1 flex max-w-full gap-1 overflow-x-auto p-1">
            {skies.map(([s, icon, label]) => (
              <button
                key={s}
                type="button"
                role="radio"
                aria-checked={sky === s}
                onClick={() => pick(s)}
                className={`flex shrink-0 items-center gap-2 rounded-full px-3 py-2 font-semibold transition-colors sm:px-4 ${sky === s ? 'bg-[#fff] text-night' : 'bg-night/50 hover:bg-night/80'}`}
              >
                <Icon name={icon} className="h-[1.15rem] w-[1.15rem]" />
                <span className="max-sm:text-sm">{label}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

const H2 = 'display text-4xl font-bold text-ink sm:text-5xl';
const WRAP = 'mx-auto max-w-7xl px-5 sm:px-8';
const MORE = 'group inline-flex items-center gap-2 py-1 font-semibold text-accent underline-offset-4 hover:underline';

function More({ to, children }: { to: string; children: string }) {
  return (
    <Link to={to} className={MORE}>
      {children}
      <Icon name="arrow" className="h-5 w-5 transition-transform group-hover:translate-x-1" />
    </Link>
  );
}

/** Three things to do, on an expressway sign: green, a white line inside the edge, both languages, one arrow each. */
function Ways() {
  const t = useT();
  const en = t('en', 'ja') === 'en';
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
        t(`${MISSIONS.length} timed missions, a surprise mission that is new every time, parking challenges and a reaction test`, `${MISSIONS.length}のミッション、毎回変わるおまかせミッション、駐車チャレンジ、反応テスト`),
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
  return (
    <section className={`${WRAP} pt-20 sm:pt-28`}>
      <h2 className={H2}>{t('Which way are you going?', 'どの道へ進みますか？')}</h2>
      <div className="mt-10 rounded-2xl bg-sign p-2">
        <div className="grid rounded-xl border-[3px] border-white md:grid-cols-3">
          {ways.map((w, i) => (
            <Link key={w.to} to={w.to} className={`group flex items-center gap-6 px-6 py-6 text-white transition-colors hover:bg-sign-bright md:flex-col md:gap-5 md:py-10 md:text-center ${i ? 'border-t-[3px] border-white md:border-t-0 md:border-l-[3px]' : 'rounded-t-lg md:rounded-tr-none md:rounded-l-lg'} ${i === 2 ? 'rounded-b-lg md:rounded-l-none md:rounded-r-lg' : ''}`}>
              <Arrow turn={w.turn} />
              <span>
                <span className="block text-2xl font-bold sm:text-3xl">{t(...w.title)}</span>
                <span lang={en ? 'ja' : 'en'} className="mt-1 block text-lg font-medium">
                  {w.title[en ? 1 : 0]}
                </span>
              </span>
            </Link>
          ))}
        </div>
      </div>
      <div className="mt-10 grid gap-x-12 gap-y-12 md:grid-cols-3 md:px-3">
        {ways.map((w) => (
          <div key={w.to} className="flex flex-col">
            <h3 className="text-xl font-bold text-ink">{w.who}</h3>
            <ul className="mt-4 mb-5 flex-1 space-y-3 leading-7">
              {w.points.map((p) => (
                <li key={p} className="flex gap-3">
                  <Icon name="check" className="mt-1 h-5 w-5 text-accent" />
                  {p}
                </li>
              ))}
            </ul>
            <div>
              <More to={w.to}>{w.go}</More>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

/** The four maps side by side; the one you point at opens up. On small screens they stack. */
function Places() {
  const t = useT();
  const [open, setOpen] = useState(MAP_LIST.length - 1);
  return (
    <section className={`${WRAP} pt-24 sm:pt-32`}>
      <h2 className={H2}>{t('Four places to drive', '走れる4つの場所')}</h2>
      <div className="mt-10 flex flex-col gap-3 lg:h-[34rem] lg:flex-row">
        {MAP_LIST.map((m, i) => {
          const c = MAP_CARDS[m.id];
          const on = i === open;
          return (
            <Link
              key={m.id}
              to="/drive"
              onPointerEnter={() => setOpen(i)}
              onFocus={() => setOpen(i)}
              className={`relative isolate flex min-h-64 min-w-0 flex-col justify-end overflow-hidden rounded-xl bg-night p-6 text-white transition-[flex-grow] duration-500 ease-out motion-reduce:transition-none sm:min-h-80 lg:basis-0 ${on ? 'lg:grow-[2.6]' : 'lg:grow'}`}
            >
              {c && <img src={c.img} alt="" loading="lazy" className="absolute inset-0 -z-20 h-full w-full object-cover" />}
              <div className="absolute inset-0 -z-10 bg-linear-to-t from-night/95 via-night/45 via-35% to-transparent to-70%" />
              {c && <div className="font-semibold text-brand-200">{t(...c.tag)}</div>}
              <h3 className="mt-1 text-2xl font-bold">{t(m.name, m.nameJa)}</h3>
              <p className={`mt-2 max-w-md leading-7 text-white/90 transition-opacity duration-300 lg:w-[22rem] ${on ? 'lg:opacity-100' : 'lg:absolute lg:opacity-0'}`}>{c ? t(...c.body) : m.description}</p>
            </Link>
          );
        })}
      </div>
    </section>
  );
}

type Kind = 'car' | 'motorbike' | 'bicycle';
const groupOf = (k: string): Kind => (k === 'car' ? 'car' : k === 'bicycle' ? 'bicycle' : 'motorbike');

/** Every vehicle in the game, in a row to swipe through. */
function Garage() {
  const t = useT();
  const [kind, setKind] = useState<Kind>('car');
  const tabs: [Kind, IconName, string, string, string][] = [
    ['car', 'car', t('Cars', '自動車'), '/img/town-cockpit.jpg', t('Right-hand drive with live mirrors, manual or automatic.', '右ハンドル、リアルタイムのミラー、MT / AT。')],
    ['motorbike', 'motorbike', t('Motorbikes', 'バイク'), '/img/features/motorbike-rider-view.jpg', t('From a 50 cc scooter to a 1300 cc cruiser, with live bar mirrors.', '50ccスクーターから1300ccクルーザーまで。ミラーにも後方が映ります。')],
    ['bicycle', 'bicycle', t('Bicycles', '自転車'), '/img/features/bicycle-rider-view.jpg', t('A basket, a bell, and an e-bike battery that runs down.', 'カゴ、ベル、そして減っていく電動アシストのバッテリー。')],
  ];
  const now = tabs.find(([k]) => k === kind)!;
  return (
    <section className="mt-24 bg-panel py-20 sm:mt-32 sm:py-28">
      <div className={WRAP}>
        <div className="flex flex-wrap items-end justify-between gap-6">
          <h2 className={H2}>{t('Take the car, or the bike', '車でも、バイクでも、自転車でも')}</h2>
          <div role="tablist" aria-label={t('Kind of vehicle', '乗り物の種類')} className="flex max-w-full gap-1 overflow-x-auto rounded-full bg-raised p-1.5 ring-1 ring-line">
            {tabs.map(([k, icon, label]) => (
              <button key={k} type="button" role="tab" aria-selected={kind === k} onClick={() => setKind(k)} className={`flex shrink-0 items-center gap-2 rounded-full px-4 py-2 font-semibold transition-colors ${kind === k ? 'bg-sign text-white' : 'hover:text-ink'}`}>
                <Icon name={icon} />
                {label}
              </button>
            ))}
          </div>
        </div>
        <div className="mt-10 grid items-center gap-x-12 gap-y-6 lg:grid-cols-[1.7fr_1fr]">
          <img key={now[3]} src={now[3]} alt={now[2]} loading="lazy" className="aspect-video w-full rounded-xl object-cover" />
          <div>
            <p className="text-2xl leading-9 font-semibold text-ink">{now[4]}</p>
            <p className="mt-4 leading-7">{t('This is what you see from the seat. Press C while driving for the other cameras.', '座席から見た画面です。運転中に C を押すと、ほかの視点に切り替わります。')}</p>
            <div className="mt-5">
              <More to="/features#realvehicles">{t(`All ${VEHICLE_MODELS.length} vehicles`, `全${VEHICLE_MODELS.length}台を見る`)}</More>
            </div>
          </div>
        </div>
      </div>
      <ul key={kind} tabIndex={0} aria-label={now[2]} className="no-scrollbar mt-10 flex snap-x scroll-px-5 gap-4 overflow-x-auto px-5 pb-1 sm:scroll-px-8 sm:px-8 xl:scroll-px-[calc((100vw-80rem)/2+2rem)] xl:px-[calc((100vw-80rem)/2+2rem)]">
        {VEHICLE_MODELS.filter((m) => groupOf(kindOf(m)) === kind).map((m) => (
          <li key={m.id} className="w-64 shrink-0 snap-start overflow-hidden rounded-xl bg-raised sm:w-72">
            <img src={`/img/vehicles/${m.id}.jpg`} alt="" loading="lazy" className="aspect-video w-full object-cover" />
            <div className="px-4 py-3">
              <div className="font-bold text-ink">{t(m.name, m.nameJa)}</div>
              <div className="text-[0.95rem]">{t(m.category, m.categoryJa)}</div>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The course as the school teaches it: two stages, each ending in a test. */
function Course() {
  const t = useT();
  const half = COURSE.findIndex((l) => l.id === 'exam') + 1;
  const stages = [
    [t('Stage 1: on the school course', '第1段階：場内コース'), COURSE.slice(0, half), 0],
    [t('Stage 2: on public roads', '第2段階：路上教習'), COURSE.slice(half), half],
  ] as const;
  return (
    <section className={`${WRAP} pt-24 sm:pt-32`}>
      <div className="grid gap-x-14 gap-y-10 lg:grid-cols-[1fr_1.25fr]">
        <div className="lg:sticky lg:top-24 lg:self-start">
          <h2 className={H2}>{t('A full driving school', 'まるごと教習所')}</h2>
          <p className="mt-5 max-w-lg text-lg leading-8">
            {t('The instructor shows you each step, watches how you drive and tells you what to fix. Pass a lesson and the next one opens.', '教官が手順を示し、運転を見て、直すところを教えます。合格すると次の教習に進めます。')}
          </p>
          <img src="/img/features/school-campus.jpg" alt={t('The driving school from above', '上から見た教習所')} loading="lazy" className="mt-8 aspect-[4/3] w-full rounded-xl object-cover" />
        </div>
        <div className="grid gap-x-10 gap-y-10 sm:grid-cols-2">
          {stages.map(([title, list, from]) => (
            <div key={title}>
              <h3 className="text-xl font-bold text-ink">{title}</h3>
              <ol className="mt-4">
                {list.map((l, i) => (
                  <li key={l.id} className={`flex items-baseline gap-4 border-t border-line py-3 ${l.stage === '検定' ? 'font-bold text-accent' : ''}`}>
                    <span className="w-6 shrink-0 text-right font-semibold text-accent tabular-nums">{from + i + 1}</span>
                    <span className={l.stage === '検定' ? '' : 'text-ink'}>{t(l.title, l.titleJa)}</span>
                  </li>
                ))}
              </ol>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

function Details() {
  const t = useT();
  const features: [string, string][] = [
    [t('Traffic with people in it', '人が乗っている交通'), t('Cars, buses, trucks, motorbikes and bicycles, each with a visible driver or rider who keeps a safe distance.', '車・バス・トラック・バイク・自転車。すべてに運転者が乗り、車間距離を守って走ります。')],
    [t('Pedestrians of every age', 'あらゆる年齢の歩行者'), t('Children run out, older people need more time, teenagers look at their phones.', '飛び出す子ども、ゆっくり渡る高齢者、スマホを見る10代。')],
    [t('Real Japanese rules', '日本の本当のルール'), t('Points and fines as the police publish them, for cars, motorbikes and bicycles.', '警察が公表する点数と反則金を、車・バイク・自転車ごとに再現。')],
    [t('Engines you can tell apart', '車種ごとのエンジン音'), t('Three-cylinder kei, hybrid, truck diesel, V-twin: each has its own sound.', '軽の3気筒、ハイブリッド、ディーゼル、Vツイン。それぞれの音がします。')],
    [t('Your controls', '好きな操作方法で'), t('Keyboard, touch screen, game controller or a steering wheel with pedals.', 'キーボード、タッチ、ゲームパッド、ハンドルコントローラー。')],
  ];
  return (
    <section className={`${WRAP} pt-24 sm:pt-32`}>
      <div className="grid gap-x-14 gap-y-10 lg:grid-cols-[1.25fr_1fr]">
        <div>
          <h2 className={H2}>{t('Made to feel like Japan', '日本らしさへのこだわり')}</h2>
          <dl className="mt-8">
            {features.map(([title, body]) => (
              <div key={title} className="grid gap-x-8 gap-y-1 border-t border-line py-5 sm:grid-cols-[14rem_1fr]">
                <dt className="text-lg font-bold text-ink">{title}</dt>
                <dd className="leading-7">{body}</dd>
              </div>
            ))}
          </dl>
        </div>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-1">
          <img src="/img/features/pedestrians.jpg" alt={t('People of different ages on a pavement', '歩道を歩くさまざまな年齢の人')} loading="lazy" className="h-full w-full rounded-xl object-cover" />
          <img src="/img/features/ai-cyclists.jpg" alt={t('A cyclist in traffic', '車道を走る自転車')} loading="lazy" className="h-full w-full rounded-xl object-cover" />
        </div>
      </div>
    </section>
  );
}

export function LandingPage() {
  const t = useT();
  return (
    <SiteFrame>
      <main>
        <Hero />
        <Ways />
        <Places />
        <Garage />
        <Course />
        <Details />
        <section className="relative isolate mt-24 overflow-hidden bg-sign text-white sm:mt-32">
          <div className={`${WRAP} grid items-center gap-x-14 gap-y-10 py-16 lg:grid-cols-[1fr_1.1fr] lg:py-20`}>
            <div>
              <h2 className="display text-4xl font-bold sm:text-5xl">{t('Get the 3-D game', '3Dゲームを手に入れる')}</h2>
              <p className="mt-5 max-w-lg text-lg leading-8">
                {t('The new game for Windows and Mac, with its own graphics engine: richer light, real mirrors, jobs, a back camera and steering wheels. No internet needed while you play. Free, with no account.', '新しいWindows・Mac版。専用のグラフィックエンジンによる豊かな光、映るミラー、仕事、バックカメラ、ハンコン対応。プレイ中のインターネットは不要。無料で、アカウントも不要です。')}
              </p>
              <Link to="/downloads" className="mt-8 inline-flex items-center gap-3 rounded-md bg-[#fff] px-7 py-4 text-lg font-semibold text-night transition-colors hover:bg-brand-100">
                <Icon name="download" /> {t('Go to Download', 'ダウンロードへ')}
              </Link>
            </div>
            {/* The game in its window. */}
            <div className="overflow-hidden rounded-xl bg-night shadow-2xl shadow-night/50" aria-hidden>
              <div className="flex h-9 items-center gap-2 px-4">
                <span className="h-3 w-3 rounded-full bg-white/25" />
                <span className="h-3 w-3 rounded-full bg-white/25" />
                <span className="h-3 w-3 rounded-full bg-white/25" />
              </div>
              <img src="/img/town-cockpit.jpg" alt="" loading="lazy" className="aspect-video w-full object-cover" />
            </div>
          </div>
        </section>
      </main>
    </SiteFrame>
  );
}

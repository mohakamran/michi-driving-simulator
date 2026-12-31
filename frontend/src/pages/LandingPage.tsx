import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useLang, useT } from '../i18n';
import { Icon, type IconName } from '../components/Icon';
import { COURSE, MAPS, VEHICLES } from '../data';
import { picture } from '../utils/picture';
import { useDevice } from '../utils/device';
import { QUESTIONS } from '../seo/meta';
import { SiteFrame } from './site/SiteLayout';

/* The pictures and films are the C++ game itself: michi-cpp/tools/trailer/site.sh makes them again. */

type Pair = [en: string, ja: string];
const WRAP = 'mx-auto max-w-[90rem] px-5 sm:px-10';
const TITLE = 'poster text-[clamp(2.75rem,7vw,6.5rem)] text-ink';
const still = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** A silent film behind the page. It loads when it comes into view; phones, slow lines and reduced motion keep the picture. */
function Film({ name, alt, className = '', eager = false }: { name: string; alt: string; className?: string; eager?: boolean }) {
  const ref = useRef<HTMLVideoElement>(null);
  const [on, setOn] = useState(false);
  useEffect(() => {
    const slow = (navigator as { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
    if (still() || innerWidth < 700 || slow?.saveData || /2g|3g/.test(slow?.effectiveType ?? '')) return;
    const see = new IntersectionObserver(([e]) => {
      const v = ref.current;
      if (!v) return;
      if (!e.isIntersecting) return v.pause();
      if (!v.src) v.src = `/video/${name}.mp4`;
      v.play().catch(() => undefined);
    });
    see.observe(ref.current!);
    return () => see.disconnect();
  }, [name]);
  return (
    <>
      {/* A small file for phones, a sharp one for big screens. */}
      <img {...picture(`/img/film/${name}.jpg`)} alt={alt} loading={eager ? 'eager' : 'lazy'} fetchPriority={eager ? 'high' : undefined} className={className} />
      <video ref={ref} muted loop playsInline preload="none" aria-hidden onPlaying={() => setOn(true)} className={`${className} transition-opacity duration-700 ${on ? 'opacity-100' : 'opacity-0'}`} />
    </>
  );
}

/** The one-minute trailer, over the page. */
function Trailer() {
  const t = useT();
  const box = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => {
          setOpen(true);
          box.current?.showModal();
        }}
        className="btn btn-line"
      >
        <Icon name="play" /> {t('Watch the trailer', '予告編を見る')}
      </button>
      <dialog ref={box} aria-label={t('Trailer', '予告編')} onClose={() => setOpen(false)} onClick={(e) => e.target === box.current && box.current?.close()} className="trailer m-auto w-[min(96vw,160vh)] max-w-none bg-transparent text-white">
        <div className="flex justify-end pb-3">
          <button type="button" onClick={() => box.current?.close()} className="flex h-11 items-center gap-2 px-3 font-semibold">
            {t('Close', '閉じる')} <Icon name="close" />
          </button>
        </div>
        {open && <video src="/video/michi-release.mp4" poster="/img/trailer.jpg" controls autoPlay playsInline className="aspect-video w-full rounded-lg bg-black" />}
      </dialog>
    </>
  );
}

function GetGame() {
  const t = useT();
  const device = useDevice();
  return (
    <Link to="/downloads" className="btn">
      <Icon name="download" />
      {device === 'mac' ? t('Download for Mac', 'Mac版をダウンロード') : device === 'windows' ? t('Download for Windows', 'Windows版をダウンロード') : t('Get the game', 'ゲームを入手')}
    </Link>
  );
}

function Hero() {
  const t = useT();
  return (
    <section className="relative isolate flex h-[max(100svh,38rem)] flex-col justify-end overflow-hidden bg-night text-white">
      <div className="absolute inset-0 -z-20">
        <Film eager name="hero" alt={t('A red coupé driving through the city at dusk, past cherry trees and a red tower', '夕暮れの大都市、桜と赤いタワーのそばを走る赤いクーペ')} className="absolute inset-0 h-full w-full object-cover object-[58%_50%]" />
      </div>
      <div className="absolute inset-0 -z-10 bg-[linear-gradient(180deg,rgb(7_9_23/.75),transparent_22%,transparent_45%,rgb(9_12_28/.82)_80%,#090c1c)]" />
      <div className={`${WRAP} w-full pb-12 sm:pb-16`}>
        <h1 className="poster text-[clamp(4rem,14vw,14rem)] [text-shadow:0_4px_40px_rgb(7_9_23/.5)]">{t('Drive in Japan', '日本を、走ろう。')}</h1>
        <div className="mt-6 flex flex-wrap items-end justify-between gap-x-12 gap-y-7">
          <p className="max-w-xl text-lg leading-8 text-white/90 sm:text-xl">
            {t('A free driving simulator game set in Japan. Five worlds, twenty vehicles, real road rules, and an instructor beside you when you want one.', '日本の道路を走る、無料の運転シミュレーターゲーム。5つの舞台、20台の乗り物、本物の交通ルール。教えてほしいときは教官が隣に。')}
          </p>
          <div className="flex flex-wrap gap-4 pl-1">
            <GetGame />
            <Trailer />
          </div>
        </div>
      </div>
    </section>
  );
}

const PLACES: Record<string, { img: string; line: Pair; body: Pair }> = {
  'jp-city-01': { img: 'city', line: ['Bright lights, wide roads', '光あふれる大通り'], body: ['Skyscrapers and six-lane avenues, buses, crowds, a canal, and a long bridge to the next district.', '高層ビルと6車線の大通り、バスと人の波、運河、そして隣の街へ渡る大きな橋。'] },
  'jp-oldtown-01': { img: 'old', line: ['Wooden houses, paper lanterns', '木の町家と赤ちょうちん'], body: ['A stone-paved old highway, storehouses, a shrine, bar streets and food stalls by the river.', '石畳の旧街道、土蔵、神社、飲み屋街、そして川べりの屋台。'] },
  'jp-country-01': { img: 'country', line: ['The road to the mountains', '山へ続く道'], body: ['Rice fields, farmhouses and rivers, then a climb through the trees to a mountain tunnel.', '田んぼと農家、川。その先は木々の中を登り、山のトンネルへ。'] },
  'jp-urban-01': { img: 'town', line: ['Every corner is alive', '曲がり角ごとに暮らしがある'], body: ['Shops, a school, a hospital and homes on the hillside. Watch for children and bicycles.', '商店、学校、病院、丘の住宅地。子どもと自転車に気をつけて。'] },
  'jp-school-01': { img: 'school', line: ['Where everyone begins', 'だれもが、ここから'], body: ['A full Japanese driving course: S-curve, crank, hill start, level crossing and parking bays.', '日本の教習コースをまるごと。S字、クランク、坂道、踏切、駐車。'] },
};

/** The five maps, one filling the screen at a time. */
function Places() {
  const t = useT();
  const list = [...MAPS].sort((a, b) => Object.keys(PLACES).indexOf(a.id) - Object.keys(PLACES).indexOf(b.id));
  const [at, setAt] = useState(0);
  const [seen, setSeen] = useState([0]);
  const go = (i: number) => {
    setSeen((s) => (s.includes(i) ? s : [...s, i]));
    setAt(i);
  };
  const p = PLACES[list[at].id];
  return (
    <section aria-label={t('Five worlds', '5つの舞台')} className="relative isolate flex min-h-[max(92svh,40rem)] flex-col justify-between overflow-hidden bg-night pt-20 text-white sm:pt-24">
      {seen.map((i) => (
        <img key={i} {...picture(`/img/world/${PLACES[list[i].id]?.img}.jpg`)} alt="" loading="lazy" className={`absolute inset-0 -z-20 h-full w-full object-cover transition-opacity duration-700 motion-reduce:transition-none ${i === at ? 'opacity-100' : 'opacity-0'}`} />
      ))}
      <div className="absolute inset-0 -z-10 bg-[linear-gradient(180deg,#090c1c,rgb(9_12_28/.35)_24%,transparent_45%,rgb(9_12_28/.85)_78%,#090c1c)]" />
      <div className={`${WRAP} w-full`}>
        <h2 className={`${TITLE} text-white!`}>{t('Five worlds', '5つの舞台')}</h2>
      </div>
      <div className={`${WRAP} w-full`}>
        <div aria-live="polite" className="max-w-2xl [text-shadow:0_1px_16px_rgb(7_9_23/.9)]">
          <h3 className="display text-3xl sm:text-5xl">{p && t(...p.line)}</h3>
          <p className="mt-3 text-lg leading-8">{p && t(...p.body)}</p>
        </div>
        <div role="radiogroup" aria-label={t('Choose a place', '場所を選ぶ')} className="mt-10 grid grid-cols-2 border-t border-white/25 lg:grid-cols-5">
          {list.map((m, i) => (
            <button key={m.id} type="button" role="radio" aria-checked={i === at} onClick={() => go(i)} className={`relative py-5 pr-4 text-left text-lg font-bold transition-colors sm:py-7 sm:text-xl before:absolute before:inset-x-0 before:-top-px before:h-1 before:origin-left before:bg-sign-bright before:transition-transform before:duration-500 ${i === at ? 'before:scale-x-100' : 'text-white/75 before:scale-x-0 hover:text-white'}`}>
              {t(m.name, m.nameJa)}
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}

type Kind = 'car' | 'motorbike' | 'bicycle';
const groupOf = (k: string): Kind => (k === 'car' ? 'car' : k === 'bicycle' ? 'bicycle' : 'motorbike');

/** Every vehicle in the game, on the same street in the same light. */
function Showroom() {
  const t = useT();
  const [id, setId] = useState('sports-fr');
  const m = VEHICLES.find((v) => v.id === id)!;
  const kind = groupOf(m.kind);
  const list = VEHICLES.filter((v) => groupOf(v.kind) === kind);
  const i = list.indexOf(m);
  const step = (d: number) => setId(list[(i + d + list.length) % list.length].id);
  const kinds: [Kind, IconName, string][] = [
    ['car', 'car', t('Cars', '自動車')],
    ['motorbike', 'motorbike', t('Motorbikes', 'バイク')],
    ['bicycle', 'bicycle', t('Bicycles', '自転車')],
  ];
  const specs: [string, string | undefined][] = [
    [t('Engine', 'エンジン'), m.engine],
    [t('Power', '最高出力'), m.power],
    [t('Weight', '車重'), m.mass],
  ];
  const arrow = 'flex h-12 w-12 items-center justify-center rounded-full border border-white/40 bg-night/50 text-white transition-colors hover:border-white hover:bg-night/80';
  return (
    <section className="bg-page pt-24 sm:pt-32">
      <div className={`${WRAP} flex flex-wrap items-end justify-between gap-6`}>
        <h2 className={TITLE}>{t(`${VEHICLES.length} ways to go`, `選べる${VEHICLES.length}台`)}</h2>
        <div role="tablist" aria-label={t('Kind of vehicle', '乗り物の種類')} className="flex gap-1 sm:gap-3">
          {kinds.map(([k, icon, label]) => (
            <button key={k} type="button" role="tab" aria-selected={k === kind} onClick={() => setId(k === 'car' ? 'sports-fr' : k === 'bicycle' ? 'ebike' : 'cruiser-1300')} className={`flex items-center gap-2 border-b-4 px-2 py-2.5 font-bold transition-colors sm:px-3 sm:text-lg ${k === kind ? 'border-sign-bright text-ink' : 'border-transparent text-muted hover:text-ink'}`}>
              <Icon name={icon} /> {label}
            </button>
          ))}
        </div>
      </div>
      <div className="relative isolate mt-8 overflow-hidden bg-night text-white">
        <img key={id} {...picture(`/img/showroom/${id}.jpg`)} alt={t(m.name, m.nameJa)} loading="lazy" className="aspect-[4/3] w-full object-cover sm:aspect-[21/9] sm:origin-[0%_70%] sm:scale-[1.17] sm:object-[50%_62%]" />
        <div className="absolute inset-0 -z-0 bg-[linear-gradient(180deg,#090c1c,transparent_16%,transparent_55%,#090c1c)] sm:bg-[linear-gradient(180deg,#090c1c,transparent_16%,transparent_70%,#090c1c),linear-gradient(90deg,rgb(9_12_28/.85),transparent_46%)]" />
        <div className={`${WRAP} relative max-sm:-mt-10 sm:absolute sm:inset-0 sm:flex sm:flex-col sm:justify-center`}>
          <div aria-live="polite" className="max-w-sm xl:max-w-md">
            <h3 className="poster text-5xl sm:text-6xl xl:text-7xl">{t(m.name, m.nameJa)}</h3>
            <p className="mt-3 text-lg leading-7 text-white/90">{t(m.description, m.descriptionJa)}</p>
            <dl className="mt-6 flex flex-wrap gap-x-8 gap-y-3">
              {specs.map(([k, v]) => v && (
                <div key={k}>
                  <dt className="text-sm text-white/70">{k}</dt>
                  <dd className="text-lg font-bold">{v}</dd>
                </div>
              ))}
            </dl>
          </div>
          <div className="mt-7 flex gap-3">
            <button type="button" onClick={() => step(-1)} aria-label={t('Previous vehicle', '前の乗り物')} className={arrow}><Icon name="back" /></button>
            <button type="button" onClick={() => step(1)} aria-label={t('Next vehicle', '次の乗り物')} className={arrow}><Icon name="arrow" /></button>
          </div>
        </div>
      </div>
      <ul className={`${WRAP} no-scrollbar flex gap-3 overflow-x-auto py-5`}>
        {list.map((v) => (
          <li key={v.id} className="shrink-0">
            <button type="button" onClick={() => setId(v.id)} aria-label={t(v.name, v.nameJa)} aria-pressed={v.id === id} className={`block overflow-hidden rounded-md transition-opacity ${v.id === id ? 'ring-3 ring-sign-bright' : 'opacity-60 hover:opacity-100'}`}>
              <img src={`/img/showroom/s/${v.id}.jpg`} alt="" loading="lazy" className="h-16 w-28 object-cover sm:h-20 sm:w-36" />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function More({ to, children }: { to: string; children: ReactNode }) {
  return (
    <Link to={to} className="group inline-flex items-center gap-2 py-2 text-lg font-bold text-ink underline decoration-sign-bright decoration-3 underline-offset-8 hover:decoration-ink">
      {children}
      <Icon name="arrow" className="h-5 w-5 transition-transform group-hover:translate-x-1" />
    </Link>
  );
}

/** You can leave the car and walk. */
function OnFoot() {
  const t = useT();
  return (
    <section className="relative isolate mt-16 flex min-h-[max(90svh,38rem)] items-end overflow-hidden bg-night text-white sm:mt-24 sm:items-center">
      <div className="absolute inset-0 -z-20">
        <Film name="walk" alt={t('The player walking along a city street, with other people on the pavement', '歩行者として大都市の歩道を歩くプレイヤーと、行き交う人々')} className="absolute inset-0 h-full w-full object-cover object-[27%_30%] sm:object-[50%_30%]" />
      </div>
      <div className="absolute inset-0 -z-10 bg-[linear-gradient(180deg,#090c1c,transparent_18%,transparent_35%,rgb(9_12_28/.9)_72%,#090c1c)] sm:bg-[linear-gradient(180deg,#090c1c,transparent_18%,transparent_82%,#090c1c),linear-gradient(270deg,rgb(9_12_28/.92),rgb(9_12_28/.6)_35%,transparent_60%)]" />
      <div className={`${WRAP} w-full py-14`}>
        <div className="sm:ml-auto sm:w-[44%] sm:max-w-xl">
          <h2 className={`${TITLE} text-white!`}>{t('Get out and walk', '降りて、歩こう')}</h2>
          <p className="mt-6 text-lg leading-8 text-white/90 sm:text-xl">
            {t('Park, open the door and carry on as a pedestrian. Follow the pavement, wait for the green man, greet the people you meet. Then see the road from the other side: the cars have to stop for you.', '車をとめてドアを開けたら、ここからは歩行者。歩道を歩き、青信号を待ち、すれ違う人にあいさつ。道路を反対側から見てみましょう。今度は車が止まる番です。')}
          </p>
        </div>
      </div>
    </section>
  );
}

type Sky = 'day' | 'dusk' | 'night' | 'rain' | 'snow';

/** One street, in the light and weather the visitor picks. */
function Skies() {
  const t = useT();
  const [sky, setSky] = useState<Sky>('rain');
  const [seen, setSeen] = useState<Sky[]>(['rain']);
  const skies: [Sky, IconName, string][] = [
    ['day', 'sun', t('Day', '昼')],
    ['dusk', 'sunset', t('Dusk', '夕方')],
    ['night', 'moon', t('Night', '夜')],
    ['rain', 'rain', t('Rain', '雨')],
    ['snow', 'snow', t('Snow', '雪')],
  ];
  return (
    <section className="bg-page py-24 sm:py-32">
      <div className={WRAP}>
        <div className="grid items-end gap-x-14 gap-y-5 lg:grid-cols-2">
          <h2 className={TITLE}>{t('Any hour, any weather', '昼も夜も、雨も雪も')}</h2>
          <p className="max-w-xl text-lg leading-8 sm:text-xl">{t('Rain makes the road longer to stop on. Snow hides the lines. At night you find out what your headlights are for. Pick one and see the same street change.', '雨の日は止まるまでが長く、雪は白線を隠します。夜はライトのありがたさがわかるはず。選ぶと、同じ通りの景色が変わります。')}</p>
        </div>
        <div className="relative mt-10 aspect-[4/3] overflow-hidden rounded-xl bg-night sm:aspect-[2/1]">
          {seen.map((s) => (
            <img key={s} {...picture(`/img/hero/${s}.jpg`)} alt={s === sky ? t('A red coupé on a city avenue, inside MICHI', 'MICHIの大都市に停まる赤いクーペ') : ''} loading="lazy" className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-700 motion-reduce:transition-none ${s === sky ? 'opacity-100' : 'opacity-0'}`} />
          ))}
          <div role="radiogroup" aria-label={t('Light and weather', '時間帯と天気')} className="absolute inset-x-0 bottom-0 flex justify-center gap-1 bg-linear-to-t from-night/90 to-transparent px-2 pt-14 pb-4 text-white sm:gap-2 sm:pb-6">
            {skies.map(([s, icon, label]) => (
              <button
                key={s}
                type="button"
                role="radio"
                aria-checked={s === sky}
                onClick={() => {
                  setSeen((a) => (a.includes(s) ? a : [...a, s]));
                  setSky(s);
                }}
                className={`flex items-center gap-2 rounded-md px-3 py-3 font-bold transition-colors max-sm:flex-col max-sm:gap-1 max-sm:text-sm sm:px-5 ${s === sky ? 'bg-sign' : 'hover:bg-white/15'}`}
              >
                <Icon name={icon} /> {label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

/** The course as the school teaches it: two stages, each ending in a test. */
function School() {
  const t = useT();
  const half = COURSE.findIndex((l) => l.id === 'exam') + 1;
  const stages: [string, typeof COURSE, number][] = [
    [t('Stage 1: the school course', '第1段階：場内コース'), COURSE.slice(0, half), 0],
    [t('Stage 2: public roads', '第2段階：路上教習'), COURSE.slice(half), half],
  ];
  return (
    <section className="bg-panel py-24 sm:py-32">
      <div className={`${WRAP} grid gap-x-16 gap-y-12 lg:grid-cols-[1fr_1.15fr]`}>
        <div>
          <h2 className={TITLE}>{t('From first gear to full licence', 'はじめの一歩から、卒業まで')}</h2>
          <p className="mt-6 max-w-xl text-lg leading-8 sm:text-xl">{t(`${COURSE.length} lessons in the order a Japanese driving school teaches them. Your instructor speaks to you, watches how you drive and tells you what to fix. Then come questions like those of the written test.`, `日本の教習所と同じ順番の${COURSE.length}の教習。教官が声で教え、運転を見て、直すところを伝えます。最後に学科試験のような問題も。`)}</p>
          <img {...picture('/img/world/lesson.jpg')} alt={t('The instructor in the passenger seat', '助手席の教官')} loading="lazy" className="mt-8 aspect-video w-full rounded-xl object-cover" />
          <div className="mt-6"><More to="/docs#lessons">{t('How lessons work', '教習のしくみ')}</More></div>
        </div>
        <div className="grid content-start gap-x-10 gap-y-10 sm:grid-cols-2">
          {stages.map(([title, list, from]) => (
            <div key={title}>
              <h3 className="display border-b-4 border-sign-bright pb-3 text-2xl text-ink">{title}</h3>
              <ol>
                {list.map((l, i) => (
                  <li key={l.id} className={`flex items-baseline gap-4 border-b border-line py-3 ${l.stage === '検定' ? 'font-bold text-accent' : 'text-ink'}`}>
                    <span className="w-6 shrink-0 text-right font-bold text-muted tabular-nums">{from + i + 1}</span>
                    {t(l.title, l.titleJa)}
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

function Life() {
  const t = useT();
  const big: { img: string; title: Pair; body: Pair }[] = [
    { img: 'cross', title: ['Streets full of people', '人が行き交う街'], body: ['Children run out, older people need more time, teenagers look at their phones. Every driver and rider in the traffic is a person too.', '飛び出す子ども、ゆっくり渡る高齢者、スマホを見る10代。走っている車やバイクにも、ちゃんと人が乗っています。'] },
    { img: 'cockpit', title: ['The view from the seat', '運転席からの眺め'], body: ['Right-hand drive, mirrors that really reflect, a back camera, and your own hands on the wheel. Plug in a steering wheel and use it.', '右ハンドル、本当に映るミラー、バックカメラ、ハンドルを握る自分の手。ハンコンをつなげば、そのまま使えます。'] },
  ];
  const small: [IconName, Pair, Pair][] = [
    ['flag', ['Real rules, real fines', '本当のルールと反則金'], ['Every drive starts with ¥2,000,000. Good driving pays; breaking a rule costs the real Japanese fine.', '毎回200万円からスタート。安全運転で増え、違反をすると実際の反則金が引かれます。']],
    ['train', ['Trains and level crossings', '電車と踏切'], ['Shinkansen, JR locals, freight and a steam train, changing as you drive. Bells ring, the barrier falls, and everyone waits.', '新幹線、JRの普通電車、貨物列車、蒸気機関車。警報が鳴り、遮断機が下り、みんなが待ちます。']],
    ['shield', ['The police are watching', '警察が見ている'], ['Hit somebody in town and a patrol car comes after you. If you are arrested, the game is over.', '街で人をはねると、パトカーが追ってきます。逮捕されるとゲームオーバー。']],
    ['work', ['Money, petrol and konbini', 'お金・給油・コンビニ'], ['Drive carefully or take a job to earn yen. Fill up at a petrol station, and walk into a konbini for a snack.', '安全運転や仕事でかせぎ、給油所で給油。コンビニに歩いて入って買い物もできます。']],
    ['sound', ['Engines you can tell apart', '車ごとに違うエンジン音'], ['A three-cylinder kei, a hybrid, a diesel, a V-twin: each has its own voice.', '軽の3気筒、ハイブリッド、ディーゼル、Vツイン。それぞれの声があります。']],
    ['gamepad', ['Play your way', '好きな操作で'], ['Keyboard, game controller, or a steering wheel with pedals.', 'キーボード、ゲームパッド、ペダル付きハンドルコントローラー。']],
  ];
  return (
    <section className="bg-page py-24 sm:py-32">
      <div className={WRAP}>
        <h2 className={`${TITLE} max-w-5xl`}>{t('A world that drives back', '生きている道路')}</h2>
        <div className="mt-12 grid gap-x-8 gap-y-12 lg:grid-cols-2">
          {big.map((b) => (
            <div key={b.img}>
              <img {...picture(`/img/world/${b.img}.jpg`)} alt="" loading="lazy" className="aspect-video w-full rounded-xl object-cover" />
              <h3 className="display mt-6 text-3xl text-ink sm:text-4xl">{t(...b.title)}</h3>
              <p className="mt-3 max-w-xl text-lg leading-8">{t(...b.body)}</p>
            </div>
          ))}
        </div>
        <dl className="mt-16 grid gap-x-10 gap-y-10 sm:grid-cols-2 xl:grid-cols-4">
          {small.map(([icon, title, body]) => (
            <div key={title[0]} className="border-t border-line pt-6">
              <dt className="text-xl font-bold text-ink"><Icon name={icon} className="mb-4 h-8 w-8 text-accent" />{t(...title)}</dt>
              <dd className="mt-2 leading-7">{t(...body)}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-12"><More to="/features">{t('Everything in the game', 'すべての機能を見る')}</More></div>
      </div>
    </section>
  );
}

/** What people ask before they download; search engines get the same words (seo/meta.ts). */
function Questions() {
  const t = useT();
  const lang = useLang();
  return (
    <section id="questions" className="bg-panel py-24 sm:py-32">
      <div className={`${WRAP} grid gap-x-16 gap-y-10 lg:grid-cols-[1fr_1.4fr]`}>
        <h2 className={TITLE}>{t('Good to know', 'よくある質問')}</h2>
        <div className="border-t border-line">
          {QUESTIONS.map(({ q, a }) => (
            <details key={q.en} className="group border-b border-line">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-6 py-5 text-xl font-bold text-ink [&::-webkit-details-marker]:hidden">
                <h3>{q[lang]}</h3>
                <Icon name="arrow" className="h-5 w-5 shrink-0 rotate-90 text-accent transition-transform group-open:-rotate-90" />
              </summary>
              <p className="max-w-2xl pb-6 text-lg leading-8">{a[lang]}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

function Finale() {
  const t = useT();
  return (
    <section className="relative isolate overflow-hidden bg-night text-white">
      <img {...picture('/img/world/end.jpg')} alt="" loading="lazy" className="absolute inset-0 -z-20 h-full w-full object-cover object-[50%_60%]" />
      <div className="absolute inset-0 -z-10 bg-[linear-gradient(180deg,var(--color-night),rgb(7_9_23/.5)_40%,rgb(7_9_23/.6)_70%,var(--color-night))]" />
      <div className={`${WRAP} flex min-h-[max(85svh,36rem)] flex-col items-center justify-center py-24 text-center`}>
        <img src="/img/michi-badge-320.png" alt="" width={320} height={320} loading="lazy" className="h-32 w-32 sm:h-40 sm:w-40" />
        <h2 className="poster mt-6 text-[clamp(3rem,10vw,9rem)]">{t('Your road is waiting', '道は、待っている')}</h2>
        <p className="mt-5 max-w-xl text-lg leading-8 text-white/90 sm:text-xl">{t('Free for Windows and Mac. No account, no adverts, no internet needed while you play.', 'Windows・Macで無料。アカウントも広告もなく、プレイ中のインターネットも不要です。')}</p>
        <div className="mt-9 flex flex-wrap justify-center gap-4">
          <GetGame />
          <Link to="/docs" className="btn btn-line">{t('How to play', '遊び方')}</Link>
        </div>
        <p className="mt-10 max-w-2xl leading-7 text-white/80">
          {t('Open source: read the C++ code, change it, and build your own version.', 'オープンソースです。C++のコードを読んで、変えて、自分の版を作れます。')}{' '}
          <Link to="/developers" className="font-bold text-white underline underline-offset-4">{t('Read more', '詳しく')}</Link>
        </p>
      </div>
    </section>
  );
}

export function LandingPage() {
  return (
    <SiteFrame night>
      <main>
        <Hero />
        <Places />
        <Showroom />
        <OnFoot />
        <Skies />
        <School />
        <Life />
        <Questions />
        <Finale />
      </main>
    </SiteFrame>
  );
}

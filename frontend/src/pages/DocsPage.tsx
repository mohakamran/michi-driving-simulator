import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { CHALLENGES, COURSE, MAPS, RULES, VEHICLES } from '../data';
import { ModelMakers, VehicleGallery } from '../components/ModelCredits';
import { useT } from '../i18n';
import { KeyboardMap } from './site/KeyboardMap';
import { ContentsLayout, Figure, Section, Step, Table, Tip, type Contents } from './site/SiteLayout';

const Key = ({ children }: { children: ReactNode }) => <kbd className="mx-0.5 inline-block min-w-7 rounded-md border border-line bg-raised px-1.5 text-center font-sans text-[0.9em] leading-6 font-semibold text-ink shadow-[0_2px_0_var(--color-line)]">{children}</kbd>;
const Keys = ({ k }: { k: string }) => <>{k.split(' ').map((x) => <Key key={x}>{x}</Key>)}</>;
const Out = ({ to, children }: { to: string; children: ReactNode }) => <a href={to} target="_blank" rel="noreferrer" className="font-semibold text-accent underline">{children}</a>;
const List = ({ children }: { children: ReactNode }) => <ul className="list-disc space-y-2 pl-6">{children}</ul>;

/** How to play, and the Japanese rules the game teaches. Numbers come from the game's own files (src/data/game.json). */
export function DocsPage() {
  const t = useT();
  const yen = (v: number | null) => (v === null ? t('criminal case', '刑事処分') : v < 0 ? '–' : v ? `¥${v.toLocaleString('en')}` : '–');
  const contents: Contents = [
    [t('Start', 'はじめに'), [['first', t('Your first drive', 'はじめての運転')], ['controls', t('Controls', '操作方法')], ['screen', t('Reading the screen', '画面の見かた')], ['wheel', t('Steering wheels', 'ハンコン')]]],
    [t('The game', 'ゲーム'), [['maps', t('Five maps', '5つのマップ')], ['vehicles', t('Vehicles and tyre grip', '乗り物とタイヤ')], ['lessons', t('Lessons and tests', '教習と検定')], ['exam', t('The driving exam', '運転免許試験')], ['startup', t('Start-up routine', '乗車前の確認')], ['jobs', t('Jobs and money', '仕事とお金')], ['petrol', t('Petrol and shops', '給油とお店')], ['foot', t('On foot', '歩行者になる')], ['weather', t('Time and weather', '時間帯と天気')]]],
    [t('On the road', '道路で'), [['signals', t('Signals', '信号')], ['trains', t('Trains and level crossings', '電車と踏切')], ['junctions', t('Junctions', '交差点')], ['situations', t('Road situations', '道路の状況')], ['accidents', t('Accidents', '事故')], ['police', t('The police', '警察')], ['rules', t('Rules and fines', 'ルールと反則金')]]],
    [t('More', 'そのほか'), [['updates', t('Updates', '更新')], ['research', t('Data for research', '研究用データ')], ['tips', t('Driving well', '上手に運転するコツ')], ['limits', t('What the game is not', 'このゲームの限界')]]],
  ];
  const keys: [string, [string, string][]][] = [
    [t('Drive', '運転'), [
      ['W ↑', t('Accelerate', '加速')],
      ['S ↓', t('Brake. When you have stopped, keep holding to reverse', 'ブレーキ。止まってから押し続けると後退')],
      ['A D ← →', t('Steer', 'ハンドル')],
      ['Space', t('Parking brake', '駐車ブレーキ')],
      [', .', t('Gear down, gear up (manual)', 'ギアを下げる・上げる（マニュアル）')],
      ['Backspace', t('Reverse on or off', '後退の切り替え')],
    ]],
    [t('Signals and lights', '合図・ライト'), [
      ['Q E', t('Signal left, signal right', '左の合図・右の合図')],
      ['L', t('Headlights', 'ライト')],
      ['K', t('High beam', 'ハイビーム')],
      ['U', t('Horn or bell', 'クラクション・ベル')],
    ]],
    [t('Look', '見る'), [
      ['Z X G', t('Look left, right, behind', '左・右・後ろを見る')],
      ['C', t('Change the camera (11 views)', 'カメラを変える（11種類）')],
      ['P', t('Parking camera on or off. It switches itself off when you drive on', '駐車用バックカメラ オン・オフ。走り出すと自動で消えます')],
      ['Mouse', t('Drag to look around', 'ドラッグで見回す')],
    ]],
    [t('Car and game', '車・ゲーム'), [
      ['F', t('Get out or in, at 0 km/h; before you drive: seatbelt or helmet', '降りる・乗る（0 km/h）。発進前はシートベルト・ヘルメット')],
      ['I', t('The key: into the lock, then start the engine. Standing still, it turns the engine off', 'キー：差し込んで、エンジンをかける。停車中に押すとエンジンを切る')],
      ['Shift', t('Before you drive: lever to D, or side stand up. With your own clutch: hold it to press the clutch', '発進前：レバーを D に、またはスタンドを払う。クラッチ操作をオンにした場合は、押している間クラッチを切る')],
      ['J', t('Take or give up a job', '仕事を受ける・やめる')],
      ['R', t('Back on the road', '車を道路に戻す')],
      ['T Y', t('Change the time, the weather', '時刻・天気を変える')],
      ['M N', t('Big map, mute', '大きな地図・消音')],
      ['H', t('All keys', '操作一覧')],
      ['E', t('On foot: petrol pump, shop, vending machine, phone, crossing button', '徒歩のとき：給油機・レジ・自販機・電話・押しボタン')],
      ['F12', t('Take a picture', '写真をとる')],
      ['Esc', t('Menu', 'メニュー')],
    ]],
  ];
  const maps: Record<string, [string, string]> = {
    'jp-school-01': [t('The course with S-curve, crank, slope, parking bays and a practice crossing, and a small town around it.', 'S字・クランク・坂道・駐車・練習用踏切のコースと、まわりの小さな町。'), 'school'],
    'jp-urban-01': [t('Shops, a school, a hospital, a flyover and busy main roads.', '商店、学校、病院、立体交差、交通量の多い大通り。'), 'town'],
    'jp-country-01': [t('Rice fields, a local train, slopes and a mountain tunnel.', '田んぼ、ローカル線、坂道、山のトンネル。'), 'country'],
    'jp-city-01': [t('Six-lane avenues with the heaviest traffic, a flyover, buses and crowds.', '交通量が一番多い6車線の大通り、立体交差、バス、人の波。'), 'city'],
    'jp-oldtown-01': [t('An invented old post town in the spirit of the old parts of Fukuoka: wooden merchant houses, a stone-paved highway, storehouses, a shrine, bar streets and food stalls by the river. The lanes are narrow.', '福岡の古い町並みの雰囲気を参考にした架空の宿場町。木造の町家、石畳の旧街道、土蔵、神社、飲み屋街、川べりの屋台。道は狭めです。'), 'old'],
  };
  const order = ['signal_disregard', 'stop_sign', 'pedestrian_obstruction', 'speeding_lt15', 'speeding_15_19', 'speeding_20_24', 'speeding_25_29', 'speeding_30_plus', 'speeding_50_plus', 'railroad_stop', 'railroad_closed'];
  const at = (c: string) => (order.includes(c) ? order.indexOf(c) : 99);
  return (
    <ContentsLayout
      title={t('How to play', '遊び方')}
      intro={t('A step-by-step guide to MICHI: setting up a drive, following the instructor, jobs, trains, the police and reading your results. Use the 日本語 / EN switch to change the language at any time.', 'MICHIの遊び方を順番に説明します。運転の準備、教官の指示、仕事、電車、警察、結果の見かたまで。右上の 日本語 / EN でいつでも言語を切り替えられます。')}
      image="/img/hero/lesson.jpg"
      contents={contents}
    >
      <Section id="first" title={t('Your first drive', 'はじめての運転')}>
        <Step n={1} title={t('Install the game', 'ゲームを入れる')}>
          <p><Link to="/downloads" className="font-semibold text-accent underline">{t('Download MICHI', 'MICHIをダウンロード')}</Link>{t(' for Windows or Mac and open it. You need no account.', 'して開きます（Windows・Mac）。アカウントは不要です。')}</p>
        </Step>
        <Step n={2} title={t('Choose lessons or a free drive', '「教習」か「自由運転」を選ぶ')}>
          <p>{t('Lessons begin at the driving school, with an instructor beside you. In a free drive you choose the map, vehicle, traffic, people, time and weather.', '教習は教習所から、教官と一緒に始まります。自由運転では、マップ・乗り物・交通量・歩行者・時間帯・天気を選べます。')}</p>
        </Step>
        <Step n={3} title={t('Get ready, as in real life', '本物と同じ準備をする')}>
          <p>{t('Every drive begins with the engine off. A picture shows each step and the key for it. Car: seatbelt ', 'どの運転もエンジンが止まった状態から始まります。手順ごとに、絵と使うキーが出ます。車：シートベルト ')}<Keys k="F" />{t(', key ', '、キー ')}<Keys k="I" />{t(', then hold the brake ', '、ブレーキ ')}<Keys k="S" />{t(' and start with ', ' を押したまま始動 ')}<Keys k="I" />{t(', lever to D ', '、D レンジ ')}<Keys k="Shift" />{t(', parking brake ', '、駐車ブレーキ ')}<Keys k="Space" />{t('. Motorbike: helmet, key, engine, side stand, first gear. Bicycle: helmet and stand.', '。バイク：ヘルメット、キー、エンジン、スタンド、1速。自転車：ヘルメットとスタンド。')}</p>
          <p>{t('In a hurry? Enter does it all for you, and Options → Driving switches the steps off. In the first lesson and the exam the full driving-school routine is always marked.', '急ぐときは Enter でまとめて完了。「設定」→「運転」でオフにもできます。最初の教習と免許試験では、教習所の正式な手順がいつも採点されます。')}</p>
          <Figure src="/img/game/ready.jpg" alt={t('Putting on the helmet before riding', '乗る前にヘルメットをかぶる')} />
        </Step>
        <Step n={4} title={t('Drive on the left', '左側を走る')}>
          <p>{t('Press ', '')}<Keys k="W" />{t(' to go, ', ' で加速、')}<Keys k="S" />{t(' to brake, ', ' でブレーキ、')}<Keys k="A D" />{t(' to steer. Signal with ', ' でハンドル。合図は ')}<Keys k="Q E" />{t(' before each turn.', ' で、曲がる前に出します。')}</p>
        </Step>
        <Step n={5} title={t('Stop and look at your result', '終えて結果を見る')}>
          <p>{t('Press ', '')}<Keys k="Esc" />{t(' and choose Finish. You see every mistake, what it cost and how to do it better.', ' を押して「運転を終える」。間違いごとに、減った金額と正しいやり方が出ます。')}</p>
        </Step>
      </Section>

      <Section id="controls" title={t('Controls', '操作方法')}>
        <KeyboardMap keys={{ W: t('Go', '加速'), S: t('Brake', '止まる'), A: t('Left', '左'), D: t('Right', '右'), Q: t('Signal', '合図'), E: t('Signal', '合図'), Z: t('Look', '見る'), X: t('Look', '見る'), G: t('Behind', '後ろ'), C: t('Camera', 'カメラ'), F: t('Get out', '降りる'), J: t('Job', '仕事'), L: t('Lights', 'ライト'), U: t('Horn', 'ホーン'), I: t('Key', 'キー'), P: t('Parking', '駐車'), Space: t('Parking brake', '駐車ブレーキ') }} />
        {keys.map(([h, rows]) => (
          <div key={h}>
            <h3 className="text-xl font-bold text-ink">{h}</h3>
            <Table head={[t('Key', 'キー'), t('What it does', '動作')]} rows={rows.map(([k, d]) => [<Keys k={k} />, d])} />
          </div>
        ))}
        <h3 className="text-xl font-bold text-ink">{t('Game controller', 'ゲームパッド')}</h3>
        <Table
          head={[t('Button', 'ボタン'), t('What it does', '動作')]}
          rows={[
            ['RT / LT', t('Accelerate / brake', '加速・ブレーキ')],
            [t('Left stick', '左スティック'), t('Steer', 'ハンドル')],
            ['LB / RB', t('Signal left / right', '左・右の合図')],
            ['A / B', t('Parking brake / reverse', '駐車ブレーキ・後退')],
            ['X / Y', t('Camera / get out or in', 'カメラ・降りる、乗る')],
            [t('Right stick, pressed', '右スティックを押す'), t('Parking camera', '駐車用バックカメラ')],
            ['LT + A', t('Before you drive: A does each step, with LT held for the brake', '発進前：A で手順を進めます。ブレーキは LT を押したまま')],
          ]}
        />
      </Section>

      <Section id="screen" title={t('Reading the screen', '画面の見かた')}>
        <Figure src="/img/game/town.jpg" alt={t('The screen while driving', '運転中の画面')} />
        <List>
          <li>{t('Top left: your money, and what this drive has won or lost. The green bar fills towards the next reward for a minute of good driving.', '左上：所持金と、この運転での増減。緑のバーが満ちると、1分間の安全運転の報酬がもらえます。')}</li>
          <li>{t('Too much talking? Choose how you are warned: Off, Sound only, Notices only, or Sound and notices. You find it as “Voice and warnings” before a free drive, and under Options → Instructor, separately for free driving and for lessons. Cars, trains, horns and people have their own switches under Options → Sound. Rules and fines count either way.', '声が多いと感じたら、警告の受け取り方を選べます：なし・音声だけ・お知らせだけ・音声とお知らせ。自由走行の前の「教官の声と警告」か、設定 → 教官・ミラーで、自由走行と教習を別々に決められます。車・電車・クラクション・人の声は、設定 → 音で切り替えます。どの設定でも違反と反則金は記録されます。')}</li>
          <li>{t('Top middle: what the instructor says to you. A red box means: act now.', '上中央：教官の言葉。赤い枠は「すぐに行動」の合図です。')}</li>
          <li>{t('Top right: the next signal and how far away it is.', '右上：次の信号と、そこまでの距離。')}</li>
          <li>{t('Press M to open the big map. It shows the whole area with you on it, the roads, railways, level crossings, signals, trains, other traffic and place names. E and Q zoom, the arrow keys move it, M closes it. The drive waits meanwhile.', 'Mキーで大きな地図が開きます。現在地、道路、線路、踏切、信号、電車、ほかの車、場所の名前がすべて見えます。EとQで拡大・縮小、矢印キーで移動、もう一度Mで閉じます。見ている間、運転は止まっています。')}</li>
          <li>{t('Bottom left: the map. The black and white line is the railway, a coloured bar is a train, a blinking red and blue dot is the police.', '左下：地図。白黒の線は線路、色のついた棒は電車、赤と青に光る点は警察です。')}</li>
          <li>{t('Bottom right: speed, gear and the speed limit. The limit flashes when you are too fast.', '右下：速度・ギア・制限速度。速すぎると標識が点滅します。')}</li>
        </List>
        <Figure src="/img/game/map.jpg" alt={t('The big map of the driving school, opened with M', 'Mキーで開く大きな地図（教習所）')} />
      </Section>

      <Section id="wheel" title={t('Steering wheels', 'ハンコン')}>
        <p>{t('Logitech, Fanatec, Thrustmaster, MOZA and HORI wheels are recognised by name; any other USB wheel can be set up by hand. Go to Options → Steering wheel and follow four steps: turn it, press each pedal, then choose your buttons.', 'ロジクール・Fanatec・Thrustmaster・MOZA・HORI のハンコンは自動で認識します。ほかのUSBハンコンも手動で登録できます。「設定」→「ハンドル」で、回す・ペダルを踏む・ボタンを選ぶ、の4ステップです。')}</p>
        <h3 className="text-xl font-bold text-ink">{t('Your own clutch', '自分でクラッチを操作する')}</h3>
        <p>{t('With a manual gearbox you can work the clutch yourself: Options → Driving → Clutch. Use the third pedal (Options → Steering wheel → Set up pedals → Set up the clutch pedal), or hold Shift. Let it out without enough gas, or stop in gear, and the engine stalls: clutch in, then I. The first lesson and the exam keep the automatic clutch.', 'マニュアル車では、クラッチを自分で操作できます（「設定」→「運転」→「クラッチ操作」）。3つ目のペダル（「設定」→「ハンドル」→「ペダルとボタンを登録」→「クラッチペダルを登録」）か、Shift を押したままで操作します。アクセルが足りないままつないだり、ギアを入れたまま止まるとエンストします。クラッチを切って I でかけ直します。最初の教習と免許試験では自動のままです。')}</p>
        <h3 className="text-xl font-bold text-ink">{t('Head tracking, dashboards, motion seats', 'ヘッドトラッキング・外部メーター・モーション機器')}</h3>
        <p>{t('All of these are off until you switch them on in Options → Driving, and they stay on your own computer.', 'どれも「設定」→「運転」でオンにするまで動きません。データはお使いのコンピューターの中だけでやり取りします。')}</p>
        <Table
          head={[t('Hardware', '機器'), t('How to connect it', 'つなぎ方')]}
          rows={[
            [t('Head tracker, or a webcam with OpenTrack', 'ヘッドトラッカー、または OpenTrack とウェブカメラ'), t('In OpenTrack choose the output “UDP over network”, address 127.0.0.1, port 4242. Turn your head and the driver looks there. If left and right are swapped, choose “On, the other way round”.', 'OpenTrack の出力を「UDP over network」、アドレス 127.0.0.1、ポート 4242 に。頭を向けた方向を見ます。左右が逆なら「オン（左右逆）」を選びます。')],
            [t('Dashboards and displays', '外部メーター・ディスプレイ'), t('OutGauge data on port 4444: speed, revs, gear, fuel, lamps, pedals.', 'OutGauge 形式、ポート 4444：速度・回転数・ギア・燃料・ランプ・ペダル。')],
            [t('Motion seats and platforms', 'モーションシート・プラットフォーム'), t('OutSim data on port 4123: acceleration, speed, tilt, position.', 'OutSim 形式、ポート 4123：加速度・速度・傾き・位置。')],
            [t('Controller', 'コントローラー'), t('It shakes at kerbs, crashes, skids and when the engine starts.', '縁石・衝突・スリップ・始動で振動します。')],
          ]}
        />
        <Tip>{t('These connections are tested with our own test programs, not yet with every real device.', 'これらの接続は試験用プログラムで確認しています。実機すべてでは試していません。')}</Tip>
        <Tip>{t('The wheel code has been tested with simulated wheels, not yet with every real model. Please tell us if yours behaves oddly.', 'ハンコンの動作は模擬信号で確認しています。実機すべてでは試していません。動きがおかしいときは、お知らせください。')}</Tip>
      </Section>

      <Section id="maps" title={t('Five maps', '5つのマップ')}>
        <div className="grid gap-6 sm:grid-cols-2">
          {MAPS.map((m) => (
            <figure key={m.id}>
              <img src={`/img/world/${maps[m.id][1]}.jpg`} alt="" loading="lazy" className="aspect-video w-full rounded-lg object-cover" />
              <figcaption className="mt-3 leading-7">
                <strong className="block text-lg text-ink">{t(m.name, m.nameJa)}</strong>
                {maps[m.id][0]}
              </figcaption>
            </figure>
          ))}
        </div>
        <Table
          head={[t('Map', 'マップ'), t('Buildings', '建物'), t('Junctions with signals', '信号のある交差点'), t('Level crossings', '踏切')]}
          rows={MAPS.map((m) => [t(m.name, m.nameJa), m.buildings, m.signals, m.crossings])}
        />
      </Section>

      <Section id="vehicles" title={t('Vehicles and tyre grip', '乗り物とタイヤ')}>
        <p>{t(`There are ${VEHICLES.length} vehicles. Each has its own weight, power, turning circle and tyres. “Grip” says how hard the tyres hold on a dry road: with 1.00 you can brake about as hard as gravity pulls. Rain takes away about a quarter of it, snow more than half.`, `乗り物は${VEHICLES.length}台。重さ・力・曲がりやすさ・タイヤがそれぞれ違います。「グリップ」は乾いた路面でのタイヤの粘りです。1.00なら、重力と同じくらい強く止まれます。雨では約4分の1、雪では半分以上が失われます。`)}</p>
        <Table
          head={[t('Vehicle', '乗り物'), t('Kind', '種類'), t('Engine', 'エンジン'), t('Weight', '重さ'), t('Grip', 'グリップ')]}
          rows={VEHICLES.map((v) => [t(v.name, v.nameJa), t(v.category.replace(/ \(.*/, ''), v.categoryJa.replace(/（.*/, '')), v.engine, v.mass, v.grip.toFixed(2)])}
        />
        <VehicleGallery />
        <ModelMakers />
        <List>
          <li>{t('Big motorbikes pull away gently and turn tightly at walking pace. At speed they lean, so slow down before the bend, not in it.', '大型バイクは穏やかに発進し、低速では小回りがききます。速度があると車体が傾くので、カーブの手前で減速しましょう。')}</li>
          <li>{t('A scooter (原付) may not go faster than 30 km/h.', '原付の最高速度は時速30キロです。')}</li>
          <li>{t('Paint costs money. You earn it with jobs.', '塗装にはお金がかかります。仕事でかせぎましょう。')}</li>
        </List>
      </Section>

      <Section id="lessons" title={t('Lessons and tests', '教習と検定')}>
        <p>{t(`The ${COURSE.length} lessons follow the order of a Japanese driving school. The instructor explains, watches, and tells you at once what went wrong and what to do instead. After a lesson come true-or-false questions, as in the written test.`, `${COURSE.length}の教習は、日本の教習所と同じ順番です。教官が説明し、運転を見て、間違いと直し方をその場で伝えます。教習のあとは、学科試験と同じ○×問題です。`)}</p>
        <Table head={['', t('Lesson', '教習'), t('What you practise', '内容')]} rows={COURSE.map((l, i) => [i + 1, t(l.title, l.titleJa), t(l.summary, l.summaryJa)])} />
        <h3 className="text-xl font-bold text-ink">{t('Challenges', 'チャレンジ')}</h3>
        <p>{t('In some of them you drive between shops, temples, stations and harbours. A blue sign shows the next turn and how far it is, the way is blue on the round map, and it is a little different each time.', 'お店・お寺・駅・港などを回るチャレンジもあります。次に曲がる方向と距離は青い案内板に、道順は丸い地図に青で表示されます。道順は毎回少し変わります。')}</p>
        <p>{CHALLENGES.map((l) => t(l.title, l.titleJa)).join(t(', ', '、'))}{t('.', '。')}</p>
      </Section>

      <Section id="exam" title={t('The driving exam', '運転免許試験')}>
        <Figure src="/img/game/exam.jpg" alt={t('The start page of the driving exam', '運転免許試験の開始画面')} />
        <p>{t('Menu → EXAM. Choose one of the five maps, a car or a motorbike, the gearbox and the weather. The marks follow the driving test of the Japanese police.', 'メニュー →「免許試験」。5つのマップ、車またはバイク、変速機、天気を選びます。採点は、日本の警察の技能試験の基準にならっています。')}</p>
        <ol className="list-decimal space-y-2 pl-6">
          <li>{t('Get ready: look round, belt (helmet on a motorbike), brake, engine, gear, parking brake, signal. The order is marked, and nobody tells you which step is next.', '発進の準備：周囲の確認、シートベルト（バイクはヘルメット）、ブレーキ、エンジン、ギア、駐車ブレーキ、合図。順番も採点され、次の手順は教えてもらえません。')}</li>
          <li>{t('Drive where the examiner sends you, for about five minutes (12 at most). On the way you pull in at the kerb and move off again. The route is different each time, and you cannot leave the car.', '試験官の指示する場所へ約5分走ります（最長12分）。途中で路肩への停車と発進もします。道順は毎回違い、途中で車を降りることはできません。')}</li>
          <li>{t('Answer 20 theory questions with four answers each, many with a road sign. They are drawn from more than 100, and the ones you had last time do not come back at once.', '4択の学科問題を20問。標識の問題もあります。100問以上から選ばれ、前回出た問題はすぐには出ません。')}</li>
        </ol>
        <Table
          head={[t('Part', '試験'), t('To pass', '合格の基準')]}
          rows={[
            [t('Practical', '技能'), t('70 of 100 points. Marks are taken off for no signal, no look over the shoulder, speed, too little distance, harsh braking, touching the kerb and more.', '100点中70点以上。合図・安全確認の忘れ、速度、車間距離、急ブレーキ、縁石への接触などで減点。')],
            [t('Ends at once', 'その場で中止'), t('A red light, no stop at 止まれ or a level crossing, not giving way to people, the wrong side of the road, a crash.', '信号無視、一時不停止、踏切不停止、横断者の保護違反、右側通行、接触事故。')],
            [t('Theory', '学科'), t('18 of 20 right (90 %)', '20問中18問以上（90％）')],
          ]}
        />
        <p>{t('At the end you see every deduction and the right answer to every question you missed. Pass both parts, type your name and save a certificate as a PDF in “MICHI Data”. It is a certificate from a game, not a driving licence.', '最後に、すべての減点と、間違えた問題の正解が表示されます。両方に合格したら、名前を入れて合格証をPDFで「MICHI Data」に保存できます。これはゲームの合格証で、運転免許ではありません。')}</p>
      </Section>

      <Section id="startup" title={t('Start-up routine (乗車前の確認)', '乗車前の確認')}>
        <Figure src="/img/game/startup.jpg" alt={t('The start-up checklist', '発進手順のチェックリスト')} />
        <p>{t('The first lesson starts parked with the engine off. The instructor shows the steps as a checklist. Do them in order:', '最初の教習は、駐車してエンジンが止まった状態から始まります。教官が手順を一覧で示します。順番に行いましょう。')}</p>
        <ol className="list-decimal space-y-2 pl-6">
          <li>{t('Look all round: left (Z), right (X), behind (G).', '周囲を見る：左（Z）・右（X）・後ろ（G）。')}</li>
          <li>{t('Fasten your seatbelt (F).', 'シートベルトを締める（F）。')}</li>
          <li>{t('Press and hold the brake (S).', 'ブレーキを踏み続ける（S）。')}</li>
          <li>{t('Start the engine (I).', 'エンジンをかける（I）。')}</li>
          <li>{t('Shift from P to D (Shift).', 'PからDへ（Shift）。')}</li>
          <li>{t('Release the parking brake (Space).', '駐車ブレーキを解除（Space）。')}</li>
          <li>{t('Signal right (E), then look over your right shoulder (X).', '右の合図（E）を出し、右後ろを目で確認（X）。')}</li>
          <li>{t('Release the brake and pull away gently (W).', 'ブレーキを離し、ゆっくり発進（W）。')}</li>
        </ol>
        <p>{t('Press Enter to let the instructor do it for you.', 'Enter を押すと、教官が代わりに行います。')}</p>
      </Section>

      <Section id="jobs" title={t('Jobs and money', '仕事とお金')}>
        <p>{t('Every drive begins with at least ¥2,000,000: if you have less, it is filled up; if you have earned more, you keep it. Good driving adds to it, and every rule you break takes from it. There are no points.', 'どの運転も所持金200万円以上から始まります。足りなければ200万円まで補充され、多く稼いだ分はそのまま残ります。安全運転で増え、違反をすると減ります。点数はありません。')}</p>
        <Table
          head={[t('What you do', '行動'), t('Money', 'お金')]}
          rows={[
            [t('A good act: a full stop at 止まれ or a level crossing, waiting at a red light, giving way to people at a crossing', '良い運転：止まれや踏切での一時停止、赤信号での停止、横断歩道で歩行者にゆずる'), '+¥5,000'],
            [t('One minute of driving without a mistake', '1分間、ミスのない運転'), t('+¥10,000 (¥15,000 after a snack or a drink)', '+10,000円（飲食の後は15,000円）')],
            [t('A job done', '仕事の完了'), t('about +¥5,000 to ¥30,000', '約5,000〜30,000円')],
            [t('A rule broken', '違反'), t('− the real Japanese fine', '日本の実際の反則金を引く')],
            [t('Damage to your vehicle', '車の損傷'), t('− the repairs', '修理代を引く')],
          ]}
        />
        <p>{t('The minute starts again after a mistake, and standing still does not count. The same place pays again after a minute. Lessons and challenges pay and cost money too; the exam does not.', 'ミスをすると1分間は最初から数え直しです。止まっている時間は数えません。同じ場所の報酬は1分後からです。教習とチャレンジでもお金は増減しますが、免許試験では変わりません。')}</p>
        <p>{t('You can get out and buy things only in a free drive. In lessons, challenges and the exam you stay in the vehicle.', '車を降りたり買い物をしたりできるのは自由運転だけです。教習・チャレンジ・免許試験では降りられません。')}</p>
        <p>{t('In a free drive, somebody offers you work now and then: take a passenger, a parcel or medicine across the map. Press ', '自由運転では、ときどき仕事の依頼が来ます。乗客・荷物・薬を届けましょう。受けるときは ')}<Keys k="J" />{t(' to accept, then follow the marker. Gentle, lawful driving earns a tip.', ' を押し、目印へ向かいます。ていねいで違反のない運転にはチップが出ます。')}</p>
      </Section>

      <Section id="petrol" title={t('Petrol and shops', '給油とお店')}>
        <p>{t('In a free drive, cars and motorbikes need petrol. The gauge is at the top left, and a full tank lasts about 20 km. Lessons and bicycles need none.', '自由運転では、車とバイクに燃料が必要です。残量は左上に表示され、満タンで約20km走れます。教習と自転車には必要ありません。')}</p>
        <List>
          <li>{t('When fuel is running low, the game tells you and shows the way to the nearest petrol station. Every map has at least two; the big map (M) shows them in red.', '残りが少なくなるとお知らせが出て、いちばん近い給油所への目印が表示されます。どのマップにも2か所以上あり、大きな地図（M）に赤で表示されます。')}</li>
          <li>{t('Stop right beside a pump and press F to get out. Walk to the pump, press E and choose: ¥1,000, ¥2,000, ¥3,000 or a full tank. Prices differ from station to station. When it is finished, get back in with F.', '給油機のすぐ横に止まり、Fで降ります。給油機の前でEを押し、1,000円・2,000円・3,000円・満タンから選びます。値段は給油所ごとに違います。終わったらFで車に戻りましょう。')}</li>
          <li>{t('If the tank runs dry on the road, the drive is over. Your next drive starts with at least a quarter of a tank.', '道路で燃料がなくなると、ゲーム終了です。次の運転は、少なくとも4分の1入った状態で始まります。')}</li>
          <li>{t('Convenience stores (konbini) are open: walk in, go to the till and press E. Vending machines work the same way. A snack or a drink keeps you fresh for a few minutes, and each minute of good driving then pays ¥15,000.', 'コンビニには歩いて入れます。レジの前でEを押すと買い物ができます。自動販売機も同じです。飲み物や軽食で数分間元気になり、その間は1分間の安全運転の報酬が15,000円になります。')}</li>
          <li>{t('From a phone booth you can ask for a job (¥10) or call the road service, which brings petrol to your vehicle (¥3,000).', '公衆電話では、仕事をたのんだり（10円）、ロードサービスに燃料を届けてもらったり（3,000円）できます。')}</li>
          <li>{t('No money, no shopping: drive well or take a job first.', 'お金がないと買えません。まずは安全運転や仕事でかせぎましょう。')}</li>
        </List>
        <Figure src="/img/game/petrol.jpg" alt={t('Paying at a petrol pump', '給油機の前で支払う')} />
        <Figure src="/img/game/konbini.jpg" alt={t('A convenience store with an open door', '入口の開いたコンビニ')} />
      </Section>

      <Section id="foot" title={t('On foot', '歩行者になる')}>
        <Figure src="/img/film/walk.jpg" alt={t('Walking in the city', '街を歩く')} />
        <p>{t('Stop completely, press ', '完全に止まって ')}<Keys k="F" />{t(' and walk. Now the rules for walkers apply: use the pavement and the crossings, and wait for the green man. At a crossing with signals, stand at the kerb and press E: the yellow button lights up (おまち下さい) and green comes sooner, once the cars have had their turn. Other people press it as well. C changes between the view from behind and your own eyes. Cars and riders stop for you, but look first. Park where parking is allowed, or you will be fined for leaving the car.', ' を押すと歩けます。ここからは歩行者のルールです。歩道と横断歩道を使い、青信号を待ちましょう。信号のある横断歩道では、歩道の端でEキーを押します。黄色いボタンが光り（おまち下さい）、車の番が終わると早めに青になります。ほかの歩行者も押します。Cキーで、後ろからの視点と自分の目の視点が切り替わります。車は止まってくれますが、まず確認を。駐車できない場所で車を離れると、放置駐車の反則金です。')}</p>
        <p>{t('Every map has footbridges (歩道橋). Walk to the foot of the stairs, go up, over the road and down on the other side. Other people use them too, and no signal keeps you waiting.', 'どのマップにも歩道橋があります。階段の下まで歩き、上って道路の上を渡り、反対側へ下ります。ほかの歩行者も使います。信号を待つ必要はありません。')}</p>
        <Figure src="/img/game/footbridge.jpg" alt={t('A blue footbridge over a main road', '大通りに架かる青い歩道橋')} />
      </Section>

      <Section id="weather" title={t('Time and weather', '時間帯と天気')}>
        <p>{t('Morning, midday, afternoon, dusk and night; sunny, cloudy, rain, storm, fog and snow, on every map. Choose them before a free drive, in Options → Weather, or with T and Y while you drive. They stay as you chose them. If you like surprises, set “While you play” to let the weather, the hour or both change by themselves. The game tells you when to switch your lights on. In rain keep twice the distance; in snow brake early and gently. Lights are compulsory from sunset, in fog and in heavy rain; dip the high beam when somebody comes towards you.', '時間帯は朝・昼・午後・夕暮れ・夜、天気は晴れ・くもり・雨・嵐・霧・雪。すべてのマップで使えます。自由運転の前、「設定 → 天気」、または運転中のT・Yキーで選びます。選んだ天気と時刻は、そのまま変わりません。変化を楽しみたいときは「プレイ中の変化」で、天気・時刻・その両方を自動で変えることもできます。ライトが必要なときはお知らせします。雨の日は車間を2倍に、雪の日は早めにやさしくブレーキを。日没後・霧・強い雨ではライトが必要です。対向車が来たらハイビームを下げましょう。')}</p>
        <p>{t('A storm brings heavy rain, lightning, thunder and gusts that push your vehicle to the side. The road gets slippery little by little and needs a while to dry.', '嵐では、強い雨と雷に加えて、突風で車が横に流されます。路面は少しずつすべりやすくなり、乾くまで時間がかかります。')}</p>
        <Figure src="/img/game/storm.jpg" alt={t('A storm in town', '街の嵐')} />
      </Section>

      <Section id="signals" title={t('Signals', '信号')}>
        <Table
          head={[t('You see', '表示'), t('It means', '意味')]}
          rows={[
            [t('Green', '青'), t('You may go, if the way is clear. Never enter a junction you cannot leave.', '安全なら進めます。先がつまっているときは入ってはいけません。')],
            [t('Yellow', '黄'), t('Stop, unless you are too close to stop safely.', '止まれ。安全に止まれないときだけ進めます。')],
            [t('Red', '赤'), t('Stop at the line. In Japan you may not turn left on red.', '停止線で止まります。左折もできません。')],
            [t('Red with a green arrow', '赤と青矢印'), t('You may go only where the arrow points.', '矢印の方向にだけ進めます。')],
          ]}
        />
        <List>
          <li>{t('Signals have three, four, five or six lamps, as in Japan. Of the 130 junctions with signals, 74 have the three round lamps only, 20 have one arrow (→) under them, and 36 have two or three arrows (← ↑ →). The lamps are made of LED dots, and in the countryside the signals stand upright, as in snowy parts of Japan. While the round lamp is red, a lit arrow lets you go that way only. The right arrow ends with yellow: then stop. The signal display at the top right shows the lit arrows too.', '日本と同じように、信号機には3灯・4灯・5灯・6灯があります。信号のある交差点130か所のうち、74か所は丸い3灯だけ、20か所はその下に右折矢印（→）が1つ、36か所は矢印が2つか3つ（← ↑ →）。灯はLEDの粒でできていて、田舎では雪国のような縦型です。丸い灯が赤でも、光った矢印の方向にだけ進めます。右折矢印は黄色で終わります。黄色になったら止まりましょう。右上の信号表示にも、光っている矢印が出ます。')}</li>
          <li>{t('At one or two busy junctions all cars stop together, and people cross in every direction at once (歩車分離式). The green man there is not for you.', '人の多い1〜2か所の交差点は歩車分離式です。すべての車が止まり、歩行者が一斉に渡ります。その青は車のためのものではありません。')}</li>
          <li>{t('Roads that cross each other are never green for cars at the same time.', '交差する道路の車の信号が、同時に青になることはありません。')}</li>
        </List>
      </Section>

      <Section id="trains" title={t('Trains and level crossings', '電車と踏切')}>
        <Figure src="/img/world/train.jpg" alt={t('A Shinkansen at a closed level crossing', '遮断機が下りた踏切と新幹線')} />
        <p>{t('Every map has three separate railways with six tracks. Each is a closed loop with a shape and a place of its own; they never cross each other, connecting tracks join them into one network, and the trains never stop coming. In the town and the city some lines run on bridges above the roads and some on the ground; in the countryside and at the driving school they run on the ground. You meet Shinkansen (white, green and red), JR local trains in the colours of their lines, a limited express, freight trains, small railcars and a steam train. They are long, up to 16 carriages or about 320 m, and they change while you drive: a train that is far behind you is replaced by another kind. About 20 seconds before the train, the bell rings and the red lamps flash; then the barriers fall. Everybody waits. When the train has passed, the barriers open, unless another one is close behind.', 'どのマップにも、独立した3つの路線、合わせて6本の線路があります。それぞれ形も場所も違う環状線で、互いに交わらず、連絡線で一つにつながり、電車はいつも走り続けます。町と都市では道路の上の高架を走る路線と地上を走る路線があり、田舎と教習所では地上を走ります。新幹線（白・緑・赤）、路線の色をしたJRの普通電車、特急、貨物列車、小さな気動車、蒸気機関車。長いものは16両、約320 mあります。運転中にも、遠くの電車が別の種類に入れ替わります。電車が来る約20秒前に警報が鳴り、赤い灯が点滅し、遮断機が下ります。みんなが待ち、電車が通り過ぎると開きます。次の電車が近いときは閉まったままです。')}</p>
        <List>
          <li>{t('Stop before every level crossing, even when it is open. Look and listen, then go.', '開いていても、踏切の前では必ず一時停止。目と耳で確かめてから渡ります。')}</li>
          <li>{t('Go only when there is room for your car on the other side.', '向こう側に自分の車が入るすき間があるときだけ進みます。')}</li>
          <li>{t('Once the bell rings, do not enter.', '警報が鳴ったら、入ってはいけません。')}</li>
          <li>{t('The barriers are solid. Slowly, they stop your car. Fast, they break, damage the car and cost you money, and the train is still coming.', '遮断棒は本物の障害物です。ゆっくりなら車は止まり、速いと棒が折れて車が傷つき、お金も減ります。電車はそのまま来ます。')}</li>
          <li>{t('Trapped inside? Drive on through the barrier; it gives way.', '閉じ込められたら、遮断棒を車で押して出ます。')}</li>
          <li>{t('The train brakes if you stand on the track, but it needs a long way to stop. If it hits you, in the car or on foot, you do not survive: the screen goes black, tells you why, and the game starts again.', '線路上に車がいると電車はブレーキをかけますが、すぐには止まれません。ぶつかると、車でも徒歩でも助かりません。画面が真っ黒になり、原因が示され、最初からやり直しになります。')}</li>
        </List>
      </Section>

      <Section id="junctions" title={t('Junctions', '交差点')}>
        <List>
          <li>{t('Signal 30 m before you turn. Move to the left early for a left turn, to the centre line for a right turn.', '曲がる30メートル手前で合図。左折は早めに左へ、右折は中央線へ寄ります。')}</li>
          <li>{t('Turning right: let oncoming traffic go first. Turning left: look for bicycles beside you.', '右折は対向車が先。左折は横の自転車に注意します。')}</li>
          <li>{t('止まれ: stop completely at the line, every time.', '「止まれ」では、毎回停止線で完全に止まります。')}</li>
          <li>{t('When somebody waits at a crossing without signals, stop for them.', '信号のない横断歩道で待つ人がいたら、止まります。')}</li>
        </List>
      </Section>

      <Section id="situations" title={t('Road situations', '道路の状況')}>
        <Table
          head={[t('What happens', '起こること'), t('What to do', 'どうするか')]}
          rows={[
            [t('A vehicle has broken down at the kerb, hazard lights on', '故障車がハザードをつけて止まっている'), t('Let oncoming traffic pass, signal right, go round slowly with room to spare.', '対向車を先に行かせ、右の合図を出し、間をあけてゆっくり通ります。')],
            [t('Roadworks with cones and barriers', 'コーンやバリケードのある工事'), t('Slow down early and keep clear of them.', '早めに減速し、離れて通ります。')],
            [t('A bicycle in front of you', '前を走る自転車'), t('Leave a metre or more, or stay behind.', '1メートル以上あけるか、後ろで待ちます。')],
            [t('A bus at its stop', 'バス停のバス'), t('Wait, or pass slowly: people may step out.', '待つか、ゆっくり通ります。人が出てくることがあります。')],
            [t('Heavy traffic on the main roads', '大通りの渋滞'), t('Keep your distance and never stop inside a junction.', '車間をとり、交差点の中では止まりません。')],
            [t('Children, older people, someone on a phone', '子ども・高齢者・スマホを見る人'), t('Slow down and expect them to step out.', '速度を落とし、飛び出しに備えます。')],
            [t('Slopes and flyovers', '坂道・立体交差'), t('Hold the car with the brake when you start uphill; use a low gear downhill.', '坂道発進ではブレーキで車を支え、下り坂では低いギアを使います。')],
          ]}
        />
      </Section>

      <Section id="accidents" title={t('Accidents', '事故')}>
        <p>{t('Most crashes only damage the vehicle: it dents, pulls to one side and costs you money. Some cannot be survived, as in real life: a train; a crash in a car that stops you from 70 km/h or more at once; from 45 km/h on a motorbike or a bicycle; or a vehicle that hits you on foot at 30 km/h or more. Then the screen goes black and shows what happened and how to avoid it. After that the drive starts again.', 'ほとんどの衝突では、車が壊れるだけです。へこみ、まっすぐ走らなくなり、お金もかかります。しかし現実と同じように、助からない事故もあります。電車との衝突、車で時速70キロ以上から一気に止まる衝突、バイクや自転車では時速45キロ以上、歩いているときに時速30キロ以上の車にはねられた場合です。画面は真っ黒になり、何が起き、どうすれば防げたかが示され、最初からやり直しになります。')}</p>
      </Section>

      <Section id="police" title={t('The police', '警察')}>
        <Figure src="/img/world/police.jpg" alt={t('A patrol car with its red lights on', '赤色灯をつけたパトカー')} />
        <p>{t('In the town, the countryside and the city, the police come if you kill or badly hurt somebody. A patrol car follows you with its siren on, and other drivers make room for it. Pull over to the left and stop. When you are arrested, the game is over. Running away only makes it worse.', '町・田舎・大都市で人をはねると、警察が来ます。パトカーがサイレンを鳴らして追い、ほかの車は道をあけます。左に寄せて止まりましょう。逮捕されるとゲームオーバー。逃げると、さらに重くなります。')}</p>
        <p>{t('There are no police on the driving-school map: mistakes there are for learning.', '教習所のマップに警察はいません。失敗して学ぶ場所です。')}</p>
      </Section>

      <Section id="rules" title={t('Rules and fines', 'ルールと反則金')}>
        <p>{t('These are the fines the game takes from your money. They follow the lists published by the Tokyo police (as of 1 April 2026) and, for bicycles, the ticket system that began on 1 April 2026.', '所持金から引かれる反則金です。警視庁が公表している一覧（2026年4月1日現在）と、2026年4月1日に始まった自転車の青切符制度に基づいています。')}</p>
        <Table
          head={[t('Violation', '違反'), t('Car', '普通車'), t('Motorcycle', '二輪車'), t('Scooter', '原付'), t('Bicycle', '自転車')]}
          rows={[...RULES].sort((a, b) => at(a.code) - at(b.code)).filter((r) => r.code !== 'cycle_sidewalk').map((r) => [t(r.name, r.nameJa), ...r.fines.map(yen)])}
        />
        <p className="text-[0.95rem] text-muted">{t('Cycling too fast on the pavement costs ¥3,000. “–” means: not counted for that vehicle. Criminal cases have no fixed fine, so the game takes a sum of its own: ¥500,000 for hurting somebody, ¥100,000 for 50 km/h or more over the limit, ¥80,000 for 30 km/h or more. Crossing on red on foot costs ¥5,000.', '自転車で歩道を速く走ると3,000円です。「–」はその乗り物では対象外です。刑事処分には定額の反則金がないため、ゲームでは独自の金額を引きます：人身事故50万円、50km/h以上の速度超過10万円、30km/h以上8万円。歩行中の信号無視は5,000円です。')}</p>
        <Tip>{t('New since 1 September 2026: roads without a centre line and without a sign have a limit of 30 km/h.', '2026年9月1日から：中央線も標識もない道路の最高速度は、時速30キロになりました。')}</Tip>
        <p>{t('Sources: ', '出典：')}<Out to="https://www.keishicho.metro.tokyo.lg.jp/menkyo/torishimari/tetsuzuki/hansoku.html">{t('Tokyo police, fines', '警視庁・反則金一覧')}</Out>{t(', ', '、')}<Out to="https://www.keishicho.metro.tokyo.lg.jp/menkyo/torishimari/gyosei/seido/tensu.html">{t('points', '点数一覧')}</Out>{t(', ', '、')}<Out to="https://www.npa.go.jp/bureau/traffic/bicycle/portal/system.html">{t('National Police Agency, bicycles', '警察庁・自転車')}</Out>{t(', ', '、')}<Out to="https://www.keishicho.metro.tokyo.lg.jp/kotsu/doro/Residential_roads.html">{t('30 km/h roads', '生活道路の30キロ')}</Out>{t('.', '。')}</p>
      </Section>

      <Section id="updates" title={t('Updates', '更新')}>
        <p>{t('Press CHECK FOR UPDATES in the main menu or in Options. The game asks this website for the newest version for your computer.', 'メインメニューか設定の「更新を確認」を押すと、お使いのパソコン用の最新バージョンをこのサイトに確認します。')}</p>
        <ul className="list-disc space-y-2 pl-6">
          <li>{t('“MICHI is up to date”: you have the newest version, and there is nothing to do.', '「MICHI は最新です」：最新バージョンです。何もする必要はありません。')}</li>
          <li>{t('A new version: the download starts, and a bar shows how far it is. You can play on meanwhile, or press Cancel. Then press Restart and update: the game closes, updates and opens again.', '新しいバージョンがあるとき：ダウンロードが始まり、進み具合がバーで表示されます。その間も遊べます。中止もできます。終わったら「再起動して更新」を押すと、ゲームが閉じ、更新されてまた開きます。')}</li>
          <li>{t('Your money, lessons, exams and settings stay.', 'お金・教習・試験・設定はそのまま残ります。')}</li>
          <li>{t('On a Mac, move MICHI into Applications first. Started from the download window, the game cannot replace itself and shows you what to do.', 'Macでは、先に MICHI を「アプリケーション」に入れてください。ダウンロードしたウィンドウから直接開いた場合は自動で更新できないため、手順が表示されます。')}</li>
          <li>{t('The game goes online only when you press this button. It sends nothing about you.', 'ゲームがインターネットにつながるのは、このボタンを押したときだけです。あなたの情報は送りません。')}</li>
        </ul>
      </Section>

      <Section id="research" title={t('Data for research', '研究用データ')}>
        <Figure src="/img/game/data.jpg" alt={t('The game asks for a name and saves CSV, PDF or both', '名前を入れて、CSV・PDF・両方で保存する画面')} />
        <p>{t('For a thesis, a study or a driving class, the game can record how somebody drives or walks. It is off until you switch it on, and while it is off nothing is recorded and nobody is asked.', '論文・研究・交通安全の授業のために、運転や歩行を記録できます。最初はオフで、オフの間は何も記録せず、何も聞きません。')}</p>
        <ol className="list-decimal space-y-2 pl-6">
          <li>{t('Options → Research data → Collect data: On. Choose how many lines a second you want: 1, 5, 10, 20 or 60, and whether everybody gets the same traffic.', '「設定」→「研究データ」→「データを記録」をオン。1秒あたりの行数（1・5・10・20・60）と、全員を同じ交通にするかどうかも選べます。')}</li>
          <li>{t('Drive, take a lesson or walk. “Recording data” stands at the top left.', '運転・教習・歩行をします。左上に「データ記録中」と出ます。')}</li>
          <li>{t('When you finish, start again or leave, the game asks for a name or participant number. Then choose CSV, PDF or both.', '終了・やり直し・メニューに戻るときに、名前か参加者番号を聞かれます。CSV・PDF・両方から選びます。')}</li>
        </ol>
        <Table
          head={[t('File in the folder “MICHI Data”', '「MICHI Data」フォルダーのファイル'), t('What it holds', '内容')]}
          rows={[
            ['MICHI_…_name.csv', t('One line for each moment, in 126 columns: time, map, vehicle, weather; position, speed, speed limit, acceleration, pedals and steering; lane and distance to its centre; signal ahead; vehicle in front (distance, headway, time to collision); nearest vehicle and person; collisions, violations, money earned and fines; and on foot: speed, crossing, signal, button', '時点ごとに1行、126列。時刻・マップ・乗り物・天気、位置・速度・制限速度・加速度・ペダル・ハンドル、車線と中央からのずれ、前方の信号、前の車（距離・車間時間・衝突までの時間）、一番近い車と人、衝突・違反・獲得金額・反則金、歩行中の速さ・横断・信号・ボタンなど')],
            ['MICHI_…_name.pdf', t('A readable report: where, what and how long, a speed chart, the rules broken, and advice on driving better', '読みやすいレポート：場所・乗り物・時間、速度のグラフ、守れなかったルール、上達のためのアドバイス')],
            ['sessions.csv', t('One line for each saved drive, with sums and averages: ready to compare people', '保存した運転ごとに1行の合計と平均。人どうしの比較に使えます')],
            ['columns.txt', t('Explains every column. Put # in front of a name to leave that column out', 'すべての列の説明。名前の前に # を付けると、その列は出力されません')],
          ]}
        />
        <List>
          <li>{t('The folder is in your home folder on both systems. CSV opens in Excel, R, SPSS and Python.', 'フォルダーは、WindowsでもMacでもホームフォルダー（ユーザーフォルダー）にあります。CSVはExcel・R・SPSS・Pythonで開けます。')}</li>
          <li>{t('The data stays on that computer. The game sends none of it over the internet.', 'データはそのパソコンの中だけに残ります。ゲームがインターネットへ送ることはありません。')}</li>
          <li>{t('Ask your participants for consent, and use numbers instead of names where you can.', '参加者の同意を得てください。できるだけ、名前ではなく番号を使いましょう。')}</li>
          <li>{t('MICHI has not been validated against real driving. Say so in your work.', 'MICHIは実際の運転との比較検証を行っていません。論文などに明記してください。')}</li>
        </List>
        <p>{t('You need a column that is missing? ', '必要な列がないときは、')}<Link to="/developers#data" className="font-semibold text-accent underline">{t('Developers add one with one line of code', '開発者なら1行のコードで追加できます')}</Link>{t('.', '。')}</p>
      </Section>

      <Section id="tips" title={t('Driving well', '上手に運転するコツ')}>
        <List>
          <li>{t('Look far ahead and brake early and gently. A hard brake is only counted against you when nothing forced you to do it.', '遠くを見て、早めにやさしくブレーキを。危険を避けるための急ブレーキは減点されません。')}</li>
          <li>{t('Keep about two seconds behind the car in front, four in rain.', '前の車とは約2秒、雨の日は約4秒あけます。')}</li>
          <li>{t('Before you move sideways: mirror, signal, look over your shoulder, then steer.', '横に動く前に：ミラー、合図、目で確認、それからハンドル。')}</li>
          <li>{t('Use the horn only to avoid danger.', 'クラクションは危険を避けるときだけ使います。')}</li>
        </List>
      </Section>

      <Section id="limits" title={t('What the game is not', 'このゲームの限界')}>
        <p>{t('MICHI is a game for learning. It does not replace a driving school, it is not legal advice, and it has not been checked against real cars. The rules are simplified. When something matters, ask the police or a driving school.', 'MICHIは学ぶためのゲームです。教習所の代わりにも、法的な助言にもなりません。実車との比較検証も行っていません。ルールは簡略化しています。大切なことは、警察や教習所に確認してください。')}</p>
      </Section>
    </ContentsLayout>
  );
}

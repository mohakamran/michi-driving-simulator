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
    [t('The game', 'ゲーム'), [['maps', t('Four maps', '4つのマップ')], ['vehicles', t('Vehicles and tyre grip', '乗り物とタイヤ')], ['lessons', t('Lessons and tests', '教習と検定')], ['startup', t('Start-up routine', '乗車前の確認')], ['jobs', t('Jobs and money', '仕事とお金')], ['foot', t('On foot', '歩行者になる')], ['weather', t('Time and weather', '時間帯と天気')]]],
    [t('On the road', '道路で'), [['signals', t('Signals', '信号')], ['trains', t('Trains and level crossings', '電車と踏切')], ['junctions', t('Junctions', '交差点')], ['situations', t('Road situations', '道路の状況')], ['police', t('The police', '警察')], ['rules', t('Rules, points and fines', 'ルール・点数・反則金')]]],
    [t('More', 'そのほか'), [['tips', t('Driving well', '上手に運転するコツ')], ['limits', t('What the game is not', 'このゲームの限界')]]],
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
      ['O', t('Back camera on or off', 'バックカメラ オン・オフ')],
      ['Mouse', t('Drag to look around', 'ドラッグで見回す')],
    ]],
    [t('Car and game', '車・ゲーム'), [
      ['F', t('Get out or in, at 0 km/h; seatbelt', '降りる・乗る（0 km/h）、シートベルト')],
      ['I', t('Start the engine', 'エンジンをかける')],
      ['J', t('Take or give up a job', '仕事を受ける・やめる')],
      ['R', t('Back on the road', '車を道路に戻す')],
      ['T Y', t('Change the time, the weather', '時刻・天気を変える')],
      ['M N', t('Map, mute', '地図・消音')],
      ['H', t('All keys', '操作一覧')],
      ['F12', t('Take a picture', '写真をとる')],
      ['Esc', t('Menu', 'メニュー')],
    ]],
  ];
  const maps: Record<string, [string, string]> = {
    'jp-school-01': [t('The course with S-curve, crank, slope, parking bays and a practice crossing, and a small town around it.', 'S字・クランク・坂道・駐車・練習用踏切のコースと、まわりの小さな町。'), 'school'],
    'jp-urban-01': [t('Shops, a school, a hospital, a flyover and busy main roads.', '商店、学校、病院、立体交差、交通量の多い大通り。'), 'town'],
    'jp-country-01': [t('Rice fields, a local train, slopes and a mountain tunnel.', '田んぼ、ローカル線、坂道、山のトンネル。'), 'country'],
    'jp-city-01': [t('Six-lane avenues with the heaviest traffic, a flyover, buses and crowds.', '交通量が一番多い6車線の大通り、立体交差、バス、人の波。'), 'city'],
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
        <Step n={3} title={t('Drive on the left', '左側を走る')}>
          <p>{t('Press ', '')}<Keys k="W" />{t(' to go, ', ' で加速、')}<Keys k="S" />{t(' to brake, ', ' でブレーキ、')}<Keys k="A D" />{t(' to steer. Signal with ', ' でハンドル。合図は ')}<Keys k="Q E" />{t(' before each turn.', ' で、曲がる前に出します。')}</p>
        </Step>
        <Step n={4} title={t('Stop and look at your result', '終えて結果を見る')}>
          <p>{t('Press ', '')}<Keys k="Esc" />{t(' and choose Finish. You see every mistake, its points and fine, and how to do it better.', ' を押して「運転を終える」。間違いごとに、点数・反則金・正しいやり方が出ます。')}</p>
        </Step>
      </Section>

      <Section id="controls" title={t('Controls', '操作方法')}>
        <KeyboardMap keys={{ W: t('Go', '加速'), S: t('Brake', '止まる'), A: t('Left', '左'), D: t('Right', '右'), Q: t('Signal', '合図'), E: t('Signal', '合図'), Z: t('Look', '見る'), X: t('Look', '見る'), G: t('Behind', '後ろ'), C: t('Camera', 'カメラ'), F: t('Get out', '降りる'), J: t('Job', '仕事'), L: t('Lights', 'ライト'), U: t('Horn', 'ホーン'), O: t('Back cam', '後方'), Space: t('Parking brake', '駐車ブレーキ') }} />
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
            [t('Right stick, pressed', '右スティックを押す'), t('Back camera', 'バックカメラ')],
          ]}
        />
      </Section>

      <Section id="screen" title={t('Reading the screen', '画面の見かた')}>
        <Figure src="/img/game/town.jpg" alt={t('The screen while driving', '運転中の画面')} />
        <List>
          <li>{t('Top left: your licence points, fines and money. In a lesson, the score.', '左上：違反点数・反則金・所持金。教習中は得点。')}</li>
          <li>{t('Too much talking? Choose how you are warned: Off, Sound only, Notices only, or Sound and notices. You find it as “Voice and warnings” before a free drive, and under Options → Instructor, separately for free driving and for lessons. Cars, trains, horns and people have their own switches under Options → Sound. Rules and fines count either way.', '声が多いと感じたら、警告の受け取り方を選べます：なし・音声だけ・お知らせだけ・音声とお知らせ。自由走行の前の「教官の声と警告」か、設定 → 教官・ミラーで、自由走行と教習を別々に決められます。車・電車・クラクション・人の声は、設定 → 音で切り替えます。どの設定でも違反と反則金は記録されます。')}</li>
          <li>{t('Top middle: what the instructor says to you. A red box means: act now.', '上中央：教官の言葉。赤い枠は「すぐに行動」の合図です。')}</li>
          <li>{t('Top right: the next signal and how far away it is.', '右上：次の信号と、そこまでの距離。')}</li>
          <li>{t('Bottom left: the map. The black and white line is the railway, a coloured bar is a train, a blinking red and blue dot is the police.', '左下：地図。白黒の線は線路、色のついた棒は電車、赤と青に光る点は警察です。')}</li>
          <li>{t('Bottom right: speed, gear and the speed limit. The limit flashes when you are too fast.', '右下：速度・ギア・制限速度。速すぎると標識が点滅します。')}</li>
        </List>
      </Section>

      <Section id="wheel" title={t('Steering wheels', 'ハンコン')}>
        <p>{t('Logitech, Fanatec, Thrustmaster, MOZA and HORI wheels are recognised by name; any other USB wheel can be set up by hand. Go to Options → Steering wheel and follow four steps: turn it, press each pedal, then choose your buttons.', 'ロジクール・Fanatec・Thrustmaster・MOZA・HORI のハンコンは自動で認識します。ほかのUSBハンコンも手動で登録できます。「設定」→「ハンドル」で、回す・ペダルを踏む・ボタンを選ぶ、の4ステップです。')}</p>
        <Tip>{t('The wheel code has been tested with simulated wheels, not yet with every real model. Please tell us if yours behaves oddly.', 'ハンコンの動作は模擬信号で確認しています。実機すべてでは試していません。動きがおかしいときは、お知らせください。')}</Tip>
      </Section>

      <Section id="maps" title={t('Four maps', '4つのマップ')}>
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
        <p>{CHALLENGES.map((l) => t(l.title, l.titleJa)).join(t(', ', '、'))}{t('.', '。')}</p>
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
        <p>{t('In a free drive, somebody offers you work now and then: take a passenger, a parcel or medicine across the map. Press ', '自由運転では、ときどき仕事の依頼が来ます。乗客・荷物・薬を届けましょう。受けるときは ')}<Keys k="J" />{t(' to accept, then follow the marker. Gentle, lawful driving earns a tip. Fines are taken from your money.', ' を押し、目印へ向かいます。ていねいで違反のない運転にはチップが出ます。反則金は所持金から引かれます。')}</p>
      </Section>

      <Section id="foot" title={t('On foot', '歩行者になる')}>
        <Figure src="/img/film/walk.jpg" alt={t('Walking in the city', '街を歩く')} />
        <p>{t('Stop completely, press ', '完全に止まって ')}<Keys k="F" />{t(' and walk. Now the rules for walkers apply: use the pavement and the crossings, and wait for the green man. Cars and riders stop for you, but look first. Park where parking is allowed, or you will be fined for leaving the car.', ' を押すと歩けます。ここからは歩行者のルールです。歩道と横断歩道を使い、青信号を待ちましょう。車は止まってくれますが、まず確認を。駐車できない場所で車を離れると、放置駐車の反則金です。')}</p>
      </Section>

      <Section id="weather" title={t('Time and weather', '時間帯と天気')}>
        <p>{t('Five times of day, and clear, rain, fog or snow. In rain keep twice the distance; in snow brake early and gently. Lights are compulsory from sunset, in fog and in heavy rain; dip the high beam when somebody comes towards you.', '時間帯は5種類、天気は晴れ・雨・霧・雪。雨の日は車間を2倍に、雪の日は早めにやさしくブレーキを。日没後・霧・強い雨ではライトが必要です。対向車が来たらハイビームを下げましょう。')}</p>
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
          <li>{t('Some large junctions have five lamps: three round ones, and arrows for the turns.', '大きな交差点には、矢印のついた5灯の信号があります。')}</li>
          <li>{t('At one or two busy junctions all cars stop together, and people cross in every direction at once (歩車分離式). The green man there is not for you.', '人の多い1〜2か所の交差点は歩車分離式です。すべての車が止まり、歩行者が一斉に渡ります。その青は車のためのものではありません。')}</li>
          <li>{t('Roads that cross each other are never green for cars at the same time.', '交差する道路の車の信号が、同時に青になることはありません。')}</li>
        </List>
      </Section>

      <Section id="trains" title={t('Trains and level crossings', '電車と踏切')}>
        <Figure src="/img/world/train.jpg" alt={t('A train at a closed level crossing', '遮断機が下りた踏切と電車')} />
        <p>{t('A railway runs through all four maps in a closed loop, so the track never ends and the trains never stop coming, in both directions in the town and the city. They have their own colours and lengths, as in Japan: green, orange, sky-blue, yellow, red and purple commuter trains of 2 to 8 carriages, a white limited express, freight trains, and small railcars in the countryside. Every drive brings different ones. About 20 seconds before the train, the bell rings and the red lamps flash; then the barriers fall. Everybody waits. When the train has passed, the barriers open, unless another one is close behind.', '4つのマップすべてを線路がぐるりと一周しています。線路に終わりはなく、電車はいつも走り続け、町と都市では上りと下りの両方が来ます。日本と同じように色も長さもさまざまです。緑・オレンジ・水色・黄・赤・紫の通勤電車（2〜8両）、白い特急、貨物列車、田舎では小さな気動車。運転するたびに顔ぶれが変わります。電車が来る約20秒前に警報が鳴り、赤い灯が点滅し、遮断機が下ります。みんなが待ち、電車が通り過ぎると開きます。次の電車が近いときは閉まったままです。')}</p>
        <List>
          <li>{t('Stop before every level crossing, even when it is open. Look and listen, then go.', '開いていても、踏切の前では必ず一時停止。目と耳で確かめてから渡ります。')}</li>
          <li>{t('Go only when there is room for your car on the other side.', '向こう側に自分の車が入るすき間があるときだけ進みます。')}</li>
          <li>{t('Once the bell rings, do not enter.', '警報が鳴ったら、入ってはいけません。')}</li>
          <li>{t('Trapped inside? Drive on through the barrier; it gives way.', '閉じ込められたら、遮断棒を車で押して出ます。')}</li>
          <li>{t('The train brakes if you stand on the track, but it needs a long way to stop. If it hits you, the car is wrecked and the drive starts again by itself after a few seconds.', '線路上に車がいると電車はブレーキをかけますが、すぐには止まれません。ぶつかると車は大破し、数秒後に自動で最初から始まります。')}</li>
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

      <Section id="police" title={t('The police', '警察')}>
        <Figure src="/img/world/police.jpg" alt={t('A patrol car with its red lights on', '赤色灯をつけたパトカー')} />
        <p>{t('In the town, the countryside and the city, the police come if you kill or badly hurt somebody. A patrol car follows you with its siren on, and other drivers make room for it. Pull over to the left and stop. When you are arrested, the game is over. Running away only makes it worse.', '町・田舎・大都市で人をはねると、警察が来ます。パトカーがサイレンを鳴らして追い、ほかの車は道をあけます。左に寄せて止まりましょう。逮捕されるとゲームオーバー。逃げると、さらに重くなります。')}</p>
        <p>{t('There are no police on the driving-school map: mistakes there are for learning.', '教習所のマップに警察はいません。失敗して学ぶ場所です。')}</p>
      </Section>

      <Section id="rules" title={t('Rules, points and fines', 'ルール・点数・反則金')}>
        <p>{t('These are the points and fines the game gives. They follow the lists published by the Tokyo police (as of 1 April 2026) and, for bicycles, the ticket system that began on 1 April 2026.', 'ゲームで使う点数と反則金です。警視庁が公表している一覧（2026年4月1日現在）と、2026年4月1日に始まった自転車の青切符制度に基づいています。')}</p>
        <Table
          head={[t('Violation', '違反'), t('Points', '点数'), t('Car', '普通車'), t('Motorcycle', '二輪車'), t('Scooter', '原付'), t('Bicycle', '自転車')]}
          rows={[...RULES].sort((a, b) => at(a.code) - at(b.code)).filter((r) => r.code !== 'cycle_sidewalk').map((r) => [t(r.name, r.nameJa), r.points || '–', ...r.fines.map(yen)])}
        />
        <p className="text-[0.95rem] text-muted">{t('Bicycles get no licence points. Cycling too fast on the pavement costs ¥3,000. “–” means: no fixed fine for it.', '自転車に違反点数はありません。歩道を速く走ると3,000円です。「–」は、定額の反則金がないことを表します。')}</p>
        <Tip>{t('New since 1 September 2026: roads without a centre line and without a sign have a limit of 30 km/h.', '2026年9月1日から：中央線も標識もない道路の最高速度は、時速30キロになりました。')}</Tip>
        <p>{t('Sources: ', '出典：')}<Out to="https://www.keishicho.metro.tokyo.lg.jp/menkyo/torishimari/tetsuzuki/hansoku.html">{t('Tokyo police, fines', '警視庁・反則金一覧')}</Out>{t(', ', '、')}<Out to="https://www.keishicho.metro.tokyo.lg.jp/menkyo/torishimari/gyosei/seido/tensu.html">{t('points', '点数一覧')}</Out>{t(', ', '、')}<Out to="https://www.npa.go.jp/bureau/traffic/bicycle/portal/system.html">{t('National Police Agency, bicycles', '警察庁・自転車')}</Out>{t(', ', '、')}<Out to="https://www.keishicho.metro.tokyo.lg.jp/kotsu/doro/Residential_roads.html">{t('30 km/h roads', '生活道路の30キロ')}</Out>{t('.', '。')}</p>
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

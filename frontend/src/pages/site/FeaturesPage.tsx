import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useT } from '../../i18n';
import { ContentsLayout, Figure, Section, type Contents } from './SiteLayout';
import { ModelMakers, VehicleGallery } from '../../components/ModelCredits';

function Feature({ id, title, children, img, alt, caption }: { id: string; title: string; children: ReactNode; img?: string; alt?: string; caption?: string }) {
  return (
    <Section id={id} title={title}>
      {children}
      {img && <Figure src={img} alt={alt ?? title} caption={caption} />}
    </Section>
  );
}

const Th = ({ children }: { children: ReactNode }) => <th className="border-b border-line bg-panel px-3 py-2 text-left font-semibold text-ink">{children}</th>;
const Td = ({ children }: { children: ReactNode }) => <td className="border-b border-line px-3 py-2 align-top">{children}</td>;

/** Everything MICHI can do, with screenshots. */
export function FeaturesPage() {
  const t = useT();
  const contents: Contents = [
    [
      t('Drive and ride', '運転する'),
      [
        ['trailer', t('Trailer', '予告編')],
        ['desktop', t('The game for Windows and Mac', 'Windows・Mac版')],
        ['skilltest', t('Test my driving', '運転技能チェック')],
        ['vehicles', t('Car, motorbike or bicycle', '車・バイク・自転車')],
        ['realvehicles', t('Real Japanese vehicles', '実在の日本の乗り物')],
        ['riderview', t("Rider's view and mirrors", 'ライダー視点とミラー')],
        ['ebike', t('Electric-assist bicycle', '電動アシスト自転車')],
        ['bigbikes', t('Big motorbikes', '大型バイク')],
        ['cockpit', t('Cockpit and cameras', '運転席とカメラ')],
      ],
    ],
    [
      t('Traffic and rules', '交通とルール'),
      [
        ['rules', t('Rules for each vehicle', '乗り物ごとのルール')],
        ['traffic', t('Mixed AI traffic', '混在するAI交通')],
        ['pedestrians', t('Every kind of pedestrian', 'さまざまな歩行者')],
        ['signals', t('Japanese signals', '日本の信号')],
        ['police', t('Fines and police', '反則金と警察')],
        ['safety', t('Following distance and damage', '車間距離と損傷')],
      ],
    ],
    [
      t('Places', '場所'),
      [
        ['town', t('Four Japanese maps', '日本の4つのマップ')],
        ['sites', t('Hospital, university, warehouse', '病院・大学・倉庫市場')],
        ['weather', t('Time and weather', '時間帯と天気')],
        ['situations', t('Road situations', '道路の状況')],
        ['errands', t('Get out and shop', '車を降りて買い物')],
      ],
    ],
    [
      t('Learn, teach, research', '学ぶ・教える・研究する'),
      [
        ['school', t('Driving school', '教習所')],
        ['learner', t('Learner report', '進度レポート')],
        ['research', t('Research data', '研究データ')],
        ['devices', t('PC, tablet and wheels', 'PC・タブレット・ハンコン')],
        ['carla', t('MICHI vs CARLA', 'MICHI と CARLA の比較')],
        ['developers', t('Change the code', 'コードを変更する')],
      ],
    ],
  ];
  return (
    <ContentsLayout
      image="/img/maps/mega-city.jpg"
      contents={contents}
      title={t('Features', '機能')}
      intro={t(
        'MICHI is a 3-D Japanese driving game that runs in your browser or on Windows and Mac. Here is everything it can do — new features are added here with screenshots.',
        'MICHI は、ブラウザ・Windows・Macで動く日本の3Dドライブゲームです。できることをすべて紹介します（新機能もスクリーンショット付きで追加していきます）。',
      )}
    >
      <Section id="trailer" title={t('Trailer', '予告編')}>
        <p>
          {t(
            'One minute from the game for Windows and Mac: the garage, the four maps, cars and motorbikes, your instructor, a walk on foot and back to the car, jobs, the back camera, day, night, rain and snow. At the end it shows how to download and play.',
            'Windows・Mac版ゲームの1分間の映像：ガレージ、4つのマップ、車とバイク、教官、車を降りて歩いて戻る場面、仕事、バックカメラ、昼・夜・雨・雪。最後にダウンロードと遊び方を紹介します。',
          )}
        </p>
        <video className="aspect-video w-full rounded-lg bg-black" controls preload="metadata" poster="/img/trailer.jpg" playsInline>
          <source src="/video/michi-release.mp4" type="video/mp4" />
        </video>
      </Section>

      <Feature id="desktop" title={t('The game for Windows and Mac', 'Windows・Mac版のゲーム')} img="/img/game/town.jpg" caption={t('The desktop game: sunlight, mirrors and shadows from its own graphics engine.', 'デスクトップ版：専用のグラフィックエンジンによる日差し・ミラー・影。')}>
        <p>
          {t(
            'The desktop game is written in C++ with a modern graphics engine. It has the four maps, 20 vehicles and lessons, and adds: jobs that earn yen and a paint shop, a back camera with guide lines, kerbs you feel, barriers and cones you can knock over, people who answer when you say hello, pedestrian rules when you walk, music, and a menu with Back and Forward on every page.',
            'デスクトップ版は最新のグラフィックエンジンを使い C++ で書かれています。4つのマップ、20種類の乗り物、教習に加えて、お金をかせぐ仕事と塗装、ガイド線つきバックカメラ、感触のある縁石、倒れるバリケードとコーン、あいさつに答える人々、歩くときの歩行者ルール、音楽、どのページにも「戻る」「進む」があるメニューを備えています。',
          )}
        </p>
        <p>
          {t('Recording data for research is only in the browser version.', '研究用データの記録はブラウザ版だけの機能です。')}{' '}
          <Link to="/downloads" className="font-semibold text-accent underline">
            {t('Download the game', 'ゲームをダウンロード')}
          </Link>
        </p>
      </Feature>

      <Feature id="skilltest" title={t('Test my driving: a score out of 100 and a grade', '運転技能チェック：100点満点のスコアと評価')} img="/img/features/test-result.jpg" caption={t('A test result: score, grade, what it means, and every lost point.', 'テスト結果：点数・評価・判定と、減点の一覧。')}>
        <p>
          {t(
            'Want to know whether you could drive in Japan? In the menu choose the driving school or the town, then “Test my driving” and 2 or 5 minutes, then any car, motorbike or bicycle. Drive normally: a countdown and your live score are shown at the top. Every mistake the game detects costs points from 100 — official violations by severity (5, 10 or 20), collisions (a pedestrian costs 35), near misses, no indicator, no shoulder check, following too closely, harsh braking and skids. Standing still is not a way to score: too little distance for the time also costs points.',
            '日本で運転できるか知りたいですか？メニューで教習所か街を選び、「運転技能チェック」と2分または5分を選んで、好きな車・バイク・自転車で走ります。上部に残り時間と現在のスコアが表示されます。シミュレーターが検出したミスごとに100点から減点：違反は重さにより5・10・20点、衝突（歩行者は35点）、歩行者への接近、合図なし、巻き込み確認なし、車間距離不足、急ブレーキ、スリップなど。止まっているだけでは高得点になりません（走行距離が短すぎると減点）。',
          )}
        </p>
        <p>
          {t(
            'At the end you get your score, a grade (A+ 95–100, A 90, B 80, C 70, D 60, E 40, F below 40), the verdict — ready (80+), almost (60–79) or not ready yet — for that vehicle in Japanese traffic, and the list of where you lost points. Your best score for each place, vehicle type and length is kept in the browser. It is a practice tool, not an official licence test.',
            '終了するとスコア、評価（A+ 95〜100・A 90・B 80・C 70・D 60・E 40・F 40未満）、その乗り物で日本の交通を走れるかの判定（80点以上：合格レベル、60〜79：あと少し、60未満：まだ不合格）と減点の内訳が表示されます。場所・乗り物・時間ごとの最高点はブラウザに保存されます。練習用で、公式の運転免許試験ではありません。',
          )}
        </p>
        <p>
          {t(
            'Every test is different: a random start and a random goal sized to the time — reach a building or a roadside point, or (in a car) drive there and park in a marked bay: parallel parking or reversing into a garage at the driving school, a hospital, university or warehouse car park in town. A 5-minute test is a longer trip with stops on the way. Missing the goal costs points, and parking is judged on shunts, centring, angle and time.',
            'テストは毎回違います。出発地も目的地もランダムで、時間に合わせた距離になります：建物や路肩まで走る、または（車なら）到着して枠内に駐車――教習所では縦列駐車や方向変換、街では病院・大学・倉庫市場の駐車場。5分テストは経由地のある長いルートです。目的地に着けないと減点、駐車は切り返し・中心・角度・時間で評価されます。',
          )}
        </p>
        <p>
          {t(
            'The result also scores seven skills (rules, speed, signalling and checks, vehicle control, hazards, reaching the goal, parking), lists what you did well and gives tips to improve for each mistake. Download it all as a 3-page PDF report with your route on a map.',
            '結果では7つのスキル（交通ルール・速度・合図と確認・車両操作・危険予測・目的地への到着・駐車）も採点し、良かった点とミスごとの上達アドバイスを表示します。ルート地図付きの3ページの PDF レポートとしてダウンロードできます。',
          )}
        </p>
      </Feature>
      <div className="grid gap-4 sm:grid-cols-2">
        <Figure src="/img/features/test-menu.jpg" alt={t('Choosing the test', 'テストの選択')} caption={t('In the menu: “Test my driving”, 2 or 5 minutes.', 'メニュー：「運転技能チェック」2分または5分。')} />
        <Figure src="/img/features/test-drive.jpg" alt={t('During the test', 'テスト中')} caption={t('During the test: time left, live score and mistakes at the top.', 'テスト中：上部に残り時間・スコア・ミスの数。')} />
      </div>

      <Feature id="vehicles" title={t('Choose a car, a motorbike or a bicycle', '車・バイク・自転車から選べる')} img="/img/features/vehicle-picker.jpg" caption={t('The vehicle step of the menu: three tabs — Cars, Motorbikes, Bicycles.', 'メニューの「乗り物」画面：自動車・バイク・自転車の3つのタブ。')}>
        <p>
          {t(
            'Pick from right-hand-drive cars (kei cars to SUVs, automatic or manual), a 50 cc 原付 scooter, a 250 cc motorcycle, a 1000 cc sports bike, a 1300 cc cruiser, a ママチャリ city bicycle or an electric-assist bicycle. Each has its own physics: a bicycle is pedalled at cycling pace, the e-bike gets a boost from its motor, the scooter buzzes up to its legal 30 km/h, the 250 pulls like a car and the 1000 like a race bike.',
            '右ハンドルの車（軽自動車からSUVまで、AT/MT）、50cc原付スクーター、250ccバイク、1000ccスポーツバイク、1300ccクルーザー、ママチャリ、電動アシスト自転車から選べます。自転車はペダルをこぐ速さ、電動アシストはモーターの補助、原付は法定の30 km/hまで、250ccは車並み、1000ccはレーサー並みの加速など、それぞれ物理特性が違います。',
          )}
        </p>
        <p>
          {t(
            'Riders lean into corners, the cyclist pedals (the cranks turn and the legs follow the pedals), and motorbikes have working indicators, brake light and headlamp. A bicycle has a front lamp and a rear lamp — switch them on with L at dusk and night.',
            'バイクや自転車はカーブで車体を傾け、自転車はペダルをこぎます（クランクが回り、足がペダルに合わせて動きます）。バイクのウインカー・ブレーキランプ・ヘッドライトも動作。自転車には前照灯と尾灯があり、夕方・夜は L キーで点灯します。',
          )}
        </p>
      </Feature>
      <Figure src="/img/features/bicycle-ride.jpg" alt={t('Riding the city bicycle', '自転車で走行')} caption={t('Riding the bicycle on the left of the road. The rules reminder appears at the start of each ride.', '車道の左側を自転車で走行。走り始めにルールの案内が出ます。')} />
      <Figure src="/img/features/motorbikes.jpg" alt={t('Motorbikes', 'バイク')} caption={t('The Motorbikes tab: 50 cc scooter (原付) and 250 cc motorcycle, with a turntable preview.', 'バイクのタブ：50cc原付と250ccバイク。ターンテーブルでプレビュー。')} />

      <Feature id="realvehicles" title={t('Real Japanese vehicles, for you and the traffic', '実在の日本の乗り物（自分もAIも）')}>
        <p>
          {t(
            'Drive a Toyota Prius, a Crown Comfort taxi, a Suzuki Wagon R, a Carry kei truck, a HiAce van or an Alphard minivan; ride a Yamaha Vino, a Kawasaki Ninja or a Suzuki Hayabusa. The same models fill the AI traffic and the parked cars, with their own wheels turning and working lamps and indicators. The original bicycles stay, and two more join them: the Momo Step-through and the Share E-Bike.',
            'トヨタ プリウス、クラウン コンフォート（タクシー）、スズキ ワゴンR、キャリイ、ハイエース、アルファードを運転し、ヤマハ ビーノ、カワサキ ニンジャ、スズキ ハヤブサに乗れます。同じモデルがAIの交通や路上駐車の車にも使われ、ホイールが回り、ランプやウインカーも動きます。従来の自転車に加え、「もも シティサイクル」と「シェアサイクル 電動アシスト」も登場。',
          )}
        </p>
        <p>
          {t(
            'Inside, the navigation screen stands on top of the dash or sits flush in it, the side windows have frames and tinted glass, and your arms are shaped like real arms — jacket sleeves in a car, a riding jacket and gloves on a motorbike, bare forearms on a bicycle.',
            '車内では、ナビ画面がダッシュボードの上に立つか、はめ込まれています。側面の窓には枠と色付きガラスがあり、腕も本物らしい形に（車ではジャケット、バイクではライディングジャケットとグローブ、自転車では半袖の腕）。',
          )}
        </p>
        <VehicleGallery />
        <ModelMakers />
      </Feature>

      <Feature id="riderview" title={t("Rider's view with real hands and live mirrors", 'ライダー視点：手とリアルタイムのミラー')} img="/img/features/motorbike-rider-view.jpg" caption={t('Rider’s view on the 1000 cc sports bike: gloved hands on the grips, the dash, and the bar mirrors showing the car behind.', '1000ccスポーツバイクのライダー視点：グリップを握るグローブの手、メーター、後続車が映るミラー。')}>
        <p>
          {t(
            'Every motorbike and bicycle has a first-person view: your hands on the grips (gloves on motorbikes), the handlebar, the speedometer or the e-bike assist display, and on motorbikes two bar-end mirrors that show the traffic behind you live. The ママチャリ view sits upright like the real bike. Two-wheelers steer by leaning, so at speed the bars turn less and the bike no longer slides out of a turn.',
            'すべてのバイクと自転車に一人称視点があります：グリップを握る手（バイクはグローブ）、ハンドル、スピードメーターまたは電動アシストの表示。バイクは左右のミラーに後ろの交通がリアルタイムで映ります。ママチャリは実車のように上体を起こした視点。二輪車は車体を傾けて曲がるため、速度が上がるとハンドルの切れ角が小さくなり、カーブで滑らなくなりました。',
          )}
        </p>
        <p>
          {t(
            'Damage messages name what you ride: “Your bicycle is too damaged to ride”, 「バイクが大破しました」. The mouse pointer hides while you are moving and comes back when you stop or pause.',
            '損傷のメッセージは乗り物に合わせて表示されます（「自転車が大破しました」「バイクが大破しました」など）。走行中はマウスポインターが消え、停止・一時停止すると表示されます。',
          )}
        </p>
      </Feature>
      <Figure src="/img/features/bicycle-rider-view.jpg" alt={t('E-bike rider view', '電動アシスト自転車の視点')} caption={t('On the e-bike: hands on the grips and the assist display with battery level.', '電動アシスト自転車：グリップを握る手とバッテリー残量つきのアシスト表示。')} />

      <Feature id="ebike" title={t('Electric-assist bicycle (電動アシスト自転車) with a real battery', 'バッテリー付きの電動アシスト自転車')} img="/img/features/ebike-picker.jpg" caption={t('The Sakura E-Assist in the Bicycles tab: battery pack on the frame, hub motor and a child seat on the carrier.', '自転車タブの「さくら 電動アシスト」：フレームのバッテリー、ハブモーター、荷台の子ども乗せ。')}>
        <p>
          {t(
            'Japan has two kinds of everyday bicycle: the ordinary ママチャリ and the electric-assist bicycle used by parents, students and commuters. MICHI has both. The e-bike follows the Japanese legal assist limit: the motor adds up to twice your pedalling force below 10 km/h, less and less above that, and nothing from 24 km/h. It pulls away from a light much faster than the ordinary bicycle, but its top speed is still about 25 km/h.',
            '日本の普段使いの自転車には、普通のママチャリと、親・学生・通勤者が使う電動アシスト自転車の2種類があります。MICHI には両方あります。電動アシストは日本の法律の基準どおり、10 km/h 未満では力を最大2倍に、それ以上では徐々に弱く、24 km/h でゼロになります。信号からの発進は普通の自転車よりずっと速いですが、最高速度は約25 km/hのままです。',
          )}
        </p>
        <p>
          {t(
            'The battery drains with how much the motor helps (hill starts and hard pedalling use more). The HUD shows the charge; at 20 % you get a warning. When it is empty the assist stops and a dialog offers: Recharge (swap in a charged battery), Pedal on without assist (the bike is heavy), or End ride. At any time you can stop and press J — or tap the battery gauge on a phone — to swap the battery in about 4 seconds. Battery warnings, empty battery and swaps are recorded in the research data.',
            'バッテリーはモーターの補助量に応じて減ります（坂の発進や強くこぐと多く消費）。HUD に残量が表示され、20%で警告。空になるとアシストが止まり、「充電（バッテリー交換）」「アシストなしで続ける（重い自転車）」「終了」を選べます。いつでも止まって J キー（スマホではバッテリー表示をタップ）で約4秒で交換できます。警告・バッテリー切れ・交換は研究データに記録されます。',
          )}
        </p>
      </Feature>
      <Figure src="/img/features/ebike-ride.jpg" alt={t('Riding the e-bike', '電動アシスト自転車で走行')} caption={t('Riding the e-bike: the battery gauge under the speed turns amber at 20 % and shows “assist” while the motor is helping.', '電動アシスト自転車で走行：速度の下のバッテリー表示は20%で黄色になり、補助中は「アシスト」と表示。')} />
      <Figure src="/img/features/ebike-battery-empty.jpg" alt={t('Battery empty', 'バッテリー切れ')} caption={t('Battery empty: recharge, pedal on without assist, or end the ride.', 'バッテリー切れ：充電・アシストなしで続ける・終了。')} />

      <Feature id="bigbikes" title={t('Big motorbikes: 1000 cc sports bike and 1300 cc cruiser', '大型バイク：1000ccスポーツと1300ccクルーザー')} img="/img/features/heavy-bikes.jpg" caption={t('The Motorbikes tab: Hibari 50 scooter, Hayate 250, Raiden 1000 sports bike and Tenryū 1300 cruiser.', 'バイクのタブ：ひばり50原付、疾風250、雷電1000スポーツ、天竜1300クルーザー。')}>
        <p>
          {t(
            'Besides the 原付 scooter and the 250, there are two 大型二輪 bikes (large motorcycle licence). The Raiden 1000 is a full-fairing sports bike: 110 kW, 0–50 km/h in about 1.5 s, strong brakes and a tucked riding position. The Tenryū 1300 is a long, low V-twin cruiser with wide bars and feet-forward pegs: relaxed and torquey, but heavy (370 kg with rider) and slow to turn and stop. Both follow the same speed limits and rules as cars, with motorcycle fines.',
            '原付と250ccに加えて、大型二輪（大型自動二輪免許）が2台あります。雷電1000はフルカウルのスポーツバイク：110 kW、0–50 km/h 約1.5秒、強力なブレーキ、前傾姿勢。天竜1300は長く低いVツインのクルーザー：幅広ハンドルと前方ステップ、トルクフルでゆったりだが重く（ライダー込み370 kg）、曲がる・止まるには余裕が必要。どちらも自動車と同じ制限速度・ルールで、反則金は二輪の額です。',
          )}
        </p>
        <p>
          {t(
            'Big bikes also appear in the AI traffic, mixed with the 250s, scooters, cyclists and cars.',
            '大型バイクはAI交通にも登場し、250cc・原付・自転車・車と混ざって走ります。',
          )}
        </p>
      </Feature>

      <Feature id="rules" title={t('Japanese rules for each kind of vehicle', '乗り物ごとの日本の交通ルール')}>
        <p>
          {t(
            'The same mistake is treated differently depending on what you ride, as in Japan. Cars and motorbikes get demerit points and fines (lower for motorbikes and mopeds); bicycle riders aged 16+ get a “blue ticket” fine with no points (system in force since 1 April 2026).',
            '日本と同じく、同じ違反でも乗り物によって扱いが変わります。車・バイクは違反点数と反則金（バイク・原付は少し安い）。16歳以上の自転車は点数なしの「青切符」（2026年4月1日から）。',
          )}
        </p>
        <div className="overflow-x-auto">
          <table className="w-full border border-line text-sm">
            <thead>
              <tr>
                <Th>{t('Situation', '場面')}</Th>
                <Th>{t('Car', '自動車')}</Th>
                <Th>{t('Motorcycle / 原付', 'バイク／原付')}</Th>
                <Th>{t('Bicycle', '自転車')}</Th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <Td>{t('Riding on the pavement', '歩道を走る')}</Td>
                <Td>{t('Violation: 2 pts, ¥9,000', '違反：2点・9,000円')}</Td>
                <Td>{t('Violation: ¥7,000 / ¥6,000', '違反：7,000円／6,000円')}</Td>
                <Td>{t('Allowed slowly, pedestrians first. Over ~10 km/h: ¥3,000', '徐行・歩行者優先なら可。約10 km/h超：3,000円')}</Td>
              </tr>
              <tr>
                <Td>{t('Red light', '信号無視')}</Td>
                <Td>¥9,000 · 2 pts</Td>
                <Td>¥7,000 / ¥6,000 · 2 pts</Td>
                <Td>{t('¥6,000, no points', '6,000円・点数なし')}</Td>
              </tr>
              <tr>
                <Td>{t('Not stopping at 止まれ', '一時不停止')}</Td>
                <Td>¥7,000 · 2 pts</Td>
                <Td>¥6,000 / ¥5,000 · 2 pts</Td>
                <Td>{t('¥5,000, no points', '5,000円・点数なし')}</Td>
              </tr>
              <tr>
                <Td>{t('Speed limit', '最高速度')}</Td>
                <Td>{t('As signed', '標識どおり')}</Td>
                <Td>{t('250 cc and big bikes as signed; 原付 30 km/h everywhere', '250cc・大型は標識どおり、原付はどこでも30 km/h')}</Td>
                <Td>{t('No speeding offence in the game', 'ゲーム上は速度違反なし')}</Td>
              </tr>
              <tr>
                <Td>{t('Indicators, following distance', '合図・車間距離')}</Td>
                <Td>{t('Penalised', '違反の対象')}</Td>
                <Td>{t('Penalised', '違反の対象')}</Td>
                <Td>{t('Not checked (hand signals not simulated)', '対象外（手信号は未対応）')}</Td>
              </tr>
              <tr>
                <Td>{t('Lights at night', '夜間のライト')}</Td>
                <Td>{t('Required', '必要')}</Td>
                <Td>{t('Required', '必要')}</Td>
                <Td>{t('Required (¥5,000)', '必要（5,000円）')}</Td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="text-[0.95rem] text-muted">
          {t('Simplified reference based on National Police Agency and prefectural police information; not legal advice.', '警察庁・各都道府県警察の公開情報をもとにした簡略版です。法的助言ではありません。')}
        </p>
      </Feature>

      <Feature id="traffic" title={t('Mixed AI traffic: cars, cyclists, scooters and motorbikes', '車・自転車・原付・バイクが混在するAI交通')} img="/img/features/ai-cyclists.jpg" caption={t('An AI cyclist keeping to the kerb, with cars behind.', '路肩寄りを走るAIの自転車と後続の車。')}>
        <p>
          {t(
            'Whatever you choose to drive, the town is always a mix: AI cars, cyclists, 原付 scooters and motorcycles on both sides of the road. As in Japan, only cyclists leave the lane: some ride slowly on the pavement (7–10 km/h, on the roadway side, slowing and stopping for pedestrians), some use the 路側帯 strip outside the white edge line, and others ride in the lane near the kerb at 12–20 km/h. Scooters keep to 30 km/h, and bicycles and scooters avoid turning right across traffic (in Japan they make a two-stage right turn).',
            '自分が何に乗っても、街には常にAIの車・自転車・原付・バイクが両方向に走っています。日本と同じく、車線を外れて走るのは自転車だけ：歩道を徐行する人（7〜10 km/h、車道寄り、歩行者がいれば減速・停止）、白線の外側の路側帯を走る人、車線の左端を12〜20 km/hで走る人がいます。原付は30 km/h。自転車と原付は交通を横切る右折を避けます（日本では二段階右折）。',
          )}
        </p>
        <p>
          {t(
            'AI cars overtake cyclists by moving out and slowing to a safe passing speed — the 2026 rule says drivers must keep a safe gap or slow down when passing a bicycle. If you ride a bicycle near the kerb, cars pass you the same way. Every AI vehicle has a driver or rider you can see: they hold the wheel, look the way they turn, and keep a following distance of about two seconds or more, also behind you. Riders lean into turns and show indicators and brake lights.',
            'AIの車は自転車を追い越すとき、横に間隔をあけて速度を落とします（2026年の改正で、自転車の側方を通過するときは安全な間隔をとるか徐行が必要）。自分が自転車で路肩寄りを走れば、車も同じように追い越します。AIの車にはすべて運転者が乗っていて、ハンドルを握り、曲がる方向を見て、あなたの車も含めて前の車と約2秒以上の車間距離をとります。',
          )}
        </p>
      </Feature>

      <Feature id="pedestrians" title={t('Every kind of pedestrian, each with their own behaviour', 'さまざまな歩行者と、それぞれの行動')} img="/img/features/pedestrians.jpg" caption={t('Riding a bicycle slowly on the pavement among pedestrians — allowed for bicycles, a violation for cars.', '歩行者のいる歩道を自転車で徐行。自転車は可、車は違反。')}>
        <p>
          {t(
            'Pedestrians are children, teenagers, adults and older people, women and men, in a mix close to a Japanese street (many older people, school children with randoseru backpacks). Each person gets personal traits from their age and gender, based on common findings in pedestrian research:',
            '歩行者は子ども・10代・大人・高齢者、女性・男性で、日本の街に近い構成です（高齢者が多く、ランドセルの小学生も）。歩行者研究でよく知られた傾向をもとに、年齢と性別から一人ひとりの特性が決まります：',
          )}
        </p>
        <div className="overflow-x-auto">
          <table className="w-full border border-line text-sm">
            <thead>
              <tr>
                <Th>{t('Group', 'グループ')}</Th>
                <Th>{t('Walking', '歩く速さ')}</Th>
                <Th>{t('At a red light', '赤信号で')}</Th>
                <Th>{t('Gap they accept', '受け入れる車間')}</Th>
                <Th>{t('Other', 'その他')}</Th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <Td>{t('Children', '子ども')}</Td>
                <Td>1.1–1.45 m/s</Td>
                <Td>{t('Usually wait', 'たいてい待つ')}</Td>
                <Td>{t('Short (2.8–4 s) — poor speed judgement', '短い（2.8〜4秒）— 速度の判断が苦手')}</Td>
                <Td>{t('May run out at an unsignalised crossing without looking', '信号のない横断歩道で確認せずに飛び出すことがある')}</Td>
              </tr>
              <tr>
                <Td>{t('Teenagers', '10代')}</Td>
                <Td>1.25–1.6 m/s</Td>
                <Td>{t('Least patient; most likely to cross on red (boys more than girls)', '最も待てない。赤で渡る確率が高い（男子＞女子）')}</Td>
                <Td>{t('Short (3–4.2 s)', '短い（3〜4.2秒）')}</Td>
                <Td>{t('Often on a phone', 'スマホ利用が多い')}</Td>
              </tr>
              <tr>
                <Td>{t('Adults', '大人')}</Td>
                <Td>1.15–1.55 m/s</Td>
                <Td>{t('Some cross on red after waiting (men more than women)', '待ったあと赤で渡る人も（男性＞女性）')}</Td>
                <Td>3.8–5.2 s</Td>
                <Td>{t('Some on a phone', '一部はスマホ利用')}</Td>
              </tr>
              <tr>
                <Td>{t('Older people', '高齢者')}</Td>
                <Td>0.78–1.1 m/s</Td>
                <Td>{t('Very patient; rarely cross on red', 'よく待つ。赤で渡ることはまれ')}</Td>
                <Td>{t('Long (5.5–7.5 s)', '長い（5.5〜7.5秒）')}</Td>
                <Td>{t('Slower to start; may still be crossing when the signal changes', '歩き出しが遅く、信号が変わっても渡りきれないことがある')}</Td>
              </tr>
            </tbody>
          </table>
        </div>
        <p>
          {t(
            'People on their phones walk a little slower, start later when the signal turns green and misjudge gaps. When someone near you crosses on red, starts on the flashing signal, runs out or crosses while distracted, it is recorded with their age group, gender and your distance and speed — useful for studying how drivers respond to different pedestrians.',
            'スマホを見ている人は少し遅く歩き、青信号での歩き出しが遅れ、車間の判断も甘くなります。近くの歩行者が赤で渡る・点滅で渡り始める・飛び出す・スマホを見ながら渡ると、年齢層・性別・あなたとの距離と速度とともに記録されます。歩行者の違いに対するドライバーの反応の研究に使えます。',
          )}
        </p>
        <p>
          {t(
            'Pavements are wide (3 to 5 m in town, 2.5 m at the school) and kept clear: street lights and utility poles stand at the kerb edge, and street trees, shop boards and planters stand behind the pavement, so walkers and cyclists pass each other easily. On Main Road east some people cross by the footbridge (歩道橋): they walk round the stairs on the pavement, or climb the steps, cross the deck above the traffic and come down the other side. Bicycle parking (駐輪場) is a row of realistic 3-D city bikes and bike-share e-bikes in mixed colours, and the longer racks end in a motorbike bay with a scooter and a motorcycle. Every car park (the konbini, coin parking, the driving school’s student car park, the warehouse store, university and hospital) also has motorbikes, scooters and bicycles parked in some bays and in the narrow strips at the row ends.',
            '歩道は広く（街は3〜5 m、教習所は2.5 m）、通行の邪魔になるものは置きません。街灯と電柱は車道側の端に、街路樹・店の看板・プランターは歩道の外側にあるので、歩行者と自転車が楽にすれ違えます。大通り東には歩道橋があり、階段の横を歩道で通り過ぎる人もいれば、階段を上って車の上を渡り、反対側へ下りる人もいます。駐輪場には、色とりどりのリアルな3Dシティサイクルとシェアサイクルの電動自転車が並び、長い駐輪場の端にはスクーターとバイクの駐車スペースがあります。コンビニ・コインパーキング・教習所の生徒用駐車場・倉庫店・大学・病院の駐車場にも、区画や列の端にバイク・スクーター・自転車が停まっています。',
          )}
        </p>
        <p className="text-[0.95rem] text-muted">
          {t('These are plausible simulation settings drawn from published tendencies, not measured data.', 'これらは研究で知られた傾向をもとにしたシミュレーション上の設定値であり、実測データではありません。')}
        </p>
      </Feature>

      <Feature id="signals" title={t('Japanese traffic signals: hoods, arrows and push buttons', '日本の信号機：フード・矢印・押しボタン')} img="/img/features/signal-arrow.jpg" caption={t('A main junction: three lamps with hoods, and the green right-turn arrow lit while the main signal is red.', '主要交差点：フード付きの3灯と、赤信号の間に点灯する右折の青矢印。')}>
        <p>
          {t(
            'Vehicle signals have a hood (visor) over every lamp. At the main junctions of the town and at the school crossroads an arrow unit sits under the lamps: after the yellow, the main light turns red and a green right-turn arrow (右折矢印) lets the waiting right-turners go for 5–6 seconds. Turning right on the arrow is legal; going straight on red is not. Green times follow Japanese practice (yellow 3 s, all-red 2 s, longer green on the main road).',
            '車両用信号の各灯にはフードがあります。街の主要交差点と教習所の交差点には矢印灯があり、黄色のあと赤になってから右折の青矢印が5〜6秒点灯し、待っていた右折車が進めます。矢印での右折は合法、赤での直進は違反です。時間は日本の一般的な設定（黄3秒・全赤2秒、主道路は青が長い）。',
          )}
        </p>
        <p>
          {t(
            'Pedestrian signals hang from an arm on the same pole as the vehicle signal (or on their own pole across the road), with a red standing figure and a green walking figure made of LEDs. Push-button crossings have the 押ボタン式 plate and a yellow box on the pole (「おしてください」).',
            '歩行者用信号は車両用信号と同じ柱の腕木（または道路の反対側の専用柱）に付き、赤の立ち姿・青の歩く姿がLEDで表示されます。押しボタン式の横断歩道には「押ボタン式」の表示板と、柱の黄色い押しボタン箱（「おしてください」）があります。',
          )}
        </p>
      </Feature>
      <Figure src="/img/features/ped-signal-pushbutton.jpg" alt={t('Pedestrian signal with push button', '押しボタン式の歩行者用信号')} caption={t('Pedestrian signal on the shared pole, with the 押ボタン式 plate and the yellow push-button box.', '共用柱の歩行者用信号。「押ボタン式」の表示板と黄色い押しボタン箱。')} />

      <Feature id="town" title={t('Four Japanese maps', '日本の4つのマップ')} img="/img/maps/mega-city.jpg" caption={t('Minato Chuo, the big city.', '大都市「みなと中央」。')}>
        <p>
          {t(
            'Besides the driving school there is Sakuragaoka, an everyday town with a hillside to the north and rice fields to the south; Midorisato, a farming valley with rivers, farmhouses, light traffic and a mountain road through a tunnel; and Minato Chuo, a city of skyscrapers and multi-lane avenues with buses, crowds, a canal and a long bridge to the Mukōjima district. Every junction and every sharp corner has a light: full signals, or a flashing one where it is quiet. Streets have real-looking homes, cherry trees, grass, vending machines, post boxes and phone booths.',
            '教習所のほかに、北に丘、南に田んぼのある日常の街「桜ヶ丘」、川と農家、トンネルを抜ける山道があり交通量の少ない「みどり里」、高層ビルと多車線の大通りにバスと人があふれ、運河と向島へ渡る大きな橋のある「みなと中央」。すべての交差点と急な曲がり角に信号があります（静かな場所は点滅信号）。住宅・桜・草・自動販売機・郵便ポスト・公衆電話も本物らしく並びます。',
          )}
        </p>
        <p>
          {t(
            'In town: left-hand traffic with a light at every junction, push-button crossings, 止まれ, Zone 30 and school zones, a level crossing, curve mirrors, two rivers with bridges, a shrine, a convenience store, a school and a clinic you can drive to with the map.',
            '街には：左側通行、信号、押しボタン式横断歩道、止まれ、ゾーン30・スクールゾーン、踏切、カーブミラー、橋のかかる川、神社、コンビニ、学校、医院など。地図で目的地を選んで走れます。',
          )}
        </p>
      </Feature>

      <Feature id="sites" title={t('Hospital, university and warehouse store — with AI parking', '病院・大学・倉庫市場とAIの駐車')} img="/img/features/hospital-parking.jpg" caption={t('Sakuragaoka General Hospital and its car park, with AI cars parked in the bays.', '桜ヶ丘総合病院と駐車場。AIの車が区画に駐車しています。')}>
        <p>
          {t(
            'The town has three big destinations, each with a marked car park: KURA WAREHOUSE (a fictional warehouse store), Sakuragaoka University (main hall, library and lecture halls on a lawn) and Sakuragaoka General Hospital (with a bus stop). AI drivers slow down, indicate, turn in, park nose-in, wait a while, then reverse out, indicate and rejoin the traffic — one car at a time per car park, giving way to you.',
            '街には駐車場つきの大きな目的地が3つあります：KURA WAREHOUSE 倉庫市場（架空の店）、桜ヶ丘大学（本館・図書館・講義棟と芝生）、桜ヶ丘総合病院（バス停あり）。AIの車は減速・合図して駐車場に入り、前向きに駐車し、しばらくしてバックで出て合図し、車の流れに戻ります（駐車場ごとに1台ずつ、プレイヤーに道を譲ります）。',
          )}
        </p>
      </Feature>

      <Feature id="school" title={t('Driving-school course and lessons', '教習所コースと教習')} img="/img/features/school-campus.jpg" alt={t('Driving-school course', '教習所コース')} caption={t('The driving school from above: the canal with bridges, sakura trees and flower beds, the curves and the open practice area.', '上から見た教習所：橋のかかる水路、桜並木と花壇、カーブ、広い練習エリア。')}>
        <p>
          {t(
            'S-curve, crank, hill start, level crossing and parking on a driving-school course, with an instructor in the seat beside you, plus timed missions with rewards and four extra S-curve challenges. The full course has 22 lessons from starting the engine to the final test. Each opens when you pass the one before, and you pass on how you drive: keep repeating a mistake and you take the lesson again. The school stands in its own small town, with lecture hall, dormitory, workshop, canteen, streets on all sides and the Nogawa river. The course has a canal with bridges, a long curve, a sakura avenue, about 270 trees and flower beds, and mixed AI traffic (training cars, motorbikes, scooters and cyclists) whatever you ride. The roof sign is only on school cars, not on bikes.',
            '教習所コースで S字・クランク・坂道発進・踏切・駐車。隣に座る教官が指導します。報酬つきのタイムミッションと、S字の追加チャレンジ4つもあります。教習は発進から卒業検定まで全22課。合格すると次の課が開き、同じミスをくり返すともう一度受けることになります。教習所のまわりには小さな町と野川が広がり、講義棟・寮・整備工場・食堂もあります。コースには橋のかかる水路、長いカーブ、桜並木、約270本の木と花壇が加わり、何に乗っても教習車・バイク・原付・自転車が混在して走ります。屋根の表示板は教習車だけに付きます。',
          )}
        </p>
      </Feature>

      <Feature id="situations" title={t('Never the same drive twice', '同じ走行は二度とない')} img="/img/features/roadworks.jpg" alt={t('Roadworks with cones ahead', '前方の道路工事とコーン')} caption={t('Roadworks ahead: slow down, check behind you, signal and pass.', 'この先、道路工事。減速、後方確認、合図をして通過。')}>
        <p>
          {t(
            'Roadworks, broken-down cars, fallen cargo, puddles, ice and sand, a child after a ball, sudden braking ahead, cats, tanuki and deer, and ambulances that need to get past. They turn up in new places in every free drive and mission. A short message says what to do, and afterwards how you handled it. Other drivers react too: they go round the cones and pull over for the siren. You choose none, some or many.',
            '道路工事、故障車、落下物、水たまり・凍結・砂、ボールを追う子ども、前の車の急ブレーキ、猫・タヌキ・シカ、道をゆずるべき救急車。自由走行とミッションのたびに、ちがう場所で現れます。どうすればよいか、うまく対応できたかを短いメッセージで伝えます。他の車もコーンをよけ、サイレンが聞こえれば道をゆずります。多さは「なし・少し・多め」から選べます。',
          )}
        </p>
        <p>
          {t(
            'The surprise mission goes further: a new job, route, time of day, weather, traffic and special rule every time you press Start.',
            '「おまかせミッション」では、仕事・ルート・時間帯・天気・交通量・特別ルールが毎回変わります。',
          )}
        </p>
      </Feature>

      <Feature id="errands" title={t('Get out, shop, drive on', '車を降りて買い物')} img="/img/features/shop.jpg" alt={t('Inside the shop', '店の中')} caption={t('Take what is on your list, pay at the counter, then drive it to the right place in time.', 'リストの商品を取り、レジで支払い、時間内に届けましょう。')}>
        <p>
          {t(
            'Park at a shop, get out, walk in, take things off the shelf, pay and get back in, by car, motorbike or bicycle. When you get back into a car you go through the start-up steps again: seatbelt, brake, engine, gear, parking brake, checks. Three timed errands (two in the town, one in the countryside) turn it into a challenge. With the instructor and in tests you stay in the car.',
            '店に止めて車を降り、中に入り、棚から商品を取り、支払って乗り直せます（車・バイク・自転車）。車に乗り直すと、シートベルト・ブレーキ・エンジン・ギア・サイドブレーキ・安全確認の発進手順をもう一度行います。制限時間つきの買い出しミッションは3つ（街に2つ、田舎に1つ）。教官との教習やテスト中は降りられません。',
          )}
        </p>
      </Feature>

      <Feature id="learner" title={t('Progress report for driving schools', '教習所に見せる進度レポート')}>
        <p>
          {t(
            'One PDF about how a new driver is learning: lessons passed and tries needed, faults per 10 minutes from the first drive to the latest, faults that keep coming back and whether they are getting fewer, advice, and lines for the instructor’s notes. The record stays in the browser.',
            '新しいドライバーの上達がわかる1つのPDF：合格した教習と回数、最初から最近までの10分あたりのミス、繰り返すミスとその増減、アドバイス、教官の所見欄。記録はブラウザの中だけに保存されます。',
          )}
        </p>
      </Feature>

      <Feature id="police" title={t('Fines and police', '反則金と警察')}>
        <p>
          {t(
            'Ordinary violations give fines and points, as in Japan. The amounts are those the Japanese police publish. The police come only after you strike a pedestrian at 40 km/h or more (likely fatal). Riding a bicycle or motorbike across a zebra crossing while the pedestrian light is red is a violation. If you bump into a pedestrian, they call out 「すみません！」 in their own voice.',
            '通常の違反は日本と同じく反則金と点数。金額は警察の公表どおり。警察が来るのは、時速40 km以上で歩行者をはねたとき（致命的な事故）だけです。歩行者信号が赤のときに自転車・バイクで横断歩道を渡るのは違反。歩行者にぶつかると、その歩行者が「すみません！」と声を上げます。',
          )}
        </p>
      </Feature>

      <Feature id="cockpit" title={t('Cockpit, mirrors and cameras', '運転席・ミラー・カメラ')} img="/img/town-cockpit.jpg" alt={t("Driver's view", '運転席からの眺め')}>
        <p>
          {t(
            'Right-hand-drive cockpit with live rear-view and door mirrors, a dashboard for each car, a rear camera when reversing, and a chase view (C to switch).',
            '右ハンドルの運転席。ルームミラー・ドアミラーが実際に映り、車種ごとのメーター、後退時のバックカメラ、追従視点（C で切替）。',
          )}
        </p>
        <p className="mt-2">
          {t(
            'Both door mirrors are in view from the driver’s seat in every car; on a narrow screen they also appear as panels at the screen edges. Each door mirror can be adjusted in the pause menu (Esc): left / right and up / down sliders, like a car’s electric mirror switch, saved for next time. Hold U for the horn: a two-tone horn on a car, a lighter one on a motorbike, and a ringing bell (チリンチリン) on a bicycle. Each use is logged in the research data.',
            'どの車でも運転席から左右のドアミラーが見えます。画面が狭いときは画面の端にもミラーを表示。各ドアミラーは一時停止メニュー（Esc）の左右・上下スライダーで調整でき（実車の電動ミラースイッチと同じ）、設定は保存されます。U 長押しでクラクション：車は2音のホーン、バイクは軽めのホーン、自転車はベル（チリンチリン）。使用はすべて研究データに記録されます。',
          )}
        </p>
      </Feature>

      <Feature id="weather" title={t('Time of day and weather', '時間帯と天気')}>
        <p>
          {t(
            'Morning, day, afternoon, dusk and night; clear, rain, fog and snow. Visibility, tyre grip and safe following distances change with them; headlights, high beam and street lights work.',
            '朝・昼・午後・夕方・夜、晴れ・雨・霧・雪。視界・タイヤのグリップ・安全な車間距離が変わり、ヘッドライト・ハイビーム・街灯も機能します。',
          )}
        </p>
      </Feature>

      <Feature id="safety" title={t('Following distance and damage', '車間距離と損傷')}>
        <p>
          {t(
            'The HUD shows the gap to the vehicle ahead against the Japanese guideline (speed − 15 m up to 60 km/h, doubled in the wet). Tailgating is a violation (1 point, ¥6,000). Collisions add damage; at 100 % the vehicle is out of action and you can restart.',
            '前の車との車間距離を日本の目安（60 km/h以下は速度−15 m、雨天は2倍）とともに表示。車間距離不保持は違反（1点・6,000円）。衝突で損傷がたまり、100%で走行不能になり再スタートできます。',
          )}
        </p>
      </Feature>

      <Feature id="devices" title={t('PC, tablet and steering wheels', 'PC・タブレット・ハンコン')}>
        <p>
          {t(
            'For a computer or a tablet; phones are not supported. A tablet shows a wheel and pedals on the screen; on a motorbike or bicycle the wheel and pedals are replaced by lean buttons, a throttle or pedal button and a brake lever. Keyboard, touch, game pads and USB steering wheels with pedals (Fanatec, Logitech G29, Thrustmaster and others) are supported: plug in and drive, a message helps if a driver is missing, and a guided set-up covers any other wheel. If it is slow, ',
            'PCまたはタブレット用です（スマホは非対応）。タブレットでは画面にハンドルとペダルが表示され、バイク・自転車ではハンドルとペダルの代わりに傾けボタン・スロットル（こぐ）・ブレーキが表示されます。キーボード・タッチ・ゲームパッド・USBハンドル＆ペダル（Fanatec・Logitech G29・Thrustmaster など）に対応。つなぐだけで使え、ドライバーがないときは画面でお知らせし、その他の機種もガイド付きで設定できます。重い場合は',
          )}
          <Link to="/install" className="text-accent underline">
            {t('install it on your computer', '自分のPCにインストール')}
          </Link>
          {t('.', 'できます。')}
        </p>
      </Feature>

      <Feature id="research" title={t('Research data', '研究データ')} img="/img/guide/9-results.jpg" alt={t('Results', '結果')}>
        <p>
          {t(
            'Every drive records telemetry (speed, pedals, steering, position) and events (violations, near misses, collisions, pedestrian behaviour, vehicle type). Download it as CSV/JSON from the results screen. See the ',
            '走行ごとにテレメトリ（速度・ペダル・ハンドル・位置）とイベント（違反、ヒヤリハット、衝突、歩行者の行動、乗り物の種類）を記録し、結果画面から CSV/JSON でダウンロードできます。詳しくは',
          )}
          <Link to="/docs#research" className="text-accent underline">
            {t('guide', 'ガイド')}
          </Link>
          {t('.', 'へ。')}
        </p>
      </Feature>
      <section id="carla" className="mt-14 border-t border-line pt-10">
        <h2 className="text-2xl font-bold tracking-tight text-ink">{t('MICHI compared with CARLA', 'MICHI と CARLA の比較')}</h2>
        <div className="mt-4 space-y-4 text-base leading-7 text-body">
          <p>
            {t(
              'CARLA is the best-known open-source driving simulator. It is built for autonomous-driving research: training and testing self-driving software with realistic sensors. MICHI is built for a different question — how people drive, ride and walk in Japanese traffic — so it can be seen as a Japanese, human-centred alternative. They are good at different things:',
              'CARLA は最もよく知られたオープンソースの運転シミュレーターで、自動運転の研究（リアルなセンサーで自動運転ソフトを学習・評価）のために作られています。MICHI は「日本の交通の中で人がどう運転し、乗り、歩くか」という別の問いのために作られており、日本向け・人間中心の代替と考えられます。得意分野が違います：',
            )}
          </p>
        </div>
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[640px] border border-line text-sm">
            <thead>
              <tr>
                <Th>{t('Area', '項目')}</Th>
                <Th>MICHI 道</Th>
                <Th>CARLA</Th>
              </tr>
            </thead>
            <tbody className="text-body">
              {(
                [
                  [t('Main purpose', '主な目的'), t('Human driver, rider and pedestrian behaviour; driver education', '人間の運転者・ライダー・歩行者の行動研究、運転教育'), t('Training and testing autonomous-driving software', '自動運転ソフトの学習・評価')],
                  [t('Runs on', '動作環境'), t('Any browser on PC, Mac or tablet, or as a Windows / Mac game that works offline', 'PC・Mac・タブレットのブラウザ、またはオフラインで動くWindows・Mac用ゲーム'), t('Windows or Linux desktop with a powerful GPU and tens of GB of disk', '高性能GPUと数十GBの空きがある Windows／Linux のPC')],
                  [t('Engine', 'エンジン'), t('TypeScript + three.js (light, starts in seconds)', 'TypeScript + three.js（軽量、数秒で起動）'), t('Unreal Engine (photo-realistic graphics)', 'Unreal Engine（写実的なグラフィック）')],
                  [t('Traffic side and roads', '通行区分と道路'), t('Left-hand traffic, Japanese signs, markings, 止まれ, 路側帯, push-button crossings, 踏切, kerbs and pavements', '左側通行、日本の標識・標示、止まれ、路側帯、押しボタン信号、踏切、縁石と歩道'), t('Built-in towns drive on the right; Japanese roads would have to be built', '標準の街は右側通行。日本の道路は自作が必要')],
                  [t('Traffic law', '交通法規'), t('Japanese rules built in: demerit points and fines per vehicle class (car, motorbike, 原付, bicycle blue ticket), police after a serious accident', '日本のルールを内蔵：車種別の違反点数と反則金（車・バイク・原付・自転車の青切符）、重大事故での警察の出動'), t('No national traffic-law system; the CARLA Leaderboard scores infractions of autonomous agents', '国の交通法規の仕組みはなし。CARLA Leaderboard は自動運転エージェントの違反を採点')],
                  [t('Player vehicles', '操作できる乗り物'), t('RHD cars (kei to SUV, AT/MT), 原付, 250 cc, 1000 cc sports, 1300 cc cruiser, city bicycle, electric-assist bicycle', '右ハンドル車（軽〜SUV、AT/MT）、原付、250cc、1000ccスポーツ、1300ccクルーザー、ママチャリ、電動アシスト自転車'), t('Many cars, plus motorbikes and bicycles as vehicle blueprints, in right-hand traffic', '多数の車、バイク・自転車もブループリントとして用意（右側通行）')],
                  [t('Electric-assist bicycle', '電動アシスト自転車'), t('Yes — legal assist curve, battery drain, warnings, swap or pedal on', 'あり：法定の補助曲線、バッテリー消費、警告、交換またはアシストなし走行'), t('No built-in assist or battery model', '補助やバッテリーのモデルはなし')],
                  [t('Cyclist behaviour', '自転車の行動'), t('AI cyclists ride in the lane, on the 路側帯 strip or slowly on the pavement, yield to walkers, avoid right turns', 'AI自転車が車線・路側帯・歩道（徐行）を走り、歩行者に譲り、右折を避ける'), t('Cyclists are driven like other vehicles in the lanes', '自転車は他の車両と同じく車線を走行')],
                  [t('Pedestrians', '歩行者'), t('Children, teens, adults, elderly; men and women; each with patience, red-light risk, gap choice, reaction time, phone use, children who dash out — all logged', '子ども・10代・大人・高齢者、男女。それぞれ我慢強さ・赤信号リスク・車間の選び方・反応時間・スマホ・子どもの飛び出しを持ち、すべて記録'), t('Many walker models, including children; behaviour comes from a generic AI controller and a global crossing factor — personal traits must be scripted', '子どもを含む多様な歩行者モデル。行動は汎用AIコントローラーと全体の横断係数で決まり、個人の特性はスクリプトで作る必要あり')],
                  [t('Driver training', '運転教育'), t('Driving-school course with an instructor, pre-drive checks, lessons and scoring; coaching prompts in English and Japanese', '教官付きの教習所コース、運転前点検、課題と採点。日英の指導メッセージ'), t('Not a training product', '教育用ではない')],
                  [t('Research data', '研究データ'), t('Driver telemetry, behaviour events, pedestrian decisions, summary, PDF report and codebook, exported as CSV/JSON — no programming needed', '運転テレメトリ、行動イベント、歩行者の判断、サマリー、PDFレポート、コードブックを CSV/JSON で出力（プログラム不要）'), t('Anything you record through the Python API', 'Python API で記録したもの')],
                  [t('Sensors for AI', 'AI用センサー'), t('Not the goal: driver view, mirrors, rear camera only', '目的外：運転席視点・ミラー・バックカメラのみ'), t('Cameras (RGB, depth, segmentation), LiDAR, radar, GNSS, IMU and more', 'カメラ（RGB・深度・セグメンテーション）、LiDAR、レーダー、GNSS、IMU など')],
                  [t('Programming interface', 'プログラミング'), t('Edit the TypeScript source; scripting from the browser console or tests', 'TypeScript のソースを編集。ブラウザのコンソールやテストからスクリプト操作'), t('Python and C++ client API, ROS / ROS 2 bridge, ScenarioRunner with OpenSCENARIO', 'Python・C++ クライアントAPI、ROS／ROS 2 ブリッジ、OpenSCENARIO 対応の ScenarioRunner')],
                  [t('Languages', '言語'), t('English and Japanese everywhere', 'すべて英語と日本語'), t('English', '英語')],
                ] as [string, string, string][]
              ).map(([area, m, c]) => (
                <tr key={area}>
                  <Td>
                    <span className="font-medium text-ink">{area}</span>
                  </Td>
                  <Td>{m}</Td>
                  <Td>{c}</Td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="mt-4 grid gap-3 text-base leading-7 sm:grid-cols-2">
          <div className="rounded-lg border border-accent/30 bg-sign-soft p-4 text-accent">
            <div className="font-semibold">{t('Choose MICHI when…', 'MICHI が向いているのは…')}</div>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              <li>{t('you study people: drivers, riders, cyclists or pedestrians in Japan', '日本の運転者・ライダー・自転車・歩行者など「人」を研究する')}</li>
              <li>{t('participants must run it on ordinary PCs or tablets', '参加者が普通のPC・タブレットで使う')}</li>
              <li>{t('you need Japanese rules, fines and road culture out of the box', '日本のルール・反則金・道路文化がすぐに必要')}</li>
              <li>{t('you want ready-made CSV data without writing code', 'コードを書かずに CSV データがほしい')}</li>
            </ul>
          </div>
          <div className="rounded-lg border border-line bg-panel p-4 text-ink">
            <div className="font-semibold">{t('Choose CARLA when…', 'CARLA が向いているのは…')}</div>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              <li>{t('you develop or test self-driving software', '自動運転ソフトを開発・評価する')}</li>
              <li>{t('you need realistic sensors (LiDAR, radar, segmented cameras)', 'リアルなセンサー（LiDAR・レーダー・セグメンテーションカメラ）が必要')}</li>
              <li>{t('you need photo-realistic graphics and a GPU workstation is available', '写実的なグラフィックが必要で、GPUワークステーションがある')}</li>
              <li>{t('you work with ROS, Python agents or OpenSCENARIO', 'ROS・Python エージェント・OpenSCENARIO を使う')}</li>
            </ul>
          </div>
        </div>
        <p className="mt-3 text-[0.95rem] text-muted">
          {t(
            'CARLA details are from its public documentation (carla.readthedocs.io) at the time of writing and may change. MICHI is an independent project and is not affiliated with CARLA.',
            'CARLA の情報は執筆時点の公開ドキュメント（carla.readthedocs.io）に基づくもので、変わる可能性があります。MICHI は独立したプロジェクトで、CARLA とは関係ありません。',
          )}
        </p>
      </section>

      <Feature id="developers" title={t('Change it for your own research', '自分の研究に合わせて変更する')}>
        <p>
          {t(
            'Like CARLA, MICHI can be changed to fit your study — but you only need TypeScript, not Unreal Engine or C++. Add vehicles, build your own town, change how pedestrians or AI riders behave, add rules and fines, record new events, or fix the conditions of an experiment with one scenario file.',
            'CARLA と同じく、MICHI も研究に合わせて変更できます。必要なのは TypeScript だけで、Unreal Engine や C++ は不要です。車両の追加、街の作成、歩行者やAIライダーの行動の変更、ルール・反則金の追加、新しいイベントの記録、1つのシナリオで実験条件を固定することができます。',
          )}
        </p>
        <p>
          <Link to="/developers" className="inline-block rounded-md bg-sign px-6 py-3 font-semibold text-white hover:bg-sign-bright">
            {t('Developer guide →', '開発者ガイド →')}
          </Link>
        </p>
      </Feature>
    </ContentsLayout>
  );
}

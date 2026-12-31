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
        ['trains', t('Trains and level crossings', '電車と踏切')],
        ['police', t('Fines and police', '反則金と警察')],
        ['safety', t('Following distance and damage', '車間距離と損傷')],
      ],
    ],
    [
      t('Places', '場所'),
      [
        ['town', t('Five Japanese maps', '日本の5つのマップ')],
        ['oldtown', t('Old town and nightlife', '旧市街と夜の街')],
        ['streets', t('Shops, signs and footbridges', 'お店・標識・歩道橋')],
        ['sites', t('Hospital, university, warehouse', '病院・大学・倉庫市場')],
        ['petrol', t('Petrol and konbini', '給油とコンビニ')],
        ['weather', t('Time and weather', '時間帯と天気')],
        ['situations', t('Road situations', '道路の状況')],
      ],
    ],
    [
      t('Learn and change it', '学ぶ・変える'),
      [
        ['school', t('Driving school', '教習所')],
        ['exam', t('Driving exam with certificate', '合格証つき運転免許試験')],
        ['devices', t('PC, Mac and wheels', 'Windows・Mac・ハンコン')],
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
      intro={t('MICHI is a 3-D Japanese driving game for Windows and Mac. Here is everything it can do.', 'MICHI は、Windows・Macで動く日本の3Dドライブゲームです。できることをすべて紹介します。')}
    >
      <Section id="trailer" title={t('Trailer', '予告編')}>
        <p>
          {t(
            'One minute from the game for Windows and Mac: the garage, the maps, cars and motorbikes, your instructor, a walk on foot and back to the car, jobs, the back camera, day, night, rain and snow. At the end it shows how to download and play.',
            'Windows・Mac版ゲームの1分間の映像：ガレージ、マップ、車とバイク、教官、車を降りて歩いて戻る場面、仕事、バックカメラ、昼・夜・雨・雪。最後にダウンロードと遊び方を紹介します。',
          )}
        </p>
        <video className="aspect-video w-full rounded-lg bg-black" controls preload="metadata" poster="/img/trailer.jpg" playsInline>
          <source src="/video/michi-release.mp4" type="video/mp4" />
        </video>
      </Section>

      <Feature id="desktop" title={t('The game for Windows and Mac', 'Windows・Mac版のゲーム')} img="/img/game/town.jpg" caption={t('The game draws sunlight, mirrors and shadows with its own graphics engine.', '専用のグラフィックエンジンによる日差し・ミラー・影。')}>
        <p>
          {t('The game is written in C++ with a modern graphics engine. It has five maps, 20 vehicles and lessons with an instructor; trains with closing level crossings; police; jobs that earn yen and a paint shop; a back camera with guide lines; kerbs you feel; barriers and cones you can knock over; people who answer when you say hello; pedestrian rules when you walk; music; and a menu with Back and Forward on every page.', '最新のグラフィックエンジンを使い C++ で書かれています。5つのマップ、20種類の乗り物、教官との教習、遮断機が下りる踏切と電車、警察、お金をかせぐ仕事と塗装、ガイド線つきバックカメラ、感触のある縁石、倒れるバリケードとコーン、あいさつに答える人々、歩くときの歩行者ルール、音楽、どのページにも「戻る」「進む」があるメニューを備えています。')}
        </p>
      </Feature>

      <Feature id="vehicles" title={t('Choose a car, a motorbike or a bicycle', '車・バイク・自転車から選べる')} img="/img/game/garage.jpg" caption={t('The garage: cars, motorbikes and bicycles, each with a colour of your choice.', 'ガレージ：車・バイク・自転車。色も選べます。')}>
        <p>
          {t('Pick from cars (kei cars to SUVs, right- or left-hand drive, automatic or manual), a 50 cc 原付 scooter, a 250 cc motorcycle, a 1000 cc sports bike, a 1300 cc cruiser, a ママチャリ city bicycle or an electric-assist bicycle. Each has its own weight, power and tyre grip.', '車（軽自動車からSUVまで、右・左ハンドル、AT/MT）、50ccの原付、250ccバイク、1000ccスポーツ、1300ccクルーザー、ママチャリ、電動アシスト自転車から選べます。重さ・力・タイヤのグリップは、それぞれ違います。')}
        </p>
        <p>
          {t(
            'Riders lean into corners, the cyclist pedals (the cranks turn and the legs follow the pedals), and motorbikes have working indicators, brake light and headlamp. A bicycle has a front lamp and a rear lamp — switch them on with L at dusk and night.',
            'バイクや自転車はカーブで車体を傾け、自転車はペダルをこぎます（クランクが回り、足がペダルに合わせて動きます）。バイクのウインカー・ブレーキランプ・ヘッドライトも動作。自転車には前照灯と尾灯があり、夕方・夜は L キーで点灯します。',
          )}
        </p>
      </Feature>
      <Figure src="/img/features/bicycle-ride.jpg" alt={t('Riding the city bicycle', '自転車で走行')} caption={t('Riding the bicycle on the left of the road.', '車道の左側を自転車で走行。')} />

      <Feature id="realvehicles" title={t('Real Japanese vehicles, for you and the traffic', '実在の日本の乗り物（自分もAIも）')}>
        <p>
          {t(
            'Drive a Toyota Prius, a Crown Comfort taxi, a Suzuki Wagon R, a Carry kei truck, a HiAce van or an Alphard minivan; ride a Yamaha Vino, a Kawasaki Ninja or a Suzuki Hayabusa. The same models fill the AI traffic and the parked cars, with their own wheels turning and working lamps and indicators. The original bicycles stay, and two more join them: the Momo Step-through and the Share E-Bike.',
            'トヨタ プリウス、クラウン コンフォート（タクシー）、スズキ ワゴンR、キャリイ、ハイエース、アルファードを運転し、ヤマハ ビーノ、カワサキ ニンジャ、スズキ ハヤブサに乗れます。同じモデルがAIの交通や路上駐車の車にも使われ、ホイールが回り、ランプやウインカーも動きます。従来の自転車に加え、「もも シティサイクル」と「シェアサイクル 電動アシスト」も登場。',
          )}
        </p>
        <p>
          {t('Inside, every car has its own dashboard, and your arms reach to the wheel: jacket sleeves in a car, a riding jacket and gloves on a motorbike, bare forearms on a bicycle.', '車内には車種ごとのメーターがあり、腕がハンドルまで伸びます。車では上着の袖、バイクではライディングジャケットとグローブ、自転車では素手です。')}
        </p>
        <VehicleGallery />
        <ModelMakers />
      </Feature>

      <Feature id="riderview" title={t("Rider's view with real hands and live mirrors", 'ライダー視点：手とリアルタイムのミラー')} img="/img/features/motorbike-rider-view.jpg" caption={t('Rider’s view on the 1000 cc sports bike: gloved hands on the grips, the dash, and the bar mirrors showing the car behind.', '1000ccスポーツバイクのライダー視点：グリップを握るグローブの手、メーター、後続車が映るミラー。')}>
        <p>
          {t('Every motorbike and bicycle has a first-person view: your hands on the grips (gloves on motorbikes), the handlebar, the speedometer, and on motorbikes mirrors that show the traffic behind you live and turn with the bars. Two-wheelers steer by leaning, so at speed the bars turn less.', 'すべてのバイクと自転車にライダー視点があります。グリップを握る手（バイクはグローブ）、ハンドル、メーター。バイクのミラーには後方がリアルタイムに映り、ハンドルと一緒に動きます。二輪車は傾いて曲がるため、速度が高いほどハンドルの切れ角は小さくなります。')}
        </p>
      </Feature>
      <Figure src="/img/features/bicycle-rider-view.jpg" alt={t('E-bike rider view', '電動アシスト自転車の視点')} caption={t('On the e-bike: hands on the grips.', '電動アシスト自転車：グリップを握る手。')} />

      <Feature id="ebike" title={t('Electric-assist bicycles (電動アシスト自転車)', '電動アシスト自転車')} img="/img/showroom/ebike.jpg" caption={t('The Sakura E-Assist, with its battery on the frame.', 'Sakura E-Assist。バッテリーはフレームに付いています。')}>
        <p>
          {t('Japan has two kinds of everyday bicycle: the ordinary ママチャリ and the electric-assist bicycle used by parents, students and commuters. MICHI has both, and a shared e-bike. An e-bike pulls away from a light faster than an ordinary bicycle, but its top speed is still about 25 km/h.', '日本の普段使いの自転車には、普通のママチャリと、子育て世代・学生・通勤の人が使う電動アシスト自転車があります。MICHIには両方と、シェアサイクルの電動自転車があります。電動アシストは信号からの発進が速いですが、最高速度は約25 km/hです。')}
        </p>
      </Feature>

      <Feature id="bigbikes" title={t('Big motorbikes: 1000 cc sports bike and 1300 cc cruiser', '大型バイク：1000ccスポーツと1300ccクルーザー')} img="/img/showroom/cruiser-1300.jpg" caption={t('The Tenryū 1300 cruiser.', 'Tenryū 1300 クルーザー。')}>
        <p>
          {t('Besides the 原付 scooter and the 250, there are 大型二輪 bikes (large motorcycle licence): the full-fairing Raiden 1000 sports bike and the long, low Tenryū 1300 V-twin cruiser. They pull away gently, turn tightly at walking pace and lean at speed, so slow down before the bend. Both follow the same speed limits and rules as cars, with motorcycle fines.', '原付と250ccのほかに、大型二輪があります。フルカウルのスポーツ Raiden 1000 と、長く低いVツインのクルーザー Tenryū 1300 です。発進は穏やかで、低速では小回りがきき、速度があると車体が傾きます。カーブの手前で減速しましょう。制限速度やルールは車と同じで、反則金は二輪車の額です。')}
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
            'The same mistake is treated differently depending on what you ride, as in Japan. Cars and motorbikes pay fines (lower for motorbikes and mopeds); bicycle riders aged 16+ get a “blue ticket” fine (system in force since 1 April 2026).',
            '日本と同じく、同じ違反でも乗り物によって扱いが変わります。車・バイクは反則金（バイク・原付は少し安い）。16歳以上の自転車は「青切符」（2026年4月1日から）。',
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
                <Td>{t('Violation: ¥9,000', '違反：9,000円')}</Td>
                <Td>{t('Violation: ¥7,000 / ¥6,000', '違反：7,000円／6,000円')}</Td>
                <Td>{t('Allowed slowly, pedestrians first. Over ~10 km/h: ¥3,000', '徐行・歩行者優先なら可。約10 km/h超：3,000円')}</Td>
              </tr>
              <tr>
                <Td>{t('Red light', '信号無視')}</Td>
                <Td>¥9,000</Td>
                <Td>¥7,000 / ¥6,000</Td>
                <Td>{t('¥6,000', '6,000円')}</Td>
              </tr>
              <tr>
                <Td>{t('Not stopping at 止まれ', '一時不停止')}</Td>
                <Td>¥7,000</Td>
                <Td>¥6,000 / ¥5,000</Td>
                <Td>{t('¥5,000', '5,000円')}</Td>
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
          {t('People on their phones walk a little slower, start later when the signal turns green and misjudge gaps.', 'スマホを見ている人は少し遅く歩き、青になっても出足が遅れ、車間の判断を誤ります。')}
        </p>
        <p className="text-[0.95rem] text-muted">
          {t('These are plausible simulation settings drawn from published tendencies, not measured data.', 'これらは研究で知られた傾向をもとにしたシミュレーション上の設定値であり、実測データではありません。')}
        </p>
      </Feature>

      <Feature id="signals" title={t('Japanese traffic signals: hoods, arrows and push buttons', '日本の信号機：フード・矢印・押しボタン')} img="/img/features/signal-arrow.jpg" caption={t('A main junction: the round lamp is red, and green arrows show the ways that may go.', '主要交差点：丸い灯は赤でも、青い矢印の方向には進めます。')}>
        <p>
          {t('Vehicle signals have a hood (visor) over every lamp. As in Japan, signals have three, four, five or six lamps: at 53 of the 113 junctions one, two or three green arrows sit under the round lamps. The main light is red and the arrows show who may still go. Turning on the arrow is legal; going straight on red is not. At one or two busy junctions all cars stop together and people cross in every direction at once (歩車分離式).', '車両用信号には、灯ごとにフード（ひさし）が付いています。日本と同じように3灯・4灯・5灯・6灯の信号機があり、信号つき交差点113か所のうち53か所には、丸い灯の下に矢印灯が1つから3つあります。赤のとき、青矢印の方向にだけ進めます。赤信号での直進は違反です。人の多い1〜2か所の交差点は歩車分離式で、車がすべて止まり、歩行者が一斉に渡ります。')}
        </p>
        <p>
          {t(
            'Pedestrian signals hang from an arm on the same pole as the vehicle signal (or on their own pole across the road), with a red standing figure and a green walking figure made of LEDs. Push-button crossings have the 押ボタン式 plate and a yellow box on the pole (「おしてください」). On foot, press E at the kerb: the light on the button says おまち下さい, and the green man comes sooner. Other pedestrians press it too.',
            '歩行者用信号は車両用信号と同じ柱の腕木（または道路の反対側の専用柱）に付き、赤の立ち姿・青の歩く姿がLEDで表示されます。押しボタン式の横断歩道には「押ボタン式」の表示板と、柱の黄色い押しボタン箱（「おしてください」）があります。歩いているときは、歩道の端でEキーを押すと「おまち下さい」が光り、青になるのが早まります。ほかの歩行者も押します。',
          )}
        </p>
      </Feature>
      <Figure src="/img/features/ped-signal-pushbutton.jpg" alt={t('Pedestrian signal with push button', '押しボタン式の歩行者用信号')} caption={t('Pedestrian signal on the shared pole, with the 押ボタン式 plate and the yellow push-button box.', '共用柱の歩行者用信号。「押ボタン式」の表示板と黄色い押しボタン箱。')} />

      <Feature id="town" title={t('Five Japanese maps', '日本の5つのマップ')} img="/img/maps/mega-city.jpg" caption={t('Minato Chuo, the big city.', '大都市「みなと中央」。')}>
        <p>
          {t(
            'Besides the driving school there is Sakuragaoka, an everyday town with a hillside to the north and rice fields to the south; Midorisato, a farming valley with rivers, farmhouses, light traffic and a mountain road through a tunnel; and Minato Chuo, a city of skyscrapers and multi-lane avenues with buses, crowds, a canal and a long bridge to the Mukōjima district. Every junction and every sharp corner has a light: full signals, or a flashing one where it is quiet. Streets have real-looking homes, cherry trees, grass, vending machines, post boxes and phone booths.',
            '教習所のほかに、北に丘、南に田んぼのある日常の街「桜ヶ丘」、川と農家、トンネルを抜ける山道があり交通量の少ない「みどり里」、高層ビルと多車線の大通りにバスと人があふれ、運河と向島へ渡る大きな橋のある「みなと中央」。すべての交差点と急な曲がり角に信号があります（静かな場所は点滅信号）。住宅・桜・草・自動販売機・郵便ポスト・公衆電話も本物らしく並びます。',
          )}
        </p>
        <p>
          {t('In town: left-hand traffic, push-button crossings, 止まれ, Zone 30 and school zones, a railway with level crossings, a flyover, two rivers with bridges, a shrine, a convenience store, a school and a clinic. Some main roads are very busy.', '街：左側通行、押しボタン信号、止まれ、ゾーン30とスクールゾーン、線路と踏切、立体交差、橋のかかる2本の川、神社、コンビニ、学校、診療所。交通量のとても多い大通りもあります。')}
        </p>
      </Feature>

      <Feature id="oldtown" title={t('Old town and nightlife', '旧市街と夜の街')} img="/img/world/old.jpg" caption={t('The main street of Nakama, the old town.', '旧市街「なかま」の本通り。')}>
        <p>
          {t('Nakama is an invented town in the spirit of the old parts of Fukuoka: wooden merchant houses with lattice fronts, white storehouses, a stone-paved highway with gutters at its sides, a shrine, a public bath, bar streets with neon signs, and food stalls with red lanterns by the river. The big city has a club street too, with bars, a cinema and bright billboards.', '「なかま」は、福岡の古い町並みの雰囲気を参考にした架空の町です。格子のある木造の町家、白い土蔵、側溝のある石畳の街道、神社、銭湯、ネオンの飲み屋街、赤ちょうちんの屋台が川べりに並びます。大都市にも、バーや映画館、明るい看板のあるクラブ街があります。')}
        </p>
      </Feature>

      <Feature id="streets" title={t('Shops, signs and footbridges', 'お店・標識・歩道橋')} img="/img/game/footbridge.jpg" caption={t('People walk over the footbridge, and so can you.', '歩道橋は、ほかの歩行者も、あなたも渡れます。')}>
        <p>
          {t('Along the roads stand second-hand shops, sushi and burger restaurants, schools, baseball grounds, parks and temples, with numbered parking spaces and roofed bicycle stands. Road signs, blue direction boards with place names and distances, junction names and mirrors at blind corners help you find your way. Signals are made of LED dots, and pedestrian signals carry the push-button plate.', '道沿いには、リユース店、寿司やハンバーガーの店、学校、野球場、公園、お寺が並び、番号つきの駐車場や屋根つきの駐輪場もあります。道路標識、地名と距離を示す青い案内板、交差点の名前、見通しの悪い角のカーブミラーが道案内をします。信号はLEDの粒で光り、歩行者用信号には押ボタン式の表示板があります。')}
        </p>
        <p>
          {t('Buses stop at their stops and people get on, trucks and taxis are everywhere, and ambulances and patrol cars pass by. Other vehicles now turn on real curves, with the front wheels leading and the rear following.', 'バスは停留所に止まって人を乗せ、トラックやタクシーも多く走ります。救急車やパトカーも通ります。ほかの車は、前輪から曲がり後輪がついてくる、本物らしい曲がり方になりました。')}
        </p>
      </Feature>

      <Feature id="sites" title={t('Hospital, university and warehouse store', '病院・大学・倉庫市場')} img="/img/features/hospital-parking.jpg" caption={t('Sakuragaoka General Hospital and its car park.', '桜ヶ丘総合病院と駐車場。')}>
        <p>
          {t('The town has three big destinations, each with a marked car park: KURA WAREHOUSE (a fictional warehouse store), Sakuragaoka University and Sakuragaoka General Hospital.', '街には駐車場のある3つの大きな施設があります。KURA WAREHOUSE（架空の倉庫市場）、桜ヶ丘大学、桜ヶ丘総合病院です。')}
        </p>
      </Feature>

      <Feature id="school" title={t('Driving-school course and lessons', '教習所コースと教習')} img="/img/features/school-campus.jpg" alt={t('Driving-school course', '教習所コース')} caption={t('The driving school from above: the canal with bridges, sakura trees and flower beds, the curves and the open practice area.', '上から見た教習所：橋のかかる水路、桜並木と花壇、カーブ、広い練習エリア。')}>
        <p>
          {t('S-curve, crank, hill start, a level crossing with real trains, and parking on a driving-school course, with an instructor in the seat beside you, plus 15 challenges. The full course has 22 lessons from starting the engine to the final test. You pass on how you drive: keep repeating a mistake and you take the lesson again. The school stands in its own small town with streets on all sides and a river.', 'S字・クランク・坂道発進・電車が通る踏切・駐車を、隣に座る教官と練習できます。15のチャレンジもあります。教習は、エンジンのかけ方から卒業検定まで22課。同じミスを繰り返すと、もう一度受けます。教習所のまわりには小さな街と川があります。')}
        </p>
      </Feature>

      <Feature id="exam" title={t('Driving exam with certificate', '合格証つき運転免許試験')} img="/img/game/exam.jpg" caption={t('Choose the place, the vehicle and the weather.', '場所・車両・天気を選びます。')}>
        <p>
          {t('Sit the exam on any of the five maps, with a car or a motorbike. You are marked from putting on your belt to the last stop: 100 points at the start, 70 needed, and a red light or a missed stop sign ends it at once. Then come 20 theory questions, different each time, of which 18 must be right. Pass both and save a certificate (PDF) with your name.', '5つのマップで、車でもバイクでも受けられます。シートベルトから最後の停車まで採点され、100点から始まって70点以上で合格。信号無視や一時不停止は、その場で中止です。続いて、毎回変わる学科問題が20問。18問以上の正解が必要です。両方に合格すると、名前入りの合格証（PDF）を保存できます。')}{' '}
          <Link to="/docs#exam" className="font-semibold text-accent underline">{t('How the exam works', '試験の流れ')}</Link>
        </p>
      </Feature>

      <Feature id="situations" title={t('Never the same drive twice', '同じ走行は二度とない')} img="/img/features/roadworks.jpg" alt={t('Roadworks with cones ahead', '前方の道路工事とコーン')} caption={t('Roadworks ahead: slow down, check behind you, signal and pass.', 'この先、道路工事。減速、後方確認、合図をして通過。')}>
        <p>
          {t('Roadworks with cones and barriers, broken-down vehicles with their hazard lights on, trains, heavy traffic on the main roads, and people who step out while looking at a phone. They turn up in new places on every free drive, and the instructor tells you what to do.', 'コーンやバリケードのある工事、ハザードをつけた故障車、電車、大通りの渋滞、スマホを見ながら出てくる人。自由走行のたびに場所が変わり、教官がどうすればよいかを伝えます。')}
        </p>
      </Feature>



      <Feature id="police" title={t('Fines and police', '反則金と警察')}>
        <p>
          {t('Every rule you break takes money, as in Japan. The amounts are those the Japanese police publish. In the town, the countryside and the city, the police chase you if you kill or badly hurt somebody. When you are arrested, the game is over. There are no police on the driving-school map.', '違反をすると、日本と同じように反則金がかかります。金額は警察の公表どおり。町・田舎・大都市では、人をはねて死なせたり大けがをさせたりすると、パトカーが追ってきます。逮捕されるとゲームオーバー。教習所のマップに警察はいません。')}
        </p>
      </Feature>

      <Feature id="trains" title={t('Trains and level crossings', '電車と踏切')} img="/img/world/train.jpg" caption={t('A Shinkansen passes a level crossing in the countryside.', '田舎の踏切を通る新幹線。')}>
        <p>
          {t(
            'Three railways with six tracks run in closed loops of different shapes on every map, joined by connecting tracks. Every kind of train comes, and they change while you drive: Shinkansen, JR local trains in the colours of their lines, a limited express, freight, country railcars and a steam train. The longest have 16 carriages, about 320 m, on steel wheels with flanges. In the town and the city some lines run on bridges and some on the ground; in the countryside they run on the ground. Before each train the bell rings, red lamps flash and the barriers close. The barriers are solid: they stop a slow car, and break and damage it when you are fast. Get in front of a train, in a car or on foot, and the screen goes black: the game tells you what killed you and what to do better, then starts again.',
            'どのマップにも、形の違う3つの環状路線、合わせて6本の線路があり、連絡線でつながっています。いろいろな電車が入れ替わりながら走ります。新幹線、路線の色をしたJRの普通電車、特急、貨物列車、田舎の気動車、蒸気機関車。長い列車は16両、約320 m。鉄の車輪にはフランジもあります。町と都市では高架の路線と地上の路線があり、田舎では地上を走ります。電車の前には警報が鳴り、赤い灯が点滅し、遮断機が下ります。遮断棒は本物の障害物で、ゆっくりなら車が止まり、速いと折れて車が傷つきます。車でも徒歩でも電車の前に出ると、画面は真っ黒に。原因と、どうすればよかったかが示され、最初からやり直しになります。',
          )}
        </p>
      </Feature>

      <Feature id="research" title={t('Data for research and teaching', '研究・教育のためのデータ')} img="/img/game/data.jpg" caption={t('At the end of a drive: a name, then CSV, PDF or both.', '運転の終わりに名前を入れ、CSV・PDF・両方から選びます。')}>
        <p>
          {t('Switch it on in the options and every drive or walk is recorded: more than 120 columns on speed, lane position, distance to others, signals, violations and accidents, up to 60 times a second. The CSV file is for analysis, the PDF is a report with advice for the driver. Everything stays on your computer; while it is off, nothing is recorded.', '設定でオンにすると、運転や歩行を記録します。速度、車線内の位置、ほかの車や人との距離、信号、違反、事故など120以上の列を、最大で毎秒60回。CSVは分析用、PDFは運転者へのアドバイス付きレポートです。データはパソコンの中だけに保存され、オフのときは何も記録しません。')}{' '}
          <Link to="/docs#research" className="text-accent underline">{t('How it works', '使い方')}</Link>
        </p>
      </Feature>

      <Feature id="ready" title={t('Belt, helmet, key, engine', 'ベルト・ヘルメット・キー・エンジン')} img="/img/game/ready.jpg" alt={t('Putting on the helmet before riding', '乗る前にヘルメットをかぶる')}>
        <p>
          {t(
            'Every drive begins as in real life. In a car: seatbelt, key, brake and engine, lever to D, parking brake. On a motorbike: helmet, key, engine, side stand, first gear. On a bicycle: helmet and stand. A moving picture shows each step and its key. Enter skips it, and you can switch it off.',
            'どの運転も、本物と同じ準備から始まります。車はシートベルト、キー、ブレーキを踏んで始動、D レンジ、駐車ブレーキ。バイクはヘルメット、キー、エンジン、スタンド、1速。自転車はヘルメットとスタンド。動く絵が手順とキーを教えます。Enter で省略でき、オフにもできます。',
          )}
        </p>
        <p className="mt-2">
          {t('For simulator hardware: a real clutch that can stall the engine, head tracking (OpenTrack), data for dashboards and motion seats (OutGauge, OutSim), and vibration in the controller.', 'シミュレーター機器にも対応：エンストするクラッチ操作、ヘッドトラッキング（OpenTrack）、外部メーターとモーション機器への出力（OutGauge・OutSim）、コントローラーの振動。')}
        </p>
      </Feature>

      <Feature id="cockpit" title={t('Cockpit, mirrors and cameras', '運転席・ミラー・カメラ')} img="/img/town-cockpit.jpg" alt={t("Driver's view", '運転席からの眺め')}>
        <p>
          {t(
            'Right-hand-drive cockpit with live rear-view and door mirrors, a dashboard for each car, a parking camera (P), and a chase view (C to switch).',
            '右ハンドルの運転席。ルームミラー・ドアミラーが実際に映り、車種ごとのメーター、駐車用バックカメラ（P）、追従視点（C で切替）。',
          )}
        </p>
        <p className="mt-2">
          {t('Both door mirrors can be adjusted in Options and in the pause menu (Esc), and the setting is kept. Hold U for the horn: a two-tone horn on a car, a lighter one on a motorbike, and a ringing bell (チリンチリン) on a bicycle.', '左右のドアミラーは「設定」と一時停止メニュー（Esc）で調整でき、保存されます。Uを押している間、車は2音のクラクション、バイクは軽い音のホーン、自転車はベル（チリンチリン）が鳴ります。')}
        </p>
      </Feature>

      <Feature id="petrol" title={t('Petrol, konbini and money', '給油・コンビニ・お金')} img="/img/game/konbini.jpg" alt={t('A convenience store with an open door', '入口の開いたコンビニ')}>
        <p>
          {t(
            'Every drive begins with ¥2,000,000. A good stop or giving way pays ¥5,000, a minute without a mistake ¥10,000, and jobs pay too. Broken rules and repairs cost money. Cars and motorbikes need petrol: stop beside a pump, get out and choose how much to pay. Walk into a convenience store, use vending machines, or call for help from a phone booth. All of it is on every map, in free driving.',
            '毎回200万円から始まります。正しい一時停止や歩行者への譲りで5,000円、ミスのない1分間で10,000円、仕事でも増えます。違反と修理代で減ります。車とバイクは給油が必要です。給油機の横に止まり、降りて金額を選びましょう。コンビニに歩いて入ったり、自動販売機を使ったり、公衆電話で助けを呼んだりもできます。自由運転なら、すべてのマップで使えます。',
          )}
        </p>
      </Feature>

      <Feature id="weather" title={t('Time of day and weather', '時間帯と天気')} img="/img/game/storm.jpg" alt={t('A storm in town', '街の嵐')}>
        <p>
          {t(
            'Morning, day, afternoon, dusk and night; sunny, cloudy, rain, storm with lightning, fog and snow. Choose them, also in the middle of a drive, and they stay that way, or let them change by themselves. Visibility, tyre grip and safe following distances change with them; headlights, high beam and street lights work.',
            '朝・昼・午後・夕方・夜、晴れ・くもり・雨・雷をともなう嵐・霧・雪。運転中でも自分で選べて、そのまま変わりません。自動で変えることもできます。視界・タイヤのグリップ・安全な車間距離が変わり、ヘッドライト・ハイビーム・街灯も機能します。',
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

      <Feature id="devices" title={t('PC, Mac and steering wheels', 'Windows・Mac・ハンコン')}>
        <p>
          {t(
            'The game runs on Windows 10 and 11 and on every Mac from macOS 11 on. Play with the keyboard, a game controller or a USB steering wheel with pedals (Fanatec, Logitech, Thrustmaster, MOZA, HORI and others). Known wheels are recognised, and a guided set-up covers the rest.',
            'Windows 10・11と、macOS 11以降のMacで動きます。キーボード、ゲームパッド、ペダル付きUSBハンコン（Fanatec、ロジクール、Thrustmaster、MOZA、HORIなど）で遊べます。対応機種は自動で認識し、ほかの機種は案内に沿って設定できます。',
          )}{' '}
          <Link to="/downloads" className="text-accent underline">
            {t('Download the game', 'ゲームをダウンロード')}
          </Link>
        </p>
      </Feature>

      <section id="carla" className="mt-14 border-t border-line pt-10">
        <h2 className="text-2xl font-bold tracking-tight text-ink">{t('MICHI compared with CARLA', 'MICHI と CARLA の比較')}</h2>
        <div className="mt-4 space-y-4 text-base leading-7 text-body">
          <p>
            {t('CARLA is the best-known open-source driving simulator. It is built for autonomous-driving research: training and testing self-driving software with realistic sensors. MICHI is a game about something else: how people drive, ride and walk in Japanese traffic.', 'CARLA は最もよく知られたオープンソースの運転シミュレーターで、自動運転の研究（リアルなセンサーで自動運転ソフトを学習・評価）のために作られています。MICHI のテーマは別で、「日本の交通の中で人がどう運転し、乗り、歩くか」を体験するゲームです。')}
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
                  [t('Main purpose', '主な目的'), t('Learning to drive, ride and walk by Japanese rules', '日本のルールで運転・歩行を学ぶ'), t('Training and testing autonomous-driving software', '自動運転ソフトの学習・評価')],
                  [t('Runs on', '動作環境'), t('A Windows or Mac computer, without internet', 'Windows・Macのパソコン（オフライン可）'), t('Windows or Linux; about 20 GB of disk (225 GB for the Unreal Engine 5 version), strong graphics card recommended', 'Windows／Linux。約20 GBの空き容量（Unreal Engine 5版は225 GB）、高性能GPUを推奨')],
                  [t('Engine', 'エンジン'), t('C++ with Google Filament (starts in seconds)', 'C++ と Google Filament（数秒で起動）'), t('Unreal Engine (photo-realistic graphics)', 'Unreal Engine（写実的なグラフィック）')],
                  [t('Traffic side and roads', '通行区分と道路'), t('Left-hand traffic, Japanese signs, markings, 止まれ, 路側帯, push-button crossings, 踏切, kerbs and pavements', '左側通行、日本の標識・標示、止まれ、路側帯、押しボタン信号、踏切、縁石と歩道'), t('Built-in towns drive on the right; Japanese roads would have to be built', '標準の街は右側通行。日本の道路は自作が必要')],
                  [t('Traffic law', '交通法規'), t('Japanese rules built in: real fines per vehicle class (car, motorbike, 原付, bicycle blue ticket), police after a serious accident', '日本のルールを内蔵：車種別の反則金（車・バイク・原付・自転車の青切符）、重大事故での警察の出動'), t('No national traffic-law system; the CARLA Leaderboard scores infractions of autonomous agents', '国の交通法規の仕組みはなし。CARLA Leaderboard は自動運転エージェントの違反を採点')],
                  [t('Player vehicles', '操作できる乗り物'), t('RHD cars (kei to SUV, AT/MT), 原付, 250 cc, 1000 cc sports, 1300 cc cruiser, city bicycle, electric-assist bicycle', '右ハンドル車（軽〜SUV、AT/MT）、原付、250cc、1000ccスポーツ、1300ccクルーザー、ママチャリ、電動アシスト自転車'), t('Many cars, plus motorbikes and bicycles as vehicle blueprints, in right-hand traffic', '多数の車、バイク・自転車もブループリントとして用意（右側通行）')],
                  [t('Cyclist behaviour', '自転車の行動'), t('AI cyclists ride in the lane, on the 路側帯 strip or slowly on the pavement, yield to walkers, avoid right turns', 'AI自転車が車線・路側帯・歩道（徐行）を走り、歩行者に譲り、右折を避ける'), t('Cyclists are driven like other vehicles in the lanes', '自転車は他の車両と同じく車線を走行')],
                  [t('Pedestrians', '歩行者'), t('Children, teens, adults, elderly; men and women; each with patience, red-light risk, gap choice, reaction time, phone use, children who dash out', '子ども・10代・大人・高齢者、男女。それぞれ我慢強さ・赤信号リスク・車間の選び方・反応時間・スマホ・子どもの飛び出しを持ち、すべて記録'), t('Many walker models, including children; behaviour comes from a generic AI controller and a global crossing factor — personal traits must be scripted', '子どもを含む多様な歩行者モデル。行動は汎用AIコントローラーと全体の横断係数で決まり、個人の特性はスクリプトで作る必要あり')],
                  [t('Driver training', '運転教育'), t('Driving-school course with an instructor, pre-drive checks, lessons and scoring; coaching prompts in English and Japanese', '教官付きの教習所コース、運転前点検、課題と採点。日英の指導メッセージ'), t('Not a training product', '教育用ではない')],
                  [t('Sensors for AI', 'AI用センサー'), t('Not the goal: driver view, mirrors, rear camera only', '目的外：運転席視点・ミラー・バックカメラのみ'), t('Cameras (RGB, depth, segmentation), LiDAR, radar, GNSS, IMU and more', 'カメラ（RGB・深度・セグメンテーション）、LiDAR、レーダー、GNSS、IMU など')],
                  [t('Programming interface', 'プログラミング'), t('Edit the C++ source', 'C++ のソースを編集'), t('Python and C++ client API, ROS / ROS 2 bridge, ScenarioRunner with OpenSCENARIO', 'Python・C++ クライアントAPI、ROS／ROS 2 ブリッジ、OpenSCENARIO 対応の ScenarioRunner')],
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
              <li>{t('you want to learn to drive in Japan', '日本での運転を学びたい')}</li>
              <li>{t('you want to play on an ordinary computer', '普通のパソコンで遊びたい')}</li>
              <li>{t('you need Japanese rules, fines and road culture out of the box', '日本のルール・反則金・道路文化がすぐに必要')}</li>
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

      <Feature id="developers" title={t('Change the game yourself', '自分でゲームを変える')}>
        <p>
          {t('MICHI is open source. Add vehicles, build your own town, change how pedestrians or other drivers behave, or add rules and fines.', 'MICHI はオープンソースです。車両の追加、街の作成、歩行者やほかの車の行動の変更、ルール・反則金の追加ができます。')}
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

import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useT } from '../../i18n';
import { Figure, SiteLayout } from './SiteLayout';

function Feature({ id, icon, title, children, img, alt, caption }: { id: string; icon: string; title: string; children: ReactNode; img?: string; alt?: string; caption?: string }) {
  return (
    <section id={id} className="mt-14 scroll-mt-6">
      <h2 className="flex items-start gap-3 text-xl font-semibold text-slate-900">
        <span aria-hidden className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-lg leading-none">
          {icon}
        </span>
        <span className="pt-1">{title}</span>
      </h2>
      <div className="mt-3 space-y-3 text-sm leading-7 text-slate-600">{children}</div>
      {img && <Figure src={img} alt={alt ?? title} caption={caption} />}
    </section>
  );
}

const Th = ({ children }: { children: ReactNode }) => <th className="border-b border-slate-200 bg-slate-50 px-3 py-2 text-left font-semibold text-slate-800">{children}</th>;
const Td = ({ children }: { children: ReactNode }) => <td className="border-b border-slate-100 px-3 py-2 align-top">{children}</td>;

/** Everything MICHI can do, with screenshots. */
export function FeaturesPage() {
  const t = useT();
  const toc: [string, string][] = [
    ['vehicles', t('Car, motorbike or bicycle', '車・バイク・自転車')],
    ['rules', t('Rules for each vehicle', '乗り物ごとのルール')],
    ['traffic', t('Mixed AI traffic', '混在するAI交通')],
    ['pedestrians', t('Every kind of pedestrian', 'さまざまな歩行者')],
    ['town', t('A Japanese town', '日本の街')],
    ['school', t('Driving school', '教習所')],
    ['cockpit', t('Cockpit and cameras', '運転席とカメラ')],
    ['weather', t('Time and weather', '時間帯と天気')],
    ['safety', t('Following distance and damage', '車間距離と損傷')],
    ['devices', t('PC, tablet, phone and wheels', 'PC・タブレット・スマホ・ハンコン')],
    ['research', t('Research data', '研究データ')],
  ];
  return (
    <SiteLayout
      wide
      title={t('Features', '機能')}
      intro={t(
        'MICHI is a Japanese driving simulator that runs in your browser. Here is everything it can do — new features are added here with screenshots.',
        'MICHI はブラウザで動く日本の運転シミュレーターです。できることをすべて紹介します（新機能もスクリーンショット付きで追加していきます）。',
      )}
    >
      <nav className="mt-6 flex flex-wrap gap-2 text-sm">
        {toc.map(([id, label]) => (
          <a key={id} href={`#${id}`} className="rounded-full bg-slate-100 px-3 py-1 text-slate-700 hover:bg-blue-50 hover:text-blue-800">
            {label}
          </a>
        ))}
      </nav>

      <Feature id="vehicles" icon="🚲" title={t('Choose a car, a motorbike or a bicycle', '車・バイク・自転車から選べる')} img="/img/features/vehicle-picker.jpg" caption={t('The vehicle step of the menu: three tabs — Cars, Motorbikes, Bicycles.', 'メニューの「乗り物」画面：自動車・バイク・自転車の3つのタブ。')}>
        <p>
          {t(
            'Pick from right-hand-drive cars (kei cars to SUVs, automatic or manual), a 50 cc 原付 scooter, a 250 cc motorcycle or a ママチャリ city bicycle. Each has its own physics: a bicycle is pedalled at cycling pace, the scooter buzzes up to its legal 30 km/h, the 250 pulls like a car.',
            '右ハンドルの車（軽自動車からSUVまで、AT/MT）、50cc原付スクーター、250ccバイク、ママチャリから選べます。自転車はペダルをこぐ速さ、原付は法定の30 km/hまで、250ccは車並みの加速など、それぞれ物理特性が違います。',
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

      <Feature id="rules" icon="⚖️" title={t('Japanese rules for each kind of vehicle', '乗り物ごとの日本の交通ルール')}>
        <p>
          {t(
            'The same mistake is treated differently depending on what you ride, as in Japan. Cars and motorbikes get demerit points and fines (lower for motorbikes and mopeds); bicycle riders aged 16+ get a “blue ticket” fine with no points (system in force since 1 April 2026).',
            '日本と同じく、同じ違反でも乗り物によって扱いが変わります。車・バイクは違反点数と反則金（バイク・原付は少し安い）。16歳以上の自転車は点数なしの「青切符」（2026年4月1日から）。',
          )}
        </p>
        <div className="overflow-x-auto">
          <table className="w-full border border-slate-200 text-sm">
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
                <Td>{t('250 cc as signed; 原付 30 km/h everywhere', '250ccは標識どおり、原付はどこでも30 km/h')}</Td>
                <Td>{t('No speeding offence in the simulator', 'シミュレーター上は速度違反なし')}</Td>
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
        <p className="text-xs text-slate-500">
          {t('Simplified reference based on National Police Agency and prefectural police information; not legal advice.', '警察庁・各都道府県警察の公開情報をもとにした簡略版です。法的助言ではありません。')}
        </p>
      </Feature>

      <Feature id="traffic" icon="🚦" title={t('Mixed AI traffic: cars, cyclists, scooters and motorbikes', '車・自転車・原付・バイクが混在するAI交通')} img="/img/features/ai-cyclists.jpg" caption={t('An AI cyclist keeping to the kerb, with cars behind.', '路肩寄りを走るAIの自転車と後続の車。')}>
        <p>
          {t(
            'Whatever you choose to drive, the town is always a mix: AI cars, cyclists, 原付 scooters and motorcycles on both sides of the road. As in Japan, only cyclists leave the lane: some ride slowly on the pavement (7–10 km/h, on the roadway side, slowing and stopping for pedestrians), some use the 路側帯 strip outside the white edge line, and others ride in the lane near the kerb at 12–20 km/h. Scooters keep to 30 km/h, and bicycles and scooters avoid turning right across traffic (in Japan they make a two-stage right turn).',
            '自分が何に乗っても、街には常にAIの車・自転車・原付・バイクが両方向に走っています。日本と同じく、車線を外れて走るのは自転車だけ：歩道を徐行する人（7〜10 km/h、車道寄り、歩行者がいれば減速・停止）、白線の外側の路側帯を走る人、車線の左端を12〜20 km/hで走る人がいます。原付は30 km/h。自転車と原付は交通を横切る右折を避けます（日本では二段階右折）。',
          )}
        </p>
        <p>
          {t(
            'AI cars overtake cyclists by moving out and slowing to a safe passing speed — the 2026 rule says drivers must keep a safe gap or slow down when passing a bicycle. If you ride a bicycle near the kerb, cars pass you the same way. Riders lean into turns and show indicators and brake lights.',
            'AIの車は自転車を追い越すとき、横に間隔をあけて速度を落とします（2026年の改正で、自転車の側方を通過するときは安全な間隔をとるか徐行が必要）。自分が自転車で路肩寄りを走れば、車も同じように追い越します。',
          )}
        </p>
      </Feature>

      <Feature id="pedestrians" icon="🚶" title={t('Every kind of pedestrian, each with their own behaviour', 'さまざまな歩行者と、それぞれの行動')} img="/img/features/pedestrians.jpg" caption={t('Riding a bicycle slowly on the pavement among pedestrians — allowed for bicycles, a violation for cars.', '歩行者のいる歩道を自転車で徐行。自転車は可、車は違反。')}>
        <p>
          {t(
            'Pedestrians are children, teenagers, adults and older people, women and men, in a mix close to a Japanese street (many older people, school children with randoseru backpacks). Each person gets personal traits from their age and gender, based on common findings in pedestrian research:',
            '歩行者は子ども・10代・大人・高齢者、女性・男性で、日本の街に近い構成です（高齢者が多く、ランドセルの小学生も）。歩行者研究でよく知られた傾向をもとに、年齢と性別から一人ひとりの特性が決まります：',
          )}
        </p>
        <div className="overflow-x-auto">
          <table className="w-full border border-slate-200 text-sm">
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
        <p className="text-xs text-slate-500">
          {t('These are plausible simulation settings drawn from published tendencies, not measured data.', 'これらは研究で知られた傾向をもとにしたシミュレーション上の設定値であり、実測データではありません。')}
        </p>
      </Feature>

      <Feature id="town" icon="🏙" title={t('A Japanese town', '日本の街')} img="/img/features/river-bridge.jpg" caption={t('A wide junction by the Sakura River (桜川), with railings along its banks.', '桜川のそばの広い交差点。川岸には柵があります。')}>
        <p>
          {t(
            'Left-hand traffic with signals, push-button crossings, 止まれ, Zone 30 and school zones, a level crossing, curve mirrors, a river with bridges, a shrine, a convenience store, a school and a clinic you can drive to with the map.',
            '左側通行、信号、押しボタン式横断歩道、止まれ、ゾーン30・スクールゾーン、踏切、カーブミラー、橋のかかる川、神社、コンビニ、学校、医院など。地図で目的地を選んで走れます。',
          )}
        </p>
      </Feature>

      <Feature id="school" icon="🏫" title={t('Driving-school course and lessons', '教習所コースと教習')} img="/img/school-course.jpg" alt={t('Driving-school course', '教習所コース')}>
        <p>
          {t(
            'S-curve, crank, hill start, level crossing and parking on a driving-school course, with an instructor who scores you out of 100, plus timed missions with rewards.',
            '教習所コースで S字・クランク・坂道発進・踏切・駐車。教官が100点満点で採点します。報酬つきのタイムミッションもあります。',
          )}
        </p>
      </Feature>

      <Feature id="cockpit" icon="🎛" title={t('Cockpit, mirrors and cameras', '運転席・ミラー・カメラ')} img="/img/town-cockpit.jpg" alt={t("Driver's view", '運転席からの眺め')}>
        <p>
          {t(
            'Right-hand-drive cockpit with live rear-view and door mirrors, a dashboard for each car, a rear camera when reversing, and a chase view (C to switch).',
            '右ハンドルの運転席。ルームミラー・ドアミラーが実際に映り、車種ごとのメーター、後退時のバックカメラ、追従視点（C で切替）。',
          )}
        </p>
      </Feature>

      <Feature id="weather" icon="🌧" title={t('Time of day and weather', '時間帯と天気')}>
        <p>
          {t(
            'Morning, day, afternoon, dusk and night; clear, rain, fog and snow. Visibility, tyre grip and safe following distances change with them; headlights, high beam and street lights work.',
            '朝・昼・午後・夕方・夜、晴れ・雨・霧・雪。視界・タイヤのグリップ・安全な車間距離が変わり、ヘッドライト・ハイビーム・街灯も機能します。',
          )}
        </p>
      </Feature>

      <Feature id="safety" icon="↔️" title={t('Following distance and damage', '車間距離と損傷')}>
        <p>
          {t(
            'The HUD shows the gap to the vehicle ahead against the Japanese guideline (speed − 15 m up to 60 km/h, doubled in the wet). Tailgating is a violation (1 point, ¥6,000). Collisions add damage; at 100 % the vehicle is out of action and you can restart.',
            '前の車との車間距離を日本の目安（60 km/h以下は速度−15 m、雨天は2倍）とともに表示。車間距離不保持は違反（1点・6,000円）。衝突で損傷がたまり、100%で走行不能になり再スタートできます。',
          )}
        </p>
      </Feature>

      <Feature id="devices" icon="📱" title={t('PC, tablet, phone and steering wheels', 'PC・タブレット・スマホ・ハンコン')}>
        <p>
          {t(
            'Best on a desktop PC or a tablet. Phones get a minimal touch layout (small map, simple buttons). Keyboard, touch, game pads and steering wheels with pedals are supported. If it is slow, ',
            'PCまたはタブレット推奨。スマホでは最小限のタッチ画面（小さな地図、シンプルなボタン）になります。キーボード・タッチ・ゲームパッド・ハンドル＆ペダルに対応。重い場合は',
          )}
          <Link to="/install" className="text-blue-800 underline">
            {t('install it on your computer', '自分のPCにインストール')}
          </Link>
          {t('.', 'できます。')}
        </p>
      </Feature>

      <Feature id="research" icon="📊" title={t('Research data', '研究データ')} img="/img/guide/9-results.jpg" alt={t('Results', '結果')}>
        <p>
          {t(
            'Every drive records telemetry (speed, pedals, steering, position) and events (violations, near misses, collisions, pedestrian behaviour, vehicle type). Download it as CSV/JSON from the results screen. See the ',
            '走行ごとにテレメトリ（速度・ペダル・ハンドル・位置）とイベント（違反、ヒヤリハット、衝突、歩行者の行動、乗り物の種類）を記録し、結果画面から CSV/JSON でダウンロードできます。詳しくは',
          )}
          <Link to="/docs#research" className="text-blue-800 underline">
            {t('guide', 'ガイド')}
          </Link>
          {t('.', 'へ。')}
        </p>
      </Feature>
    </SiteLayout>
  );
}

import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useT, type T } from '../../i18n';
import { KeyboardMap } from './KeyboardMap';
import { SiteLayout } from './SiteLayout';

type Vehicle = 'car' | 'motorbike' | 'bicycle';
type Row = [keys: string, what: string];

function Keys({ k }: { k: string }) {
  return (
    <span className="inline-flex flex-wrap gap-1">
      {k.split(' · ').map((part) => (
        <kbd key={part} className="rounded-md border border-slate-300 bg-slate-100 px-2 py-0.5 font-mono text-sm whitespace-nowrap text-slate-800">
          {part}
        </kbd>
      ))}
    </span>
  );
}

function Table({ rows }: { rows: Row[] }) {
  return (
    <table className="mt-3 w-full text-base">
      <tbody>
        {rows.map(([k, v]) => (
          <tr key={k + v} className="border-b border-slate-100 align-top last:border-0">
            <td className="w-36 py-2.5 pr-4 sm:w-44">
              <Keys k={k} />
            </td>
            <td className="py-2.5 leading-6 text-slate-700">{v}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Box({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mb-10 break-inside-avoid border-t border-slate-200 pt-6">
      <h2 className="text-xl font-bold tracking-tight text-slate-900">{title}</h2>
      {children}
    </section>
  );
}

/** Driving keys for each vehicle (what differs between a car, a motorbike and a bicycle). */
function driving(t: T, v: Vehicle): Row[] {
  const common: Row[] = [
    ['W · ↑', v === 'bicycle' ? t('Pedal (harder the longer you hold)', 'ペダルをこぐ（長く押すほど強く）') : t('Accelerate (throttle)', 'アクセル')],
    ['S · ↓', t('Brake. Hold it at a standstill to move backwards; W / ↑ stops and goes forward again', 'ブレーキ。停止中に押し続けると後退、W / ↑ で止まって再び前進')],
    ['A · ← · D · →', v === 'car' ? t('Steer left / right', 'ハンドル 左 / 右') : t('Steer and lean left / right (the bike leans into the turn by itself)', '左 / 右へ曲がる（車体は自動で内側に傾きます）')],
    ['Space', v === 'car' ? t('Parking brake (handbrake)', 'サイドブレーキ') : t('Rear brake — it locks the back wheel and slides on a wet road', '後輪ブレーキ（濡れた路面ではロックして滑ります）')],
  ];
  if (v === 'car')
    return [
      ...common,
      [', · .', t('Gear down / up. Automatic: P R N D. Manual (MT): R N 1–6 — change up at about 2,500 rpm', 'シフトダウン / アップ。AT：P R N D。MT：R N 1〜6（約2,500回転でシフトアップ）')],
      ['Backspace', t('Straight into reverse (R) when stopped; press again for D / 1st', '停止中にすぐ R へ。もう一度押すと D / 1速')],
      ['Q · E', t('Left / right indicator — turns itself off after the turn', '左 / 右ウインカー（曲がると自動で戻る）')],
      ['L', t('Headlights (and tail lights) — on at dusk, at night, in rain or fog', 'ライト（前照灯・尾灯）— 夕方・夜・雨・霧ではオン')],
      ['K', t('High beam — dip it for oncoming or leading cars', 'ハイビーム — 対向車・前車がいるときは下向きに')],
      ['O · 0', t('Rear camera (バックモニター); shows itself while reversing', 'バックモニター（後退時は自動表示）')],
      ['U ' + t('(hold)', '（長押し）'), t('Horn (two-tone). Japanese law allows it only to warn of danger or where a 警笛鳴らせ sign says so', 'クラクション（2音）。法律上、危険を避けるときと「警笛鳴らせ」の標識がある場所でのみ使用できます')],
    ];
  if (v === 'motorbike')
    return [
      ...common,
      [', · .', t('Gear down / up for a manual (MT) motorbike. With automatic (AT) the gears change by themselves; the 50 cc scooter has no gears (twist and go)', 'MTのバイクのシフトダウン / アップ。ATは自動で変速、50ccスクーターは変速なし')],
      ['Q · E', t('Left / right indicator — turns itself off after the turn', '左 / 右ウインカー（曲がると自動で戻る）')],
      ['L · K', t('Headlight / high beam (a motorbike’s headlight is best kept on, day and night)', 'ライト / ハイビーム（バイクは昼も夜も点灯がおすすめ）')],
      ['U ' + t('(hold)', '（長押し）'), t('Horn (a lighter, higher note than a car’s) — only to warn of danger', 'ホーン（車より軽く高い音）— 危険を知らせるときだけ')],
    ];
  return [
    ...common,
    ['Q · E', t('Hand signal left / right before turning or moving out', '曲がる前・進路を変える前の手信号（左 / 右）')],
    ['L', t('Front lamp and rear light — required after dark (無灯火 is a violation)', '前照灯・尾灯 — 夜間は必須（無灯火は違反）')],
    ['J', t('Electric-assist bicycle: swap the battery (stop first, about 4 s)', '電動アシスト自転車：バッテリー交換（停止してから・約4秒）')],
    ['U ' + t('(hold)', '（長押し）'), t('Ring the bell (チリンチリン). Not to clear pedestrians out of your way on a pavement — slow down instead', 'ベルを鳴らす（チリンチリン）。歩道で歩行者をどかすために鳴らすのは違反 — 徐行しましょう')],
  ];
}

/** A word or two for each key on the keyboard picture. */
function keyLabels(t: T, v: Vehicle): Record<string, string> {
  const all = {
    W: v === 'bicycle' ? t('Pedal', 'こぐ') : t('Go', 'アクセル'),
    S: t('Brake', 'ブレーキ'),
    A: t('Left', '左'),
    D: t('Right', '右'),
    Q: v === 'bicycle' ? t('Signal L', '左合図') : t('Blinker L', '左ウインカー'),
    E: v === 'bicycle' ? t('Signal R', '右合図') : t('Blinker R', '右ウインカー'),
    Z: t('Look L', '左を見る'),
    X: t('Look R', '右を見る'),
    G: t('Look back', '後方確認'),
    C: t('Camera', '視点'),
    L: t('Lights', 'ライト'),
    U: v === 'bicycle' ? t('Bell', 'ベル') : t('Horn', 'ホーン'),
    M: t('Map', '地図'),
    H: t('All keys', 'キー一覧'),
    R: t('Reset', '復帰'),
    Space: v === 'car' ? t('Parking brake', 'サイドブレーキ') : t('Rear brake', '後輪ブレーキ'),
  };
  if (v === 'bicycle') return { ...all, J: t('Battery', '電池交換') };
  const gears = { ...all, K: t('High beam', 'ハイビーム'), ',': t('Gear −', 'シフト−'), '.': t('Gear +', 'シフト＋') };
  return v === 'car' ? { ...gears, F: t('Belt, get out', 'ベルト・降車'), I: t('Engine', 'エンジン'), Shift: t('P → D', 'P → D'), Enter: t('Start for me', '自動で発進準備') } : gears;
}

export function ControlsPage() {
  const t = useT();
  const [v, setV] = useState<Vehicle>('car');
  const tabs: [Vehicle, string][] = [
    ['car', t('Car', '車')],
    ['motorbike', t('Motorbike / scooter', 'バイク・スクーター')],
    ['bicycle', t('Bicycle / e-bike', '自転車・電動アシスト')],
  ];
  const look: Row[] = [
    ['Z · X ' + t('(hold)', '（長押し）'), v === 'car' ? t('Look left / right through the side windows', '左 / 右の窓から確認') : t('Look left / right', '左 / 右を見る')],
    ['G ' + t('(hold)', '（長押し）'), t('Look back over your left shoulder (巻き込み確認 before a left turn) — do it before every turn and lane change', '左肩越しに後方確認（左折前の巻き込み確認）— 右左折・進路変更の前に毎回')],
    ['G + X ' + t('(hold)', '（長押し）'), t('Look back over your right shoulder (before moving out to the right or pulling away)', '右肩越しに後方確認（右への進路変更・発進の前）')],
    [t('Mouse drag', 'マウスでドラッグ'), t('Look around freely in the driver’s / rider’s view', '運転席・ライダー視点で自由に見回す')],
    ['C', t('Change camera: chase, far, driver / rider, bonnet, bumper, cinematic, overhead', '視点の切替：後方・遠景・運転席 / ライダー・ボンネット・バンパー・シネマ・真上')],
  ];
  const other: Row[] = [
    ['M', t('Enlarge / shrink the map', '地図の拡大 / 縮小')],
    ['T · Y', t('Time of day / weather (free practice)', '時間帯 / 天気の切替（自由練習）')],
    ['V', t('Your violations and fines', '違反と反則金の一覧')],
    ['B', t('Rules manual: Japanese traffic rules, fines and points', '交通ルール手帳：日本の交通ルール・反則金・点数')],
    ['R', t('Put the vehicle back on the nearest lane (after a crash or getting stuck)', '近くの車線に戻す（事故・立ち往生のとき）')],
    ['N', t('Sound on / off', '音のオン / オフ')],
    ['H', t('Show every key in the game', 'ゲーム内でキー一覧を表示')],
    ['Esc · P', t('Pause (and the menu)', '一時停止（メニュー）')],
    ['F2', t('Full screen', '全画面')],
  ];
  const lesson: Row[] = [
    ['F', t('Fasten the seatbelt', 'シートベルトを締める')],
    ['I', t('Engine on — hold the brake (S / ↓) first', 'エンジン始動（先にブレーキ S / ↓ を踏む）')],
    ['Shift', t('Selector P → D', 'シフトレバー P → D')],
    ['Enter', t('Do the whole start-up for me', '発進準備をまとめて自動で')],
  ];

  const foot: Row[] = [
    ['F', t('Stop first, then get out. On foot the same key does what the blue button says: go into a shop, take something, pay, leave, get back in', '停止してから車を降りる。徒歩中は青いボタンに表示された操作（店に入る・取る・支払う・出る・車に乗る）')],
    ['W · S', t('Walk forward / back', '前へ・後ろへ歩く')],
    ['A · D', t('Turn left / right', '左・右を向く')],
    ['Space', t('Run (outside the shop)', '走る（店の外）')],
    ['C', t('See through your own eyes, or from behind', '自分の目線 / 後ろからの視点')],
  ];

  const tips: Record<Vehicle, [string, string][]> = {
    car: [
      [t('Pulling away', '発進'), t('Indicator right (E), check the mirror and over your shoulder (G), then W. In a manual: 1st gear first (.)', '右ウインカー（E）、ミラーと目視（G）で確認してから W。MTはまず1速（.）')],
      [t('Turning left', '左折'), t('Indicator 30 m before (Q), slow down, look left for bikes (Z or G), keep close to the left kerb', '30 m手前で合図（Q）、減速、左の自転車・バイクを確認（Z か G）、左に寄せて曲がる')],
      [t('Reversing / parking', '後退・駐車'), t('Stop, hold S / ↓ (or Backspace for R). The rear camera appears; steer the way you want the back to go', '停止して S / ↓ を長押し（または Backspace で R）。バックモニターが出ます。後ろを向けたい方向へハンドル')],
    ],
    motorbike: [
      [t('Steering', 'ハンドル'), t('Small, smooth inputs: the bike leans and turns by itself. Slow down before the bend, not in it', '小さくなめらかに。車体が自動で傾いて曲がります。カーブの中ではなく手前で減速')],
      [t('Mirrors', 'ミラー'), t('In the rider’s view (C) the two bar-end mirrors are live — still look over your shoulder (G) before moving out', 'ライダー視点（C）ではミラーに後方が映ります。進路変更の前は必ず目視（G）も')],
      [t('Rules', 'ルール'), t('50 cc 原付: 30 km/h limit and the two-step right turn (二段階右折) at big junctions. 250 cc and bigger follow car rules', '原付（50cc）：法定速度30 km/h、大きな交差点では二段階右折。250cc以上は車と同じルール')],
    ],
    bicycle: [
      [t('Where to ride', '走る場所'), t('On the left of the road. On a pavement only where a sign allows it, at walking pace, giving way to pedestrians', '車道の左側。歩道は標識で認められた所だけ、徐行して歩行者優先')],
      [t('Speed', '速度'), t('A city bike tops out near 20 km/h; the e-bike’s assist fades out near 24 km/h, as Japanese law requires', 'ママチャリの最高は約20 km/h。電動アシストは法律どおり約24 km/hでアシストが切れます')],
      [t('Battery (e-bike)', 'バッテリー（電動）'), t('The display on the bars shows the charge. When it runs out, stop and press J', 'ハンドルの表示で残量を確認。切れたら止まって J')],
    ],
  };

  return (
    <SiteLayout
      wide
      title={t('Controls', '操作方法')}
      intro={t(
        'Every key, touch control and wheel button in MICHI, for each kind of vehicle. In the game, press H at any time for the full list. The keys are the same on every keyboard layout (they follow the key position, so W A S D also works on AZERTY).',
        'MICHIのすべてのキー・タッチ操作・ハンドルコントローラーのボタンを、乗り物ごとにまとめました。ゲーム中はいつでも H で一覧を表示できます。キーは位置で判定するため、どのキーボード配列でも同じ位置で操作できます。',
      )}
    >
      <div role="tablist" aria-label={t('Vehicle', '乗り物')} className="mt-10 flex flex-wrap gap-2">
        {tabs.map(([id, label]) => (
          <button
            key={id}
            role="tab"
            type="button"
            aria-selected={v === id}
            onClick={() => setV(id)}
            className={`rounded-md px-4 py-2 text-base font-semibold ${v === id ? 'bg-sign text-white' : 'border border-slate-300 text-slate-700 hover:border-slate-500'}`}
          >
            {label}
          </button>
        ))}
      </div>

      <KeyboardMap keys={keyLabels(t, v)} />

      <div className="mt-10 gap-x-12 lg:columns-2">
      <Box title={t('Driving keys', '運転のキー')}>
        <Table rows={driving(t, v)} />
      </Box>

      <Box title={t('Tips for this vehicle', 'この乗り物のコツ')}>
        <dl className="mt-3 space-y-3 text-base leading-7">
          {tips[v].map(([k, d]) => (
            <div key={k}>
              <dt className="font-semibold text-slate-800">{k}</dt>
              <dd className="text-slate-700">{d}</dd>
            </div>
          ))}
        </dl>
      </Box>

      <Box title={t('Looking around and cameras', '確認と視点')}>
        <Table rows={look} />
      </Box>

      <Box title={t('Getting out, shopping and getting back in', '車を降りる・買い物・乗り直す')}>
        <p className="mt-2 text-base leading-7 text-slate-700">{t('In free drives and missions only: with the instructor and in tests you stay in the car. When you get back in, the start-up checklist (seatbelt, brake, engine, gear, parking brake, checks) appears again.', '自由走行とミッションでのみ使えます。教官との教習やテスト中は車を降りられません。乗り直すと、発進手順（シートベルト・ブレーキ・エンジン・ギア・サイドブレーキ・安全確認）がもう一度表示されます。')}</p>
        <Table rows={foot} />
      </Box>

      <Box title={t('Touch screen (tablet and phone)', 'タッチ操作（タブレット・スマホ）')}>
        <ul className="mt-2 list-disc space-y-2 pl-5 text-base leading-7 text-slate-700">
          <li>{t('Steering wheel (bottom left): put a finger on it and turn; it springs back to centre when you let go.', 'ハンドル（左下）：指で回します。離すと中央に戻ります。')}</li>
          <li>{t('Pedals (bottom right): the tall one accelerates, the wide one brakes. Hold the brake at a standstill to go backwards.', 'ペダル（右下）：縦長がアクセル、横長がブレーキ。停止中にブレーキを長押しすると後退。')}</li>
          <li>{t('Buttons (bottom centre): ◀ ▶ indicators, gear down / up, 📯 horn (hold; a bell on a bicycle), 🎥 camera, 💡 lights, 📷 rear camera; “more” opens the parking brake, look left / right and look back over either shoulder.', 'ボタン（下中央）：◀ ▶ ウインカー、シフトダウン / アップ、📯 クラクション（長押し・自転車はベル）、🎥 視点、💡 ライト、📷 バックモニター。「その他」でサイドブレーキ、左右確認、左右の肩越し後方確認。')}</li>
          <li>{t('A tablet or PC is best; on a phone use landscape.', 'タブレットかPCがおすすめ。スマホは横向きで。')}</li>
        </ul>
      </Box>

      <Box title={t('Steering wheel or game controller', 'ハンドルコントローラー・ゲームパッド')}>
        <p className="mt-2 text-base leading-7 text-slate-700">
          {t(
            'Works with USB wheels and pedal sets such as Fanatec, Logitech G29 / G920 / G923 and Thrustmaster. Install the maker’s driver (Fanatec App, Logitech G HUB, …), set a console wheel to its PC mode, plug it in and press any button. A known wheel is ready at once and the game says so; if the driver is missing, a message tells you which one to install. For any other wheel, or to change a pedal or button, open Settings → Controls and follow “Set up wheel & pedals”: you turn the wheel, press each pedal and choose the buttons. Force feedback is not supported.',
            'Fanatec、Logitech G29 / G920 / G923、Thrustmaster などのUSBハンドルとペダルに対応しています。メーカーのドライバー（Fanatec App、Logitech G HUB など）を入れ、家庭用ゲーム機対応のハンドルはPCモードにして接続し、どれかボタンを押してください。対応機種はすぐに使え、画面に表示されます。ドライバーがない場合は、必要なものを画面でお知らせします。その他の機種やボタンの変更は 設定 → 操作 の「ハンドルとペダルを設定」で、画面の案内どおりにハンドルを回し、ペダルを踏み、ボタンを選びます。フォースフィードバックには対応していません。',
          )}
        </p>
      </Box>

      <Box title={t('Everything else', 'その他の操作')}>
        <Table rows={other} />
      </Box>

      {v === 'car' && (
        <Box title={t('Starting the car (lessons that begin parked, and after getting back in)', '発進手順（駐車状態から始まる教習・乗り直したとき）')}>
          <Table rows={lesson} />
        </Box>
      )}

      </div>

      <p className="mt-10 text-base text-slate-700">
        {t('Next: ', '次へ：')}
        <Link to="/docs" className="font-semibold text-sign underline">
          {t('the step-by-step guide', '遊び方ガイド')}
        </Link>{' '}
        ·{' '}
        <Link to="/drive" className="font-semibold text-sign underline">
          {t('start driving ▶', '運転を始める ▶')}
        </Link>
      </p>
    </SiteLayout>
  );
}

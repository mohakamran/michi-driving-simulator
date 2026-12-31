import { useState, type ReactNode } from 'react';
import { useT, type T } from '../../i18n';
import { Icon, type IconName } from '../../components/Icon';
import { KeyboardMap } from './KeyboardMap';
import { SiteLayout } from './SiteLayout';

type Vehicle = 'car' | 'motorbike' | 'bicycle';
type Row = [keys: string, what: string];

function Keys({ k }: { k: string }) {
  return (
    <span className="inline-flex flex-wrap gap-1">
      {k.split(' · ').map((part) => (
        <kbd key={part} className="rounded-md border border-line border-b-[3px] bg-raised px-2.5 py-0.5 font-mono text-sm font-semibold whitespace-nowrap text-ink">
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
          <tr key={k + v} className="border-b border-line align-top last:border-0">
            <td className="w-36 py-2.5 pr-4 sm:w-44">
              <Keys k={k} />
            </td>
            <td className="py-2.5 leading-6 text-body">{v}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Box({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mb-12 break-inside-avoid border-t-2 border-ink pt-5">
      <h2 className="text-2xl font-bold text-ink">{title}</h2>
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
      ['P', t('Parking camera on or off (cars). It goes off by itself when you drive on', '駐車用バックカメラ オン・オフ（車のみ）。走り出すと自動で消えます')],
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
    ...(v === 'car' ? { P: t('Parking cam', '駐車カメラ') } : {}),
    H: t('All keys', 'キー一覧'),
    R: t('Reset', '復帰'),
    Space: v === 'car' ? t('Parking brake', 'サイドブレーキ') : t('Rear brake', '後輪ブレーキ'),
  };
  if (v === 'bicycle') return { ...all, F: t('Helmet, get off', 'ヘルメット・降車'), Shift: t('Stand up', 'スタンド'), Enter: t('Start for me', '自動で準備') };
  const gears = { ...all, K: t('High beam', 'ハイビーム'), ',': t('Gear −', 'シフト−'), '.': t('Gear +', 'シフト＋') };
  return v === 'car' ? { ...gears, F: t('Belt, get out', 'ベルト・降車'), I: t('Engine', 'エンジン'), Shift: t('P → D', 'P → D'), Enter: t('Start for me', '自動で発進準備') } : { ...gears, F: t('Helmet, get off', 'ヘルメット・降車'), I: t('Key, engine', 'キー・エンジン'), Shift: t('Stand up', 'スタンド'), Enter: t('Start for me', '自動で準備') };
}

export function ControlsPage() {
  const t = useT();
  const [v, setV] = useState<Vehicle>('car');
  const tabs: [Vehicle, IconName, string][] = [
    ['car', 'car', t('Car', '車')],
    ['motorbike', 'motorbike', t('Motorbike / scooter', 'バイク・スクーター')],
    ['bicycle', 'bicycle', t('Bicycle / e-bike', '自転車・電動アシスト')],
  ];
  const look: Row[] = [
    ['Z · X ' + t('(hold)', '（長押し）'), v === 'car' ? t('Look left / right through the side windows', '左 / 右の窓から確認') : t('Look left / right', '左 / 右を見る')],
    ['G ' + t('(hold)', '（長押し）'), t('Look back over your left shoulder (巻き込み確認 before a left turn) — do it before every turn and lane change', '左肩越しに後方確認（左折前の巻き込み確認）— 右左折・進路変更の前に毎回')],
    ['G + X ' + t('(hold)', '（長押し）'), t('Look back over your right shoulder (before moving out to the right or pulling away)', '右肩越しに後方確認（右への進路変更・発進の前）')],
    [t('Mouse drag', 'マウスでドラッグ'), t('Look around freely in the driver’s / rider’s view', '運転席・ライダー視点で自由に見回す')],
    ['C', t('Change camera (11 views): driver or rider, chase, far, bonnet, kerb side, back seat and more', '視点の切替（11種類）：運転席・ライダー、後方、遠景、ボンネット、歩道側、後部座席など')],
  ];
  const other: Row[] = [
    ['M', t('Open the big map: where you are and everything around (E / Q zoom)', '大きな地図を開く：現在地とまわりのようす（E / Qで拡大・縮小）')],
    ['T · Y', t('Time of day / weather (free drive)', '時間帯 / 天気の切替（自由練習）')],
    ['J', t('Take or give up a job', '仕事を受ける・やめる')],
    ['F12', t('Take a picture (Pictures › MICHI)', '写真をとる（ピクチャ › MICHI）')],
    ['R', t('Put the vehicle back on the nearest lane (after a crash or getting stuck)', '近くの車線に戻す（事故・立ち往生のとき）')],
    ['N', t('Sound on / off', '音のオン / オフ')],
    ['H', t('Show every key in the game', 'ゲーム内でキー一覧を表示')],
    ['Esc', t('Pause (and the menu)', '一時停止（メニュー）')],
    ['← · →', t('Buttons at the top left of the menu: one page back / forward', 'メニュー左上のボタン：前の画面 / 次の画面')],
  ];
  const lesson: Row[] = [
    ['F', t('Fasten the seatbelt; on a motorbike or bicycle, put on the helmet', 'シートベルトを締める（バイク・自転車はヘルメット）')],
    ['I', t('Put the key in; then hold the brake (S / ↓) and press again to start the engine', 'キーを差し込む。次にブレーキ（S / ↓）を踏んだままもう一度押して始動')],
    ['Shift', t('Selector P → D; on two wheels, fold up the stand', 'シフトレバー P → D（二輪はスタンドを払う）')],
    ['Space', t('Release the parking brake; on a motorbike, first gear', '駐車ブレーキを戻す（バイクは1速に入れる）')],
    ['Enter', t('Do the whole start-up for me', '発進準備をまとめて自動で')],
  ];

  const foot: Row[] = [
    ['F', t('Stop completely (0 km/h), then get out or off. On foot, beside your vehicle: get back in', '完全に停止（0 km/h）してから降りる。乗り物のそばで押すと乗る')],
    ['W · S', t('Walk forward / back', '前へ・後ろへ歩く')],
    ['A · D', t('Turn left / right', '左・右を向く')],
    ['Space', t('Run', '走る')],
    ['U', t('Say hello', 'あいさつする')],
    ['C', t('See through your own eyes, or from behind', '自分の目線 / 後ろからの視点')],
  ];

  const tips: Record<Vehicle, [string, string][]> = {
    car: [
      [t('Pulling away', '発進'), t('Indicator right (E), check the mirror and over your shoulder (G), then W. In a manual: 1st gear first (.)', '右ウインカー（E）、ミラーと目視（G）で確認してから W。MTはまず1速（.）')],
      [t('Turning left', '左折'), t('Indicator 30 m before (Q), slow down, look left for bikes (Z or G), keep close to the left kerb', '30 m手前で合図（Q）、減速、左の自転車・バイクを確認（Z か G）、左に寄せて曲がる')],
      [t('Reversing / parking', '後退・駐車'), t('Stop, hold S / ↓ (or Backspace for R). Press P for the parking camera; steer the way you want the back to go', '停止して S / ↓ を長押し（または Backspace で R）。P で駐車用バックカメラが出ます。後ろを向けたい方向へハンドル')],
    ],
    motorbike: [
      [t('Steering', 'ハンドル'), t('Small, smooth inputs: the bike leans and turns by itself. Slow down before the bend, not in it', '小さくなめらかに。車体が自動で傾いて曲がります。カーブの中ではなく手前で減速')],
      [t('Mirrors', 'ミラー'), t('In the rider’s view (C) the two bar-end mirrors are live — still look over your shoulder (G) before moving out', 'ライダー視点（C）ではミラーに後方が映ります。進路変更の前は必ず目視（G）も')],
      [t('Rules', 'ルール'), t('50 cc 原付: 30 km/h limit and the two-step right turn (二段階右折) at big junctions. 250 cc and bigger follow car rules', '原付（50cc）：法定速度30 km/h、大きな交差点では二段階右折。250cc以上は車と同じルール')],
    ],
    bicycle: [
      [t('Where to ride', '走る場所'), t('On the left of the road. On a pavement only where a sign allows it, at walking pace, giving way to pedestrians', '車道の左側。歩道は標識で認められた所だけ、徐行して歩行者優先')],
      [t('Speed', '速度'), t('A city bike tops out near 20 km/h; the e-bike’s assist fades out near 24 km/h, as Japanese law requires', 'ママチャリの最高は約20 km/h。電動アシストは法律どおり約24 km/hでアシストが切れます')],
    ],
  };

  return (
    <SiteLayout
      image="/img/hero/seat.jpg"
      wide
      title={t('Controls', '操作方法')}
      intro={t('Every key and wheel button in MICHI, for each kind of vehicle. In the game, press H at any time for the full list.', 'MICHIのすべてのキーとハンドルコントローラーのボタンを、乗り物ごとにまとめました。ゲーム中はいつでも H で一覧を表示できます。')}
    >
      <div role="tablist" aria-label={t('Vehicle', '乗り物')} className="mt-10 flex flex-wrap gap-2">
        {tabs.map(([id, icon, label]) => (
          <button
            key={id}
            role="tab"
            type="button"
            aria-selected={v === id}
            onClick={() => setV(id)}
            className={`flex items-center gap-2.5 rounded-full px-5 py-3 text-lg font-semibold transition-colors ${v === id ? 'bg-sign text-white' : 'bg-panel hover:text-ink'}`}
          >
            <Icon name={icon} />
            {label}
          </button>
        ))}
      </div>

      <KeyboardMap keys={keyLabels(t, v)} />

      <div className="mt-16 gap-x-16 lg:columns-2">
      <Box title={t('Driving keys', '運転のキー')}>
        <Table rows={driving(t, v)} />
      </Box>

      <Box title={t('Tips for this vehicle', 'この乗り物のコツ')}>
        <dl className="mt-3 space-y-3 text-base leading-7">
          {tips[v].map(([k, d]) => (
            <div key={k}>
              <dt className="font-semibold text-ink">{k}</dt>
              <dd className="text-body">{d}</dd>
            </div>
          ))}
        </dl>
      </Box>

      <Box title={t('Looking around and cameras', '確認と視点')}>
        <Table rows={look} />
      </Box>

      <Box title={t('Getting out and walking', '車を降りて歩く')}>
        <p className="mt-2 text-base leading-7 text-body">{t('Stop completely first. On foot the rules for walkers apply: use the pavement and the crossings, and wait for the green man.', '先に完全に止まってください。歩いている間は歩行者のルールです。歩道と横断歩道を使い、青信号を待ちましょう。')}</p>
        <Table rows={foot} />
      </Box>

      <Box title={t('Steering wheel or game controller', 'ハンドルコントローラー・ゲームパッド')}>
        <p className="mt-2 text-base leading-7 text-body">
          {t('Works with USB wheels and pedal sets such as Fanatec, Logitech, Thrustmaster, MOZA and HORI. Set a console wheel to its PC mode, plug it in and switch it on. A known wheel is recognised by name; for any other wheel, or to change a button, open Options → Steering wheel and follow the four steps. Controller: RT and LT accelerate and brake, the left stick steers, LB and RB signal, A is the parking brake, B reverse, X the camera, Y gets you out or in.', 'Fanatec、ロジクール、Thrustmaster、MOZA、HORI などのUSBハンドルとペダルに対応しています。家庭用ゲーム機対応のハンドルはPCモードにして接続し、電源を入れてください。対応機種は自動で認識します。ほかの機種やボタンの変更は「設定」→「ハンドル」の4ステップで。ゲームパッド：RT・LTでアクセルとブレーキ、左スティックでハンドル、LB・RBで合図、Aで駐車ブレーキ、Bで後退、Xで視点、Yで乗り降り。')}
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

    </SiteLayout>
  );
}

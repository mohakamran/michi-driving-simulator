import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useT } from '../../i18n';
import { REPO_URL } from '../../components/Credit';
import { H2, SiteLayout } from './SiteLayout';

const Code = ({ children }: { children: string }) => (
  <pre className="my-3 overflow-x-auto rounded-lg bg-slate-900 px-4 py-3 text-xs leading-5 text-slate-100">
    <code>{children}</code>
  </pre>
);
const C = ({ children }: { children: ReactNode }) => <code className="rounded bg-slate-100 px-1 py-0.5 text-[0.85em] text-slate-800">{children}</code>;
const Th = ({ children }: { children: ReactNode }) => <th className="border-b border-slate-200 bg-slate-50 px-3 py-2 text-left font-semibold text-slate-800">{children}</th>;
const Td = ({ children }: { children: ReactNode }) => <td className="border-b border-slate-100 px-3 py-2 align-top">{children}</td>;
const P = ({ children }: { children: ReactNode }) => <p className="mt-3 text-sm leading-7 text-slate-600">{children}</p>;

/** For developers and researchers who want to change MICHI: stack, layout of the code, recipes. */
export function DevelopersPage() {
  const t = useT();
  const toc: [string, string][] = [
    ['stack', t('Technology', '使用技術')],
    ['setup', t('Run it locally', 'ローカルで動かす')],
    ['layout', t('How the code is organised', 'コードの構成')],
    ['loop', t('One simulation step', 'シミュレーションの1ステップ')],
    ['vehicle', t('Add a vehicle', '車両を追加')],
    ['map', t('Add or change a map', 'マップの追加・変更')],
    ['traffic', t('Tune traffic and pedestrians', '交通・歩行者の調整')],
    ['rules', t('Add a rule or fine', 'ルール・反則金の追加')],
    ['events', t('Record new research data', '研究データを追加')],
    ['scenario', t('Experiments and missions', '実験・ミッション')],
    ['ui', t('Screens and languages', '画面と言語')],
    ['scripting', t('Scripting a running drive', '走行中のスクリプト操作')],
    ['tests', t('Tests and checks', 'テストと確認')],
    ['deploy', t('Deploy your own copy', '自分の環境に公開')],
    ['contribute', t('Contributing', '貢献する')],
  ];

  return (
    <SiteLayout
      wide
      title={t('For developers', '開発者向け')}
      intro={
        <>
          {t(
            'MICHI is plain TypeScript that runs in the browser — no game engine, no server, no plug-ins. Everything you see (the town, the cars, the riders, the rules, the data you download) is in the source code and can be changed. This page shows where things live and how to change them.',
            'MICHI はブラウザで動く TypeScript だけでできています。ゲームエンジンもサーバーもプラグインも不要です。街・車・ライダー・ルール・ダウンロードできるデータはすべてソースコードにあり、自由に変更できます。このページでは、どこに何があり、どう変えればよいかを説明します。',
          )}{' '}
          <a href={REPO_URL} target="_blank" rel="noreferrer" className="text-blue-700 underline hover:no-underline">
            {t('Source code on GitHub', 'GitHub のソースコード')}
          </a>
          {' · '}
          <Link to="/features#carla" className="text-blue-700 underline hover:no-underline">
            {t('How MICHI compares with CARLA', 'CARLA との比較')}
          </Link>
        </>
      }
    >
      <nav className="mt-6 flex flex-wrap gap-2 text-sm">
        {toc.map(([id, label]) => (
          <a key={id} href={`#${id}`} className="rounded-full bg-slate-100 px-3 py-1 text-slate-700 hover:bg-blue-50 hover:text-blue-800">
            {label}
          </a>
        ))}
      </nav>

      <H2 id="stack">{t('1. Technology', '1. 使用技術')}</H2>
      <P>{t('You only need to know TypeScript and a little React to change most things. 3-D models are built in code from simple shapes, so there are no model files to edit.', 'ほとんどの変更は TypeScript と React の基本だけでできます。3Dモデルは単純な形をコードで組み立てているので、編集が必要なモデルファイルはありません。')}</P>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[560px] border border-slate-200 text-sm">
          <thead>
            <tr>
              <Th>{t('Part', '部分')}</Th>
              <Th>{t('Technology', '技術')}</Th>
              <Th>{t('Used for', '用途')}</Th>
            </tr>
          </thead>
          <tbody className="text-slate-700">
            <tr><Td>{t('Language', '言語')}</Td><Td>TypeScript</Td><Td>{t('All code, with strict type checking', 'すべてのコード（厳格な型チェック）')}</Td></tr>
            <tr><Td>{t('Screens', '画面')}</Td><Td>React 19, React Router</Td><Td>{t('Menus, HUD, overlays, site pages', 'メニュー・HUD・オーバーレイ・サイトページ')}</Td></tr>
            <tr><Td>3D</Td><Td>three.js, React Three Fiber, drei, postprocessing</Td><Td>{t('The town, vehicles, people, lights, weather, mirrors', '街・車両・人・照明・天気・ミラー')}</Td></tr>
            <tr><Td>{t('State', '状態管理')}</Td><Td>zustand</Td><Td>{t('HUD values, settings, the menu choices', 'HUD の値・設定・メニューの選択')}</Td></tr>
            <tr><Td>{t('Styling', 'スタイル')}</Td><Td>Tailwind CSS 4</Td><Td>{t('All screens and pages', 'すべての画面とページ')}</Td></tr>
            <tr><Td>{t('Build', 'ビルド')}</Td><Td>Vite</Td><Td>{t('Dev server with hot reload; static build', 'ホットリロード付き開発サーバー・静的ビルド')}</Td></tr>
            <tr><Td>{t('Tests', 'テスト')}</Td><Td>Vitest</Td><Td>{t('Physics, rules, traffic, telemetry', '物理・ルール・交通・テレメトリ')}</Td></tr>
            <tr><Td>{t('Sound', 'サウンド')}</Td><Td>Web Audio API</Td><Td>{t('Engine, indicators, crossings — synthesised, no audio files', 'エンジン・ウインカー・踏切（合成音、音声ファイルなし）')}</Td></tr>
            <tr><Td>{t('Input', '入力')}</Td><Td>Keyboard, Gamepad API, Pointer events</Td><Td>{t('Keys, steering wheels and pads, touch controls', 'キー・ハンコン・ゲームパッド・タッチ操作')}</Td></tr>
            <tr><Td>{t('Offline', 'オフライン')}</Td><Td>{t('Static build', '静的ビルド')}</Td><Td>{t('No server or database: the built folder runs on any PC, even without internet', 'サーバーもデータベースも不要。ビルドしたフォルダはネットがなくても動く')}</Td></tr>
          </tbody>
        </table>
      </div>

      <H2 id="setup">{t('2. Run it on your computer', '2. 自分のパソコンで動かす')}</H2>
      <P>{t('You need Node.js 20.19 or newer and git.', 'Node.js 20.19 以上と git が必要です。')}</P>
      <Code>{`git clone ${REPO_URL}.git
cd michi-driving-simulator/frontend
npm install
npm run dev          # http://localhost:5173 — reloads as you edit`}</Code>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[480px] border border-slate-200 text-sm">
          <thead>
            <tr><Th>{t('Command', 'コマンド')}</Th><Th>{t('What it does', '内容')}</Th></tr>
          </thead>
          <tbody className="text-slate-700">
            <tr><Td><C>npm run dev</C></Td><Td>{t('Development server with hot reload', 'ホットリロード付き開発サーバー')}</Td></tr>
            <tr><Td><C>npm run typecheck</C></Td><Td>{t('Type-check everything (no output = OK)', '型チェック（何も出なければ OK）')}</Td></tr>
            <tr><Td><C>npm test</C></Td><Td>{t('Run the test suite once', 'テストを1回実行')}</Td></tr>
            <tr><Td><C>npm run test:watch</C></Td><Td>{t('Re-run tests as you edit', '編集のたびにテストを再実行')}</Td></tr>
            <tr><Td><C>npm run build</C></Td><Td>{t('Type-check and build the static site into dist/', '型チェックして dist/ に静的サイトをビルド')}</Td></tr>
            <tr><Td><C>npm run preview</C></Td><Td>{t('Serve the built site locally', 'ビルドしたサイトをローカルで表示')}</Td></tr>
          </tbody>
        </table>
      </div>

      <H2 id="layout">{t('3. How the code is organised', '3. コードの構成')}</H2>
      <P>
        {t(
          'The simulation (src/simulation) is plain TypeScript with no React or drawing code, so it can run in tests, in a worker or headless. The 3-D scene and screens (src/features, src/pages) only read from it and draw it.',
          'シミュレーション本体（src/simulation）は React や描画コードを含まない純粋な TypeScript なので、テストやワーカー、画面なしでも動きます。3D シーンと画面（src/features・src/pages）はそれを読み取って描くだけです。',
        )}
      </P>
      <Code>{`frontend/src/
├─ simulation/            the simulator itself (no React)
│  ├─ engine/             SimulationEngine — owns everything, runs fixed 120 Hz steps
│  ├─ physics/            vehicleDynamics (single-track tyre model), transmission, collision
│  ├─ vehicles/           catalog (all vehicles + numbers), params, car/bike 3-D models
│  ├─ maps/               map data (roads, junctions, signals), RoadNetwork, registry
│  ├─ traffic/            AI cars, motorbikes and cyclists, lane graph
│  ├─ pedestrians/        walkers: ages, genders, personality traits, crossing choices
│  ├─ traffic-lights/     signal timing, push-button crossings
│  ├─ rules/              Japanese rules, points and fines (by vehicle class)
│  ├─ police/             patrol cars, pull-overs, tickets
│  ├─ telemetry/          monitors (what counts as an event), recorder, CSV/PDF export
│  ├─ lessons/ missions/  driving-school lessons, timed missions
│  ├─ controls/           keyboard, gamepad / wheel, touch
│  └─ scenarios/          ScenarioConfig — one object describes a whole experiment
├─ features/simulation/   React Three Fiber scene, HUD, menus, sound
├─ pages/                 Home, Drive, Guide, Features, Developers, …
├─ stores/                zustand stores (HUD, settings)
└─ i18n/                  English / Japanese switch
frontend/tests/           Vitest tests`}</Code>

      <H2 id="loop">{t('4. What happens in one simulation step', '4. シミュレーションの1ステップ')}</H2>
      <P>{t('SimulationEngine.fixedStep() runs 120 times per simulated second, whatever the screen frame rate, so results are the same on a fast PC and a slow phone. In order:', 'SimulationEngine.fixedStep() は画面のフレームレートに関係なく、シミュレーション1秒あたり120回実行されます。速い PC でも遅いスマホでも結果は同じです。順番は：')}</P>
      <ol className="mt-3 list-decimal space-y-1 pl-6 text-sm leading-7 text-slate-600">
        <li>{t('Read the controls (keyboard, wheel or touch) and shape them (steering speed, pedal curves).', '操作（キー・ハンコン・タッチ）を読み取り、整形（ステアリング速度・ペダル特性）。')}</li>
        <li>{t('Step the player vehicle: tyre forces, engine or pedalling (plus e-bike assist), brakes, slopes, weather grip.', '自車を進める：タイヤ力、エンジンまたはペダル（電動アシスト含む）、ブレーキ、坂、天候によるグリップ。')}</li>
        <li>{t('Step traffic lights, AI vehicles, riders, pedestrians and police.', '信号・AI車両・ライダー・歩行者・警察を進める。')}</li>
        <li>{t('Check collisions and damage.', '衝突と損傷を判定。')}</li>
        <li>{t('Run the monitors: each one looks at the frame and emits events (red light, speeding, no indicator, near-miss…).', 'モニターを実行：各モニターがフレームを見てイベント（信号無視・速度超過・合図なし・ヒヤリハットなど）を出す。')}</li>
        <li>{t('The penalty system turns events into points and fines; the telemetry recorder samples the state.', '違反システムがイベントを点数・反則金に変換し、テレメトリが状態を記録。')}</li>
      </ol>
      <P>{t('The 3-D scene then draws the latest state each animation frame.', 'その後、3D シーンが毎フレーム最新の状態を描画します。')}</P>

      <H2 id="vehicle">{t('5. Add a vehicle', '5. 車両を追加する')}</H2>
      <P>
        {t('Every vehicle is one entry in ', 'すべての車両は ')}
        <C>src/simulation/vehicles/catalog.ts</C>
        {t(': its physics numbers (VehicleParams) and what the menu shows. Copy the closest vehicle and change the numbers — it appears in the menu automatically.', ' の1項目です：物理パラメータ（VehicleParams）とメニューの表示内容。近い車両をコピーして数値を変えるだけで、メニューに自動で表示されます。')}
      </P>
      <Code>{`// catalog.ts
const MY_VAN: VehicleParams = {
  ...COMPACT_RHD,               // start from an existing vehicle
  name: 'Delivery van (RHD)',
  mass: 1650,                   // kg, with driver
  length: 4.7, width: 1.7,
  maxPower: 75000,              // W
  maxDriveForce: 4200,          // N at the wheels
  maxBrakeForce: 9000,          // N
};

// …then add a model to VEHICLE_MODELS:
{
  id: 'delivery-van', name: 'Kame Van', nameJa: 'カメ バン',
  category: 'Van', categoryJa: 'バン',
  description: '…', descriptionJa: '…',
  body: 'minivan', params: MY_VAN,
  colors: [{ name: 'White', hex: '#f2f2ee' }],
  specs: { engine: '2.0 L petrol', power: '75 kW', drive: 'RWD', mass: '1.6 t', size: '4.70 × 1.70 m' },
}`}</Code>
      <ul className="mt-3 list-disc space-y-1 pl-6 text-sm leading-7 text-slate-600">
        <li>
          {t('Two-wheelers: set ', '二輪車：')}<C>kind</C>{t(' to ', ' を ')}<C>'bicycle'</C> / <C>'scooter'</C> / <C>'motorcycle'</C>
          {t(' (this picks the rules and fines) and ', ' に（ルールと反則金が決まる）、')}<C>bikeModel</C>{t(' to choose the 3-D model (bicycle, ebike, scooter, motorcycle, sport, cruiser).', ' で3Dモデルを選びます（bicycle・ebike・scooter・motorcycle・sport・cruiser）。')}
        </li>
        <li>
          {t('Electric assist: add ', '電動アシスト：')}<C>batteryWh</C>
          {t('. The engine then adds the legal assist (2× below 10 km/h, none from 24 km/h), drains the battery and shows the gauge. The curve is ', ' を追加すると、法定のアシスト（10 km/h 未満で2倍、24 km/h でゼロ）、バッテリー消費、残量表示が有効になります。補助の曲線は ')}<C>SimulationEngine.assistRatio()</C>{t('.', ' にあります。')}
        </li>
        <li>{t('3-D models are built from boxes and tubes in carModel.ts and bikeModel.ts. Materials named paint / head / tail / blinkL / blinkR are lit automatically by the lights and indicators.', '3Dモデルは carModel.ts と bikeModel.ts で箱や筒を組み合わせて作っています。paint / head / tail / blinkL / blinkR という名前のマテリアルは、ライトとウインカーで自動的に光ります。')}</li>
        <li>{t('tests/vehicles.test.ts checks every catalogue vehicle automatically (0–50 km/h time, braking distance, driving straight). Run npm test after changing numbers.', 'tests/vehicles.test.ts がカタログの全車両（0–50 km/h 加速、制動距離、直進性）を自動でチェックします。数値を変えたら npm test を実行してください。')}</li>
      </ul>

      <H2 id="map">{t('6. Add or change a map', '6. マップの追加・変更')}</H2>
      <P>
        {t('A map is pure data (MapDef in ', 'マップは純粋なデータです（')}<C>maps/types.ts</C>
        {t('): junctions with their control (signal, stop, none) and roads between them with lanes, widths, pavement, speed limit and centre-line style. RoadNetwork turns this into road surfaces, stop lines, crosswalks and lanes for the AI. Start from ', '）。交差点とその制御（信号・一時停止・なし）、交差点間の道路（車線数・幅・歩道・制限速度・中央線）を書きます。RoadNetwork がこれを路面・停止線・横断歩道・AI用車線に変換します。')}<C>maps/japaneseUrban.ts</C>{t(', then register it:', ' を元に作り、登録します：')}
      </P>
      <Code>{`// maps/myTown.ts
export const MY_TOWN: MapDef = {
  id: 'my-town-01', name: 'My town',
  bounds: { min: { x: -300, z: -300 }, max: { x: 300, z: 300 } },
  intersections: [
    { id: 'A', position: { x: 0, z: 0 }, control: 'signal', … },
    { id: 'B', position: { x: 200, z: 0 }, control: 'stop', … },
  ],
  roads: [{
    id: 'main', name: 'Sakura-dōri', from: 'A', to: 'B', kind: 'arterial',
    lanesPerDirection: 2, laneWidth: 3.25, shoulderWidth: 0.75, sidewalkWidth: 3,
    speedLimitKmh: 50, centreLine: 'yellow-solid',
  }],
  midblockCrosswalks: [], reserved: [],
  spawn: { position: { x: 20, z: -1.9 }, yaw: Math.PI / 2 },   // where the drive starts
};

// maps/registry.ts — add it to MAPS and MAP_LIST and it shows in the menu`}</Code>
      <P>{t('Signal timing can be overridden per experiment without touching the map (signalTimingOverrides in the scenario). Roads must currently be straight and parallel to the X or Z axis.', '信号のタイミングはマップを変えずに実験ごとに変更できます（シナリオの signalTimingOverrides）。現在、道路はまっすぐで X 軸または Z 軸に平行である必要があります。')}</P>

      <H2 id="traffic">{t('7. Tune traffic, riders and pedestrians', '7. 交通・ライダー・歩行者の調整')}</H2>
      <ul className="mt-3 list-disc space-y-1 pl-6 text-sm leading-7 text-slate-600">
        <li>
          <C>traffic/TrafficSystem.ts</C>
          {t(' — the vehicle mix (share of bicycles, scooters and motorbikes in the kerb lane), speeds, gaps, overtaking of cyclists, and where cyclists ride (lane, 路側帯 strip or pavement). ', ' — 車種の割合（左車線の自転車・原付・バイク）、速度、車間、自転車の追い越し、自転車の走行位置（車線・路側帯・歩道）。')}
          <C>traffic/profiles.ts</C>{t(' holds the driver personalities (conservative, normal, aggressive).', ' に運転者の性格（慎重・普通・攻撃的）があります。')}
        </li>
        <li>
          <C>pedestrians/PedestrianSystem.ts</C>
          {t(' — the age mix (children, teenagers, adults, elderly), walking speeds and the traits of each person: patience at red, risk of crossing on red, accepted gap, reaction time, phone distraction, chance of a child dashing out. Change traitsFor() to model a different population.', ' — 年齢構成（子ども・10代・大人・高齢者）、歩く速さ、一人ひとりの特性（赤信号での我慢、赤信号横断のリスク、受け入れる車間、反応時間、スマホ、子どもの飛び出し）。traitsFor() を変えると別の集団をモデル化できます。')}
        </li>
        <li>{t('Density (low / medium / high) comes from the scenario (traffic and pedestrians fields), so you can also set it per experiment.', '密度（少・中・多）はシナリオの traffic・pedestrians で決まるので、実験ごとにも設定できます。')}</li>
      </ul>

      <H2 id="rules">{t('8. Add a rule, points or a fine', '8. ルール・点数・反則金の追加')}</H2>
      <ol className="mt-3 list-decimal space-y-1 pl-6 text-sm leading-7 text-slate-600">
        <li>{t('Add a RuleCode and its entry in RULES (Japanese and English name, points, fine for a car) in rules/japaneseRules.ts. Fines for motorbikes, scooters and bicycles go in FINES_BY_CLASS.', 'rules/japaneseRules.ts に RuleCode と RULES の項目（日英の名前・点数・普通車の反則金）を追加。バイク・原付・自転車の反則金は FINES_BY_CLASS へ。')}</li>
        <li>{t('Detect it: write a Monitor (telemetry/monitors.ts) whose update(frame, emit) emits an event when it happens, and add it to the monitor list in SimulationEngine.', '検出：telemetry/monitors.ts に Monitor を書き、update(frame, emit) で発生時にイベントを出す。SimulationEngine のモニター一覧に追加。')}</li>
        <li>{t('Map the event to the rule in the switch of rules/PenaltySystem.ts.', 'rules/PenaltySystem.ts の switch でイベントをルールに対応付け。')}</li>
        <li>{t('Optionally add a coaching message in features/simulation/drivePrompts.ts.', '必要なら features/simulation/drivePrompts.ts に指導メッセージを追加。')}</li>
      </ol>
      <Code>{`// telemetry/monitors.ts — example: flag riding a bicycle faster than 25 km/h
export class FastCycleMonitor implements Monitor {
  private since: number | null = null;
  update(f: MonitorFrame, emit: Emit): void {
    const fast = f.speed * 3.6 > 25;
    if (fast && this.since === null) this.since = f.simTime;
    if (!fast) this.since = null;
    if (this.since !== null && f.simTime - this.since > 3) {
      emit('cycle_too_fast', { speed_kmh: Math.round(f.speed * 3.6) });
      this.since = Infinity;      // once per episode
    }
  }
}`}</Code>

      <H2 id="events">{t('9. Record new research data', '9. 研究データを追加する')}</H2>
      <P>
        {t('Every event type is listed in ', 'すべてのイベントは ')}<C>telemetry/types.ts</C>
        {t(' (BehaviourEventType) and described in the codebook in ', '（BehaviourEventType）に列挙され、')}<C>telemetry/research.ts</C>
        {t('. Add your type to both, emit it from the engine or a monitor, and it appears in the events CSV, the codebook and the summary automatically. The continuous samples (position, speed, pedals, steering, gaps…) are in TelemetrySample; the rate is telemetryHz in the scenario.', ' のコードブックで説明されています。両方に追加してエンジンかモニターから出せば、イベント CSV・コードブック・サマリーに自動で入ります。連続データ（位置・速度・ペダル・ハンドル・車間など）は TelemetrySample にあり、記録頻度はシナリオの telemetryHz です。')}
      </P>
      <P>{t('After a drive the summary screen offers: telemetry CSV, events CSV, metadata JSON, summary CSV, a PDF report, the codebook and one CSV of all sessions in this browser — ready for R, Python, SPSS or Excel. Nothing is uploaded anywhere.', '走行後のサマリー画面から、テレメトリ CSV・イベント CSV・メタデータ JSON・サマリー CSV・PDF レポート・コードブック・このブラウザの全セッション CSV をダウンロードできます（R・Python・SPSS・Excel 用）。データはどこにも送信されません。')}</P>

      <H2 id="scenario">{t('10. Experiments and missions', '10. 実験とミッション')}</H2>
      <P>
        {t('One ScenarioConfig (', '1つの ScenarioConfig（')}<C>scenarios/types.ts</C>
        {t(') describes a whole drive: map, vehicle, gearbox, random seed, duration, telemetry rate, thresholds (what counts as hard braking or speeding), signal timing, start position, time of day, weather, traffic and pedestrian density, rules and police. The same seed gives the same traffic, so every participant can face identical conditions.', '）が1回の走行全体を表します：マップ・車両・変速機・乱数シード・時間・記録頻度・しきい値（急ブレーキや速度超過の基準）・信号タイミング・開始位置・時間帯・天気・交通量・歩行者密度・ルール・警察。同じシードなら同じ交通になるので、すべての参加者に同一条件を出せます。')}
      </P>
      <P>{t('Timed missions (destination, deadline, rules) are in missions/missions.ts, and driving-school lessons with their scoring in lessons/lessons.ts.', '時間制限付きミッション（目的地・期限・ルール）は missions/missions.ts、教習所の課題と採点は lessons/lessons.ts にあります。')}</P>

      <H2 id="ui">{t('11. Screens and languages', '11. 画面と言語')}</H2>
      <P>
        {t('Every text has English and Japanese side by side: ', 'すべての文章は英語と日本語が並んでいます：')}<C>t('Battery', 'バッテリー')</C>
        {t('. The HUD reads one zustand store (stores/simStore.ts) that the scene updates every frame — add a field there and show it in features/simulation/Hud.tsx. Keys are in controls/KeyboardControls.ts and handled in pages/DrivePage.tsx.', '。HUD はシーンが毎フレーム更新する zustand ストア（stores/simStore.ts）を読みます。そこに項目を追加して features/simulation/Hud.tsx で表示します。キー割り当ては controls/KeyboardControls.ts、処理は pages/DrivePage.tsx です。')}
      </P>

      <H2 id="scripting">{t('12. Scripting a running drive', '12. 走行中のスクリプト操作')}</H2>
      <P>{t('In development mode (npm run dev) the engine is available in the browser console, which is handy for testing and for automating checks:', '開発モード（npm run dev）では、ブラウザのコンソールからエンジンを操作できます。テストや自動チェックに便利です：')}</P>
      <Code>{`const e = window.__michi;            // the SimulationEngine
e.vehicle.pos, e.vehicle.vx, e.vehicle.yaw   // where you are, speed (m/s), heading
e.traffic.agents.length              // AI vehicles and riders
e.pedestrians.peds.length            // pedestrians
e.events.subscribe(ev => console.log(ev.type, ev.data));   // live event stream
e.battery                            // e-bike battery { wh, capWh, charging }`}</Code>
      <P>{t('Because the simulation has no React or drawing code, you can also create a SimulationEngine in a Node script or a test and step it as fast as you like (see tests/ for examples) — useful for batch runs.', 'シミュレーションは React や描画を含まないので、Node のスクリプトやテストで SimulationEngine を作り、好きな速さで進めることもできます（tests/ に例あり）。一括実行に便利です。')}</P>

      <H2 id="tests">{t('13. Tests and checks', '13. テストと確認')}</H2>
      <P>{t('Before sharing a change, run:', '変更を共有する前に実行してください：')}</P>
      <Code>{`npm run typecheck && npm test && npm run build`}</Code>
      <P>{t('There are tests for the vehicle physics (every catalogue vehicle), Japanese rules and fines for each vehicle class, two-wheeler and e-bike rules, traffic behaviour, pedestrians, signals, telemetry and the reports.', '車両物理（カタログ全車両）、車種ごとのルールと反則金、二輪車と電動アシスト自転車のルール、交通の挙動、歩行者、信号、テレメトリ、レポートのテストがあります。')}</P>

      <H2 id="deploy">{t('14. Deploy your own copy', '14. 自分の環境に公開する')}</H2>
      <P>{t('npm run build produces a static folder (frontend/dist) that any static host can serve: Vercel, Netlify, GitHub Pages, a university web server or a lab PC with no internet. The live site is hosted on Vercel and rebuilds on every push.', 'npm run build で静的フォルダ（frontend/dist）ができ、どの静的ホスティングでも公開できます：Vercel・Netlify・GitHub Pages・大学のサーバー、ネットのない研究室の PC など。公開サイトは Vercel で、push のたびに自動でビルドされます。')}</P>
      <P>
        {t('For offline lab machines see ', 'オフラインの研究室 PC については ')}
        <Link to="/install" className="text-blue-700 underline hover:no-underline">
          {t('Install', 'インストール')}
        </Link>
        {t('.', ' をご覧ください。')}
      </P>

      <H2 id="contribute">{t('15. Contributing', '15. 貢献する')}</H2>
      <ul className="mt-3 list-disc space-y-1 pl-6 text-sm leading-7 text-slate-600">
        <li>
          {t('Report bugs and ideas as ', 'バグやアイデアは ')}
          <a href={`${REPO_URL}/issues`} target="_blank" rel="noreferrer" className="text-blue-700 underline hover:no-underline">
            {t('GitHub issues', 'GitHub の Issue')}
          </a>
          {t('.', ' へ。')}
        </li>
        <li>{t('Fork, make a branch, keep the checks green, and open a pull request describing what you changed and why.', 'フォークしてブランチを作り、チェックを通してから、変更内容と理由を書いたプルリクエストを送ってください。')}</li>
        <li>{t('Use fictional brands and original assets only; keep rule values sourced (comment where a fine or rule comes from).', '架空のブランドとオリジナル素材のみを使い、ルールの数値には出典をコメントで残してください。')}</li>
        <li>
          {t('Every pull request is reviewed and approved by the maintainer before it is merged; only merged changes reach the live site and the download. See ', 'すべてのプルリクエストはメンテナーが確認・承認してからマージされます。マージされた変更だけがサイトとダウンロードに反映されます。詳しくは ')}
          <a href={`${REPO_URL}/blob/main/CONTRIBUTING.md`} target="_blank" rel="noreferrer" className="text-blue-700 underline hover:no-underline">
            CONTRIBUTING.md
          </a>
          {t('.', ' を参照。')}
        </li>
        <li>
          {t('MICHI is open source under the ', 'MICHI は ')}
          <a href={`${REPO_URL}/blob/main/LICENSE`} target="_blank" rel="noreferrer" className="text-blue-700 underline hover:no-underline">
            {t('MIT licence', 'MIT ライセンス')}
          </a>
          {t(': you may use, change and share the code, keeping the copyright notice.', ' のオープンソースです。著作権表示を残せば、コードの利用・変更・再配布が自由にできます。')}
        </li>
      </ul>
    </SiteLayout>
  );
}

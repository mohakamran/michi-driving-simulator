import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useT } from '../../i18n';
import { REPO_URL } from '../../components/Credit';
import { Code } from '../../components/Code';
import { ContentsLayout, H2, Step, Table, Tip, type Contents } from './SiteLayout';

const C = ({ children }: { children: ReactNode }) => <code className="rounded bg-panel px-1 py-0.5 text-[0.85em] text-ink">{children}</code>;
const Th = ({ children }: { children: ReactNode }) => <th className="border-b-2 border-ink py-2.5 pr-5 text-left align-bottom font-semibold text-ink">{children}</th>;
const Td = ({ children }: { children: ReactNode }) => <td className="border-b border-line py-2.5 pr-5 align-top">{children}</td>;
const P = ({ children }: { children: ReactNode }) => <p className="mt-3 text-base leading-7 text-body">{children}</p>;

/** For developers and researchers who want to change MICHI: stack, layout of the code, recipes. */
export function DevelopersPage() {
  const t = useT();
  const contents: Contents = [
    [t('Start here', 'はじめに'), [
    ['setup', t('Run it in 5 minutes', '5分で動かす')],
    ['first', t('Your first change', '最初の変更')],
    ['pull-request', t('Send your change', '変更を送る')],
    ['concepts', t('Core concepts', '基本の考え方')],
    ['where', t('Where do I change X?', 'どこを変えればいい？')],
    ['layout', t('How the code is organised', 'コードの構成')],
    ['loop', t('One simulation step', 'シミュレーションの1ステップ')],
    ]],
    [t('The desktop game', 'デスクトップ版'), [
    ['cpp', t('How it is made (C++)', '仕組み（C++）')],
    ['cpp-where', t('Where do I change X?', 'どこを変えればいい？')],
    ['cpp-build', t('Build and test it', 'ビルドとテスト')],
    ['cpp-both', t('One change, both systems', '1つの変更を両方に')],
    ]],
    [t('Add and change', '追加・変更'), [
    ['vehicle', t('Add a vehicle', '車両を追加')],
    ['models', t('Add a 3-D model', '3Dモデルを追加')],
    ['map', t('Add or change a map', 'マップの追加・変更')],
    ['situation', t('Add a road situation', '道路の状況を追加')],
    ['lesson', t('Add a lesson', '教習を追加')],
    ['traffic', t('Tune traffic and pedestrians', '交通・歩行者の調整')],
    ['rules', t('Add a rule or fine', 'ルール・反則金の追加')],
    ['events', t('Record new research data', '研究データを追加')],
    ['scenario', t('Experiments and missions', '実験・ミッション')],
    ['ui', t('Screens and languages', '画面と言語')],
    ]],
    [t('Check and publish', '確認と公開'), [
    ['scripting', t('Look inside a running drive', '走行中の確認')],
    ['headless', t('Run without a screen', '画面なしで実行')],
    ['tests', t('Tests and checks', 'テストと確認')],
    ['deploy', t('Website and desktop game', 'サイトとデスクトップ版ゲーム')],
    ['stack', t('Technology', '使用技術')],
    ['contribute', t('Contributing', '貢献する')],
    ]],
  ];
  /** The map of the code for newcomers: what you want to change → the file to open → what to do there. */
  const where: [string, [string, string, string][]][] = [
    [
      t('Roads and places', '道路と場所'),
      [
        [t('Roads, junctions, speed limits, signals', '道路・交差点・制限速度・信号'), 'simulation/maps/<map>.ts', t('Edit the lists of roads and intersections', 'roads と intersections の一覧を編集')],
        [t('How round the corners are', '角の丸み'), 'simulation/world/geometryBuilders.ts', t('cornerArc: the kerb curve at each corner', 'cornerArc：角の縁石の曲線')],
        [t('Driving-school course shape', '教習所コースの形'), 'simulation/course/CourseGeometry.ts', t('S-curve, crank, bays, hill', 'S字・クランク・駐車枠・坂道')],
        [t('Where buildings and street furniture stand', '建物や設備の配置'), 'simulation/world/layout.ts', t('Seeded: the same map always looks the same', 'シード固定：同じマップは常に同じ配置')],
        [t('Homes, cherry trees, vending machines, phone booths', '住宅・桜・自販機・公衆電話'), 'simulation/world/realProps.ts', t('Models from public/props; homeFor picks the home', 'public/props のモデル。住宅は homeFor が選択')],
        [t('Other trees and hedges', 'その他の木・生け垣'), 'simulation/world/trees.ts', t('treeGeometry, hedgeGeometry, leaf pictures', 'treeGeometry・hedgeGeometry・葉の絵')],
        [t('Grass', '草'), 'simulation/world/grassField.ts', t('Blades near the viewer; the amount depends on quality', '近くだけ葉を描画。量は画質設定による')],
      ],
    ],
    [
      t('Vehicles and people', '乗り物と人'),
      [
        [t('Speed, weight, brakes, colours of a vehicle', '乗り物の速さ・重さ・ブレーキ・色'), 'simulation/vehicles/catalog.ts', t('One entry per vehicle', '1台につき1項目')],
        [t('Dashboards', 'ダッシュボード'), 'simulation/vehicles/cockpitThemes.ts', t('Gauge style and materials per body', '車体ごとのメーターと素材')],
        [t('Drivers in AI cars', 'AIの車の運転者'), 'simulation/world/TrafficRenderer.ts', t('loadDrivers and DRIVER_RANGE; seats and wheels in vehicles/lightCabin.ts', 'loadDrivers・DRIVER_RANGE。座席とハンドルは vehicles/lightCabin.ts')],
        [t('Riders, hands on the bars, the instructor', 'ライダー・ハンドルの手・教官'), 'simulation/world/RiderRenderer.ts', t('A RiderSpec says where seat, hands and feet are', 'RiderSpec に座席・手・足の位置')],
        [t('How walking people look and move', '歩行者の見た目と動き'), 'simulation/world/PeopleRenderer.ts', t('Bodies and clips are in public/people', '体と動きは public/people')],
        [t('Engine sounds', 'エンジン音'), 'features/simulation/engineVoice.ts', t('ENGINES: cylinders, firing order, exhaust. ENGINE_OF: which vehicle uses which', 'ENGINES：気筒数・点火順・排気。ENGINE_OF：車両との対応')],
        [t('Spoken voices', '音声'), 'features/simulation/voice.ts, recordedVoice.ts', t('Plays the recordings in public/voice. A line without one is read by the device’s best voice. To change a line, see “Add a lesson”', 'public/voice の収録音声を再生。収録のない言葉は端末の声で読み上げ。言葉の変更は「教習を追加する」を参照')],
      ],
    ],
    [
      t('Behaviour and rules', '行動とルール'),
      [
        [t('How AI drivers drive, following distance', 'AIの運転・車間距離'), 'simulation/traffic/profiles.ts', t('following = multiple of the Japanese guideline gap', 'following＝日本の目安の車間距離に対する倍率')],
        [t('How pedestrians behave', '歩行者の行動'), 'simulation/pedestrians/PedestrianSystem.ts', t('traitsFor: patience, risk, gap, phone', 'traitsFor：我慢・リスク・車間・スマホ')],
        [t('Points and fines', '点数と反則金'), 'simulation/rules/japaneseRules.ts', t('RULES and FINES_BY_CLASS, with sources', 'RULES と FINES_BY_CLASS（出典つき）')],
        [t('When the police come', '警察が来る条件'), 'simulation/police/PoliceSystem.ts', t('DEFAULT_POLICE: change the triggers', 'DEFAULT_POLICE：条件を変更')],
        [t('Lessons', '教習'), 'simulation/lessons/lessons.ts', t('Steps, spoken text, scoring', '手順・説明の言葉・採点')],
        [t('What counts as a bad habit', '「くせ」の基準'), 'simulation/lessons/behaviour.ts', t('HABIT_AT and reviewBehaviour', 'HABIT_AT と reviewBehaviour')],
        [t('Written questions', '学科の問題'), 'simulation/lessons/quiz.ts', t('Add a row: Japanese, English, answer, reason', '1行追加：日本語・英語・答え・理由')],
        [t('Missions', 'ミッション'), 'simulation/missions/missions.ts', t('Destination, time limit, reward; errand = shopping list and where to bring it', '目的地・制限時間・報酬。errand＝買い物リストと届け先')],
        [t('Shops and products', '店と商品'), 'simulation/player/shops.ts', t('PRODUCTS, and which building is a shop. The room is drawn in world/shopRoom.ts', 'PRODUCTS と店になる建物。店内の描画は world/shopRoom.ts')],
        [t('Getting out and walking', '降車と徒歩'), 'simulation/player/OnFoot.ts', t('Walking, basket, till. stayReason() in the engine decides when you must stay in the car (always above 0 km/h), and a vehicle left standing gets the PARKED input', '歩行・かご・レジ。降りられない条件はエンジンの stayReason()（0 km/h でなければ常に不可）。止めた車両には PARKED の入力を与える')],
        [t('Reaction-test hazards', '反応テストの危険'), 'simulation/skilltest/hazardTest.ts', t('Add to HazardKind, start it in tryStart', 'HazardKind に追加し、tryStart で開始')],
      ],
    ],
    [
      t('Screens and downloads', '画面とダウンロード'),
      [
        [t('Look of this website', 'このサイトの見た目'), 'app/index.css, pages/site/SiteLayout.tsx', t('Colours of the website and the game menu, light and dark (`sign` is the accent green), and the page layouts. Icons: components/Icon.tsx', 'サイトとゲームメニュー共通の配色（ライト・ダーク、`sign` がアクセントの緑）とページの枠組み。アイコンは components/Icon.tsx')],
        [t('Steering wheels', 'ハンコン'), 'simulation/controls/wheelProfiles.ts', t('One entry per wheel; makers and driver links in wheelLink.ts; set-up of unknown wheels in calibrate.ts', '1機種1項目。メーカーとドライバーのリンクは wheelLink.ts、未知の機種の設定は calibrate.ts')],
        [t('Learner progress report', '進度レポート'), 'features/results/learnerPdf.ts', t('Written from the record in learnerLog.ts', 'learnerLog.ts の記録から作成')],
        [t('Menu before a drive', '運転前のメニュー'), 'features/simulation/GarageMenu.tsx', t('Choices are saved in the setup store; the header has Back and Forward', '選択内容は保存されます。上部に「戻る」「進む」があります')],
        [t('Speed, gauges, warnings on screen', '画面の速度・メーター・警告'), 'features/simulation/Hud.tsx', t('Reads stores/simStore.ts', 'stores/simStore.ts を読む')],
        [t('Windows, Mac, tablet or phone?', '端末の判定'), 'utils/device.ts', t('Suggests the right download; phones see pages/PhonePage.tsx instead of the game', '合うダウンロードを案内。スマホにはゲームの代わりに pages/PhonePage.tsx を表示')],
        [t('Website pages', 'サイトのページ'), 'pages/ , pages/site/', t('One file per page', '1ページ1ファイル')],
        [t('The game for Windows and Mac', 'Windows・Mac版のゲーム'), '../michi-cpp/', t('C++; see “The desktop game (C++)” below', 'C++。下の「デスクトップ版（C++）」を参照')],
      ],
    ],
  ];

  return (
    <ContentsLayout
      contents={contents}
      image="/img/maps/town.jpg"
      title={t('For developers', '開発者向け')}
      intro={
        <>
          {t(
            'MICHI is plain TypeScript that runs in the browser — no game engine, no server, no plug-ins. Everything you see (the town, the cars, the riders, the rules, the data you download) is in the source code and can be changed. This page shows where things live and how to change them.',
            'MICHI はブラウザで動く TypeScript だけでできています。ゲームエンジンもサーバーもプラグインも不要です。街・車・ライダー・ルール・ダウンロードできるデータはすべてソースコードにあり、自由に変更できます。このページでは、どこに何があり、どう変えればよいかを説明します。',
          )}{' '}
          <a href={REPO_URL} target="_blank" rel="noreferrer" className="font-semibold text-white underline underline-offset-4">
            {t('Source code on GitHub', 'GitHub のソースコード')}
          </a>
          {' · '}
          <Link to="/features#carla" className="font-semibold text-white underline underline-offset-4">
            {t('How MICHI compares with CARLA', 'CARLA との比較')}
          </Link>
        </>
      }
    >
      <H2 id="setup">{t('Run it on your computer', '自分のパソコンで動かす')}</H2>
      <P>{t('You need Node.js 20.19 or newer and git.', 'Node.js 20.19 以上と git が必要です。')}</P>
      <Code>{`git clone ${REPO_URL}.git
cd michi-driving-simulator/frontend
npm install
npm run dev          # http://localhost:5173 — reloads as you edit`}</Code>
      <div className="overflow-x-auto">
        <table className="w-full text-[0.95rem]">
          <thead>
            <tr><Th>{t('Command', 'コマンド')}</Th><Th>{t('What it does', '内容')}</Th></tr>
          </thead>
          <tbody className="text-body">
            <tr><Td><C>npm run dev</C></Td><Td>{t('Development server with hot reload', 'ホットリロード付き開発サーバー')}</Td></tr>
            <tr><Td><C>npm run typecheck</C></Td><Td>{t('Type-check everything (no output = OK)', '型チェック（何も出なければ OK）')}</Td></tr>
            <tr><Td><C>npm test</C></Td><Td>{t('Run the test suite once', 'テストを1回実行')}</Td></tr>
            <tr><Td><C>npm run test:watch</C></Td><Td>{t('Re-run tests as you edit', '編集のたびにテストを再実行')}</Td></tr>
            <tr><Td><C>npm run build</C></Td><Td>{t('Type-check and build the static site into dist/', '型チェックして dist/ に静的サイトをビルド')}</Td></tr>
            <tr><Td><C>npm run preview</C></Td><Td>{t('Serve the built site locally', 'ビルドしたサイトをローカルで表示')}</Td></tr>
          </tbody>
        </table>
      </div>

      <P>
        {t('New to Node.js or Git? ', 'Node.js や Git が初めての方は、')}
        <Link to="/install" className="font-semibold text-accent underline underline-offset-4">
          {t('The step-by-step page', '手順のページ')}
        </Link>
        {t(' starts from an empty computer and covers Windows, Mac and Linux, problems and their answers, tablets and offline use.', ' をどうぞ。何も入っていないパソコンから、Windows・Mac・Linux、トラブル対処、タブレット、オフラインまで説明しています。')}
      </P>

      <H2 id="first">{t('Your first change', '最初の変更')}</H2>
      <P>{t('Ten minutes, one file. You will give a car a new colour and see it in the game.', '10分、1ファイル。車に新しい色を加え、ゲームで確かめます。')}</P>
      <Step n={1} title={t('Start the server', 'サーバーを起動する')}>
        <p>{t('Run npm run dev in the frontend folder and leave it running.', 'frontend フォルダーで npm run dev を実行し、そのままにします。')}</p>
      </Step>
      <Step n={2} title={t('Open the vehicle list', '車両の一覧を開く')}>
        <p>
          {t('In your editor open ', 'エディターで ')}<C>frontend/src/simulation/vehicles/catalog.ts</C>{t(' and search for “Sakura Hatch”. A few lines further down is its list of colours.', ' を開き、「Sakura Hatch」を検索します。数行下に色の一覧があります。')}
        </p>
      </Step>
      <Step n={3} title={t('Add a colour', '色を加える')}>
        <Code>{`// before
colors: [{ name: 'Sky silver', hex: '#c9d6e3' }, ...COLORS_GENERAL],

// after
colors: [{ name: 'Matcha', hex: '#7d9b4e' }, { name: 'Sky silver', hex: '#c9d6e3' }, ...COLORS_GENERAL],`}</Code>
      </Step>
      <Step n={4} title={t('See it', '確かめる')}>
        <p>{t('Save the file. The browser reloads by itself. Go to Start driving → Vehicle: the matcha-green Sakura Hatch is there. Drive it.', '保存すると、ブラウザが自動で更新されます。「運転をはじめる」→「乗り物」に抹茶色のサクラ ハッチが出ます。運転してみましょう。')}</p>
      </Step>
      <Step n={5} title={t('Check that nothing broke', '壊れていないか確認する')}>
        <Code>{`npm run typecheck\nnpm test`}</Code>
        <p>{t('The first prints nothing when all is well; the second ends with “passed”. You have changed the game.', '1つ目は問題がなければ何も表示されず、2つ目は「passed」で終わります。これで変更は完了です。')}</p>
      </Step>

      <H2 id="pull-request">{t('Send your change to the project', '変更をプロジェクトに送る')}</H2>
      <P>{t('Anybody may propose a change; you do not need to ask first. Changes arrive as pull requests: you work in your own copy (a fork), and the maintainer looks at it before it becomes part of MICHI.', '誰でも変更を提案できます。事前の許可は不要です。自分用のコピー（フォーク）で作業し、プルリクエストを送ると、メンテナーが確認してから MICHI に取り入れます。')}</P>
      <Step n={1} title={t('Make your own copy', '自分用のコピーを作る')}>
        <p>
          {t('Sign in to GitHub, open ', 'GitHub にログインし、')}
          <a href={REPO_URL} target="_blank" rel="noreferrer" className="font-semibold text-accent underline underline-offset-4">{t('the project', 'プロジェクト')}</a>
          {t(' and press “Fork”. Then download your fork, with your own GitHub name in the address:', ' を開いて「Fork」を押します。次に、自分の GitHub 名を入れてフォークを取得します：')}
        </p>
        <Code>{`git clone https://github.com/YOUR-NAME/michi-driving-simulator.git\ncd michi-driving-simulator`}</Code>
      </Step>
      <Step n={2} title={t('Start a branch', 'ブランチを作る')}>
        <Code>git checkout -b add-matcha-colour</Code>
        <p>{t('One branch for one idea: small changes are looked at sooner.', '1つの案に1つのブランチ。小さな変更ほど早く確認できます。')}</p>
      </Step>
      <Step n={3} title={t('Make the change and test it', '変更してテストする')}>
        <Code>{`cd frontend\nnpm install\nnpm run typecheck && npm test && npm run build\ncd ..`}</Code>
      </Step>
      <Step n={4} title={t('Save it and send it to your fork', '保存してフォークへ送る')}>
        <Code>{`git add -A\ngit commit -m "Add a matcha colour to the Sakura Hatch"\ngit push -u origin add-matcha-colour`}</Code>
      </Step>
      <Step n={5} title={t('Open the pull request', 'プルリクエストを開く')}>
        <p>{t('GitHub now shows a “Compare & pull request” button. Say what you changed and why, add a picture if it is visible, and send it. Tests run once the maintainer allows them. If something is asked for, commit and push again: the pull request updates itself.', 'GitHub に「Compare & pull request」ボタンが出ます。何をなぜ変えたかを書き、見た目の変更なら画像を添えて送ります。メンテナーが許可するとテストが走ります。修正を頼まれたら、もう一度コミットして push すれば自動で更新されます。')}</p>
      </Step>
      <Tip>
        {t('Good first contributions: a wrong or missing translation, a rule with its police source, a new mission, a car colour, a clearer sentence on this website.', '最初におすすめ：翻訳の修正、出典付きのルール、新しいミッション、車の色、このサイトの分かりやすい説明。')}
      </Tip>

      <H2 id="concepts">{t('Core concepts', '基本の考え方')}</H2>
      <P>{t('Seven words that appear everywhere in the code:', 'コードのあちこちに出てくる7つの言葉：')}</P>
      <Table
        head={[t('Word', '言葉'), t('What it is', '意味'), t('Where', '場所')]}
        rows={[
          [t('Engine', 'エンジン'), t('Owns one drive: the vehicle, traffic, people, signals and rules. Moves everything forward in steps of 1/120 s.', '1回の走行全体（自車・交通・人・信号・ルール）を持ち、1/120秒ずつ進めます。'), <C>simulation/engine/</C>],
          [t('Scenario', 'シナリオ'), t('A plain object that describes a drive before it starts.', '走行の条件を書いたオブジェクト。'), <C>simulation/scenarios/</C>],
          [t('Map', 'マップ'), t('Data only: junctions and the roads between them.', 'データのみ：交差点と、それを結ぶ道路。'), <C>simulation/maps/</C>],
          [t('Agent', 'エージェント'), t('A vehicle or rider driven by the computer.', 'コンピューターが動かす車両やライダー。'), <C>simulation/traffic/</C>],
          [t('Monitor', 'モニター'), t('Watches the drive and reports an event when something happens.', '走行を見張り、何か起きたらイベントを出します。'), <C>simulation/telemetry/monitors.ts</C>],
          [t('Event', 'イベント'), t('A thing that happened, with time, place and details. Penalties, lessons and research files are all made from events.', '起きたこと（時刻・場所・詳細）。反則金・教習・研究データはすべてイベントから作られます。'), <C>simulation/telemetry/types.ts</C>],
          [t('Store', 'ストア'), t('The values shown on screen; the 3-D scene fills it, the screens read it.', '画面に出す値。3Dシーンが書き、画面が読みます。'), <C>stores/simStore.ts</C>],
        ]}
      />
      <P>
        {t('Units, axes and signs are listed in the ', '単位・軸・符号は ')}
        <Link to="/reference#units" className="font-semibold text-accent underline underline-offset-4">{t('reference', 'リファレンス')}</Link>
        {t(', with every vehicle, rule, scenario setting, event and data column.', ' にあります。車両・ルール・シナリオ・イベント・データの列もすべて載っています。')}
      </P>

      <H2 id="where">{t('Where do I change X?', 'どこを変えればいい？')}</H2>
      <P>{t('Find what you want to change; open that file. Paths start at frontend/src unless they begin with “..”.', '変えたいものを探して、そのファイルを開きます。パスは frontend/src から（「..」で始まるものを除く）。')}</P>
      {where.map(([group, rows]) => (
        <div key={group} className="mt-5 overflow-x-auto">
          <table className="w-full min-w-[640px] table-fixed text-[0.95rem] leading-6">
            <colgroup>
              <col className="w-[30%]" />
              <col className="w-[36%]" />
              <col />
            </colgroup>
            <thead>
              <tr>
                <Th>{group}</Th>
                <Th>{t('File', 'ファイル')}</Th>
                <Th>{t('What to do there', 'そこですること')}</Th>
              </tr>
            </thead>
            <tbody className="text-body">
              {rows.map(([what, file, how]) => (
                <tr key={what}>
                  <Td>{what}</Td>
                  <Td>
                    <C>
                      <span className="break-words">{file}</span>
                    </C>
                  </Td>
                  <Td>{how}</Td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}

      <H2 id="layout">{t('How the code is organised', 'コードの構成')}</H2>
      <P>
        {t(
          'The simulation (src/simulation, apart from world/ and the vehicle models, which draw) is plain TypeScript with no React, so it can run in tests, in a worker or headless. The 3-D scene and screens (src/features, src/pages) only read from it and draw it.',
          'シミュレーション本体（src/simulation。描画する world/ と車両モデルを除く）は React を含まない純粋な TypeScript なので、テストやワーカー、画面なしでも動きます。3D シーンと画面（src/features・src/pages）はそれを読み取って描くだけです。',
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
│  ├─ police/             patrol car after a serious accident
│  ├─ course/ world/      driving-school shapes; everything you see outside
│  ├─ telemetry/          monitors (what counts as an event), recorder, CSV/PDF export
│  ├─ lessons/ missions/  the 22 lessons, quiz, behaviour rating; timed missions
│  ├─ skilltest/          Test my driving, reaction test
│  ├─ player/             on foot: walking, shops, basket and till
│  ├─ controls/           keyboard, gamepad / wheel (detection, set-up), touch
│  └─ scenarios/          ScenarioConfig — one object describes a whole experiment
├─ features/simulation/   React Three Fiber scene, HUD, menus, sound
├─ pages/                 Home, Drive, Guide, Tutorials, Reference, Developers, …
├─ stores/                zustand stores (HUD, settings)
├─ dev/                   development helpers (__sheet, __cars, …)
└─ i18n/                  English / Japanese switch
frontend/public/          models (vehicles, people, props), pictures, video
frontend/scripts/         model optimiser, offline zip, screenless run
frontend/tests/           Vitest tests
michi-cpp/                The game for Windows and Mac, in C++ (see below)`}</Code>

      <H2 id="loop">{t('What happens in one simulation step', 'シミュレーションの1ステップ')}</H2>
      <P>{t('SimulationEngine.fixedStep() runs 120 times per simulated second, whatever the screen frame rate, so results are the same on a fast PC and a slow phone. In order:', 'SimulationEngine.fixedStep() は画面のフレームレートに関係なく、シミュレーション1秒あたり120回実行されます。速い PC でも遅いスマホでも結果は同じです。順番は：')}</P>
      <ol className="mt-3 list-decimal space-y-1 pl-6 text-base leading-7 text-body">
        <li>{t('Read the controls (keyboard, wheel or touch) and shape them (steering speed, pedal curves).', '操作（キー・ハンコン・タッチ）を読み取り、整形（ステアリング速度・ペダル特性）。')}</li>
        <li>{t('Step the player vehicle: tyre forces, engine or pedalling (plus e-bike assist), brakes, slopes, weather grip.', '自車を進める：タイヤ力、エンジンまたはペダル（電動アシスト含む）、ブレーキ、坂、天候によるグリップ。')}</li>
        <li>{t('Step traffic lights, AI vehicles, riders, pedestrians and police.', '信号・AI車両・ライダー・歩行者・警察を進める。')}</li>
        <li>{t('Check collisions and damage.', '衝突と損傷を判定。')}</li>
        <li>{t('Run the monitors: each one looks at the frame and emits events (red light, speeding, no indicator, near-miss…).', 'モニターを実行：各モニターがフレームを見てイベント（信号無視・速度超過・合図なし・ヒヤリハットなど）を出す。')}</li>
        <li>{t('The penalty system turns events into points and fines; the telemetry recorder samples the state.', '違反システムがイベントを点数・反則金に変換し、テレメトリが状態を記録。')}</li>
      </ol>
      <P>{t('The 3-D scene then draws the latest state each animation frame.', 'その後、3D シーンが毎フレーム最新の状態を描画します。')}</P>

      <H2 id="cpp">{t('The desktop game (C++)', 'デスクトップ版（C++）')}</H2>
      <P>{t('The game for Windows and Mac is a program of its own, written in C++. It draws with Google’s open-source engine Filament (Metal on the Mac; Vulkan, or else OpenGL, on Windows) and its menus with Dear ImGui. It has the same four maps, vehicles and Japanese rules as this website, with better light, a new menu, jobs, a back camera and steering wheels.', 'Windows・Mac版は C++ で書かれた独立したゲームです。描画は Google のオープンソースエンジン Filament（Mac は Metal、Windows は Vulkan または OpenGL）、メニューは Dear ImGui を使います。4つのマップ・乗り物・日本の交通ルールはこのサイトと同じで、光の表現、新しいメニュー、仕事、バックカメラ、ハンコン対応が加わっています。')}</P>
      <P>{t('The browser version is separate code (TypeScript). It stays the version for research, because it records the data files. A change in one does not appear in the other by itself.', 'ブラウザ版は別のコード（TypeScript）です。データファイルを記録できるため、研究用として残ります。片方の変更は、もう片方には自動では反映されません。')}</P>
      <Code>{`michi-cpp/
├─ src/sim/        the simulation, 120 steps a second; no graphics
├─ src/            picture, sound, menus: shared by every system
│   *_mac.mm       what only the Mac needs (window, pictures, speech, USB)
│   *_win.cpp      the same for Windows
├─ shaders/gen.py  all materials
├─ assets/         maps, models, skies, voices (fetched, too big for Git)
├─ tests/          rule checks, scripted play, pictures
└─ tools/          export from the browser version, voices, logo, trailer`}</Code>

      <H2 id="cpp-where">{t('Desktop game: where do I change X?', 'デスクトップ版：どこを変えればいい？')}</H2>
      <Table
        head={[t('What', '変えたいもの'), t('File in michi-cpp', 'michi-cpp のファイル')]}
        rows={[
          [t('Menus and their texts', 'メニューと文章'), <C>src/menus.cpp</C>],
          [t('Buttons, letters, colours', 'ボタン・文字・配色'), <C>src/ui.cpp</C>],
          [t('Speed, map and messages while driving', '運転中の速度・地図・メッセージ'), <C>src/game.cpp</C>],
          [t('Vehicles, traffic, people, rules, lessons', '乗り物・交通・歩行者・ルール・教習'), <C>src/sim/</C>],
          [t('Light, weather, mirrors, picture quality', '光・天気・ミラー・画質'), <C>src/gfx.cpp</C>],
          [t('Cars, riders and people you see', '見える車・ライダー・人'), <C>src/actors.cpp</C>],
          [t('Engine sounds, music, voice', 'エンジン音・音楽・音声'), <C>src/mixer.h, src/audio.cpp</C>],
          [t('Steering wheels', 'ハンコン'), <C>src/sim/wheel.h</C>],
        ]}
      />

      <H2 id="cpp-build">{t('Build and test the desktop game', 'デスクトップ版のビルドとテスト')}</H2>
      <P>{t('On a Mac with Apple silicon you need the Xcode Command Line Tools, CMake and Ninja. Unpack Filament 1.82.0 and Dear ImGui 1.92.5 into third_party (links in michi-cpp/README.md), then:', 'Appleシリコンの Mac に Xcode Command Line Tools・CMake・Ninja を入れ、Filament 1.82.0 と Dear ImGui 1.92.5 を third_party に展開します（リンクは michi-cpp/README.md）。その後：')}</P>
      <Code>{`cd michi-cpp
tools/get-assets.sh     # maps, models, skies and voices, about 140 MB
./build.sh              # compiles the game
mac/package.sh          # makes dist/MICHI.app
tests/run.sh            # more than 44,000 checks of rules and driving
tests/play.sh "lesson -1; hold up; wait 3; shot drive.jpg"   # plays without a window`}</Code>
      <P>{t('For Windows the commands are in .github/workflows/game.yml. You do not need a Windows computer: GitHub builds and plays the Windows game for you and keeps the pictures.', 'Windows の手順は .github/workflows/game.yml にあります。Windows のパソコンは不要です。GitHub が Windows版を作って動かし、画面の写真を残します。')}</P>

      <H2 id="cpp-both">{t('One change, both systems', '1つの変更を両方に')}</H2>
      <P>{t('Change the shared code once and both games get it. GitHub first runs the rule checks, then builds the Mac and the Windows game from the same commit and plays both. If one fails, neither is published, so the two never drift apart. A new function that needs the system itself (a window, speech, USB) needs one part in *_mac.mm and one in *_win.cpp; without the second one the Windows build fails and tells you.', '共通のコードを1回変えれば、両方のゲームに入ります。GitHub はまずルールの検査を行い、同じコミットから Mac版と Windows版を作り、両方を動かします。片方でも失敗すればどちらも公開されないため、2つがずれることはありません。ウィンドウ・音声・USB などシステム固有の機能は、*_mac.mm と *_win.cpp の両方に書きます。片方を忘れるとビルドが失敗して分かります。')}</P>

      <H2 id="vehicle">{t('Add a vehicle', '車両を追加する')}</H2>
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
      <ul className="mt-3 list-disc space-y-1 pl-6 text-base leading-7 text-body">
        <li>
          {t('Two-wheelers: set ', '二輪車：')}<C>kind</C>{t(' to ', ' を ')}<C>'bicycle'</C> / <C>'scooter'</C> / <C>'motorcycle'</C>
          {t(' (this picks the rules and fines) and ', ' に（ルールと反則金が決まる）、')}<C>bikeModel</C>{t(' to choose the 3-D model (bicycle, ebike, scooter, motorcycle, sport, cruiser).', ' で3Dモデルを選びます（bicycle・ebike・scooter・motorcycle・sport・cruiser）。')}
        </li>
        <li>
          {t('Electric assist: add ', '電動アシスト：')}<C>batteryWh</C>
          {t('. The engine then adds the legal assist (2× below 10 km/h, none from 24 km/h), drains the battery and shows the gauge. The curve is ', ' を追加すると、法定のアシスト（10 km/h 未満で2倍、24 km/h でゼロ）、バッテリー消費、残量表示が有効になります。補助の曲線は ')}<C>SimulationEngine.assistRatio()</C>{t('.', ' にあります。')}
        </li>
        <li>{t('A vehicle without a downloaded model is built from boxes and tubes in carModel.ts and bikeModel.ts. Materials named paint / head / tail / blinkL / blinkR are lit automatically by the lights and indicators.', 'モデルファイルのない車両は carModel.ts と bikeModel.ts で箱や筒を組み合わせて作ります。paint / head / tail / blinkL / blinkR という名前のマテリアルは、ライトとウインカーで自動的に光ります。')}</li>
        <li>{t('tests/vehicles.test.ts checks every catalogue vehicle automatically (0–50 km/h time, braking distance, driving straight). Run npm test after changing numbers.', 'tests/vehicles.test.ts がカタログの全車両（0–50 km/h 加速、制動距離、直進性）を自動でチェックします。数値を変えたら npm test を実行してください。')}</li>
      </ul>

      <H2 id="models">{t('Add a 3-D model', '3Dモデルを追加する')}</H2>
      <ol className="mt-3 list-decimal space-y-1 pl-6 text-base leading-7 text-body">
        <li>{t('Download a glTF model you may share (CC0 or CC BY). Put a vehicle in frontend/assets-src/originals/<id>/, a building, tree or machine in frontend/assets-src/props/<id>/. These folders stay on your computer.', '再配布できる glTF モデル（CC0 か CC BY）をダウンロード。車両は frontend/assets-src/originals/<id>/、建物・木・自販機などは frontend/assets-src/props/<id>/ に置きます（このフォルダーは Git に入りません）。')}</li>
        <li>{t('Make the small web version. This needs the cwebp program (Mac: brew install webp).', 'Web用の小さい版を作ります。cwebp が必要です（Mac：brew install webp）。')}</li>
        <li>{t('Vehicle: add it to REAL_DEFS in vehicles/realVehicles.ts (which parts are paint, glass, lamps, wheels). Prop: add its id and size in world/realProps.ts.', '車両：vehicles/realVehicles.ts の REAL_DEFS に追加（塗装・ガラス・ランプ・ホイールの部品名）。その他：world/realProps.ts に id と大きさを追加。')}</li>
        <li>{t('Car wheels are found by themselves in vehicles/wheelPieces.ts: round connected pieces standing on the ground are the tyres, and rims, discs and nuts round the same centre turn with them. Keep each tyre a separate piece in the model; if four are not found, the wheels are cut out by distance from the measured axles.', '車の車輪は vehicles/wheelPieces.ts が自動で見つけます。地面に接する丸い部品をタイヤとし、同じ中心にあるホイール・ディスク・ナットも一緒に回します。モデルではタイヤを独立した部品にしてください。4本見つからないときは、測った車軸からの距離で切り出します。')}</li>
        <li>{t('Credit the author: name in vehicles/credits.ts (shown on the site), name and source in CREDITS.md. A new vehicle also needs a picture: node scripts/screenshots.mjs vehicles.', '作者を記載します。名前は vehicles/credits.ts（サイトに表示）、名前と入手元は CREDITS.md へ。新しい乗り物には写真も必要です：node scripts/screenshots.mjs vehicles')}</li>
      </ol>
      <Code>{`cd frontend
node scripts/optimize-models.mjs my-van     # writes public/vehicles/my-van/model.glb and low.glb`}</Code>

      <H2 id="map">{t('Add or change a map', 'マップの追加・変更')}</H2>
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

      <P>{t('Rivers, tunnels and hills are data too: add rivers (which way they run, where and how wide) and tunnels to the map. Wherever a road crosses a river it gets a bridge with railings, and buildings, trees and grass keep clear. A junction without full signals can get a flashing light (flashing), and a bend gets one from corner() in maps/junctions.ts. tests/maps.test.ts checks that every junction and bend has a light, every place can be reached and no building stands in a road or a river.', '川・トンネル・丘もデータです。マップに rivers（向き・位置・幅）と tunnels を追加すると、道路が川を渡る所には欄干つきの橋ができ、建物・木・草はよけて配置されます。信号のない交差点には点滅信号（flashing）を、曲がり角には maps/junctions.ts の corner() で信号をつけられます。tests/maps.test.ts が、すべての交差点と曲がり角に信号があること、すべての場所へ行けること、道路や川の上に建物がないことを確認します。')}</P>

      <H2 id="situation">{t('Add a road situation', '道路の状況を追加する')}</H2>
      <P>{t('Roadworks, animals, ambulances and the rest live in situations/SituationSystem.ts. They are drawn from the seed of the drive, so a new drive has new ones and a given seed always has the same.', '道路工事・動物・救急車などは situations/SituationSystem.ts にあります。走行のシードから決まるため、毎回新しくなり、同じシードなら同じ状況が再現されます。')}</P>
      <ol className="mt-3 list-decimal space-y-1 pl-6 text-base leading-7 text-body">
        <li>{t('Add its name to SituationKind and its words (what to do, how it went) to SITUATION_TEXT in situations/texts.ts, in English and Japanese.', 'SituationKind に名前を、situations/texts.ts の SITUATION_TEXT に文章（どうするか・結果）を日英で追加します。')}</li>
        <li>{t('Something that stands on the road: place it in placeSites() and give it a shape in boxes(). Something that happens: start it in tryStart() and decide the outcome in judge().', '道路に置くもの：placeSites() で配置し、boxes() に形を書きます。走行中に起こるもの：tryStart() で開始し、judge() で結果を判定します。')}</li>
        <li>{t('Draw it in world/SituationRenderer.ts.', 'world/SituationRenderer.ts で描画します。')}</li>
        <li>{t('Run npx vitest run tests/situations.test.ts. The events situation_start and situation_result are recorded by themselves.', 'npx vitest run tests/situations.test.ts を実行します。situation_start と situation_result のイベントは自動で記録されます。')}</li>
      </ol>

      <H2 id="lesson">{t('Add a lesson', '教習を追加する')}</H2>
      <P>{t('Lessons are entries in LESSONS in lessons/lessons.ts and open in the order of that list. Copy the one closest to yours: it holds the title, the map, the pass score, what the instructor says before and during the drive (Japanese and English), and the steps with the place to reach and what is checked there. Then add three questions under the same id in lessons/quiz.ts. The tests in tests/lessons.test.ts check that every lesson can be started and finished.', '教習は lessons/lessons.ts の LESSONS の項目で、並び順に開きます。近いものをコピーしてください。題名・マップ・合格点・教官の言葉（日本語と英語）・手順（行き先と確認すること）が入っています。次に lessons/quiz.ts の同じ id に問題を3つ追加します。tests/lessons.test.ts がすべての教習を確認します。')}</P>

      <P>{t('The instructor’s voice is recorded, one MP3 per sentence, with Kokoro, an open voice model that runs on your computer. After changing what the instructor says, record the new lines with the script below (its first lines explain the one-time set-up, about 520 MB). Until then the computer’s own voice reads them. Put numbers that change in brackets: they are shown but not spoken. For Japanese, run it with --kana first and check that every kanji is read correctly.', '教官の声は、自分のパソコンで動く公開音声モデル Kokoro で、1文ごとに MP3 に収録しています。教官の言葉を変えたら、下のスクリプトで新しい文を収録してください（最初の準備はスクリプトの冒頭に説明、約520 MB）。収録するまでは端末の声が読み上げます。変化する数字はかっこに入れます（表示のみで、読み上げません）。日本語は先に --kana を付けて実行し、漢字の読みを確認してください。')}</P>
      <Code>{`cd frontend
voice-model.local/venv/bin/python scripts/record-voice.py --kana   # check the readings
voice-model.local/venv/bin/python scripts/record-voice.py          # record what is new`}</Code>

      <H2 id="traffic">{t('Tune traffic, riders and pedestrians', '交通・ライダー・歩行者の調整')}</H2>
      <ul className="mt-3 list-disc space-y-1 pl-6 text-base leading-7 text-body">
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

      <H2 id="rules">{t('Add a rule, points or a fine', 'ルール・点数・反則金の追加')}</H2>
      <ol className="mt-3 list-decimal space-y-1 pl-6 text-base leading-7 text-body">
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

      <H2 id="events">{t('Record new research data', '研究データを追加する')}</H2>
      <P>
        {t('Every event type is listed in ', 'すべてのイベントは ')}<C>telemetry/types.ts</C>
        {t(' (BehaviourEventType) and described in the codebook in ', '（BehaviourEventType）に列挙され、')}<C>telemetry/research.ts</C>
        {t('. Add your type to both, emit it from the engine or a monitor, and it appears in the events CSV, the codebook and the summary automatically. The continuous samples (position, speed, pedals, steering, gaps…) are in TelemetrySample; the rate is telemetryHz in the scenario.', ' のコードブックで説明されています。両方に追加してエンジンかモニターから出せば、イベント CSV・コードブック・サマリーに自動で入ります。連続データ（位置・速度・ペダル・ハンドル・車間など）は TelemetrySample にあり、記録頻度はシナリオの telemetryHz です。')}
      </P>
      <P>{t('After a drive the summary screen offers: telemetry CSV, events CSV, metadata JSON, summary CSV, a PDF report, the codebook and one CSV of all sessions in this browser — ready for R, Python, SPSS or Excel. Nothing is uploaded anywhere.', '走行後のサマリー画面から、テレメトリ CSV・イベント CSV・メタデータ JSON・サマリー CSV・PDF レポート・コードブック・このブラウザの全セッション CSV をダウンロードできます（R・Python・SPSS・Excel 用）。データはどこにも送信されません。')}</P>

      <H2 id="scenario">{t('Experiments and missions', '実験とミッション')}</H2>
      <P>
        {t('One ScenarioConfig (', '1つの ScenarioConfig（')}<C>scenarios/types.ts</C>
        {t(') describes a whole drive: map, vehicle, gearbox, random seed, duration, telemetry rate, thresholds (what counts as hard braking or speeding), signal timing, start position, time of day, weather, traffic and pedestrian density, rules and police. The same seed gives the same traffic, so every participant can face identical conditions.', '）が1回の走行全体を表します：マップ・車両・変速機・乱数シード・時間・記録頻度・しきい値（急ブレーキや速度超過の基準）・信号タイミング・開始位置・時間帯・天気・交通量・歩行者密度・ルール・警察。同じシードなら同じ交通になるので、すべての参加者に同一条件を出せます。')}
      </P>
      <P>{t('Timed missions (destination, deadline, rules) are in missions/missions.ts, the surprise mission (its jobs and special rules) in missions/randomMission.ts, and driving-school lessons with their scoring in lessons/lessons.ts.', '時間制限付きミッション（目的地・期限・ルール）は missions/missions.ts、おまかせミッション（仕事と特別ルール）は missions/randomMission.ts、教習所の課題と採点は lessons/lessons.ts にあります。')}</P>

      <Code>{`import { FREE_DRIVE, type ScenarioConfig } from './simulation/scenarios/types';

export const NIGHT_STUDY: ScenarioConfig = {
  ...FREE_DRIVE,                       // start from the ordinary free drive
  id: 'night-study-dim', name: 'Night study, dim lamps', version: '1.0.0',
  seed: 42,                            // the same traffic for every participant
  durationS: 600,                      // ends after 10 minutes
  environment: { timeOfDay: 'night', weather: 'clear', streetLights: 0.2 },
  rules: { ...FREE_DRIVE.rules, feedback: 'none' },   // record violations, do not show them
  allowEnvironmentChange: false,
};`}</Code>
      <P>
        <Link to="/reference#scenario" className="font-semibold text-accent underline underline-offset-4">{t('All scenario settings', 'シナリオの全項目')}</Link>
      </P>

      <H2 id="ui">{t('Screens and languages', '画面と言語')}</H2>
      <P>
        {t('Every text has English and Japanese side by side: ', 'すべての文章は英語と日本語が並んでいます：')}<C>t('Battery', 'バッテリー')</C>
        {t('. The HUD reads one zustand store (stores/simStore.ts) that the scene updates every frame — add a field there and show it in features/simulation/Hud.tsx. Keys are in controls/KeyboardControls.ts and handled in pages/DrivePage.tsx.', '。HUD はシーンが毎フレーム更新する zustand ストア（stores/simStore.ts）を読みます。そこに項目を追加して features/simulation/Hud.tsx で表示します。キー割り当ては controls/KeyboardControls.ts、処理は pages/DrivePage.tsx です。')}
      </P>

      <H2 id="scripting">{t('Scripting a running drive', '走行中のスクリプト操作')}</H2>
      <P>{t('In development mode (npm run dev) the engine is available in the browser console, which is handy for testing and for automating checks:', '開発モード（npm run dev）では、ブラウザのコンソールからエンジンを操作できます。テストや自動チェックに便利です：')}</P>
      <Code>{`const e = window.__michi;            // the SimulationEngine
e.vehicle.pos, e.vehicle.vx, e.vehicle.yaw   // where you are, speed (m/s), heading
e.traffic.agents.length              // AI vehicles and riders
e.pedestrians.peds.length            // pedestrians
e.events.subscribe(ev => console.log(ev.type, ev.data));   // live event stream
e.battery                            // e-bike battery { wh, capWh, charging }

// See every model side by side: writes public/video/dev-cars.jpg (not committed)
await __cars(30, 0.16, 45);          // all cars, on the school yard; also __traffic, __riders, __cabins, __rides, __props
await __sheet('cars', [[[45, 6, 60], [30, 1, 45], 50]]);   // [camera, look at, field of view]`}</Code>

      <H2 id="headless">{t('Run without a screen', '画面なしで実行する')}</H2>
      <P>{t('The simulation contains no React and no drawing code, so it also runs in Node.js, far faster than real time. The project has a small example to copy. It drives 60 seconds in rain and dense traffic with seed 1:', 'シミュレーションは React も描画も含まないため、Node.js でも、実時間よりずっと速く動きます。コピーして使える例があります。雨と多い交通量の中を、シード1で60秒走ります：')}</P>
      <Code>{`cd frontend
node scripts/headless-drive.mjs 60 1      # seconds, seed
# 60 s simulated in 0.7 s · 259 m · 1201 samples · 14 events → headless-results/`}</Code>
      <P>{t('It writes the same telemetry and event files as the website. The part that drives is short:', 'サイトと同じテレメトリとイベントのファイルを書き出します。運転する部分は短いコードです：')}</P>
      <Code>{`const engine = new SimulationEngine(scenario);
for (let i = 0; i < seconds * PHYSICS_HZ; i++) {
  const kmh = engine.vehicle.vx * 3.6;
  engine.setAnalog({ throttle: kmh > 30 ? 0 : 0.35, brake: 0, steer: 0, handbrake: false });
  engine.fixedStep();                      // 1/120 s
}`}</Code>
      <P>{t('Replace those lines with your own driver model, or run many seeds in a loop. The same seed gives the same drive.', 'この部分を自分の運転者モデルに置き換えたり、多数のシードを繰り返し実行したりできます。同じシードなら同じ走行になります。')}</P>

      <H2 id="tests">{t('Tests and checks', 'テストと確認')}</H2>
      <P>{t('Before sharing a change, run:', '変更を共有する前に実行してください：')}</P>
      <Code>{`npm run typecheck && npm test && npm run build`}</Code>
      <P>{t('There are tests for the vehicle physics (every catalogue vehicle), Japanese rules and fines for each vehicle class, two-wheeler and e-bike rules, traffic behaviour, pedestrians, signals, telemetry and the reports.', '車両物理（カタログ全車両）、車種ごとのルールと反則金、二輪車と電動アシスト自転車のルール、交通の挙動、歩行者、信号、テレメトリ、レポートのテストがあります。')}</P>

      <H2 id="deploy">{t('Deploy your own copy', '自分の環境に公開する')}</H2>
      <P>{t('npm run build produces a static folder (frontend/dist) that any static host can serve: Vercel, Netlify, GitHub Pages, a university web server or a lab PC with no internet. The live site is hosted on Vercel and rebuilds on every push.', 'npm run build で静的フォルダ（frontend/dist）ができ、どの静的ホスティングでも公開できます：Vercel・Netlify・GitHub Pages・大学のサーバー、ネットのない研究室の PC など。公開サイトは Vercel で、push のたびに自動でビルドされます。')}</P>
      <P>{t('Every push to main also rebuilds the C++ game (.github/workflows/game.yml): MICHI-Mac.dmg and MICHI-Setup.exe. GitHub plays both by script and looks at the pictures; only when both pass do they replace the files on the Download page.', 'main に push するたびに、C++ のゲーム（MICHI-Mac.dmg と MICHI-Setup.exe）も自動で作り直されます（.github/workflows/game.yml）。GitHub が両方をスクリプトで実際に動かして画面を確認し、両方が合格したときだけ、ダウンロードページのファイルと入れ替わります。')}</P>
      <P>
        {t('For offline lab machines see ', 'オフラインの研究室 PC については ')}
        <Link to="/install" className="font-semibold text-accent underline underline-offset-4">
          {t('Install', 'インストール')}
        </Link>
        {t('.', ' をご覧ください。')}
      </P>

      <H2 id="stack">{t('Technology', '使用技術')}</H2>
      <P>{t('TypeScript and a little React are enough to change most things. Vehicles, people, homes and cherry trees are glTF model files; roads, signs, shops and the other trees are built in code.', 'ほとんどの変更は TypeScript と React の基本だけでできます。乗り物・人・住宅・桜は glTF のモデルファイル、道路・標識・店・その他の木はコードで作っています。')}</P>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[560px] text-[0.95rem]">
          <thead>
            <tr>
              <Th>{t('Part', '部分')}</Th>
              <Th>{t('Technology', '技術')}</Th>
              <Th>{t('Used for', '用途')}</Th>
            </tr>
          </thead>
          <tbody className="text-body">
            <tr><Td>{t('Language', '言語')}</Td><Td>TypeScript</Td><Td>{t('All code, with strict type checking', 'すべてのコード（厳格な型チェック）')}</Td></tr>
            <tr><Td>{t('Screens', '画面')}</Td><Td>React 19, React Router</Td><Td>{t('Menus, HUD, overlays, site pages', 'メニュー・HUD・オーバーレイ・サイトページ')}</Td></tr>
            <tr><Td>3D</Td><Td>three.js, React Three Fiber, drei, postprocessing</Td><Td>{t('The town, vehicles, people, lights, weather, mirrors', '街・車両・人・照明・天気・ミラー')}</Td></tr>
            <tr><Td>{t('State', '状態管理')}</Td><Td>zustand</Td><Td>{t('HUD values, settings, the menu choices', 'HUD の値・設定・メニューの選択')}</Td></tr>
            <tr><Td>{t('Styling', 'スタイル')}</Td><Td>Tailwind CSS 4</Td><Td>{t('All screens and pages', 'すべての画面とページ')}</Td></tr>
            <tr><Td>{t('Build', 'ビルド')}</Td><Td>Vite</Td><Td>{t('Dev server with hot reload; static build', 'ホットリロード付き開発サーバー・静的ビルド')}</Td></tr>
            <tr><Td>{t('Tests', 'テスト')}</Td><Td>Vitest</Td><Td>{t('Physics, rules, traffic, telemetry', '物理・ルール・交通・テレメトリ')}</Td></tr>
            <tr><Td>{t('Sound', 'サウンド')}</Td><Td>Web Audio API</Td><Td>{t('Engine, indicators, crossings — synthesised; the instructor’s voice is MP3', 'エンジン・ウインカー・踏切は合成音、教官の声は MP3')}</Td></tr>
            <tr><Td>{t('Input', '入力')}</Td><Td>Keyboard, Gamepad API, Pointer events</Td><Td>{t('Keys, steering wheels and pads, touch controls', 'キー・ハンコン・ゲームパッド・タッチ操作')}</Td></tr>
            <tr><Td>{t('Desktop game', 'デスクトップ版')}</Td><Td>C++20, Filament, Dear ImGui</Td><Td>{t('The game for Windows and Mac', 'Windows・Mac版のゲーム')}</Td></tr>
            <tr><Td>{t('Offline', 'オフライン')}</Td><Td>{t('Static build', '静的ビルド')}</Td><Td>{t('No server or database: the built folder runs on any PC, even without internet', 'サーバーもデータベースも不要。ビルドしたフォルダはネットがなくても動く')}</Td></tr>
          </tbody>
        </table>
      </div>

      <H2 id="contribute">{t('Contributing', '貢献する')}</H2>
      <ul className="mt-3 list-disc space-y-1 pl-6 text-base leading-7 text-body">
        <li>
          {t('Report bugs and ideas as ', 'バグやアイデアは ')}
          <a href={`${REPO_URL}/issues`} target="_blank" rel="noreferrer" className="font-semibold text-accent underline underline-offset-4">
            {t('GitHub issues', 'GitHub の Issue')}
          </a>
          {t('.', ' へ。')}
        </li>
        <li>{t('Fork, make a branch, keep the checks green, and open a pull request describing what you changed and why.', 'フォークしてブランチを作り、チェックを通してから、変更内容と理由を書いたプルリクエストを送ってください。')}</li>
        <li>{t('Only add models and pictures you may share (CC0, CC BY) and credit them; give the source of every fine or rule.', '追加できるのは再配布できる素材（CC0・CC BY）だけです。作者を記載し、反則金やルールには出典を付けてください。')}</li>
        <li>
          {t('Every pull request is reviewed and approved by the maintainer before it is merged; only merged changes reach the live site and the download. See ', 'すべてのプルリクエストはメンテナーが確認・承認してからマージされます。マージされた変更だけがサイトとダウンロードに反映されます。詳しくは ')}
          <a href={`${REPO_URL}/blob/main/CONTRIBUTING.md`} target="_blank" rel="noreferrer" className="font-semibold text-accent underline underline-offset-4">
            CONTRIBUTING.md
          </a>
          {t('.', ' を参照。')}
        </li>
        <li>
          {t('MICHI is open source under the ', 'MICHI は ')}
          <a href={`${REPO_URL}/blob/main/LICENSE`} target="_blank" rel="noreferrer" className="font-semibold text-accent underline underline-offset-4">
            {t('MIT licence', 'MIT ライセンス')}
          </a>
          {t(': you may use, change and share the code, keeping the copyright notice. The 3-D models have licences of their own, listed in CREDITS.md; one, the Alphard minivan, is for non-commercial use only.', ' のオープンソースです。著作権表示を残せば、コードの利用・変更・再配布が自由にできます。3Dモデルのライセンスは個別で（CREDITS.md に記載）、「アルファード」のモデルは非商用のみです。')}
        </li>
      </ul>
    </ContentsLayout>
  );
}

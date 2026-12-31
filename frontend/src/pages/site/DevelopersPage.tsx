import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Code } from '../../components/Code';
import { REPO_URL } from '../../components/Credit';
import { useT } from '../../i18n';
import { ContentsLayout, Section, Table, Tip, type Contents } from './SiteLayout';

const C = ({ children }: { children: string }) => <code className="[overflow-wrap:anywhere] rounded bg-panel px-1.5 py-0.5 font-mono text-[0.88em] text-ink">{children}</code>;
const Out = ({ to, children }: { to: string; children: ReactNode }) => <a href={to} target="_blank" rel="noreferrer" className="font-semibold text-accent underline">{children}</a>;
const List = ({ children }: { children: ReactNode }) => <ul className="list-disc space-y-2 pl-6">{children}</ul>;

/** How the C++ game is built, changed, tested and published. */
export function DevelopersPage() {
  const t = useT();
  const contents: Contents = [
    [t('Begin', 'はじめに'), [['overview', t('How it fits together', '全体のしくみ')], ['build', t('Build it on your computer', '自分のPCで作る')], ['first', t('Your first change', 'はじめての変更')], ['folders', t('Folders', 'フォルダー')]]],
    [t('Change the game', 'ゲームを変える'), [['where', t('Where do I change…?', 'どこを変える？')], ['step', t('One simulation step', 'シミュレーションの1ステップ')], ['map', t('Maps and models', 'マップとモデル')], ['rail', t('Railways and signals', '線路と信号')], ['vehicle', t('Vehicles', '乗り物')], ['rule', t('Rules and fines', 'ルールと反則金')], ['data', t('Research data', '研究データ')]]],
    [t('Check and publish', '検査と公開'), [['tests', t('Tests', 'テスト')], ['publish', t('Publishing', '公開')], ['site', t('This website', 'このサイト')], ['help', t('Take part', '参加する')]]],
  ];
  return (
    <ContentsLayout
      title={t('For developers', '開発者向け')}
      intro={t('MICHI is open source. Read it, change it, build your own.', 'MICHIはオープンソースです。読んで、変えて、自分の版を作れます。')}
      image="/img/maps/town.jpg"
      contents={contents}
    >
      <Section id="overview" title={t('How it fits together', '全体のしくみ')}>
        <p>{t('The game is one C++ program for Windows and Mac. Google’s open-source engine Filament draws it (Metal on the Mac; Vulkan or OpenGL on Windows), and Dear ImGui draws the menus. The simulation knows nothing about pictures, so it can be tested by itself.', 'ゲームは、Windows・Mac共通のC++プログラムです。描画はGoogleのオープンソースエンジンFilament（MacはMetal、WindowsはVulkanかOpenGL）、メニューはDear ImGuiです。シミュレーションは描画から独立しているため、単独でテストできます。')}</p>
        <p>{t('This website holds only the documentation and the downloads. There is no browser version of the game.', 'このサイトにあるのは、説明とダウンロードだけです。ブラウザ版のゲームはありません。')}</p>
        <p><Out to={REPO_URL}>{t('Source code on GitHub', 'GitHubのソースコード')}</Out></p>
      </Section>

      <Section id="build" title={t('Build it on your computer', '自分のPCで作る')}>
        <Code>{'tools/setup.sh           # libraries, maps, models, voices (once)\n./build.sh               # compile\nmac/package.sh           # dist/MICHI.app\nopen dist/MICHI.app'}</Code>
        <p><Link to="/install" className="font-semibold text-accent underline">{t('Step by step, from an empty computer', '何もないパソコンからの手順')}</Link></p>
        <Tip>{t('On Windows use windows\\build.bat instead of the last three lines. To publish, you do not need a Windows computer: GitHub builds and plays the Windows game for you.', 'Windowsでは、最後の3行の代わりに windows\\build.bat を使います。Windowsのパソコンがなくても、GitHubがWindows版を作って動かします。')}</Tip>
      </Section>

      <Section id="first" title={t('Your first change', 'はじめての変更')}>
        <p>{t('Make the cars and riders in the traffic drive faster than the limit. Open ', 'ほかの車を制限速度より速く走らせてみましょう。')}<C>src/sim/traffic.cpp</C>{t(' and look for ', ' を開き、')}<C>FIRST CHANGE</C>{t(': the comment there says which number to change. Then:', ' を探します。どの数値を変えるかがコメントに書いてあります。次に：')}</p>
        <Code>{'./build.sh && build/rel/MICHI.app/Contents/MacOS/MICHI --assets assets   # try it\ntests/run.sh                                                               # did a rule break?'}</Code>
        <p>{t('Changes in src/ need only these two commands. Changes to maps or models are made in workshop/ and exported first.', 'src/ の変更に必要なのは、この2つのコマンドだけです。マップやモデルは workshop/ で変え、先に書き出します。')}</p>
      </Section>

      <Section id="folders" title={t('Folders', 'フォルダー')}>
        <Code>{`michi-cpp/
├─ src/sim/     the simulation, 120 steps a second, no graphics
├─ src/         picture, sound, menus
│   *_mac.mm    only for the Mac (window, speech, USB)
│   *_win.cpp   the same for Windows
├─ workshop/    builds the maps and models (TypeScript, runs only while exporting)
├─ tools/       export, repair of models, voices, trailer
├─ tests/       rule checks, scripted play, pictures
├─ shaders/     materials
└─ assets/      maps, models, skies, voices (fetched, not in Git)
frontend/       this website
docs/           how it is designed, and what comes next`}</Code>
      </Section>

      <Section id="where" title={t('Where do I change…?', 'どこを変える？')}>
        <Table
          code
          head={[t('File in michi-cpp', 'michi-cpp のファイル'), t('What it holds', '内容')]}
          rows={[
            ['src/sim/vehicle.cpp', t('Tyres, engine, brakes, steering', 'タイヤ・エンジン・ブレーキ・ハンドル')],
            ['src/sim/traffic.cpp', t('Other drivers and riders: following, signals, giving way, passing', 'ほかの車とライダー：車間・信号・ゆずり合い・追い抜き')],
            ['src/sim/people.cpp', t('Pedestrians', '歩行者')],
            ['src/sim/train.cpp', t('Trains and level crossings', '電車と踏切')],
            ['src/sim/police.cpp', t('Patrol car, chase and arrest', 'パトカー・追跡・逮捕')],
            ['src/sim/drive.cpp', t('Your drive: what you do, which rule it breaks, jobs, petrol, changing weather', 'プレイヤーの運転：操作、違反の判定、仕事、燃料、天気の変化')],
            ['src/sim/core.cpp (Signal)', t('Signals: phases, arrows, push buttons', '信号：現示・矢印・押しボタン')],
            ['src/sim/drive.h (deadly)', t('At which speed an accident is fatal', '死亡事故になる速度')],
            ['src/sim/research.cpp, pdf.cpp', t('Research data: the columns, the report', '研究データ：列とレポート')],
            ['src/sim/lessons.cpp (Routine), src/prepare.cpp', t('Getting ready: the steps for each kind of vehicle, and the card with the moving picture', '発進前の準備：乗り物ごとの手順と、動く絵のカード')],
            ['src/sim/drive.cpp (clutchStep)', t('Clutch, stalling, turning the engine on and off', 'クラッチ、エンスト、エンジンの始動と停止')],
            ['src/links.cpp', t('Other hardware: head tracker in (UDP 4242), OutGauge (4444) and OutSim (4123) out, on 127.0.0.1 only', '外部機器：ヘッドトラッカーの入力（UDP 4242）、OutGauge（4444）と OutSim（4123）の出力。127.0.0.1 のみ')],
            ['src/sim/coach.cpp', t('What the instructor says', '教官の言葉')],
            ['src/sim/lessons.cpp', t('Lessons, scoring, questions', '教習・採点・問題')],
            ['src/sim/exam.cpp, theory.cpp', t('The driving exam: route planning, the theory questions, the certificate', '運転免許試験：道順の計画、学科問題、合格証')],
            ['src/exam_ui.cpp', t('The pages of the exam, and the blue sign for the next turn', '試験の画面と、次に曲がる方向の青い案内')],
            ['src/sim/core.h (Footbridge)', t('Footbridges: height, stairs, railings', '歩道橋：高さ・階段・手すり')],
            ['workshop/src/simulation/lessons/tours.ts', t('Drives between places, and the five exams', '場所を回るチャレンジと5つの試験')],
            ['workshop/src/simulation/world/roadSigns.ts', t('Road signs, direction boards, junction names', '道路標識・案内板・交差点名')],
            ['src/game.cpp, hud.cpp, menus.cpp', t('Cameras and sound cues, the driving screen, the menus', 'カメラと音、運転画面、メニュー')],
            ['workshop/src/simulation/world/services.ts', t('Petrol stations and stores: brands, prices, sizes', '給油所とコンビニ：ブランド・値段・大きさ')],
            ['src/gfx.cpp, world.cpp', t('Light, weather, mirrors, the map', '光・天気・ミラー・マップ')],
            ['src/actors.cpp, special.cpp, extras.cpp', t('Vehicles and people; trains and police; cones and barriers', '車と人、電車とパトカー、コーンと遮断機')],
            ['src/mixer.h', t('All sounds, made live', 'すべての音（その場で合成）')],
          ]}
        />
      </Section>

      <Section id="step" title={t('One simulation step', 'シミュレーションの1ステップ')}>
        <p><C>Drive::step()</C>{t(' runs 120 times a second, whatever the picture rate. In order: signals and trains; other vehicles; people; your controls and vehicle; collisions; the rules, which send events; and the money and instructor that answer them. With the same seed you get the same traffic every time.', ' は画面の速さに関係なく毎秒120回動きます。順番は：信号と電車、ほかの車、歩行者、プレイヤーの操作と車、衝突、ルールの判定（イベントを出す）、そしてお金と教官。同じシード値なら、交通は毎回同じになります。')}</p>
      </Section>

      <Section id="map" title={t('Maps and models', 'マップとモデル')}>
        <p>{t('Maps are described in ', 'マップは ')}<C>workshop/src/simulation/maps</C>{t(': roads, junctions, hills, bridges and the railway. The workshop places the buildings and props, checks the roads, and the export writes files for the game.', ' に、道路・交差点・丘・橋・線路として書きます。ワークショップが建物や小物を置き、道路を検査し、書き出しがゲーム用のファイルを作ります。')}</p>
        <Code>{`cd michi-cpp/workshop
npm install
npm test                      # checks every road, junction and railway
npx vite &                    # the workshop page used by the export
cd ..
node tools/export.mjs map world    # MAP=jp-urban-01 for one map
node tools/shape-land.mjs _town    # hills and bridges into the picture
python3 tools/flicker.py world_town.pk   # surfaces that would flicker
node tools/site-data.mjs           # the tables on this website`}</Code>
      </Section>

      <Section id="rail" title={t('Railways, flyovers and arrow signals', '線路・立体交差・矢印信号')}>
        <p>{t('In a map file, railways are closed loops of points with a height: above 0 the workshop builds a bridge with pillars, at 0 a level crossing with bells and barriers wherever a road crosses. Loops may not cross each other; railLinks join them with single tracks; and only one railway bridge may stand over a road; ', 'マップのファイルでは、線路は高さのある点をつないだ環状線です。高さが0より上なら橋脚つきの高架、0なら道路と交わる場所に警報機と遮断機つきの踏切ができます。路線どうしは交わらず、railLinks の単線でつながります。1本の道路の上の鉄道橋は1つまでです。')}<C>npm test</C>{t(' checks it. In the same file rightArrow gives a junction the arrow → (four lamps), and arrows: true gives it ← ↑ → (six lamps, five at a T-junction). The types of train, their length and colour, are in ', ' が検査します。同じファイルで、rightArrow は右折矢印（4灯）、arrows: true は ← ↑ →（6灯、T字路では5灯）の信号になります。電車の種類・長さ・色は ')}<C>Railway::liveries()</C>{t(' in src/sim/train.cpp, their models in workshop/src/simulation/world/train.ts.', '（src/sim/train.cpp）、モデルは workshop/src/simulation/world/train.ts にあります。')}</p>
      </Section>

      <Section id="vehicle" title={t('Vehicles', '乗り物')}>
        <p><C>workshop/src/simulation/vehicles/catalog.ts</C>{t(' holds weight, size, tyre grip, power, brakes and steering of each vehicle. Change a number, export with ', ' に、重さ・大きさ・タイヤのグリップ・力・ブレーキ・ハンドルの数値があります。変えたら ')}<C>node tools/export.mjs map</C>{t(', and drive. A new model is added with ', ' で書き出して試しましょう。新しいモデルは ')}<C>node tools/export.mjs vehicles</C>{t('.', ' で加えます。')}</p>
      </Section>

      <Section id="rule" title={t('Rules and fines', 'ルールと反則金')}>
        <p>{t('A rule has two parts: its name and fine in ', 'ルールは2つに分かれています。名前と反則金は ')}<C>workshop/src/simulation/rules/japaneseRules.ts</C>{t('; the moment it is broken, and what good driving pays (moneyStep, goodAct), in ', '、違反の判定と安全運転の報酬（moneyStep・goodAct）は ')}<C>src/sim/drive.cpp</C>{t('. Always note the official source and the date you read it, and add a check to ', ' です。公式の出典と確認日を必ず書き、')}<C>tests/sim_test.cpp</C>{t('.', ' に検査を加えてください。')}</p>
      </Section>

      <Section id="data" title={t('Research data', '研究データ')}>
        <p><Link to="/docs#research" className="font-semibold text-accent underline">{t('What the game records, and where the files are', 'ゲームが記録する内容とファイルの場所')}</Link></p>
        <p>{t('All columns stand in one table, ', 'すべての列は1つの表、')}<C>Research::table()</C>{t(' in ', '（')}<C>src/sim/research.cpp</C>{t('. One line there is one column in the CSV file, and it appears in columns.txt by itself. Name, unit, digits, value, explanation:', '）にあります。1行がCSVの1列になり、columns.txt にも自動で載ります。順番は、名前・単位・小数の桁・値・説明です。')}</p>
        <Code>{'car("my_turning_speed", "deg/s", 1, [](N n) { return n.yawRate * DEG; }, "Turning speed of the car");'}</Code>
        <List>
          <li>{t('num is for driving and walking, car only for driving, txt for words. n.d is the whole drive: vehicle, traffic, people, signals, trains, money.', 'num は運転と歩行、car は運転だけ、txt は文字の列です。n.d からは、乗り物・交通・歩行者・信号・電車・お金など、運転のすべてが読めます。')}</li>
          <li>{t('Values for the whole drive (one line in sessions.csv) are added in the same file with add().', '運転全体の値（sessions.csv の1行）は、同じファイルの add() で加えます。')}</li>
          <li>{t('To leave columns out you need no code: put # in front of their names in “MICHI Data/columns.txt”.', '列を減らすだけならコードは不要です。「MICHI Data/columns.txt」の名前の前に # を付けます。')}</li>
          <li>{t('Under Options → Research data, “Same for everybody” starts every drive with the same traffic and events (one fixed seed; see traffic_seed). From then on the traffic reacts to the driver.', '「設定」→「研究データ」で「全員同じ」を選ぶと、どの運転も同じ交通と出来事で始まります（固定のシード値、列は traffic_seed）。その後の交通は、運転に反応して変わります。')}</li>
        </List>
        <p>{t('Reading it in Python:', 'Pythonで読む例：')}</p>
        <Code>{`import pandas as pd
d = pd.read_csv("MICHI_20261229-140512_P-012.csv")
s = pd.read_csv("sessions.csv")          # one line for each drive
print(d.speed_kmh.describe())
print(s.groupby("participant").max_speed_kmh.mean())`}</Code>
      </Section>

      <Section id="tests" title={t('Tests', 'テスト')}>
        <Code>{`tests/run.sh old exam     # only the exams and footbridges of one map
tests/run.sh              # about 410,000 checks: rules, traffic, trains, lessons, data
tests/look.sh             # drives, opens every menu, keeps the pictures
tests/play.sh "lesson -1; hold up; wait 3; shot drive.jpg"   # your own script`}</Code>
      </Section>

      <Section id="publish" title={t('Publishing', '公開')}>
        <p>{t('One command on a Mac publishes everything you have committed:', 'コミットした変更は、Macでコマンド1つで公開できます。')}</p>
        <Code>{'./release.sh'}</Code>
        <p>{t('Players get it with CHECK FOR UPDATES in the game. Before you publish, write what is new in ', 'プレイヤーはゲーム内の「更新を確認」で受け取ります。公開の前に、新しくなったことを ')}<C>michi-cpp/news.txt</C>{t(', in English and Japanese. For each system the release holds a small text with the time the game was made, its size and its SHA-256 sum. The game compares the time with its own, downloads the new file, checks the sum and replaces itself (', ' に英語と日本語で書いてください。公開先には、システムごとに作成時刻・サイズ・SHA-256を書いた小さなテキストがあります。ゲームは時刻を比べ、新しいファイルをダウンロードして検査し、自分自身を置き換えます（')}<C>src/update.cpp</C>{t('). Every release first lets an old copy update itself, on both systems.', '）。公開のたびに、両方のシステムで古いゲームからの更新を試します。')}</p>
        <p>{t('It builds the Mac game, checks the rules on all maps, plays the game once and uploads it. It also pushes to main, where GitHub Actions builds, plays and publishes the Windows game. If a check fails, nothing is pushed.', 'Mac版を作り、全マップの検査と試し運転をしてからアップロードします。同時に main へプッシュし、Windows版はGitHub Actionsが作成・試し運転・公開します。検査に失敗したときは、何もプッシュされません。')}</p>
      </Section>

      <Section id="site" title={t('This website', 'このサイト')}>
        <p>{t('React, Tailwind CSS and Vite, in ', 'React・Tailwind CSS・Viteで、')}<C>frontend/</C>{t('. Each text stands in English and Japanese side by side. Vercel publishes it at every push to main.', ' にあります。文章は英語と日本語を並べて書きます。main へのプッシュごとにVercelが公開します。')}</p>
        <Code>{'cd frontend\nnpm install\nnpm run dev      # http://localhost:5173\nnpm test         # links, pictures and tables'}</Code>
      </Section>

      <Section id="help" title={t('Take part', '参加する')}>
        <p>{t('Ideas and bug reports are welcome as ', 'アイデアや不具合の報告は ')}<Out to={`${REPO_URL}/issues`}>{t('issues', 'Issue')}</Out>{t('. For code: make a fork and a branch, run the tests, and open a pull request that says what changes for the player. The code is under the MIT licence; the makers of the 3-D models and their licences are named in the game under Options → Credits, and in ', ' へ。コードは、フォークしてブランチを作り、テストを通し、「プレイヤーにとって何が変わるか」を書いてプルリクエストを送ってください。コードはMITライセンスです。3Dモデルの作者とライセンスは、ゲームの「設定」→「クレジット」と ')}<C>CREDITS.md</C>{t('.', ' にあります。')}</p>
      </Section>
    </ContentsLayout>
  );
}

import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Code } from '../../components/Code';
import { REPO_URL } from '../../components/Credit';
import { useT } from '../../i18n';
import { ContentsLayout, Section, Table, Tip, type Contents } from './SiteLayout';

const C = ({ children }: { children: string }) => <code className="[overflow-wrap:anywhere] rounded bg-panel px-1.5 py-0.5 font-mono text-[0.88em] text-ink">{children}</code>;
const Out = ({ to, children }: { to: string; children: ReactNode }) => <a href={to} target="_blank" rel="noreferrer" className="font-semibold text-accent underline">{children}</a>;

/** How the C++ game is built, changed, tested and published. */
export function DevelopersPage() {
  const t = useT();
  const contents: Contents = [
    [t('Begin', 'はじめに'), [['overview', t('How it fits together', '全体のしくみ')], ['build', t('Build it on your computer', '自分のPCで作る')], ['folders', t('Folders', 'フォルダー')]]],
    [t('Change the game', 'ゲームを変える'), [['where', t('Where do I change…?', 'どこを変える？')], ['step', t('One simulation step', 'シミュレーションの1ステップ')], ['map', t('Maps and models', 'マップとモデル')], ['vehicle', t('Vehicles', '乗り物')], ['rule', t('Rules and fines', 'ルールと反則金')]]],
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
        <Code>{'tools/get-assets.sh      # maps, models, skies, voices\n./build.sh               # compile\nmac/package.sh           # dist/MICHI.app\nopen dist/MICHI.app'}</Code>
        <p><Link to="/install" className="font-semibold text-accent underline">{t('Step by step, from an empty computer', '何もないパソコンからの手順')}</Link></p>
        <Tip>{t('For Windows, the commands are in .github/workflows/game.yml. You do not need a Windows computer: GitHub builds and plays the Windows game for you.', 'Windowsの手順は .github/workflows/game.yml にあります。Windowsのパソコンがなくても、GitHubがWindows版を作って動かします。')}</Tip>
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
            ['src/sim/drive.cpp', t('Your drive: what you do, which rule it breaks, jobs', 'プレイヤーの運転：操作、違反の判定、仕事')],
            ['src/sim/coach.cpp', t('What the instructor says', '教官の言葉')],
            ['src/sim/lessons.cpp', t('Lessons, scoring, questions', '教習・採点・問題')],
            ['src/game.cpp, hud.cpp, menus.cpp', t('Cameras and sound cues, the driving screen, the menus', 'カメラと音、運転画面、メニュー')],
            ['src/gfx.cpp, world.cpp', t('Light, weather, mirrors, the map', '光・天気・ミラー・マップ')],
            ['src/actors.cpp, special.cpp, extras.cpp', t('Vehicles and people; trains and police; cones and barriers', '車と人、電車とパトカー、コーンと遮断機')],
            ['src/mixer.h', t('All sounds, made live', 'すべての音（その場で合成）')],
          ]}
        />
      </Section>

      <Section id="step" title={t('One simulation step', 'シミュレーションの1ステップ')}>
        <p><C>Drive::step()</C>{t(' runs 120 times a second, whatever the picture rate. In order: signals and trains; other vehicles; people; your controls and vehicle; collisions; the rules, which send events; and the points, fines and instructor that answer them. With the same seed you get the same traffic every time.', ' は画面の速さに関係なく毎秒120回動きます。順番は：信号と電車、ほかの車、歩行者、プレイヤーの操作と車、衝突、ルールの判定（イベントを出す）、そして点数・反則金・教官。同じシード値なら、交通は毎回同じになります。')}</p>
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
node tools/site-data.mjs           # the tables on this website`}</Code>
      </Section>

      <Section id="vehicle" title={t('Vehicles', '乗り物')}>
        <p><C>workshop/src/simulation/vehicles/catalog.ts</C>{t(' holds weight, size, tyre grip, power, brakes and steering of each vehicle. Change a number, export with ', ' に、重さ・大きさ・タイヤのグリップ・力・ブレーキ・ハンドルの数値があります。変えたら ')}<C>node tools/export.mjs map</C>{t(', and drive. A new model is added with ', ' で書き出して試しましょう。新しいモデルは ')}<C>node tools/export.mjs vehicles</C>{t('.', ' で加えます。')}</p>
      </Section>

      <Section id="rule" title={t('Rules and fines', 'ルールと反則金')}>
        <p>{t('A rule has two parts: its name, points and fine in ', 'ルールは2つに分かれています。名前・点数・反則金は ')}<C>workshop/src/simulation/rules/japaneseRules.ts</C>{t(', and the moment it is broken in ', '、違反の判定は ')}<C>src/sim/drive.cpp</C>{t('. Always note the official source and the date you read it, and add a check to ', ' です。公式の出典と確認日を必ず書き、')}<C>tests/sim_test.cpp</C>{t('.', ' に検査を加えてください。')}</p>
      </Section>

      <Section id="tests" title={t('Tests', 'テスト')}>
        <Code>{`tests/run.sh              # about 120,000 checks: rules, traffic, trains, lessons
tests/look.sh             # drives, opens every menu, keeps the pictures
tests/play.sh "lesson -1; hold up; wait 3; shot drive.jpg"   # your own script`}</Code>
      </Section>

      <Section id="publish" title={t('Publishing', '公開')}>
        <p>{t('One command on a Mac publishes everything you have committed:', 'コミットした変更は、Macでコマンド1つで公開できます。')}</p>
        <Code>{'./release.sh'}</Code>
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

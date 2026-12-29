import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Code } from '../../components/Code';
import { REPO_URL } from '../../components/Credit';
import { useT } from '../../i18n';
import { ContentsLayout, Section, Step, Table, Tip, type Contents } from './SiteLayout';

const C = ({ children }: { children: string }) => <code className="[overflow-wrap:anywhere] rounded bg-panel px-1.5 py-0.5 font-mono text-[0.88em] text-ink">{children}</code>;
const Out = ({ to, children }: { to: string; children: ReactNode }) => <a href={to} target="_blank" rel="noreferrer" className="font-semibold text-accent underline">{children}</a>;

/** Building the C++ game from an empty computer. */
export function InstallPage() {
  const t = useT();
  const contents: Contents = [
    [t('Build the game', 'ゲームを作る'), [['need', t('What you need', '必要なもの')], ['code', t('Get the code', 'コードを手に入れる')], ['mac', t('On a Mac', 'Macで作る')], ['windows', t('On Windows', 'Windowsで作る')], ['update', t('Update later', '最新版にする')], ['check', t('Check that it works', '動作の確認')], ['problems', t('Problems and answers', '困ったとき')]]],
  ];
  return (
    <ContentsLayout
      image="/img/maps/countryside.jpg"
      title={t('Run it from the source code', 'ソースコードから動かす')}
      intro={t('MICHI is open source. Download the C++ code, build the game on your own computer and change anything you like.', 'MICHI はオープンソースです。C++のコードをダウンロードして自分のパソコンでゲームを作り、自由に変更できます。')}
      contents={contents}
    >
      <Section id="need" title={t('What you need', '必要なもの')}>
        <Tip>
          <b>{t('Only want to drive?', '運転したいだけの方へ')}</b> {t('You do not need this page. Get the ready-made game for Windows or Mac.', 'このページは不要です。完成済みのWindows・Mac用ゲームをどうぞ。')}{' '}
          <Link to="/downloads" className="font-semibold text-accent underline">{t('Go to Download', 'ダウンロードへ')}</Link>
        </Tip>
        <Table
          head={[t('What', 'もの'), t('What it is for', '用途')]}
          rows={[
            [t('A Mac (macOS 11 or newer), or a PC with Windows 10 / 11', 'Mac（macOS 11以降）、またはWindows 10・11のパソコン'), t('To build and play the game', 'ゲームを作り、動かす')],
            [t('Git, a C++ compiler, CMake and Ninja', 'Git、C++コンパイラ、CMake、Ninja'), t('Tools you install once: they fetch the code and turn it into the game', '最初に一度だけ入れるツール。コードを取得し、ゲームに変換する')],
            [t('Two libraries: Filament 1.82.0 and Dear ImGui 1.92.5', '2つのライブラリ：Filament 1.82.0、Dear ImGui 1.92.5'), t('Filament draws the world, Dear ImGui the menus. tools/setup.sh fetches both for you', 'Filamentは世界、Dear ImGuiはメニューを描く。tools/setup.sh が両方を自動で取得')],
            [t('About 4 GB of free space', '約4 GBの空き容量'), t('Code, libraries, maps, models and voices', 'コード・ライブラリ・マップ・モデル・音声')],
          ]}
        />
      </Section>

      <Section id="code" title={t('Get the code', 'コードを手に入れる')}>
        <p>{t('The game and this website are in one repository on GitHub. The game is in the folder ', 'ゲームとこのサイトは、GitHubの1つのリポジトリに入っています。ゲームは ')}<C>michi-cpp</C>{t(', the website in ', '、サイトは ')}<C>frontend</C>{t('. The game does not need the website.', ' です。ゲームにサイトは必要ありません。')}</p>
        <Table
          code
          head={[t('You want', 'ほしいもの'), t('What to do', '方法')]}
          rows={[
            [t('Everything', '全部'), <Code key="all">{`git clone ${REPO_URL}.git`}</Code>],
            [t('Only the game', 'ゲームだけ'), <Code key="game">{`git clone --filter=blob:none --sparse ${REPO_URL}.git\ncd michi-driving-simulator\ngit sparse-checkout set michi-cpp`}</Code>],
            [t('Without Git', 'Gitなしで'), t('On GitHub press Code → Download ZIP. The ZIP holds the code of the game and of the website, not the finished game.', 'GitHubで Code → Download ZIP を押します。ZIPに入っているのはゲームとサイトのコードで、完成したゲームではありません。')],
          ]}
        />
        <p>{t('Maps, models and voices are too big for Git. The next step fetches them.', 'マップ・モデル・音声は大きいためGitには入っていません。次の手順で取得します。')}</p>
      </Section>

      <Section id="mac" title={t('On a Mac', 'Macで作る')}>
        <Step n={1} title={t('Install the tools, once', 'ツールを入れる（最初だけ）')}>
          <Code>{'xcode-select --install     # the C++ compiler and Git, from Apple\nbrew install cmake ninja   # Homebrew itself: https://brew.sh'}</Code>
        </Step>
        <Step n={2} title={t('Fetch the libraries, maps and models', 'ライブラリ・マップ・モデルを取得')}>
          <Code>{'cd michi-driving-simulator/michi-cpp\ntools/setup.sh'}</Code>
        </Step>
        <Step n={3} title={t('Build and start', 'ビルドして起動')}>
          <Code>{'./build.sh               # compile\nmac/package.sh           # makes dist/MICHI.app\nopen dist/MICHI.app'}</Code>
          <p>{t('These steps are for a Mac with an Apple chip; the game you build runs on that Mac. The public download also runs on Intel Macs. To build that version, or to build on an Intel Mac, run ', 'この手順はAppleチップのMac用で、できたゲームはそのMacで動きます。公開版はIntel Macでも動きます。その版を作るときや、Intel Macで作るときは、先に ')}<C>tools/filament-intel.sh</C>{t(' first (it compiles Filament for Intel, about 15 minutes) and then ', ' を実行し（Intel用のFilamentを作ります。約15分）、次に ')}<C>./build.sh both</C>{t('. Building on an Intel Mac has not been tried yet.', ' を実行します。Intel Mac上でのビルドは、まだ試していません。')}</p>
        </Step>
      </Section>

      <Section id="windows" title={t('On Windows', 'Windowsで作る')}>
        <Step n={1} title={t('Install the tools, once', 'ツールを入れる（最初だけ）')}>
          <p><Out to="https://visualstudio.microsoft.com/downloads/">Visual Studio 2022 Community</Out>{t(' (free) with “Desktop development with C++” and, under Individual components, “C++ Clang tools for Windows”. CMake and Ninja come with it.', '（無料）を「C++によるデスクトップ開発」と、個別のコンポーネントの「Windows用C++ Clangツール」と一緒に入れます。CMakeとNinjaも含まれます。')}</p>
          <p><Out to="https://git-scm.com/downloads/win">Git for Windows</Out>{t(', which brings the terminal “Git Bash”.', '。ターミナル「Git Bash」が付いてきます。')}</p>
          <p><Out to="https://www.python.org/downloads/">Python 3</Out>{t(', used while compiling the materials. Tick “Add python.exe to PATH”.', '。素材の変換に使います。「Add python.exe to PATH」にチェックを入れてください。')}</p>
        </Step>
        <Step n={2} title={t('Fetch the libraries, maps and models, in Git Bash', 'Git Bashで、ライブラリ・マップ・モデルを取得')}>
          <Code>{'cd michi-driving-simulator/michi-cpp\ntools/setup.sh'}</Code>
        </Step>
        <Step n={3} title={t('Build and start, in the Command Prompt', 'コマンドプロンプトでビルドして起動')}>
          <Code>{'cd michi-driving-simulator\\michi-cpp\nwindows\\build.bat\ndist\\MICHI\\MICHI.exe'}</Code>
        </Step>
      </Section>

      <Section id="update" title={t('Get the newest version later', 'あとで最新版にする')}>
        <Code>{'git pull\ntools/get-assets.sh   # new maps and models, if there are any\n./build.sh'}</Code>
      </Section>

      <Section id="check" title={t('Check that it works', '動作の確認')}>
        <Code>{'tests/run.sh     # rules, traffic, trains and lessons\ntests/look.sh    # drives, opens every menu, keeps the pictures'}</Code>
        <p>{t('The first ends with the number of checks passed for each map. The second leaves pictures in the folder shots.', '1つ目は最後に、マップごとに合格した検査の数を表示します。2つ目は shots フォルダーに写真を残します。')} <Link to="/developers" className="font-semibold text-accent underline">{t('Next: change the game', '次へ：ゲームを変える')}</Link></p>
      </Section>

      <Section id="problems" title={t('Problems and answers', '困ったとき')}>
        <Table
          head={[t('What you see', '表示'), t('Why, and what to do', '原因と対処')]}
          rows={[
            [t('“You have not agreed to the Xcode license”', '「Xcodeのライセンスに同意していません」'), t('Open Xcode once and read and accept its licence.', 'Xcodeを一度開き、ライセンスを読んで同意します。')],
            [t('filament or imgui is not found', 'filament や imgui が見つからない'), t('Run tools/setup.sh again: it fetches what is missing.', 'tools/setup.sh をもう一度実行します。足りないものを取得します。')],
            [t('The game starts with an empty world', '世界が空のまま起動する'), t('The maps and models are missing: run tools/get-assets.sh again.', 'マップとモデルがありません。tools/get-assets.sh をもう一度実行します。')],
          ]}
        />
        <p>{t('Something else? ', 'ほかの問題は ')}<Out to={`${REPO_URL}/issues`}>{t('Open an issue', 'Issueを開いてください')}</Out>{t(' with the last lines of the terminal.', '。ターミナルの最後の数行を添えてください。')}</p>
      </Section>
    </ContentsLayout>
  );
}

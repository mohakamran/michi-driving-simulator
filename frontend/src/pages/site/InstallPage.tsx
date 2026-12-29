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
    [t('Build the game', 'ゲームを作る'), [['need', t('What you need', '必要なもの')], ['mac', t('On a Mac', 'Macで作る')], ['windows', t('On Windows', 'Windowsで作る')], ['check', t('Check that it works', '動作の確認')], ['problems', t('Problems and answers', '困ったとき')]]],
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
            [t('A Mac with Apple silicon, or Windows 10 / 11', 'Appleシリコン搭載のMac、またはWindows 10・11'), t('To build and play the game', 'ゲームを作り、動かす')],
            [t('A C++ compiler, CMake and Ninja', 'C++コンパイラ、CMake、Ninja'), t('They turn the code into the game', 'コードをゲームに変換する')],
            [t('About 2 GB of free space', '約2 GBの空き容量'), t('Code, libraries, maps, models and voices', 'コード・ライブラリ・マップ・モデル・音声')],
          ]}
        />
      </Section>

      <Section id="mac" title={t('On a Mac', 'Macで作る')}>
        <Step n={1} title={t('Tools (Mac with Apple silicon)', 'ツール（AppleシリコンのMac）')}>
          <p>{t('Install the Xcode Command Line Tools, CMake and Ninja.', 'Xcode Command Line Tools、CMake、Ninjaを入れます。')}</p>
          <Code>{'xcode-select --install\nbrew install cmake ninja'}</Code>
        </Step>
        <Step n={2} title={t('Code and libraries', 'コードとライブラリ')}>
          <Code>{`git clone ${REPO_URL}.git\ncd michi-driving-simulator/michi-cpp`}</Code>
          <p>{t('Unpack ', '')}<Out to="https://github.com/google/filament/releases/tag/v1.82.0">Filament 1.82.0</Out>{t(' into ', ' を ')}<C>third_party/filament</C>{t(' and ', '、')}<Out to="https://github.com/ocornut/imgui/releases/tag/v1.92.5">Dear ImGui 1.92.5</Out>{t(' into ', ' を ')}<C>third_party/imgui</C>{t('.', ' に展開します。')}</p>
        </Step>
        <Step n={3} title={t('Build and start', 'ビルドして起動')}>
          <Code>{'tools/get-assets.sh      # maps, models, skies, voices\n./build.sh               # compile\nmac/package.sh           # dist/MICHI.app\nopen dist/MICHI.app'}</Code>
        </Step>
      </Section>

      <Section id="windows" title={t('On Windows', 'Windowsで作る')}>
        <p>{t('Install Visual Studio 2022 with “C++ Clang tools”, and unpack the same two libraries (Filament for Windows). Then run the commands in ', 'Visual Studio 2022 を「C++ Clang ツール」と一緒に入れ、同じ2つのライブラリ（FilamentはWindows用）を展開します。コマンドは ')}<C>.github/workflows/game.yml</C>{t('. You can also let GitHub do it: every push to main builds the Windows game.', ' にあります。GitHubに任せることもできます。main へのプッシュごとにWindows版が作られます。')}</p>
      </Section>

      <Section id="check" title={t('Check that it works', '動作の確認')}>
        <Code>{'tests/run.sh     # rules, traffic, trains and lessons\ntests/look.sh    # drives, opens every menu, keeps the pictures'}</Code>
        <p>{t('Both end with a line that says how many checks passed.', 'どちらも最後に、合格した検査の数が表示されます。')}</p>
      </Section>

      <Section id="problems" title={t('Problems and answers', '困ったとき')}>
        <Table
          head={[t('What you see', '表示'), t('Why, and what to do', '原因と対処')]}
          rows={[
            [t('“You have not agreed to the Xcode license”', '「Xcodeのライセンスに同意していません」'), t('Open Xcode once and read and accept its licence.', 'Xcodeを一度開き、ライセンスを読んで同意します。')],
            [t('filament or imgui is not found', 'filament や imgui が見つからない'), t('Check that both folders are directly inside third_party.', '2つのフォルダーが third_party の直下にあるか確かめます。')],
            [t('The game starts with an empty world', '世界が空のまま起動する'), t('The maps and models are missing: run tools/get-assets.sh again.', 'マップとモデルがありません。tools/get-assets.sh をもう一度実行します。')],
          ]}
        />
        <p>{t('Something else? ', 'ほかの問題は ')}<Out to={`${REPO_URL}/issues`}>{t('Open an issue', 'Issueを開いてください')}</Out>{t(' with the last lines of the terminal.', '。ターミナルの最後の数行を添えてください。')}</p>
      </Section>
    </ContentsLayout>
  );
}

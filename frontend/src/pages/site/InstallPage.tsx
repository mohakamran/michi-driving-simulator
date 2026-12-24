import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Code } from '../../components/Code';
import { REPO_URL } from '../../components/Credit';
import { useT } from '../../i18n';
import { ContentsLayout, Section, Step, Table, Tip, type Contents } from './SiteLayout';

type Os = 'windows' | 'mac' | 'linux';
const A = 'font-semibold text-accent underline underline-offset-4';
const Out = ({ href, children }: { href: string; children: string }) => (
  <a href={href} target="_blank" rel="noreferrer" className={A}>
    {children}
  </a>
);

/** From an empty computer to a running copy of the source code, one step at a time. */
export function InstallPage() {
  const t = useT();
  const [os, setOs] = useState<Os>(() => (/Mac/.test(navigator.userAgent) ? 'mac' : /Linux|X11/.test(navigator.userAgent) ? 'linux' : 'windows'));
  const contents: Contents = [
    [
      t('Get it running', '動かす'),
      [
        ['need', t('What you need', '必要なもの')],
        ['tools', t('1. Install the tools', '1. ツールを入れる')],
        ['code', t('2. Get the code', '2. コードを取得')],
        ['run', t('3. Start it', '3. 起動する')],
        ['check', t('4. Check that it works', '4. 動作を確認')],
      ],
    ],
    [
      t('Every day', '普段の使い方'),
      [
        ['stop', t('Stop, start again, update', '停止・再開・更新')],
        ['fast', t('The fast version', '高速版')],
        ['device', t('Try it on a tablet', 'タブレットで試す')],
        ['offline', t('Without internet', 'インターネットなし')],
        ['apps', t('Build the game for Windows and Mac', 'Windows・Mac版を作る')],
      ],
    ],
    [
      t('Help', '困ったとき'),
      [
        ['problems', t('Problems and answers', 'トラブルと対処')],
        ['next', t('What next?', '次にすること')],
      ],
    ],
  ];
  const tabs: [Os, string][] = [
    ['windows', 'Windows'],
    ['mac', 'Mac'],
    ['linux', 'Linux'],
  ];
  const terminal = { windows: t('Press the Windows key, type “PowerShell” and press Enter.', 'Windowsキーを押し、「PowerShell」と入力して Enter を押します。'), mac: t('Press ⌘ + Space, type “Terminal” and press Return.', '⌘ + スペースを押し、「ターミナル」と入力して Return を押します。'), linux: t('Open your terminal app (often Ctrl + Alt + T).', '端末アプリを開きます（多くは Ctrl + Alt + T）。') }[os];
  return (
    <ContentsLayout
      image="/img/maps/countryside.jpg"
      title={t('Run it from the source code', 'ソースコードから動かす')}
      intro={t(
        'MICHI is open source. Download the code, run it on your own computer and change anything you like. This page starts from an empty computer and takes about 10 minutes.',
        'MICHI はオープンソースです。コードをダウンロードして自分のパソコンで動かし、自由に変更できます。何も入っていないパソコンから始めて、10分ほどで終わります。',
      )}
      contents={contents}
    >
      <Section id="need" title={t('What you need', '必要なもの')}>
        <Tip>
          <b>{t('Only want to drive?', '運転したいだけの方へ')}</b> {t('You do not need this page. Get the ready-made game for Windows or Mac.', 'このページは不要です。完成済みのWindows・Mac用ゲームをどうぞ。')}{' '}
          <Link to="/downloads" className={A}>
            {t('Go to Download', 'ダウンロードへ')}
          </Link>
        </Tip>
        <p>{t('Everything here is free. No account is needed, and no database, server or game engine.', 'すべて無料です。アカウントも、データベース・サーバー・ゲームエンジンも不要です。')}</p>
        <Table
          head={[t('What', 'もの'), t('Version', 'バージョン'), t('What it is for', '用途')]}
          rows={[
            ['Node.js', t('20.19 or newer, or 22.12 or newer', '20.19以上、または22.12以上'), t('Runs the development server and the tests. npm, which fetches the libraries, comes with it.', '開発サーバーとテストを動かします。ライブラリを取得する npm も付属します。')],
            ['Git', t('Any recent version', '最近のもの'), t('Downloads the code and lets you send changes back. You can do without it at first.', 'コードの取得と、変更の提案に使います。最初はなくても始められます。')],
            [t('A browser', 'ブラウザ'), t('Chrome or Edge, up to date', '最新の Chrome か Edge'), t('Shows the game. Its graphics need WebGL 2.', 'ゲームの表示。WebGL 2 が必要です。')],
            [t('Free space', '空き容量'), t('About 600 MB', '約600 MB'), t('Code and its history about 150 MB, libraries about 320 MB, plus what you build.', 'コードと履歴が約150 MB、ライブラリが約320 MB、ほかにビルドしたもの。')],
            [t('An editor', 'エディター'), t('Any; for example Visual Studio Code', '何でも可（例：Visual Studio Code）'), t('Only for changing the code.', 'コードを変更するときだけ。')],
          ]}
        />
      </Section>

      <Section id="tools" title={t('1. Install the tools', '1. ツールを入れる')}>
        <div role="tablist" aria-label={t('Your computer', 'お使いのパソコン')} className="inline-flex rounded-full bg-panel p-1.5 text-base">
          {tabs.map(([k, label]) => (
            <button key={k} type="button" role="tab" aria-selected={os === k} onClick={() => setOs(k)} className={`rounded-full px-5 py-2 font-semibold transition-colors ${os === k ? 'bg-sign text-white' : 'hover:text-ink'}`}>
              {label}
            </button>
          ))}
        </div>
        <Step n={1} title={t('Open a terminal', 'ターミナルを開く')}>
          <p>{terminal}</p>
          <p>{t('A window opens where you type commands. Paste one line at a time and press Enter.', 'コマンドを入力する画面が開きます。1行ずつ貼り付けて Enter を押します。')}</p>
        </Step>
        <Step n={2} title={t('Install Node.js and Git', 'Node.js と Git を入れる')}>
          {os === 'windows' && (
            <>
              <p>{t('Windows can fetch both for you:', 'Windowsの機能で両方入れられます：')}</p>
              <Code>{`winget install OpenJS.NodeJS.LTS\nwinget install Git.Git`}</Code>
            </>
          )}
          {os === 'mac' && (
            <>
              <p>{t('Git comes with Apple’s command line tools. Run this, and press Install in the window that opens:', 'Git は Apple のコマンドラインツールに入っています。次を実行し、開いた画面で「インストール」を押します：')}</p>
              <Code>xcode-select --install</Code>
              <p>
                {t('For Node.js, download the “LTS” installer from ', 'Node.js は ')}
                <Out href="https://nodejs.org">nodejs.org</Out>
                {t(' and open it. If you use Homebrew, this does the same:', ' から「LTS」のインストーラーをダウンロードして開きます。Homebrew なら次でも入ります：')}
              </p>
              <Code>brew install node</Code>
            </>
          )}
          {os === 'linux' && (
            <>
              <p>{t('Git, on Ubuntu or Debian:', 'Git（Ubuntu・Debian）：')}</p>
              <Code>sudo apt install git</Code>
              <p>
                {t('The Node.js in your system’s own store is often too old. Follow the Linux steps on ', 'システム標準の Node.js は古いことが多いため、')}
                <Out href="https://nodejs.org/en/download">nodejs.org/en/download</Out>
                {t(' and choose the LTS version.', ' の Linux の手順で LTS 版を入れてください。')}
              </p>
            </>
          )}
          <p>
            {t('Prefer to click? Both have ordinary installers: ', '画面操作がよければ、通常のインストーラーもあります：')}
            <Out href="https://nodejs.org">nodejs.org</Out>, <Out href="https://git-scm.com/downloads">git-scm.com</Out>
          </p>
        </Step>
        <Step n={3} title={t('Check that they are there', '入ったか確認する')}>
          <p>{t('Close the terminal, open a new one and ask both for their version:', 'ターミナルを閉じて開き直し、バージョンを表示します：')}</p>
          <Code>{`node --version\ngit --version`}</Code>
          <p>{t('You should see something like v22.12.0 and git version 2.43. If the first number is lower than v20.19, install the newer Node.js.', 'v22.12.0 や git version 2.43 のように表示されれば成功です。v20.19 より古い場合は、新しい Node.js を入れてください。')}</p>
        </Step>
      </Section>

      <Section id="code" title={t('2. Get the code', '2. コードを取得')}>
        <p>{t('With Git. This makes a folder called michi-driving-simulator in the folder you are in:', 'Git を使う場合。今いるフォルダーの中に michi-driving-simulator が作られます：')}</p>
        <Code>{`git clone ${REPO_URL}.git`}</Code>
        <p>
          {t('Without Git: open ', 'Git を使わない場合：')}
          <Out href={REPO_URL}>{t('the project on GitHub', 'GitHubのページ')}</Out>
          {t(', press the green “Code” button, choose “Download ZIP” and unpack it. The folder is then called michi-driving-simulator-main, so use that name in the next step.', ' を開き、緑の「Code」→「Download ZIP」で保存して展開します。フォルダー名は michi-driving-simulator-main になるので、次の手順ではその名前を使ってください。')}
        </p>
        <p>{t('These are the folders you will meet:', '主なフォルダー：')}</p>
        <Table
          code
          head={[t('Folder', 'フォルダー'), t('What is in it', '中身')]}
          rows={[
            ['frontend/', t('The whole game and this website. Almost all work happens here.', 'ゲーム本体とこのサイト。ほとんどの作業はここで行います。')],
            ['frontend/src/', t('The code', 'コード')],
            ['frontend/public/', t('3-D models, pictures and voices', '3Dモデル・画像・音声')],
            ['frontend/tests/', t('Automatic tests', '自動テスト')],
            ['desktop/', t('The game for Windows and Mac', 'Windows・Mac用のゲーム')],
            ['docs/', t('Notes on the design and the plans', '設計と計画のメモ')],
          ]}
        />
      </Section>

      <Section id="run" title={t('3. Start it', '3. 起動する')}>
        <Step n={1} title={t('Go into the frontend folder', 'frontend フォルダーに入る')}>
          <Code>cd michi-driving-simulator/frontend</Code>
          <p>{t('All commands on this page are typed here. In another folder npm says that it cannot find package.json.', 'このページのコマンドはすべてここで実行します。別のフォルダーでは package.json が見つからないと表示されます。')}</p>
        </Step>
        <Step n={2} title={t('Fetch the libraries (once)', 'ライブラリを取得する（最初の1回）')}>
          <Code>npm install</Code>
          <p>{t('It needs the internet and takes a minute or two. Yellow “warn” lines are normal; only red “ERR!” lines are a problem.', 'インターネットが必要で、1〜2分かかります。黄色の「warn」は問題ありません。赤い「ERR!」だけが問題です。')}</p>
        </Step>
        <Step n={3} title={t('Start the development server', '開発サーバーを起動する')}>
          <Code>npm run dev</Code>
          <p>{t('After a second or two it prints an address:', '1〜2秒でアドレスが表示されます：')}</p>
          <Code>{`  VITE  ready in 412 ms\n\n  ➜  Local:   http://localhost:5173/`}</Code>
        </Step>
        <Step n={4} title={t('Open it in the browser', 'ブラウザで開く')}>
          <p>
            {t('Open ', 'Chrome か Edge で ')}
            <b className="text-ink">http://localhost:5173</b>
            {t(' in Chrome or Edge. This website appears, running from your own computer. Leave the terminal open: closing it stops the server.', ' を開きます。このサイトが自分のパソコンから表示されます。ターミナルは開いたままにします（閉じると止まります）。')}
          </p>
        </Step>
      </Section>

      <Section id="check" title={t('4. Check that it works', '4. 動作を確認')}>
        <ol className="list-decimal space-y-2 pl-6">
          <li>{t('Press “Start driving”, then Next until the last step, then “Start driving” again. The 3-D world takes a few seconds the first time.', '「運転をはじめる」→「次へ」で最後まで進み、もう一度「運転をはじめる」。3Dの世界は最初だけ数秒かかります。')}</li>
          <li>{t('Hold W. The car moves off. Hold S to brake.', 'W を押し続けると発進し、S でブレーキがかかります。')}</li>
          <li>{t('Run the tests in a second terminal, in the same folder:', '別のターミナルを同じフォルダーで開き、テストを実行します：')}</li>
        </ol>
        <Code>npm test</Code>
        <p>{t('It ends with the number of tests that passed. A few are marked “skipped”: that is on purpose. If nothing has “failed”, your copy is in order.', '最後に合格したテストの数が出ます。いくつかの「skipped」は意図的なものです。「failed」がなければ正常です。')}</p>
      </Section>

      <Section id="stop" title={t('Stop, start again, update', '停止・再開・更新')}>
        <Table
          head={[t('To…', 'したいこと'), t('Do this', '操作')]}
          rows={[
            [t('Stop the server', 'サーバーを止める'), t('Press Ctrl + C in its terminal.', 'そのターミナルで Ctrl + C。')],
            [t('Start it another day', '別の日に起動'), <>{t('Go into the frontend folder and run ', 'frontend フォルダーで ')}<code className="font-mono text-ink">npm run dev</code>{t('. No install needed.', '。再インストールは不要です。')}</>],
            [t('Get the newest version', '最新版にする'), <><code className="font-mono text-ink">git pull</code>{t(', then ', '、続けて ')}<code className="font-mono text-ink">npm install</code>{t(', because the libraries may have changed.', '（ライブラリが変わることがあるため）。')}</>],
            [t('Remove everything', 'すべて削除'), t('Delete the michi-driving-simulator folder. Nothing is installed elsewhere.', 'michi-driving-simulator フォルダーを削除します。ほかの場所には何も入りません。')],
          ]}
        />
      </Section>

      <Section id="fast" title={t('The fast version', '高速版')}>
        <p>{t('The development server is made for editing: it reloads the page as you save. For driving, and for studies, build the finished version, which is smaller and smoother:', '開発サーバーは編集用で、保存のたびに画面を更新します。運転や実験には、小さくなめらかな完成版を作ってください：')}</p>
        <Code>{`npm run build\nnpm run preview`}</Code>
        <p>{t('The second command prints its address, usually http://localhost:4173. The result is in frontend/dist: plain files that any web server can serve.', '2つ目のコマンドがアドレスを表示します（通常 http://localhost:4173）。結果は frontend/dist に入り、どのWebサーバーでも公開できます。')}</p>
      </Section>

      <Section id="device" title={t('Try it on a tablet', 'タブレットで試す')}>
        <p>{t('Tablet and computer must be on the same Wi-Fi. Start the server so that other devices can reach it:', 'タブレットとパソコンを同じ Wi-Fi につなぎ、ほかの端末から見えるように起動します：')}</p>
        <Code>npm run dev -- --host</Code>
        <p>{t('Type the “Network” address it prints (for example http://192.168.1.20:5173) into the tablet’s browser. If Windows asks about the firewall, allow private networks. Do this only on a network you trust.', '表示された「Network」のアドレス（例：http://192.168.1.20:5173）をタブレットのブラウザに入力します。Windowsのファイアウォールの確認では「プライベートネットワーク」を許可します。信頼できるネットワークでだけ使ってください。')}</p>
      </Section>

      <Section id="offline" title={t('Without internet', 'インターネットなし')}>
        <p>{t('Once npm install has finished, everything works offline, which suits a laboratory or classroom. For a computer without Node.js, build and copy this file to it:', 'npm install が終われば、すべてオフラインで動きます。研究室や教室に向いています。Node.js のないパソコンには、ビルドしてこのファイルをコピーします：')}</p>
        <Code>{`npm run build\n# → frontend/dist/downloads/michi-offline.zip`}</Code>
        <p>{t('Unpack it there and double-click “Play MICHI.html”.', 'コピー先で展開し、「Play MICHI.html」をダブルクリックします。')}</p>
      </Section>

      <Section id="apps" title={t('Build the game for Windows and Mac', 'Windows・Mac版を作る')}>
        <p>{t('The Windows and Mac versions of the game run the finished website in their own window. GitHub builds both on every update of main; to build one yourself, start in the frontend folder. Each version can only be built on its own system.', 'Windows版とMac版は、完成したサイトを専用ウィンドウで動かすものです。main の更新ごとに GitHub が両方を作ります。自分で作るには frontend フォルダーから始めます。それぞれのOS上でだけ作れます。')}</p>
        <h3 className="pt-2 text-xl font-bold text-ink">Mac</h3>
        <p>{t('Needs Apple’s command line tools (xcode-select --install).', 'Apple のコマンドラインツールが必要です（xcode-select --install）。')}</p>
        <Code>{`npm run build\ncd ..\nbash desktop/mac/build.sh          # → desktop/out/MICHI-Mac.dmg`}</Code>
        <h3 className="pt-2 text-xl font-bold text-ink">Windows</h3>
        <p>{t('Needs the .NET SDK, and Inno Setup 6 for the installer. In PowerShell:', '.NET SDK と、インストーラー用に Inno Setup 6 が必要です。PowerShell で：')}</p>
        <Code>{`npm run build\ncd ..\ndotnet build desktop/windows/MICHI.csproj -c Release -o desktop/out/MICHI\nnode desktop/copy-web.mjs desktop/out/MICHI/web\n& "\${env:ProgramFiles(x86)}\\Inno Setup 6\\ISCC.exe" desktop\\windows\\setup.iss   # → desktop\\out\\MICHI-Setup.exe`}</Code>
        <p>{t('Without Inno Setup you can stop before the last line and start desktop\\out\\MICHI\\MICHI.exe.', 'Inno Setup がなければ最後の行を省き、desktop\\out\\MICHI\\MICHI.exe を起動できます。')}</p>
      </Section>

      <Section id="problems" title={t('Problems and answers', 'トラブルと対処')}>
        <Table
          head={[t('What you see', '症状'), t('Why, and what to do', '原因と対処')]}
          rows={[
            [t('“node” or “npm” is not recognised / command not found', '「node」「npm」が認識されない・見つからない'), t('Node.js is missing, or the terminal was open while you installed it. Open a new terminal; if that does not help, install Node.js again.', 'Node.js がないか、インストール中にターミナルが開いていました。新しいターミナルを開き、だめなら入れ直します。')],
            [t('PowerShell: “running scripts is disabled on this system”', 'PowerShell：「スクリプトの実行が無効」'), t('Use the Command Prompt instead (Windows key, type “cmd”), or type npm.cmd in place of npm.', '「コマンドプロンプト」（Windowsキー →「cmd」）を使うか、npm の代わりに npm.cmd と入力します。')],
            [t('“Unsupported engine”, or an error as soon as the server starts', '「Unsupported engine」または起動直後のエラー'), t('Node.js is too old. Check node --version and install the LTS version.', 'Node.js が古すぎます。node --version を確認し、LTS 版を入れます。')],
            [t('“Could not read package.json”', '「package.json を読めない」'), t('You are in the wrong folder. Run cd frontend first.', 'フォルダーが違います。先に cd frontend を実行します。')],
            [t('npm install stops with a network error', 'npm install が通信エラーで止まる'), t('Run it again: it continues with what is missing. Behind a school or company proxy, ask for the npm proxy setting.', 'もう一度実行すると続きから始まります。学校や会社のプロキシ内では、npm のプロキシ設定を確認してください。')],
            [t('“Port 5173 is in use, trying another one”', '「Port 5173 is in use」'), t('Another copy is running. That is fine: open the address it prints.', '別のコピーが動いています。問題ありません。表示されたアドレスを開きます。')],
            [t('The page is black or says WebGL is not available', '画面が黒い・WebGL が使えない'), t('Turn on “Use graphics acceleration” in the browser settings (System), restart the browser, and update the graphics driver.', 'ブラウザの設定（システム）で「グラフィック アクセラレーション」をオンにして再起動し、グラフィックドライバーを更新します。')],
            [t('It is slow', '動作が重い'), t('Settings → Graphics → Low, lower traffic and pedestrians, use the fast version above, and plug in a laptop’s charger.', '設定 → 画質 →「低」、交通量と歩行者を減らす、上の高速版を使う、ノートPCは電源につなぐ。')],
            [t('Strange errors after an update', '更新後のおかしなエラー'), t('Delete the folder frontend/node_modules and run npm install again.', 'frontend/node_modules フォルダーを削除し、npm install をやり直します。')],
          ]}
        />
        <p>
          {t('Something else? ', '解決しないときは、')}
          <Out href={`${REPO_URL}/issues`}>{t('Open an issue', 'Issue を作成')}</Out>
          {t(' with the last lines of the terminal, your system and your Node.js version.', 'し、ターミナルの最後の数行・OS・Node.js のバージョンを書いてください。')}
        </p>
      </Section>

      <Section id="next" title={t('What next?', '次にすること')}>
        <ul className="list-disc space-y-2 pl-6">
          <li>
            <Link to="/developers#first" className={A}>
              {t('Make your first change', '最初の変更をしてみる')}
            </Link>
            {t(': add a colour to a car and see it in the menu.', '：車に色を追加して、メニューで確かめます。')}
          </li>
          <li>
            <Link to="/developers#where" className={A}>
              {t('Find the file to change', '変更するファイルを探す')}
            </Link>
            {t(' for roads, vehicles, rules, lessons and more.', '：道路・車両・ルール・教習など。')}
          </li>
          <li>
            <Link to="/developers#pull-request" className={A}>
              {t('Send your change to the project', '変更をプロジェクトに送る')}
            </Link>
            {t('. Everybody is welcome to contribute.', '。どなたでも歓迎です。')}
          </li>
        </ul>
      </Section>
    </ContentsLayout>
  );
}

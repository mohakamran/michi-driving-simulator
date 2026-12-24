import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useT } from '../../i18n';
import { REPO_URL } from '../../components/Credit';
import { Icon } from '../../components/Icon';
import { Code } from '../../components/Code';
import { H2, SiteLayout, Table } from './SiteLayout';

const LIVE = 'https://michi-driving-sim.vercel.app';
/** The zip is rebuilt by `npm run build` (scripts/pack-offline.mjs) on every deploy. */
const offline = typeof location !== 'undefined' && location.protocol === 'file:';
const ZIP_URL = offline ? `${LIVE}/downloads/michi-offline.zip` : '/downloads/michi-offline.zip';
const VERSION_URL = offline ? null : '/downloads/version.json';

interface BuildInfo {
  version: string;
  built: string;
  commit: string;
  bytes: number;
  files: number;
}

type Os = 'windows' | 'mac';

/** The installers: rebuilt from the same code on every update (.github/workflows/desktop-apps.yml). */
const RELEASE_API = `${REPO_URL.replace('github.com', 'api.github.com/repos')}/releases/tags/desktop-latest`;
const APPS: Record<Os, { file: string; name: string }> = {
  windows: { file: 'MICHI-Setup.exe', name: 'Windows' },
  mac: { file: 'MICHI-Mac.dmg', name: 'Mac' },
};
const appUrl = (os: Os) => `${REPO_URL}/releases/download/desktop-latest/${APPS[os].file}`;

/** A small drawing of a window, used to illustrate each step. */
function Mock({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="overflow-hidden rounded-xl border border-line bg-raised text-left text-xs text-body shadow-sm">
      <div className="flex items-center gap-1.5 border-b border-line bg-panel px-3 py-1.5">
        <span className="h-2.5 w-2.5 rounded-full bg-rose-400" />
        <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
        <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
        <span className="ml-2 truncate text-[11px] text-body">{title}</span>
      </div>
      <div className="p-3">{children}</div>
    </div>
  );
}

function FileRow({ icon, name, hl = false, note }: { icon: string; name: string; hl?: boolean; note?: string }) {
  return (
    <div className={`flex items-center gap-2 rounded px-2 py-1 ${hl ? 'bg-sign-soft font-semibold text-accent ring-2 ring-accent' : ''}`}>
      <span>{icon}</span>
      <span className="truncate">{name}</span>
      {note && <span className="ml-auto text-[10px] text-accent">{note}</span>}
    </div>
  );
}

function Step({ n, title, children, art }: { n: number; title: string; children: ReactNode; art: ReactNode }) {
  return (
    <li className="grid gap-x-10 gap-y-5 border-t border-line py-8 md:grid-cols-[1fr_20rem] md:items-center">
      <div>
        <div className="flex items-center gap-3">
          <span className="display w-8 shrink-0 text-3xl font-bold text-accent">{n}</span>
          <h3 className="text-xl font-bold text-ink">{title}</h3>
        </div>
        <div className="mt-3 space-y-2 text-base md:pl-11 leading-7 text-body">{children}</div>
      </div>
      <div aria-hidden>{art}</div>
    </li>
  );
}

/** Windows / Mac switch above the steps. */
function OsTabs({ os, setOs }: { os: Os; setOs: (o: Os) => void }) {
  const t = useT();
  return (
      <div className="mt-4 inline-flex rounded-full bg-panel p-1.5 text-base" role="tablist" aria-label={t('Your computer', 'お使いのPC')}>
        {(
          [
            ['windows', 'Windows'],
            ['mac', 'Mac'],
          ] as [Os, string][]
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={os === k}
            onClick={() => setOs(k)}
            className={`rounded-full px-6 py-2 font-semibold transition-colors ${os === k ? 'bg-sign text-white' : 'hover:text-ink'}`}
          >
            {label}
          </button>
        ))}
      </div>
  );
}

/** Download the installers or the ready-to-play offline copy, with a step-by-step guide for non-technical players. */
export function DownloadsPage() {
  const t = useT();
  const [info, setInfo] = useState<BuildInfo | null>(null);
  /** Sizes of the published installers by file name; null until known. */
  const [apps, setApps] = useState<Record<string, number> | null>(null);
  const [os0] = useState<Os>(() => (typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.userAgent) ? 'mac' : 'windows'));
  const [os, setOs] = useState<Os>(os0);
  useEffect(() => {
    if (!VERSION_URL) return;
    fetch(VERSION_URL)
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => j && setInfo(j as BuildInfo))
      .catch(() => undefined);
  }, []);
  useEffect(() => {
    fetch(RELEASE_API)
      .then((r) => (r.ok ? r.json() : r.status === 404 ? { assets: [] } : null))
      .then((j: { assets: { name: string; size: number }[] } | null) => j && setApps(Object.fromEntries(j.assets.map((a) => [a.name, a.size]))))
      .catch(() => undefined);
  }, []);
  const size = info ? `${(info.bytes / 1048576).toFixed(1)} MB` : t('about 27 MB', '約27 MB');
  const date = info ? new Date(info.built).toLocaleDateString() : null;
  const win = os === 'windows';
  /** Known to be missing (the installers of a brand-new version take a few minutes to build). */
  const missing = (o: Os) => !!apps && !(APPS[o].file in apps);
  const appSize = (o: Os) => (apps?.[APPS[o].file] ? `${(apps[APPS[o].file] / 1048576).toFixed(0)} MB` : t('about 28 MB', '約28 MB'));
  return (
    <SiteLayout
      image="/img/hero/dusk.jpg"
      wide
      title={t('Download the game', 'ゲームをダウンロード')}
      intro={t(
        'MICHI is a free 3-D driving game: download, install, play. It has its own window, needs no browser, no account and no internet while you play.',
        'ふつうのゲームと同じように、ダウンロードしてインストールするだけ。専用のウィンドウで動き、ブラウザもアカウントも、プレイ中のインターネットも不要です。',
      )}
    >
      {/* The two installers, this visitor's own system first. */}
      <section className="mt-6 grid gap-3 md:grid-cols-2" aria-label={t('MICHI for Windows and Mac', 'MICHI Windows版・Mac版')}>
        {[os0, os0 === 'windows' ? 'mac' as const : 'windows' as const].map((o, i) => (
          <a
            key={o}
            href={missing(o) ? undefined : appUrl(o)}
            aria-disabled={missing(o)}
            onClick={() => setOs(o)}
            className={`group flex items-center justify-between gap-4 rounded-xl px-6 py-7 transition-colors sm:px-8 ${missing(o) ? 'cursor-default' : ''} ${i === 0 ? 'bg-sign text-white hover:bg-sign-bright' : 'bg-panel text-ink hover:bg-sign-soft'}`}
          >
            <span>
              <span className="block text-2xl font-bold">{t(`Download for ${APPS[o].name}`, `${APPS[o].name}版をダウンロード`)}</span>
              <span className="mt-1 block">{missing(o) ? t('Being built: ready in a few minutes', '作成中です。数分後にお試しください') : `${APPS[o].file} · ${appSize(o)}`}</span>
            </span>
            <Icon name="download" className="h-9 w-9 transition-transform group-hover:translate-y-1" />
          </a>
        ))}
      </section>
      <p className="mt-5 text-base leading-7">
        {t('Free. Both are rebuilt automatically every time MICHI is updated, so they always have the same features as the website.', '無料です。どちらもMICHIが更新されるたびに自動で作り直され、常にWeb版と同じ機能です。')}
        {info && ` v${info.version} · ${date} (${info.commit})`}
      </p>
      <p className="mt-4 text-sm text-body">
        {t('Nothing to install? You can also', 'インストールせずに')}{' '}
        <Link to="/drive" className="font-semibold text-accent underline">
          {t('play online right now', '今すぐオンラインで遊ぶ')}
        </Link>{' '}
        {t('or use the', 'か、')}{' '}
        <a href="#steps" className="font-semibold text-accent underline">
          {t('no-install zip', 'インストール不要のzip')}
        </a>
        {t(' (also for Linux and Chromebook).', '（Linux・Chromebookも可）を使えます。')}
      </p>

      <H2 id="which">{t('Which one is for me?', 'どれを選べばいい？')}</H2>
      <Table
        head={[t('You want to…', 'したいこと'), t('Take', '選ぶもの'), t('Internet', 'インターネット'), t('Updates', '更新')]}
        rows={[
          [t('Try it now', '今すぐ試す'), <Link to="/drive" className="font-semibold text-accent underline">{t('Play in the browser', 'ブラウザで遊ぶ')}</Link>, t('Needed', '必要'), t('Always the newest', '常に最新')],
          [t('Play often, or on a slow connection', 'よく遊ぶ・回線が遅い'), t('The game for Windows or Mac', 'Windows・Mac用のゲーム'), t('Only to download', 'ダウンロード時のみ'), t('The game tells you', 'ゲームがお知らせ')],
          [t('Use a school or laboratory computer without installing', '学校や研究室のPCで、インストールせずに使う'), <a href="#steps" className="font-semibold text-accent underline">{t('The zip version', 'zip版')}</a>, t('Only to download', 'ダウンロード時のみ'), t('Download again', '再ダウンロード')],
          [t('Change it, study it, contribute', '改造・研究・開発に参加'), <a href="#source" className="font-semibold text-accent underline">{t('The source code', 'ソースコード')}</a>, t('Only to install', '導入時のみ'), 'git pull'],
        ]}
      />

      <H2 id="specs">{t('System requirements', '動作環境')}</H2>
      <Table
        head={[t('Part', '項目'), t('Minimum', '最低'), t('Recommended', '推奨')]}
        rows={[
                ['Windows', t('Windows 10 (version 1809 or later), 64-bit', 'Windows 10（1809以降）64ビット'), t('Windows 11', 'Windows 11')],
                ['Mac', t('macOS 12 Monterey; Intel or Apple silicon', 'macOS 12 Monterey（Intel・Appleシリコン）'), t('macOS 14 or later on an M1 or newer', 'macOS 14以降・M1以降')],
                [t('Processor', 'CPU'), t('4 cores, about 2018 or newer', '4コア（2018年ごろ以降）'), t('6 cores, or Apple M1', '6コア、または Apple M1')],
                [t('Memory', 'メモリ'), '8 GB', '16 GB'],
                [t('Graphics', 'グラフィック'), t('Built-in graphics with WebGL 2 (Intel UHD 620 class): use Low quality', 'WebGL 2対応の内蔵グラフィック（Intel UHD 620程度）：画質「低」'), t('Apple M1, or a card like the NVIDIA GTX 1650: Medium or High quality', 'Apple M1、または NVIDIA GTX 1650 程度：画質「中」「高」')],
                [t('Free space', '空き容量'), '200 MB', '500 MB'],
                [t('Screen', '画面'), '1280 × 720', '1920 × 1080'],
                [t('Controls', '操作'), t('Keyboard', 'キーボード'), t('USB steering wheel or game controller', 'USBハンドルまたはゲームパッド')],
                [t('Internet', 'インターネット'), t('Only for the download', 'ダウンロード時のみ'), t('Not needed while playing', 'プレイ中は不要')],
              ]}
      />
      <p className="mt-2 text-[0.95rem] text-muted">{t('Tested on an Apple-silicon Mac; the other rows are our estimate. If it is slow, set Graphics quality to Low in ⚙ Settings.', 'Appleシリコン搭載Macで確認。その他は目安です。重いときは ⚙ 設定で画質を「低」にしてください。')}</p>

      <H2 id="install">{t('How to install', 'インストール方法')}</H2>
      <OsTabs os={os} setOs={setOs} />
      {win ? (
        <ol className="mt-6">
          <Step n={1} title={t('Download the installer', 'インストーラーをダウンロード')} art={<Mock title={t('Downloads', 'ダウンロード')}><FileRow icon="💿" name="MICHI-Setup.exe" hl note={t('double-click', 'ダブルクリック')} /></Mock>}>
            <p>{t('Press “Download for Windows” above, then open “MICHI-Setup.exe” from your Downloads folder.', '上の「Windows版をダウンロード」を押し、「ダウンロード」フォルダーの「MICHI-Setup.exe」を開きます。')}</p>
          </Step>
          <Step
            n={2}
            title={t('If Windows shows a blue warning', '青い警告が出たら')}
            art={
              <Mock title="Windows">
                <div className="rounded bg-sky-700 p-3 text-white">
                  <div className="font-semibold">{t('Windows protected your PC', 'WindowsによってPCが保護されました')}</div>
                  <div className="mt-2 underline">{t('More info', '詳細情報')}</div>
                  <div className="mt-2 inline-block rounded bg-white/20 px-2 py-0.5">{t('Run anyway', '実行')}</div>
                </div>
              </Mock>
            }
          >
            <p>{t('Click “More info”, then “Run anyway”. Windows shows this for every program without a paid publisher certificate; MICHI is free and open source and does not have one.', '「詳細情報」→「実行」を押します。有料の発行元証明書がないソフトに必ず出る表示です。MICHIは無料のオープンソースのため、証明書を持っていません。')}</p>
          </Step>
          <Step
            n={3}
            title={t('Next → Install → Finish', '「次へ」→「インストール」→「完了」')}
            art={
              <Mock title={t('Setup - MICHI', 'MICHI セットアップ')}>
                <div className="h-2 overflow-hidden rounded bg-line"><div className="h-full w-3/4 bg-emerald-500" /></div>
                <div className="mt-3 flex justify-end gap-2"><span className="rounded border border-line px-2 py-0.5">{t('Cancel', 'キャンセル')}</span><span className="rounded bg-sky-600 px-2 py-0.5 text-white">{t('Next', '次へ')}</span></div>
              </Mock>
            }
          >
            <p>{t('No administrator password is needed. Tick “Create a desktop shortcut” if you want one. MICHI starts when you press Finish.', '管理者パスワードは不要です。必要なら「デスクトップ上にアイコンを作成する」にチェック。「完了」を押すとMICHIが起動します。')}</p>
            <p className="text-[0.95rem] text-muted">{t('Next time: Start menu → MICHI.', '次回からは：スタートメニュー → MICHI。')}</p>
          </Step>
        </ol>
      ) : (
        <ol className="mt-6">
          <Step n={1} title={t('Download and open the disk image', 'ディスクイメージをダウンロードして開く')} art={<Mock title={t('Downloads', 'ダウンロード')}><FileRow icon="💿" name="MICHI-Mac.dmg" hl note={t('double-click', 'ダブルクリック')} /></Mock>}>
            <p>{t('Press “Download for Mac” above, then double-click “MICHI-Mac.dmg” in your Downloads folder.', '上の「Mac版をダウンロード」を押し、「ダウンロード」フォルダーの「MICHI-Mac.dmg」をダブルクリックします。')}</p>
          </Step>
          <Step
            n={2}
            title={t('Drag MICHI onto Applications', 'MICHIを「アプリケーション」へドラッグ')}
            art={
              <Mock title="MICHI">
                <div className="flex items-center justify-around py-2 text-center">
                  <div><div className="text-3xl">🚗</div>MICHI</div>
                  <div className="text-xl text-accent">→</div>
                  <div><div className="text-3xl">📁</div>Applications</div>
                </div>
              </Mock>
            }
          >
            <p>{t('A window shows MICHI next to the Applications folder. Drag the one onto the other, then close the window.', '開いたウィンドウで、MICHIを隣の「Applications」フォルダーへドラッグし、ウィンドウを閉じます。')}</p>
          </Step>
          <Step
            n={3}
            title={t('Allow it once, then play', '最初の1回だけ許可して起動')}
            art={
              <Mock title={t('Privacy & Security', 'プライバシーとセキュリティ')}>
                <div>{t('“MICHI” was blocked to protect your Mac.', '"MICHI"はMacを保護するためブロックされました。')}</div>
                <div className="mt-2 inline-block rounded bg-line px-2 py-0.5 font-semibold text-ink">{t('Open Anyway', 'このまま開く')}</div>
              </Mock>
            }
          >
            <p>{t('Open MICHI from Applications. The first time, macOS says it cannot check the developer: press Done, then go to System Settings → Privacy & Security, scroll down and press “Open Anyway”.', '「アプリケーション」からMICHIを開きます。初回は開発元を確認できないと表示されます。「完了」を押し、システム設定 →「プライバシーとセキュリティ」を下へスクロールして「このまま開く」を押します。')}</p>
            <p className="text-[0.95rem] text-muted">{t('On macOS 14 or older: Control-click MICHI → Open → Open. This appears because MICHI is free and has no paid Apple developer certificate.', 'macOS 14以前：MICHIをControl+クリック →「開く」→「開く」。無料のため有料のApple開発者証明書がないことによる表示です。')}</p>
          </Step>
        </ol>
      )}

      <H2 id="update">{t('Updating and removing', '更新とアンインストール')}</H2>
      <ul className="mt-3 list-disc space-y-1 pl-5 text-base leading-7 text-body">
        <li>{t('MICHI tells you at start-up when a newer version is out. Download it here and install it over the old one; your settings and lesson progress stay.', '新しい版が出ると、起動時にお知らせします。ここからダウンロードして上書きインストールしてください。設定と教習の進み具合は残ります。')}</li>
        <li>{t('Remove on Windows: Settings → Apps → Installed apps → MICHI → Uninstall.', 'Windowsでの削除：設定 → アプリ → インストールされているアプリ → MICHI → アンインストール。')}</li>
        <li>{t('Remove on Mac: drag MICHI from Applications to the Trash.', 'Macでの削除：「アプリケーション」のMICHIをゴミ箱へドラッグ。')}</li>
      </ul>

      <H2 id="steps">{t('Without installing: the zip version', 'インストールしない場合：zip版')}</H2>
      <p className="mt-3 text-base leading-7 text-body">
        {t('For Linux, Chromebook or a computer where you may not install programs. It opens in your web browser and also works without the internet.', 'Linux・Chromebookや、プログラムをインストールできないPC向け。ブラウザで開き、インターネットなしでも動きます。')}{' '}
        <a href={ZIP_URL} download className="font-semibold text-accent underline">
          ⬇ michi-offline.zip ({size})
        </a>
      </p>
      <OsTabs os={os} setOs={setOs} />
      <p className="mt-2 text-[0.95rem] text-muted">{t('Linux and Chromebook work the same way: unzip, then open “Play MICHI.html” in Chrome.', 'Linux・Chromebookも同じです：展開して「Play MICHI.html」をChromeで開きます。')}</p>

      <ol className="mt-6">
        <Step
          n={1}
          title={t('Download the file', 'ファイルをダウンロード')}
          art={
            <Mock title={t('Your browser', 'ブラウザ')}>
              <div className="flex items-center gap-2 rounded-lg border border-line px-2 py-2">
                <span className="text-lg">🗜</span>
                <div className="min-w-0">
                  <div className="truncate font-semibold">michi-offline.zip</div>
                  <div className="text-[10px] text-muted">{size} · {t('Done', '完了')}</div>
                </div>
                <span className="ml-auto text-accent ">✔</span>
              </div>
            </Mock>
          }
        >
          <p>{t('Click “michi-offline.zip” above. Your browser saves “michi-offline.zip” — usually in your Downloads folder.', '上の「michi-offline.zip」を押します。ブラウザが「michi-offline.zip」を保存します（ふつうは「ダウンロード」フォルダー）。')}</p>
          <p className="text-[0.95rem] text-muted">{t('A .zip file is a folder packed into one file, so it downloads quickly.', '.zip は、フォルダーを1つのファイルにまとめたものです。')}</p>
        </Step>
        <Step
          n={2}
          title={win ? t('Unzip it (Extract All)', '展開する（すべて展開）') : t('Unzip it (double-click)', '展開する（ダブルクリック）')}
          art={
            win ? (
              <Mock title={t('Downloads', 'ダウンロード')}>
                <FileRow icon="🗜" name="michi-offline.zip" hl />
                <div className="mt-2 ml-10 w-40 rounded-md border border-line bg-raised py-1 shadow-lg">
                  <div className="px-3 py-0.5 text-body">{t('Open', '開く')}</div>
                  <div className="bg-sign-soft px-3 py-0.5 font-semibold text-accent">{t('Extract All…', 'すべて展開…')}</div>
                  <div className="px-3 py-0.5 text-body">{t('Share', '共有')}</div>
                </div>
              </Mock>
            ) : (
              <Mock title={t('Downloads', 'ダウンロード')}>
                <FileRow icon="🗜" name="michi-offline.zip" note={t('double-click', 'ダブルクリック')} />
                <div className="my-1 text-center text-body">↓</div>
                <FileRow icon="📁" name="MICHI-Driving-Simulator" hl />
              </Mock>
            )
          }
        >
          {win ? (
            <>
              <p>{t('Open your Downloads folder. Right-click “michi-offline.zip” and choose “Extract All…”, then click “Extract”.', '「ダウンロード」フォルダーを開き、「michi-offline.zip」を右クリックして「すべて展開…」を選び、「展開」を押します。')}</p>
              <p className="text-[0.95rem] text-muted">{t('Important: do not run the game from inside the zip — extract it first, or it cannot find its files.', '大切：zipの中から直接開かず、必ず先に展開してください。')}</p>
            </>
          ) : (
            <p>{t('Open your Downloads folder in Finder and double-click “michi-offline.zip”. A folder called “MICHI-Driving-Simulator” appears next to it.', 'Finderで「ダウンロード」フォルダーを開き、「michi-offline.zip」をダブルクリック。「MICHI-Driving-Simulator」フォルダーができます。')}</p>
          )}
        </Step>
        <Step
          n={3}
          title={t('Double-click “Play MICHI”', '「Play MICHI」をダブルクリック')}
          art={
            <Mock title="MICHI-Driving-Simulator">
              <FileRow icon="📁" name="assets" />
              <FileRow icon="📁" name="img" />
              <FileRow icon="📄" name="HOW TO PLAY.txt" />
              <FileRow icon="🌐" name="Play MICHI.html" hl note={t('double-click', 'ダブルクリック')} />
            </Mock>
          }
        >
          <p>{t('Open the “MICHI-Driving-Simulator” folder and double-click “Play MICHI” (it may show as “Play MICHI.html”). It opens in your web browser — that is how it is meant to work.', '「MICHI-Driving-Simulator」フォルダーを開き、「Play MICHI」（「Play MICHI.html」と表示される場合も）をダブルクリック。ブラウザで開きます。これで正常です。')}</p>
          <p className="text-[0.95rem] text-muted">
            {win
              ? t('If it opens in Notepad or Word instead: right-click it → “Open with” → Google Chrome or Microsoft Edge.', 'メモ帳などで開いた場合：右クリック →「プログラムから開く」→ Google Chrome または Microsoft Edge。')
              : t('If it opens in another app: right-click (or Control-click) it → “Open With” → Safari or Google Chrome.', '別のアプリで開いた場合：右クリック（Control+クリック）→「このアプリケーションで開く」→ Safari か Google Chrome。')}
          </p>
        </Step>
        <Step
          n={4}
          title={t('Press “Start driving” and enjoy', '「運転をはじめる」を押して楽しむ')}
          art={
            <Mock title="MICHI 道">
              <img src="/img/town-cockpit.jpg" alt="" className="aspect-video w-full rounded object-cover" />
            </Mock>
          }
        >
          <p>{t('Choose where to drive, what to drive and the weather, then press “Start driving”. Arrow keys or W A S D to drive, C to change the camera, Esc to pause.', '場所・乗り物・天気を選んで「運転をはじめる」。矢印キーまたは W A S D で運転、C でカメラ切替、Esc で一時停止。')}</p>
          <p className="text-[0.95rem] text-muted">{t('Tip: make a shortcut — right-click “Play MICHI” → “Create shortcut” (Windows) or drag it to the Dock (Mac) — so you can start it in one click next time.', 'ヒント：「Play MICHI」を右クリック →「ショートカットの作成」（Windows）、または Dock にドラッグ（Mac）すると、次回から1クリックで起動できます。')}</p>
        </Step>
      </ol>

      <H2 id="source">{t('The source code, for developers', 'ソースコード（開発者向け）')}</H2>
      <p className="mt-4 text-base leading-7">
        {t('MICHI is open source under the MIT licence: anybody may read, change, share and use the code, also at work, as long as the copyright notice stays. The 3-D models have licences of their own, listed in CREDITS.md; one of them, the Alphard minivan, may not be used commercially. With Node.js 20.19 or newer and Git, four commands start it:', 'MICHI は MIT ライセンスのオープンソースです。著作権表示を残せば、誰でも読み、変更し、共有し、仕事にも使えます。3Dモデルにはそれぞれのライセンスがあり（CREDITS.md に記載）、ミニバン「アルファード」のモデルは商用利用できません。Node.js 20.19以上と Git があれば、4つのコマンドで動きます：')}
      </p>
      <Code>{`git clone ${REPO_URL}.git
cd michi-driving-simulator/frontend
npm install
npm run dev`}</Code>
      <p className="text-base leading-7">{t('Then open http://localhost:5173 in Chrome or Edge.', '続いて Chrome か Edge で http://localhost:5173 を開きます。')}</p>
      <ul className="mt-4 list-disc space-y-2 pl-6 text-base leading-7">
        <li>
          <Link to="/install" className="font-semibold text-accent underline">{t('Every step explained', '手順をくわしく')}</Link>
          {t(', from an empty computer, for Windows, Mac and Linux', '：何も入っていないパソコンから。Windows・Mac・Linux')}
        </li>
        <li>
          <Link to="/developers" className="font-semibold text-accent underline">{t('Developer guide', '開発者ガイド')}</Link>
          {t(': how the code is built, and how to change it and send your change', '：コードの構成、変更のしかた、変更の送り方')}
        </li>
        <li>
          <a href={REPO_URL} target="_blank" rel="noreferrer" className="font-semibold text-accent underline">{t('The project on GitHub', 'GitHubのプロジェクト')}</a>
          {t(': code, issues and releases', '：コード・Issue・リリース')}
        </li>
      </ul>

      <H2 id="help">{t('Something not working?', 'うまくいかないとき')}</H2>
      <div className="mt-4 text-base leading-7">
        {(
          [
            [t('The screen stays black or white', '画面が真っ黒・真っ白のまま'), t('Update your browser. In Chrome/Edge settings, turn on “Use graphics acceleration when available” and restart the browser. MICHI needs WebGL 3-D graphics.', 'ブラウザを最新にし、Chrome/Edgeの設定で「グラフィック アクセラレーションが使用可能な場合は使用する」をオンにして再起動します。MICHIはWebGL（3D表示）が必要です。')],
            [t('Nothing happens / pictures are missing', '何も起きない・画像が出ない'), t('You probably opened it from inside the zip. Extract the zip first (step 2) and open “Play MICHI” from the extracted folder. Keep the “assets” and “img” folders next to it.', 'zipの中から開いている可能性があります。先に展開（手順2）し、展開したフォルダーの「Play MICHI」を開いてください。「assets」「img」フォルダーは同じ場所に置いたままにします。')],
            [t('It is slow or jerky', '動きが重い・カクカクする'), t('Open ⚙ Settings and set Graphics quality to Low, use the chase camera, and choose Low traffic and pedestrians. Close other tabs and plug in your laptop charger.', '⚙ 設定で画質を「低」に、追従カメラにし、交通量と歩行者を「少ない」に。他のタブを閉じ、ノートPCは電源につなぎます。')],
            [t('My browser warns about the download', 'ブラウザがダウンロードに警告を出す'), t('The zip only contains a web page, pictures and the game’s script — no program is installed. Choose “Keep” to finish the download.', 'zipにはWebページ・画像・ゲームのスクリプトだけが入っており、プログラムはインストールされません。「保存」を選んで続けてください。')],
          ] as [string, string][]
        ).map(([q, a]) => (
          <details key={q} className="border-t border-line py-4">
            <summary className="cursor-pointer text-lg font-semibold text-ink">{q}</summary>
            <p className="mt-2">{a}</p>
          </details>
        ))}
      </div>
      <p className="mt-6 text-sm text-body">
        {t('Developers who want to change the code should use the', 'コードを変更したい開発者は')}{' '}
        <Link to="/install" className="font-semibold text-accent underline">
          {t('source-code install guide', 'ソースコードのインストール手順')}
        </Link>{' '}
        {t('and the', 'と')}{' '}
        <Link to="/developers" className="font-semibold text-accent underline">
          {t('developer guide', '開発者ガイド')}
        </Link>
        {t('.', 'をご覧ください。')}
      </p>
    </SiteLayout>
  );
}

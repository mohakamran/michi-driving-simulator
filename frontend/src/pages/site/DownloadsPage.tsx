import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useT } from '../../i18n';
import { REPO_URL } from '../../components/Credit';
import { Icon } from '../../components/Icon';
import { thisDevice } from '../../utils/device';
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

/** The installers of the C++ game: built from one code on every update (.github/workflows/game.yml). */
const RELEASE_API = `${REPO_URL.replace('github.com', 'api.github.com/repos')}/releases/tags/game-preview`;
const APPS: Record<Os, { file: string; name: string; mb: number }> = {
  windows: { file: 'MICHI-Setup.exe', name: 'Windows', mb: 105 },
  mac: { file: 'MICHI-Mac.dmg', name: 'Mac', mb: 156 },
};
const appUrl = (os: Os) => `${REPO_URL}/releases/download/game-preview/${APPS[os].file}`;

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

interface GetProps {
  os: Os;
  missing: (o: Os) => boolean;
  appSize: (o: Os) => string;
  setOs: (o: Os) => void;
}

/** The big button: the finished game for one system. */
function GetButton({ os, missing, appSize, setOs }: GetProps) {
  const t = useT();
  const off = missing(os);
  return (
    <a
      href={off ? undefined : appUrl(os)}
      aria-disabled={off}
      onClick={() => setOs(os)}
      className={`group mt-5 inline-flex items-center gap-5 rounded-xl bg-linear-to-r from-[#d61f42] to-[#e23a78] px-8 py-5 text-left text-white transition sm:px-12 ${off ? 'cursor-default opacity-70' : 'hover:brightness-110'}`}
    >
      <Icon name="download" className="h-9 w-9 shrink-0 transition-transform group-hover:translate-y-1" />
      <span>
        <span className="block text-2xl font-bold">{t(`Download for ${APPS[os].name}`, `${APPS[os].name}版をダウンロード`)}</span>
        <span className="mt-1 block">{off ? t('Being built: please try again in a while', '作成中です。しばらくしてからお試しください') : `${APPS[os].file} · ${appSize(os)}`}</span>
      </span>
    </a>
  );
}

function GetLink({ os, missing, appSize, setOs }: GetProps) {
  const t = useT();
  if (missing(os)) return <span>{t(`${APPS[os].name}: being built, please try again in a while`, `${APPS[os].name}版：作成中です`)}</span>;
  return (
    <a href={appUrl(os)} onClick={() => setOs(os)} className="font-semibold text-accent underline">
      {t(`Download for ${APPS[os].name} (${appSize(os)})`, `${APPS[os].name}版をダウンロード（${appSize(os)}）`)}
    </a>
  );
}

/** Download the installers or the ready-to-play offline copy, with a step-by-step guide for non-technical players. */
export function DownloadsPage() {
  const t = useT();
  const [info, setInfo] = useState<BuildInfo | null>(null);
  /** Sizes of the published installers by file name; null until known. */
  const [apps, setApps] = useState<Record<string, number> | null>(null);
  const [device] = useState(thisDevice);
  /** The system whose steps are shown first; on anything else than a computer we cannot know, so Windows. */
  const os0: Os = device === 'mac' ? 'mac' : 'windows';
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
  const size = info ? `${(info.bytes / 1048576).toFixed(1)} MB` : t('about 42 MB', '約42 MB');
  const known = device === 'windows' || device === 'mac';
  const other: Os = os0 === 'mac' ? 'windows' : 'mac';
  const win = os === 'windows';
  /** Known to be missing (the installers of a brand-new version take a while to build). */
  const missing = (o: Os) => !!apps && !(APPS[o].file in apps);
  const appSize = (o: Os) => (apps?.[APPS[o].file] ? `${(apps[APPS[o].file] / 1048576).toFixed(0)} MB` : t(`about ${APPS[o].mb} MB`, `約${APPS[o].mb} MB`));
  return (
    <SiteLayout
      image="/img/hero/dusk.jpg"
      wide
      title={t('Download the game', 'ゲームをダウンロード')}
      intro={t(
        'The new MICHI for Windows and Mac: a free 3-D driving game with its own graphics engine. Download, install, play. No browser, no account, and no internet while you play.',
        '新しくなった Windows・Mac版の MICHI。専用のグラフィックエンジンで動く無料の3Dドライブゲームです。ダウンロードしてインストールするだけ。ブラウザもアカウントも、プレイ中のインターネットも不要です。',
      )}
    >
      {/* One big button for this visitor's own system; the other system stays one click away. */}
      <section className="mt-6 rounded-2xl bg-panel px-6 py-10 text-center sm:px-10" aria-label={t('MICHI for Windows and Mac', 'MICHI Windows版・Mac版')}>
        <img src="/img/michi-badge-512.png" alt="" width={144} height={144} className="mx-auto h-36 w-36 drop-shadow-xl" />
        {known ? (
          <>
            <p className="mt-5 text-lg">{t(`You are on ${APPS[os0].name}. This is the game for you:`, `お使いのパソコンは${APPS[os0].name}です。こちらをどうぞ：`)}</p>
            <GetButton os={os0} {...{ missing, appSize, setOs }} />
            <p className="mt-6">
              {t('On another computer?', '別のパソコン用は')} <GetLink os={other} {...{ missing, appSize, setOs }} />
            </p>
          </>
        ) : (
          <>
            <p className="mx-auto mt-5 max-w-xl text-lg leading-8">
              {device === 'phone'
                ? t('MICHI is a game for computers and tablets, not for phones. Open this page on your Windows or Mac computer to download it.', 'MICHIはパソコンとタブレット用のゲームで、スマホでは遊べません。WindowsかMacのパソコンでこのページを開いてダウンロードしてください。')
                : device === 'tablet'
                  ? t('On a tablet there is nothing to download: play in the browser.', 'タブレットではダウンロード不要。ブラウザでそのまま遊べます。')
                  : t('Which computer do you play on?', 'どのパソコンで遊びますか？')}
            </p>
            {device === 'tablet' && (
              <Link to="/drive" className="mt-6 inline-block rounded-xl bg-sign px-10 py-5 text-xl font-bold text-white hover:bg-sign-bright">
                {t('Play now', '今すぐ遊ぶ')}
              </Link>
            )}
            {device === 'other' ? (
              <div className="flex flex-wrap justify-center gap-x-4">
                <GetButton os="windows" {...{ missing, appSize, setOs }} />
                <GetButton os="mac" {...{ missing, appSize, setOs }} />
              </div>
            ) : (
              <p className="mt-6 flex flex-wrap justify-center gap-x-6 gap-y-2">
                <GetLink os="windows" {...{ missing, appSize, setOs }} />
                <GetLink os="mac" {...{ missing, appSize, setOs }} />
              </p>
            )}
          </>
        )}
      </section>
      <p className="mt-5 text-base leading-7">
        {t('Free. Windows and Mac get every new feature together: both are made from the same code each time the game changes. The Mac game needs Apple silicon (M1 or newer); on an Intel Mac, play in the browser.', '無料です。Windows版とMac版は同じコードから作られ、新機能は同時に入ります。Mac版はAppleシリコン（M1以降）が必要です。Intel搭載Macではブラウザで遊べます。')}
      </p>
      {device !== 'phone' && (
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
      )}

      <H2 id="new">{t('What is in the game', 'ゲームの内容')}</H2>
      <div className="mt-5 grid gap-5 sm:grid-cols-2">
        {(
          [
            ['menu', t('A menu made for a game: keyboard, mouse or controller, with Back and Forward on every page.', 'キーボード・マウス・コントローラーで操作できるメニュー。どのページにも「戻る」「進む」があります。')],
            ['garage', t('20 vehicles: 12 cars and 8 two-wheelers. Pay for new paint with the money you earn.', '乗り物は20種類（車12台・二輪車8台）。かせいだお金で塗装も選べます。')],
            ['maps', t('Four maps: driving school, town, countryside and big city.', '4つのマップ：教習所・街・田舎・大都市。')],
            ['town', t('Real mirrors, a back camera and 11 camera views, by day, at night, in rain, fog and snow.', '映るミラー、バックカメラ、11のカメラ。昼も夜も、雨・霧・雪でも。')],
          ] as [string, string][]
        ).map(([img, text]) => (
          <figure key={img}>
            <img src={`/img/game/${img}.jpg`} alt="" loading="lazy" width={1280} height={720} className="aspect-video w-full rounded-lg object-cover" />
            <figcaption className="mt-2 text-base leading-7">{text}</figcaption>
          </figure>
        ))}
      </div>
      <ul className="mt-5 list-disc space-y-1 pl-5 text-base leading-7 text-body">
        <li>{t('Lessons with an instructor who tells you what went wrong and how to do it right', '間違いと正しいやり方を教えてくれる教官つきの教習')}</li>
        <li>{t('Jobs that pay: passengers, parcels and medicine. Fines come out of your money', 'お金がかせげる仕事：乗客・荷物・薬。反則金はそこから引かれます')}</li>
        <li>{t('Get out and walk; then the rules for pedestrians apply', '車を降りて歩けます。歩行者のルールが適用されます')}</li>
        <li>{t('Steering wheels from Logitech, Fanatec, Thrustmaster, MOZA and HORI, set up in four steps', 'ロジクール・Fanatec・Thrustmaster・MOZA・HORI のハンコンに対応。4ステップで設定')}</li>
      </ul>
      <p className="mt-4">
        <Link to="/features#trailer" className="font-semibold text-accent underline">
          {t('Watch the one-minute trailer', '1分間の予告編を見る')}
        </Link>
      </p>

      <H2 id="which">{t('Which one is for me?', 'どれを選べばいい？')}</H2>
      <Table
        head={[t('You want to…', 'したいこと'), t('Take', '選ぶもの'), t('Internet', 'インターネット'), t('Updates', '更新')]}
        rows={[
          [t('Try it now', '今すぐ試す'), <Link to="/drive" className="font-semibold text-accent underline">{t('Play in the browser', 'ブラウザで遊ぶ')}</Link>, t('Needed', '必要'), t('Always the newest', '常に最新')],
          [t('Have the best picture and sound', '一番きれいな画面と音で遊ぶ'), t('The game for Windows or Mac', 'Windows・Mac用のゲーム'), t('Only to download', 'ダウンロード時のみ'), t('Download again here', 'ここから再ダウンロード')],
          [t('Record data for research', '研究用にデータを記録する'), <Link to="/drive" className="font-semibold text-accent underline">{t('The browser version', 'ブラウザ版')}</Link>, t('Needed', '必要'), t('Always the newest', '常に最新')],
          [t('Use a school or laboratory computer without installing', '学校や研究室のPCで、インストールせずに使う'), <a href="#steps" className="font-semibold text-accent underline">{t('The zip version', 'zip版')}</a>, t('Only to download', 'ダウンロード時のみ'), t('Download again', '再ダウンロード')],
        ]}
      />

      <H2 id="specs">{t('System requirements', '動作環境')}</H2>
      <Table
        head={[t('Part', '項目'), t('Minimum', '最低'), t('Recommended', '推奨')]}
        rows={[
                ['Windows', t('Windows 10 (version 1809 or later), 64-bit', 'Windows 10（1809以降）64ビット'), t('Windows 11', 'Windows 11')],
                ['Mac', t('macOS 13 Ventura on Apple silicon (M1 or newer)', 'macOS 13 Ventura・Appleシリコン（M1以降）'), t('The newest macOS', '最新の macOS')],
                [t('Processor', 'CPU'), t('4 cores, about 2018 or newer', '4コア（2018年ごろ以降）'), t('6 cores, or Apple M1', '6コア、または Apple M1')],
                [t('Memory', 'メモリ'), '8 GB', '16 GB'],
                [t('Graphics', 'グラフィック'), t('Built-in graphics with Vulkan or OpenGL 4 (Intel UHD 620 class): lowest picture quality', 'Vulkan または OpenGL 4 対応の内蔵グラフィック（Intel UHD 620程度）：画質は一番低く'), t('Apple M1, or a card like the NVIDIA GTX 1650', 'Apple M1、または NVIDIA GTX 1650 程度')],
                [t('Free space', '空き容量'), '1 GB', '2 GB'],
                [t('Screen', '画面'), '1280 × 720', '1920 × 1080'],
                [t('Controls', '操作'), t('Keyboard', 'キーボード'), t('USB steering wheel or game controller', 'USBハンドルまたはゲームパッド')],
                [t('Internet', 'インターネット'), t('Only for the download', 'ダウンロード時のみ'), t('Not needed while playing', 'プレイ中は不要')],
              ]}
      />
      <p className="mt-2 text-[0.95rem] text-muted">{t('Tested on a Mac with M1. The Windows game is new: it is checked automatically at every change, but its row is our estimate. If the game is slow, lower the picture quality in Options.', 'M1搭載Macで確認しています。Windows版は新しく、変更のたびに自動で検査していますが、必要な性能は目安です。重いときは「オプション」で画質を下げてください。')}</p>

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
        <li>{t('The newest version is always on this page. Install it over the old one; your settings, money and lesson progress stay.', '最新版はいつもこのページにあります。上書きインストールしてください。設定・お金・教習の進み具合は残ります。')}</li>
        <li>{t('Remove on Windows: Settings → Apps → Installed apps → MICHI → Uninstall.', 'Windowsでの削除：設定 → アプリ → インストールされているアプリ → MICHI → アンインストール。')}</li>
        <li>{t('Remove on Mac: drag MICHI from Applications to the Trash.', 'Macでの削除：「アプリケーション」のMICHIをゴミ箱へドラッグ。')}</li>
      </ul>

      <H2 id="steps">{t('Without installing: the zip version', 'インストールしない場合：zip版')}</H2>
      <p className="mt-3 text-base leading-7 text-body">
        {t('For Linux, Chromebook or a computer where you may not install programs. This is the browser version: it opens in your web browser and also works without the internet.', 'Linux・Chromebookや、プログラムをインストールできないPC向け。ブラウザで開き、インターネットなしでも動きます。')}{' '}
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

      <H2 id="help">{t('Something not working?', 'うまくいかないとき')}</H2>
      <div className="mt-4 text-base leading-7">
        {(
          [
            [t('The Windows game does not start, or the picture is broken', 'Windows版が起動しない・表示がおかしい'), t('Install the newest driver for your graphics card (from NVIDIA, AMD or Intel) and restart the computer. If it still fails, tell us on the Contact page which computer you have.', 'グラフィックカードの最新ドライバー（NVIDIA・AMD・Intel）を入れて再起動してください。直らないときは、お使いのパソコンの機種をお問い合わせページからお知らせください。')],
            [t('Zip version: the screen stays black or white', 'zip版：画面が真っ黒・真っ白のまま'), t('Update your browser. In Chrome/Edge settings, turn on “Use graphics acceleration when available” and restart the browser. MICHI needs WebGL 3-D graphics.', 'ブラウザを最新にし、Chrome/Edgeの設定で「グラフィック アクセラレーションが使用可能な場合は使用する」をオンにして再起動します。MICHIはWebGL（3D表示）が必要です。')],
            [t('Zip version: nothing happens / pictures are missing', 'zip版：何も起きない・画像が出ない'), t('You probably opened it from inside the zip. Extract the zip first (step 2) and open “Play MICHI” from the extracted folder. Keep the “assets” and “img” folders next to it.', 'zipの中から開いている可能性があります。先に展開（手順2）し、展開したフォルダーの「Play MICHI」を開いてください。「assets」「img」フォルダーは同じ場所に置いたままにします。')],
            [t('It is slow or jerky', '動きが重い・カクカクする'), t('Open Options and lower the picture quality, use the chase camera, and choose less traffic and fewer pedestrians. Close other programs and plug in your laptop charger.', 'オプションで画質を下げ、追従カメラにし、交通量と歩行者を減らします。他のソフトを閉じ、ノートPCは電源につなぎます。')],
            [t('Zip version: my browser warns about the download', 'zip版：ブラウザがダウンロードに警告を出す'), t('The zip only contains a web page, pictures and the game’s script — no program is installed. Choose “Keep” to finish the download.', 'zipにはWebページ・画像・ゲームのスクリプトだけが入っており、プログラムはインストールされません。「保存」を選んで続けてください。')],
          ] as [string, string][]
        ).map(([q, a]) => (
          <details key={q} className="border-t border-line py-4">
            <summary className="cursor-pointer text-lg font-semibold text-ink">{q}</summary>
            <p className="mt-2">{a}</p>
          </details>
        ))}
      </div>
    </SiteLayout>
  );
}

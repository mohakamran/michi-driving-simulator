import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useT } from '../../i18n';
import { REPO_URL } from '../../components/Credit';
import { Icon } from '../../components/Icon';
import { useDevice } from '../../utils/device';
import { H2, SiteLayout, Table } from './SiteLayout';

type Os = 'windows' | 'mac';

/** The installers of the C++ game: built from one code by release.sh and .github/workflows/game.yml. */
const RELEASE_API = `${REPO_URL.replace('github.com', 'api.github.com/repos')}/releases/tags/game-preview`;
const APPS: Record<Os, { file: string; name: string; mb: number }> = {
  windows: { file: 'MICHI-Setup.exe', name: 'Windows', mb: 110 },
  mac: { file: 'MICHI-Mac.dmg', name: 'Mac', mb: 175 },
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

/** Download the installers, with a step-by-step guide for non-technical players. */
export function DownloadsPage() {
  const t = useT();
  /** Sizes of the published installers by file name; null until known. */
  const [apps, setApps] = useState<Record<string, number> | null>(null);
  const device = useDevice();
  /** The system whose steps are shown first; on anything else than a computer we cannot know, so Windows. */
  const os0: Os = device === 'mac' ? 'mac' : 'windows';
  const [picked, setOs] = useState<Os | null>(null);
  const os = picked ?? os0;
  useEffect(() => {
    fetch(RELEASE_API)
      .then((r) => (r.ok ? r.json() : r.status === 404 ? { assets: [] } : null))
      .then((j: { assets: { name: string; size: number }[] } | null) => j && setApps(Object.fromEntries(j.assets.map((a) => [a.name, a.size]))))
      .catch(() => undefined);
  }, []);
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
        'The new MICHI for Windows and Mac: a free 3-D driving game with its own graphics engine. Download, install, play. No account, and no internet while you play.',
        '新しくなった Windows・Mac版の MICHI。専用のグラフィックエンジンで動く無料の3Dドライブゲームです。ダウンロードしてインストールするだけ。アカウントも、プレイ中のインターネットも不要です。',
      )}
    >
      {/* One big button for this visitor's own system; the other system stays one click away. */}
      <section className="mt-6 rounded-2xl bg-panel px-6 py-10 text-center sm:px-10" aria-label={t('MICHI for Windows and Mac', 'MICHI Windows版・Mac版')}>
        <img src="/img/michi-badge-320.png" alt="" width={144} height={144} className="mx-auto h-36 w-36 drop-shadow-xl" />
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
              {device === 'phone' || device === 'tablet'
                ? t('MICHI is a game for Windows and Mac computers. Open this page on your Windows or Mac computer to download it.', 'MICHIはWindows・Macパソコン用のゲームです。WindowsかMacのパソコンでこのページを開いてダウンロードしてください。')
                  : t('Which computer do you play on?', 'どのパソコンで遊びますか？')}
            </p>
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
        {t('Free. Windows and Mac get every new feature together: both are made from the same code each time the game changes. One Mac download fits every Mac from macOS 11 on, with an Intel or an Apple chip.', '無料です。Windows版とMac版は同じコードから作られ、新機能は同時に入ります。Mac版は1つのファイルで、IntelのMacにもAppleチップのMacにも対応します（macOS 11以降）。')}
      </p>
      <H2 id="new">{t('What is in the game', 'ゲームの内容')}</H2>
      <div className="mt-5 grid gap-5 sm:grid-cols-2">
        {(
          [
            ['menu', t('A menu made for a game: keyboard, mouse or controller, with Back and Forward on every page.', 'キーボード・マウス・コントローラーで操作できるメニュー。どのページにも「戻る」「進む」があります。')],
            ['garage', t('20 vehicles: 12 cars and 8 two-wheelers. Pay for new paint with the money you earn.', '乗り物は20種類（車12台・二輪車8台）。かせいだお金で塗装も選べます。')],
            ['maps', t('Five maps: driving school, town, countryside, big city and old town.', '5つのマップ：教習所・街・田舎・大都市・旧市街。')],
            ['town', t('Real mirrors, a parking camera and 11 camera views, by day, at night, in rain, fog and snow.', '映るミラー、駐車用カメラ、11のカメラ。昼も夜も、雨・霧・雪でも。')],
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
        <li>{t('A driving exam with a new route and new questions each time, and a certificate (PDF) when you pass', '道順も問題も毎回変わる運転免許試験。合格すると合格証（PDF）')}</li>
        <li>{t('¥2,000,000 at the start of every drive. Good driving and jobs pay, broken rules cost', '毎回200万円からスタート。安全運転と仕事で増え、違反で減ります')}</li>
        <li>{t('Shinkansen, local and steam trains on every map, level crossings that close, flyovers, slopes, roadworks and broken-down cars', 'すべてのマップに新幹線・普通電車・蒸気機関車と踏切。立体交差、坂道、工事、故障車も')}</li>
        <li>{t('Police in the town, the countryside and the city: hurt somebody and they come for you', '町・田舎・大都市には警察が。人をはねると追われます')}</li>
        <li>{t('Get out and walk; press the button at a crossing and wait for the green man, or take the footbridge', '車を降りて歩けます。歩道橋も渡れます。横断歩道でボタンを押し、青信号を待ちましょう')}</li>
        <li>{t('For research and teaching: save every drive as data (CSV) and as a report with advice (PDF)', '研究・教育向け：運転をデータ（CSV）とアドバイス付きレポート（PDF）で保存')}</li>
        <li>{t('Belt or helmet, key and engine before you drive, as in real life', '本物と同じように、ベルトやヘルメット、キー、エンジンから')}</li>
        <li>{t('Your own clutch, head tracking with OpenTrack, and data for dashboards and motion seats', '自分で操作するクラッチ、OpenTrack のヘッドトラッキング、外部メーター・モーション機器への出力')}</li>
        <li>{t('Steering wheels from Logitech, Fanatec, Thrustmaster, MOZA and HORI, set up in four steps', 'ロジクール・Fanatec・Thrustmaster・MOZA・HORI のハンコンに対応。4ステップで設定')}</li>
      </ul>
      <p className="mt-4">
        <Link to="/features#trailer" className="font-semibold text-accent underline">
          {t('Watch the one-minute trailer', '1分間の予告編を見る')}
        </Link>
      </p>

      <H2 id="specs">{t('System requirements', '動作環境')}</H2>
      <Table
        head={['', 'Windows', 'Mac']}
        rows={[
          [t('System', 'OS'), t('Windows 10 (version 1809) or Windows 11, 64-bit', 'Windows 10（1809以降）・Windows 11、64ビット'), t('macOS 11 Big Sur or newer', 'macOS 11 Big Sur 以降')],
          [t('Processor', 'CPU'), t('Intel or AMD, 4 cores', 'Intel または AMD、4コア'), t('Intel with 4 cores, or any Apple chip', 'Intel（4コア）、または Apple チップ（全機種）')],
          [t('Memory', 'メモリ'), '8 GB', '8 GB'],
          [t('Graphics', 'グラフィック'), t('Built-in graphics are enough (Vulkan or OpenGL 4.5)', '内蔵グラフィックで可（Vulkan または OpenGL 4.5）'), t('Built-in graphics are enough (Metal)', '内蔵グラフィックで可（Metal）')],
          [t('Free space', '空き容量'), '1 GB', '1 GB'],
          [t('Screen', '画面'), '1280 × 720', '1280 × 720'],
          [t('Controls', '操作'), t('Keyboard; a game controller or USB steering wheel if you like', 'キーボード（ゲームパッドやUSBハンドルも使えます）'), t('Keyboard; a game controller or USB steering wheel if you like', 'キーボード（ゲームパッドやUSBハンドルも使えます）')],
          [t('Internet', 'インターネット'), t('Only for the download', 'ダウンロード時のみ'), t('Only for the download', 'ダウンロード時のみ')],
        ]}
      />
      <p className="mt-2">{t('This is the minimum, with the lowest picture quality. For high quality we suggest 16 GB of memory and a graphics card such as the NVIDIA GTX 1650 on Windows, or an Apple chip on a Mac. You choose the quality under Options → Picture.', 'これは画質を一番低くした場合の最低条件です。高画質には、メモリ16 GBと、WindowsならNVIDIA GTX 1650程度のグラフィックカード、MacならAppleチップをおすすめします。画質は「設定」→「画面」で選べます。')}</p>
      <p className="mt-2 text-[0.95rem] text-muted">{t('How we know: the game is played on a Mac with an Apple chip and 8 GB. The Intel half of the Mac game has been tried on that Mac through Apple’s Rosetta, not yet on a real Intel Mac. The Windows game is played automatically at every change, on a computer without a graphics card. The minimum for the other parts is our estimate; please tell us how it runs on yours.', '確認の方法：Appleチップ・メモリ8 GBのMacで動かしています。Intel用の部分は、そのMacのRosettaで確認したもので、実物のIntel Macではまだ試していません。Windows版は変更のたびに、グラフィックカードのないパソコンで自動的に動かしています。そのほかの最低条件は目安です。お使いのパソコンでの様子をぜひお知らせください。')}</p>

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
        <li>{t('In the game, press CHECK FOR UPDATES in the main menu. If there is a new version, the game downloads it, closes, updates and opens again. Your settings, money and lesson progress stay.', 'ゲームのメインメニューで「更新を確認」を押します。新しいバージョンがあれば、ダウンロードして更新し、ゲームが開き直します。設定・お金・教習の進み具合は残ります。')}</li>
        <li>{t('No such button? Then your game is from before 31 December 2026. Install the version from this page over it once; after that it can update itself.', 'ボタンがない場合は、2026年12月31日より前のゲームです。このページの最新版を一度だけ上書きインストールすると、次からはゲームの中で更新できます。')}</li>
        <li>{t('Remove on Windows: Settings → Apps → Installed apps → MICHI → Uninstall.', 'Windowsでの削除：設定 → アプリ → インストールされているアプリ → MICHI → アンインストール。')}</li>
        <li>{t('Remove on Mac: drag MICHI from Applications to the Trash.', 'Macでの削除：「アプリケーション」のMICHIをゴミ箱へドラッグ。')}</li>
      </ul>

      <H2 id="help">{t('Something not working?', 'うまくいかないとき')}</H2>
      <div className="mt-4 text-base leading-7">
        {(
          [
            [t('The Windows game does not start, or the picture is broken', 'Windows版が起動しない・表示がおかしい'), t('Install the newest driver for your graphics card (from NVIDIA, AMD or Intel) and restart the computer. If it still fails, tell us on the Contact page which computer you have.', 'グラフィックカードの最新ドライバー（NVIDIA・AMD・Intel）を入れて再起動してください。直らないときは、お使いのパソコンの機種をお問い合わせページからお知らせください。')],
            [t('The Mac says that MICHI is damaged or cannot be opened', 'Macで「壊れている」「開けません」と表示される'), t('Drag MICHI into Applications first and open it from there. Then allow it under System Settings → Privacy & Security → Open Anyway. If the download was interrupted, download it again.', '先にMICHIを「アプリケーション」へドラッグし、そこから開きます。次に「システム設定」→「プライバシーとセキュリティ」→「このまま開く」で許可します。ダウンロードが途中で切れたときは、もう一度ダウンロードしてください。')],
            [t('My computer is older than the table says', '表より古いパソコンを使っている'), t('It may still work: the download is free, so just try it, with the picture quality on Low and little traffic. It cannot start on 32-bit Windows, on Windows 8 or older, or on macOS 10.15 or older.', '動くこともあります。無料なので、画質を「低」、交通量を「少ない」にして試してください。32ビット版Windows、Windows 8以前、macOS 10.15以前では起動しません。')],
            [t('It is slow or jerky', '動きが重い・カクカクする'), t('Open Options and lower the picture quality, use the chase camera, and choose less traffic and fewer pedestrians. Close other programs and plug in your laptop charger.', 'オプションで画質を下げ、追従カメラにし、交通量と歩行者を減らします。他のソフトを閉じ、ノートPCは電源につなぎます。')],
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

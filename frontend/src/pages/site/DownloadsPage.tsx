import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useT } from '../../i18n';
import { H2, SiteLayout } from './SiteLayout';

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

/** A small drawing of a window, used to illustrate each step. */
function Mock({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white text-left text-xs text-slate-700 shadow-sm">
      <div className="flex items-center gap-1.5 border-b border-slate-200 bg-slate-100 px-3 py-1.5">
        <span className="h-2.5 w-2.5 rounded-full bg-rose-400" />
        <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
        <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
        <span className="ml-2 truncate text-[11px] text-slate-500">{title}</span>
      </div>
      <div className="p-3">{children}</div>
    </div>
  );
}

function FileRow({ icon, name, hl = false, note }: { icon: string; name: string; hl?: boolean; note?: string }) {
  return (
    <div className={`flex items-center gap-2 rounded px-2 py-1 ${hl ? 'bg-sky-100 font-semibold text-sky-900 ring-2 ring-sky-400' : ''}`}>
      <span>{icon}</span>
      <span className="truncate">{name}</span>
      {note && <span className="ml-auto text-[10px] text-sky-700">{note}</span>}
    </div>
  );
}

function Step({ n, title, children, art }: { n: number; title: string; children: ReactNode; art: ReactNode }) {
  return (
    <li className="site-card grid gap-4 rounded-2xl p-5 md:grid-cols-[1fr_260px] md:items-center">
      <div>
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-sky-500 to-indigo-600 text-base font-bold text-white shadow">{n}</span>
          <h3 className="text-lg font-semibold text-slate-900">{title}</h3>
        </div>
        <div className="mt-3 space-y-2 text-sm leading-6 text-slate-600">{children}</div>
      </div>
      <div aria-hidden>{art}</div>
    </li>
  );
}

/** Download the ready-to-play offline copy, with a step-by-step guide for non-technical players. */
export function DownloadsPage() {
  const t = useT();
  const [info, setInfo] = useState<BuildInfo | null>(null);
  const [os, setOs] = useState<Os>(() => (typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.userAgent) ? 'mac' : 'windows'));
  useEffect(() => {
    if (!VERSION_URL) return;
    fetch(VERSION_URL)
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => j && setInfo(j as BuildInfo))
      .catch(() => undefined);
  }, []);
  const size = info ? `${(info.bytes / 1048576).toFixed(1)} MB` : t('about 3 MB', '約3 MB');
  const date = info ? new Date(info.built).toLocaleDateString() : null;
  const win = os === 'windows';
  return (
    <SiteLayout
      wide
      title={t('Download MICHI', 'MICHI をダウンロード')}
      intro={t(
        'Play on your own computer without the internet. No installation, no account and nothing to set up: download one file, unzip it, double-click. The steps below show exactly what to do.',
        'インターネットなしで自分のPCで遊べます。インストールもアカウントも設定も不要：ファイルを1つダウンロードして展開し、ダブルクリックするだけ。手順は下で詳しく説明します。',
      )}
    >
      <section className="mt-8 overflow-hidden rounded-3xl bg-gradient-to-r from-sky-600 via-indigo-600 to-fuchsia-600 p-6 text-white shadow-xl sm:p-8">
        <div className="grid items-center gap-6 md:grid-cols-[1fr_auto]">
          <div>
            <div className="text-xs font-semibold tracking-widest uppercase opacity-80">{t('Latest version', '最新版')}</div>
            <div className="mt-1 text-2xl font-bold sm:text-3xl">MICHI 道 — {t('offline edition', 'オフライン版')}</div>
            <div className="mt-2 text-sm text-white/85">
              {t('Windows · Mac · Linux · Chromebook', 'Windows・Mac・Linux・Chromebook')} · {size}
              {info && (
                <>
                  {' '}
                  · v{info.version} · {t('updated', '更新')} {date} ({info.commit})
                </>
              )}
            </div>
            <div className="mt-1 text-xs text-white/75">
              {t('This file is rebuilt automatically every time MICHI is updated, so it always has the newest features.', 'このファイルはMICHIが更新されるたびに自動で作り直されるため、常に最新の機能が入っています。')}
            </div>
          </div>
          <a href={ZIP_URL} download className="rounded-2xl bg-[#fff] px-7 py-4 text-center text-lg font-bold text-indigo-700 shadow-lg transition hover:-translate-y-0.5">
            ⬇ {t('Download', 'ダウンロード')}
            <span className="block text-xs font-medium text-indigo-500">michi-offline.zip</span>
          </a>
        </div>
      </section>

      <p className="mt-4 text-sm text-slate-600">
        {t('Prefer not to download? You can also', 'ダウンロードしたくない場合は')}{' '}
        <Link to="/drive" className="font-semibold text-blue-800 underline">
          {t('play online right now', '今すぐオンラインで遊べます')}
        </Link>
        {t('.', '。')}
      </p>

      <H2 id="steps">{t('How to download and play — step by step', 'ダウンロードと遊び方（ステップごと）')}</H2>
      <div className="mt-4 inline-flex rounded-full bg-slate-100 p-1 text-sm" role="tablist" aria-label={t('Your computer', 'お使いのPC')}>
        {(
          [
            ['windows', '🪟 Windows'],
            ['mac', '🍎 Mac'],
          ] as [Os, string][]
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={os === k}
            onClick={() => setOs(k)}
            className={`rounded-full px-4 py-1.5 transition ${os === k ? 'bg-white font-semibold text-slate-900 shadow' : 'text-slate-600'}`}
          >
            {label}
          </button>
        ))}
      </div>
      <p className="mt-2 text-xs text-slate-500">{t('Linux and Chromebook work the same way: unzip, then open “Play MICHI.html” in Chrome.', 'Linux・Chromebookも同じです：展開して「Play MICHI.html」をChromeで開きます。')}</p>

      <ol className="mt-5 space-y-4">
        <Step
          n={1}
          title={t('Download the file', 'ファイルをダウンロード')}
          art={
            <Mock title={t('Your browser', 'ブラウザ')}>
              <div className="flex items-center gap-2 rounded-lg border border-slate-200 px-2 py-2">
                <span className="text-lg">🗜</span>
                <div className="min-w-0">
                  <div className="truncate font-semibold">michi-offline.zip</div>
                  <div className="text-[10px] text-slate-500">{size} · {t('Done', '完了')}</div>
                </div>
                <span className="ml-auto text-emerald-600">✔</span>
              </div>
            </Mock>
          }
        >
          <p>{t('Click the big “Download” button above. Your browser saves “michi-offline.zip” — usually in your Downloads folder.', '上の大きな「ダウンロード」ボタンを押します。ブラウザが「michi-offline.zip」を保存します（ふつうは「ダウンロード」フォルダー）。')}</p>
          <p className="text-xs text-slate-500">{t('A .zip file is a folder packed into one file, so it downloads quickly.', '.zip は、フォルダーを1つのファイルにまとめたものです。')}</p>
        </Step>
        <Step
          n={2}
          title={win ? t('Unzip it (Extract All)', '展開する（すべて展開）') : t('Unzip it (double-click)', '展開する（ダブルクリック）')}
          art={
            win ? (
              <Mock title={t('Downloads', 'ダウンロード')}>
                <FileRow icon="🗜" name="michi-offline.zip" hl />
                <div className="mt-2 ml-10 w-40 rounded-md border border-slate-200 bg-white py-1 shadow-lg">
                  <div className="px-3 py-0.5 text-slate-400">{t('Open', '開く')}</div>
                  <div className="bg-sky-100 px-3 py-0.5 font-semibold text-sky-900">{t('Extract All…', 'すべて展開…')}</div>
                  <div className="px-3 py-0.5 text-slate-400">{t('Share', '共有')}</div>
                </div>
              </Mock>
            ) : (
              <Mock title={t('Downloads', 'ダウンロード')}>
                <FileRow icon="🗜" name="michi-offline.zip" note={t('double-click', 'ダブルクリック')} />
                <div className="my-1 text-center text-slate-400">↓</div>
                <FileRow icon="📁" name="MICHI-Driving-Simulator" hl />
              </Mock>
            )
          }
        >
          {win ? (
            <>
              <p>{t('Open your Downloads folder. Right-click “michi-offline.zip” and choose “Extract All…”, then click “Extract”.', '「ダウンロード」フォルダーを開き、「michi-offline.zip」を右クリックして「すべて展開…」を選び、「展開」を押します。')}</p>
              <p className="text-xs text-slate-500">{t('Important: do not run the game from inside the zip — extract it first, or it cannot find its files.', '大切：zipの中から直接開かず、必ず先に展開してください。')}</p>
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
          <p className="text-xs text-slate-500">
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
          <p className="text-xs text-slate-500">{t('Tip: make a shortcut — right-click “Play MICHI” → “Create shortcut” (Windows) or drag it to the Dock (Mac) — so you can start it in one click next time.', 'ヒント：「Play MICHI」を右クリック →「ショートカットの作成」（Windows）、または Dock にドラッグ（Mac）すると、次回から1クリックで起動できます。')}</p>
        </Step>
      </ol>

      <H2 id="update">{t('Getting new features', '新しい機能を入手するには')}</H2>
      <p className="mt-3 text-sm leading-6 text-slate-600">
        {t(
          'Every time MICHI gets a new feature, this download is rebuilt automatically. To update, simply download the zip again and unzip it over the old folder (or into a new one). Your settings are kept by the browser.',
          'MICHIに新機能が追加されるたびに、このダウンロードは自動で作り直されます。更新するには、もう一度zipをダウンロードして古いフォルダーに上書き展開（または新しいフォルダーに展開）するだけ。設定はブラウザに保存されています。',
        )}
      </p>

      <H2 id="needs">{t('What you need', '必要なもの')}</H2>
      <ul className="mt-3 list-disc space-y-1 pl-5 text-sm leading-6 text-slate-600">
        <li>{t('A computer with Windows 10/11, macOS 12 or newer, Linux or a Chromebook.', 'Windows 10/11、macOS 12以降、Linux、またはChromebookのPC。')}</li>
        <li>{t('An up-to-date browser: Chrome or Edge (best), Firefox or Safari.', '最新のブラウザ：Chrome または Edge（推奨）、Firefox、Safari。')}</li>
        <li>{t('About 10 MB of free space. No internet needed after downloading.', '空き容量 約10 MB。ダウンロード後はインターネット不要。')}</li>
        <li>{t('Optional: a USB steering wheel or game controller.', '任意：USBハンドルコントローラーやゲームパッド。')}</li>
      </ul>

      <H2 id="help">{t('Something not working?', 'うまくいかないとき')}</H2>
      <div className="mt-3 space-y-3 text-sm leading-6 text-slate-600">
        {(
          [
            [t('The screen stays black or white', '画面が真っ黒・真っ白のまま'), t('Update your browser. In Chrome/Edge settings, turn on “Use graphics acceleration when available” and restart the browser. MICHI needs WebGL 3-D graphics.', 'ブラウザを最新にし、Chrome/Edgeの設定で「グラフィック アクセラレーションが使用可能な場合は使用する」をオンにして再起動します。MICHIはWebGL（3D表示）が必要です。')],
            [t('Nothing happens / pictures are missing', '何も起きない・画像が出ない'), t('You probably opened it from inside the zip. Extract the zip first (step 2) and open “Play MICHI” from the extracted folder. Keep the “assets” and “img” folders next to it.', 'zipの中から開いている可能性があります。先に展開（手順2）し、展開したフォルダーの「Play MICHI」を開いてください。「assets」「img」フォルダーは同じ場所に置いたままにします。')],
            [t('It is slow or jerky', '動きが重い・カクカクする'), t('Open ⚙ Settings and set Graphics quality to Low, use the chase camera, and choose Low traffic and pedestrians. Close other tabs and plug in your laptop charger.', '⚙ 設定で画質を「低」に、追従カメラにし、交通量と歩行者を「少ない」に。他のタブを閉じ、ノートPCは電源につなぎます。')],
            [t('My browser warns about the download', 'ブラウザがダウンロードに警告を出す'), t('The zip only contains a web page, pictures and the game’s script — no program is installed. Choose “Keep” to finish the download.', 'zipにはWebページ・画像・ゲームのスクリプトだけが入っており、プログラムはインストールされません。「保存」を選んで続けてください。')],
          ] as [string, string][]
        ).map(([q, a]) => (
          <details key={q} className="site-card rounded-xl px-4 py-3">
            <summary className="cursor-pointer font-semibold text-slate-800">{q}</summary>
            <p className="mt-2">{a}</p>
          </details>
        ))}
      </div>
      <p className="mt-6 text-sm text-slate-600">
        {t('Developers who want to change the code should use the', 'コードを変更したい開発者は')}{' '}
        <Link to="/install" className="font-semibold text-blue-800 underline">
          {t('source-code install guide', 'ソースコードのインストール手順')}
        </Link>{' '}
        {t('and the', 'と')}{' '}
        <Link to="/developers" className="font-semibold text-blue-800 underline">
          {t('developer guide', '開発者ガイド')}
        </Link>
        {t('.', 'をご覧ください。')}
      </p>
    </SiteLayout>
  );
}

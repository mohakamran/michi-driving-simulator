import { Link } from 'react-router-dom';
import { REPO_URL } from '../../components/Credit';
import { useT } from '../../i18n';
import { SiteLayout } from './SiteLayout';

/** How to install and run MICHI on your own computer (works offline). */
export function InstallPage() {
  const t = useT();
  return (
    <SiteLayout title={t('Install and play offline', 'インストールしてオフラインで遊ぶ')}>
      <div className="mt-6 space-y-3 text-sm leading-6 text-slate-600">
      <p className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-emerald-900">
        ⬇ <b>{t('Not a programmer?', 'プログラマーではない方へ')}</b>{' '}
        {t('You do not need anything on this page. Get the ready-to-play app for Windows or Mac and install it like any other game.', 'このページの作業は不要です。Windows・Mac 用のアプリを、普通のゲームと同じようにインストールできます。')}{' '}
        <Link to="/downloads" className="font-semibold underline">
          {t('Go to Download →', 'ダウンロードへ →')}
        </Link>
      </p>
      <p>
        {t(
          'The online version downloads the whole 3-D town to your browser, so a slow connection or an older computer can make it lag or stop on a page. You can run exactly the same simulator from the source code on your own computer instead. Once it is installed it needs no internet at all.',
          'オンライン版は3Dの街をまるごとブラウザに読み込むため、回線が遅い場合や古いPCでは重くなったり、画面が止まったりすることがあります。その場合は、同じシミュレーターをソースコードから自分のPCで動かせます。インストール後はインターネット不要です。',
        )}
      </p>
      <p className="rounded-md border border-sky-200 bg-sky-50 px-3 py-2 text-sky-900">
        💻 {t(
          'Recommended: a desktop PC or laptop (best), or a tablet. MICHI is a full 3-D simulator — on a mobile phone it may lag, heat up or show missing details, so use a phone only for a short try.',
          '推奨：デスクトップPC・ノートPC（最適）またはタブレット。MICHI は本格的な3Dシミュレーターのため、スマートフォンでは動作が重くなる・発熱する・一部が表示されないことがあります。スマホはお試し程度にご利用ください。',
        )}
      </p>
      <p>
        <span className="font-semibold">{t('Source code:', 'ソースコード：')}</span>{' '}
        <a href={REPO_URL} target="_blank" rel="noreferrer" className="text-blue-800 underline">
          {REPO_URL}
        </a>
      </p>
      <div className="font-semibold text-slate-800">{t('What you need (free)', '必要なもの（無料）')}</div>
      <ul className="list-disc space-y-1 pl-5">
        <li>
          <b>Node.js</b> {t('— version 20 or newer (the “LTS” download). npm comes with it:', '— バージョン 20 以上（「LTS」版）。npm も一緒に入ります：')}{' '}
          <a href="https://nodejs.org/" target="_blank" rel="noreferrer" className="text-blue-800 underline">nodejs.org</a>
        </li>
        <li>
          <b>Git</b> {t('— to download the code (or use “Code → Download ZIP” on GitHub instead):', '— コードの取得に使います（GitHub の「Code → Download ZIP」でも可）：')}{' '}
          <a href="https://git-scm.com/" target="_blank" rel="noreferrer" className="text-blue-800 underline">git-scm.com</a>
        </li>
        <li>{t('A desktop browser: Chrome or Edge recommended. About 500 MB of disk space.', 'PC 用ブラウザ（Chrome または Edge 推奨）。空き容量 約500 MB。')}</li>
      </ul>
      <div className="font-semibold text-slate-800">{t('Install and run (Terminal on Mac / Linux, PowerShell on Windows)', 'インストールと起動（Mac/Linux はターミナル、Windows は PowerShell）')}</div>
      <ol className="list-decimal space-y-2 pl-5">
        <li>
          {t('Download the code:', 'コードを取得：')}
          <pre className="mt-1 overflow-x-auto rounded bg-slate-900 px-3 py-2 text-xs text-slate-100">git clone {REPO_URL}.git</pre>
        </li>
        <li>
          {t('Go into the app folder and install its libraries (once; needs internet):', 'アプリのフォルダーに移動し、ライブラリをインストール（初回のみ・要インターネット）：')}
          <pre className="mt-1 overflow-x-auto rounded bg-slate-900 px-3 py-2 text-xs text-slate-100">{'cd michi-driving-simulator/frontend\nnpm install'}</pre>
        </li>
        <li>
          {t('Start it:', '起動：')}
          <pre className="mt-1 overflow-x-auto rounded bg-slate-900 px-3 py-2 text-xs text-slate-100">npm run dev</pre>
          {t('then open', '表示されたら')}{' '}
          <code className="rounded bg-slate-100 px-1">http://localhost:5173</code>{' '}
          {t('in your browser.', 'をブラウザで開きます。')}
        </li>
        <li>
          {t('For the smoothest version, build it once and run the optimised build:', 'さらに軽く動かすには、一度ビルドして最適化版を起動します：')}
          <pre className="mt-1 overflow-x-auto rounded bg-slate-900 px-3 py-2 text-xs text-slate-100">{'npm run build\nnpm run preview'}</pre>
          {t('and open the address it shows (usually http://localhost:4173).', '表示されたアドレス（通常 http://localhost:4173）を開きます。')}
        </li>
      </ol>
      <p>
        {t(
          'Next time, just run “npm run dev” (or “npm run preview”) in the frontend folder — no internet needed. To get updates later, run “git pull” and then “npm install” again.',
          '次回からは frontend フォルダーで「npm run dev」（または「npm run preview」）を実行するだけです（インターネット不要）。更新するときは「git pull」のあと「npm install」をもう一度実行します。',
        )}
      </p>
      <p className="rounded-md bg-slate-50 px-3 py-2">
        {t(
          'Still slow? In ⚙ Settings set Graphics quality to Low, use the chase camera, and set traffic and pedestrians to Low. Close other browser tabs and plug in a laptop charger.',
          'それでも重い場合：⚙ 設定で画質を「低」にし、追従カメラを使い、交通量・歩行者を「少ない」にします。他のタブを閉じ、ノートPCは電源につなぎましょう。',
        )}
      </p>
      </div>
    </SiteLayout>
  );
}

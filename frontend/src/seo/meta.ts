import type { Lang } from '../i18n';

/** Where the site lives. A new domain: change it here only. */
export const SITE = 'https://michi-driving-sim.vercel.app';

type Text = Record<Lang, string>;
export interface PageMeta {
  title: Text;
  description: Text;
  /** Name in the path shown by search engines. */
  name: Text;
  image?: string;
}

/** What search engines, link previews and AI assistants are told about each page. Only things that are true of the game. */
export const PAGES: Record<string, PageMeta> = {
  '/': {
    name: { en: 'MICHI', ja: 'MICHI' },
    title: { en: 'MICHI 道 – Free Japan Driving Simulator Game for Windows & Mac', ja: 'MICHI 道｜日本の道路を走る無料の運転シミュレーターゲーム' },
    description: {
      en: 'Drive in Japan for free: a 3-D driving simulator game for Windows and Mac with Japanese road rules, a driving school course, trains, police and 20 vehicles.',
      ja: '日本の道路を走る無料の3D運転シミュレーターゲーム（Windows・Mac）。教習所のコースと22の教習、標識や信号、踏切、反則金まで。ハンコン対応、アカウント不要。',
    },
  },
  '/docs': {
    name: { en: 'Guide', ja: 'ガイド' },
    title: { en: 'How to Play & Japanese Road Rules, Signals and Fines | MICHI', ja: '遊び方と日本の交通ルール・信号・反則金 | MICHI' },
    description: {
      en: 'The MICHI guide: start driving, take lessons, and learn the Japanese rules the game teaches: signals, stop signs, level crossings, priority, points and fines.',
      ja: 'MICHIの遊び方ガイド。運転の始めかた、教習と検定、そして信号・一時停止・踏切・優先・違反点数・反則金など、ゲームで学べる日本の交通ルールを解説します。',
    },
  },
  '/tutorials': {
    name: { en: 'Tutorials', ja: 'チュートリアル' },
    title: { en: 'Driving Tutorials: Turning Right, Parking, Hill Starts | MICHI', ja: '右折・バック駐車・坂道発進の練習ガイド | MICHI' },
    description: {
      en: 'Short driving tutorials for Japanese roads: turn left and right, cross a railway, reverse into a parking bay, start on a hill, drive a manual car and drive at night.',
      ja: '左折・右折、踏切、バック駐車、坂道発進、マニュアル車、夜と雨の運転。日本の道路での運転を、ゲームで1つずつ練習する短い解説です。',
    },
  },
  '/controls': {
    name: { en: 'Controls', ja: '操作方法' },
    title: { en: 'Controls: Keyboard, Gamepad and Steering Wheel | MICHI', ja: '操作方法：キーボード・ゲームパッド・ハンコン | MICHI' },
    description: {
      en: 'Every key and button in the MICHI driving game, for cars, motorbikes and bicycles, with a keyboard, a game controller or a USB steering wheel.',
      ja: '運転ゲームMICHIのすべての操作。キーボード、ゲームパッド、ハンドルコントローラー（ハンコン）のキーとボタンを、車・バイク・自転車ごとにまとめました。',
    },
  },
  '/features': {
    name: { en: 'Features', ja: '機能' },
    title: { en: 'Features: 5 Japanese Maps, 20 Vehicles, Trains, Police | MICHI', ja: '機能：5つのマップ・20台の乗り物・電車・警察 | MICHI' },
    description: {
      en: 'Everything in MICHI: a driving school, a town, the countryside, a big city and an old town in Japan, 20 vehicles, a driving exam, traffic, trains, police, weather and jobs.',
      ja: '教習所・街・田舎・大都市・旧市街の5マップ、20台の乗り物、運転免許試験、交通と歩行者、電車と踏切、警察、天気、仕事。日本を走る3DドライブゲームMICHIの全機能。',
    },
  },
  '/downloads': {
    name: { en: 'Download', ja: 'ダウンロード' },
    title: { en: 'Free Download for Windows and Mac: Japan Driving Game | MICHI', ja: '無料ダウンロード（Windows・Mac）運転シミュレーター | MICHI' },
    description: {
      en: 'Download MICHI, the free Japanese driving simulator game, for Windows 10 and 11 and for every Mac from macOS 11 on. Minimum requirements and installation step by step.',
      ja: '無料の運転シミュレーターゲームMICHIのダウンロード。Windows 10・11とmacOS 11以降のMacに対応。動作環境とインストール方法を画像つきで説明します。',
    },
  },
  '/install': {
    name: { en: 'Run from source code', ja: 'ソースコードから動かす' },
    title: { en: 'Build the Open-Source Driving Simulator in C++ | MICHI', ja: 'C++のソースコードからビルドする方法 | MICHI' },
    description: {
      en: 'Build MICHI, an open-source Japanese driving simulator game, from its C++ source code on Windows or Mac, step by step.',
      ja: 'オープンソースの運転シミュレーターゲームMICHIを、C++のソースコードからWindows・Macでビルドする手順です。',
    },
  },
  '/developers': {
    name: { en: 'Developers', ja: '開発者' },
    title: { en: 'Open-Source Driving Simulator: Code and Architecture | MICHI', ja: 'オープンソース運転シミュレーターの開発者ガイド | MICHI' },
    description: {
      en: 'How MICHI is built: a C++ driving simulation with the Filament graphics engine, traffic, trains and Japanese road rules. How to add maps, vehicles and rules.',
      ja: 'C++とFilamentで作られた運転シミュレーションMICHIのしくみ。交通、電車、日本の交通ルールの実装と、マップ・車両・ルールの追加方法。',
    },
  },
  '/reference': {
    name: { en: 'Reference', ja: 'リファレンス' },
    title: { en: 'Japanese Traffic Fines, Points, Vehicles and Maps | MICHI', ja: '違反点数・反則金の一覧、車両とマップ | MICHI' },
    description: {
      en: 'Tables of the Japanese traffic fines and licence points used in MICHI, by type of vehicle, with every car, motorbike, bicycle and map in the game.',
      ja: 'MICHIで使われている交通違反の点数と反則金を乗り物の種類ごとに一覧にしました。車・バイク・自転車とマップのデータも掲載しています。',
    },
  },
  '/about': {
    name: { en: 'About', ja: 'プロフィール' },
    title: { en: 'About Muhammad Kamran, Developer of MICHI', ja: '開発者ムハンマド・カムランについて | MICHI' },
    description: {
      en: 'Muhammad Kamran, a full stack and AI engineer in Japan, designs and develops MICHI, a free 3-D Japanese driving game.',
      ja: '日本在住のフルスタック・AIエンジニア、ムハンマド・カムラン。無料の3DドライブゲームMICHIの企画・開発者です。',
    },
  },
  '/contact': {
    name: { en: 'Contact', ja: 'お問い合わせ' },
    title: { en: 'Contact | MICHI Driving Game', ja: 'お問い合わせ | MICHI 運転ゲーム' },
    description: {
      en: 'Questions about the MICHI driving game, use in schools and research, or a bug report: how to get in touch, in English or Japanese.',
      ja: '運転ゲームMICHIへのご質問、学校や研究での利用、不具合の報告はこちらから。日本語・英語で受け付けています。',
    },
  },
};

export const NOT_FOUND: PageMeta = {
  name: { en: 'Not found', ja: 'ページがありません' },
  title: { en: 'Page not found | MICHI', ja: 'ページが見つかりません | MICHI' },
  description: { en: 'This page does not exist.', ja: 'このページはありません。' },
};

/** Address of a page in one language: English at /docs, Japanese at /ja/docs. */
export const pathIn = (lang: Lang, page: string): string => (lang === 'ja' ? (page === '/' ? '/ja' : `/ja${page}`) : page);

/** Questions people ask, answered on the home page and for search engines. */
export const QUESTIONS: { q: Text; a: Text }[] = [
  {
    q: { en: 'What is MICHI?', ja: 'MICHIとは？' },
    a: {
      en: 'MICHI (道, “road”) is a free 3-D driving simulator game set in Japan. You drive cars, motorbikes and bicycles on Japanese roads, on the left, with Japanese signs, signals, level crossings and fines.',
      ja: 'MICHI（道）は、日本を舞台にした無料の3D運転シミュレーターゲームです。車・バイク・自転車で、日本の標識・信号・踏切・反則金のある左側通行の道路を走ります。',
    },
  },
  {
    q: { en: 'Is it really free?', ja: '本当に無料ですか？' },
    a: {
      en: 'Yes. There is nothing to buy, no adverts and no account. The source code is open under the MIT licence.',
      ja: 'はい。課金も広告もアカウント登録もありません。ソースコードもMITライセンスで公開しています。',
    },
  },
  {
    q: { en: 'Can I practise for a Japanese driving licence?', ja: '免許や仮免の練習になりますか？' },
    a: {
      en: 'You can get to know the course and the rules: S-curve, crank, hill start, level crossing, parking, 22 lessons in the order of a Japanese driving school, and a full driving exam with 20 theory questions, different each time. It is a game, not official training, and does not replace a driving school.',
      ja: 'S字・クランク・坂道発進・踏切・駐車、教習所と同じ順番の22の教習、そして毎回変わる20問の学科問題つきの運転免許試験で、コースの流れとルールに慣れることができます。ただしゲームであり、公式の教習ではなく、教習所の代わりにはなりません。',
    },
  },
  {
    q: { en: 'Which computers does it run on?', ja: 'どのパソコンで動きますか？' },
    a: {
      en: 'Windows 10 (1809 or later) and Windows 11, 64-bit, and any Mac with macOS 11 or later, with an Intel or an Apple chip. 8 GB of memory; built-in graphics are enough. There is no version for phones or tablets.',
      ja: '64ビットのWindows 10（1809以降）・Windows 11と、macOS 11以降のMac（IntelでもAppleチップでも可）。メモリは8GB以上、グラフィックは内蔵で十分です。スマートフォンやタブレット版はありません。',
    },
  },
  {
    q: { en: 'Can I use MICHI for research?', ja: '研究に使えますか？' },
    a: {
      en: 'Yes. Switch on “Collect data” in the options and every drive or walk is recorded: more than 120 columns, up to 60 lines a second (speed, lane position, distance and time to the vehicle in front, signals, violations, accidents). At the end the game asks for a name and saves a CSV file, a PDF report, or both. The files stay on your computer, and developers can add columns of their own. The game has not been validated against real driving.',
      ja: 'はい。設定で「データを記録」をオンにすると、運転や歩行が記録されます。120以上の列を毎秒最大60行（速度、車線内の位置、前の車との距離と時間、信号、違反、事故など）。終わると名前を聞き、CSVファイル・PDFレポート・その両方で保存します。ファイルはお使いのパソコンにだけ残り、開発者は列を追加できます。実際の運転との比較検証は行っていません。',
    },
  },
  {
    q: { en: 'Can I use a steering wheel?', ja: 'ハンコンは使えますか？' },
    a: {
      en: 'Yes. Wheels from Logitech, Fanatec, Thrustmaster, MOZA and HORI are recognised, and other USB wheels can be set up by hand. A keyboard or a game controller works too.',
      ja: 'はい。ロジクール・Fanatec・Thrustmaster・MOZA・HORIのハンコンを認識し、ほかのUSBハンコンも手動で設定できます。キーボードやゲームパッドでも遊べます。',
    },
  },
  {
    q: { en: 'Do I need the internet or Japanese?', ja: 'インターネットは必要ですか？' },
    a: {
      en: 'You need the internet only for the download. The whole game, including the instructor’s voice, is in English and Japanese; you can change the language at any time.',
      ja: '必要なのはダウンロードのときだけです。ゲーム全体が教官の声をふくめて日本語と英語に対応し、いつでも切り替えられます。',
    },
  },
];

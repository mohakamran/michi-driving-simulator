import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ControlsTable } from '../features/simulation/Overlays';
import { useT } from '../i18n';
import { LanguageSwitch } from '../i18n/LanguageSwitch';

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section id={id} className="mt-12 scroll-mt-6">
      <h2 className="text-xl font-semibold text-slate-900">{title}</h2>
      <div className="mt-3 space-y-3 text-sm leading-6 text-slate-600">{children}</div>
    </section>
  );
}

/** A screenshot with a caption. Images live in public/img/guide. */
function Shot({ src, alt, caption }: { src: string; alt: string; caption: string }) {
  return (
    <figure className="my-4">
      <img
        src={`/img/guide/${src}`}
        alt={alt}
        width={1280}
        height={720}
        loading="lazy"
        className="w-full rounded-lg border border-slate-200 shadow-sm"
      />
      <figcaption className="mt-2 text-xs leading-5 text-slate-500">{caption}</figcaption>
    </figure>
  );
}

/** A numbered step: badge, heading, text, optional screenshot. */
function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <div className="mt-8 flex gap-4">
      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-800 text-sm font-semibold text-white">{n}</div>
      <div className="min-w-0 flex-1">
        <h3 className="text-base font-semibold text-slate-900">{title}</h3>
        <div className="mt-2 space-y-3 text-sm leading-6 text-slate-600">{children}</div>
      </div>
    </div>
  );
}

function Tip({ children }: { children: ReactNode }) {
  return <div className="rounded-lg border border-blue-100 bg-blue-50 px-4 py-3 text-sm leading-6 text-blue-900">{children}</div>;
}

export function DocsPage() {
  const t = useT();
  const toc: [string, string][] = [
    ['start', t('Set up a drive', '運転の準備')],
    ['screen', t('Reading the screen', '画面の見かた')],
    ['startup', t('Start-up routine', '乗車前の確認')],
    ['lessons', t('Lessons and challenges', '教習とチャレンジ')],
    ['parking', t('Parking challenges', '駐車チャレンジ')],
    ['missions', t('Missions and rewards', 'ミッションと報酬')],
    ['police', t('Rules, fines and police', '交通ルール・反則金・警察')],
    ['results', t('Results and downloads', '結果とダウンロード')],
    ['controls', t('Controls', '操作方法')],
    ['tips', t('Tips for a clean drive', '上手に運転するコツ')],
    ['recorded', t('What is recorded', '記録される内容')],
  ];
  return (
    <div className="min-h-screen bg-white text-slate-900">
      <div className="mx-auto max-w-3xl px-6 py-10">
        <div className="flex items-center justify-between">
          <Link to="/" className="text-sm text-blue-800 hover:underline">
            ← {t('Home', 'ホーム')}
          </Link>
          <LanguageSwitch dark={false} />
        </div>
        <h1 className="mt-4 text-3xl font-semibold">{t('How to play', '遊び方')}</h1>
        <p className="mt-2 text-sm leading-6 text-slate-500">
          {t(
            'A step-by-step guide to MICHI: setting up a drive, following the instructor, finishing missions and reading your results. Use the 日本語 / EN switch to change the language at any time.',
            'MICHIの遊び方を順番に説明します。運転の準備、教官の指示、ミッション、結果の見かたまで。右上の 日本語 / EN でいつでも言語を切り替えられます。',
          )}
        </p>

        <nav aria-label={t('Contents', '目次')} className="mt-6 rounded-lg border border-slate-200 bg-slate-50 px-5 py-4">
          <div className="text-xs font-semibold uppercase tracking-wide text-slate-500">{t('Contents', '目次')}</div>
          <ol className="mt-2 grid list-decimal gap-x-8 gap-y-1 pl-5 text-sm sm:grid-cols-2">
            {toc.map(([id, label]) => (
              <li key={id}>
                <a href={`#${id}`} className="text-blue-800 hover:underline">
                  {label}
                </a>
              </li>
            ))}
          </ol>
        </nav>

        <Section id="start" title={t('1. Set up a drive', '1. 運転の準備')}>
          <p>
            {t(
              'Press “Start driving” on the home page. The garage walks you through five steps shown across the top: Place → What to do → Car → Conditions → Start. You can go back to any step before you start.',
              'ホームで「運転をはじめる」を押すと、ガレージが開きます。上部の5つのステップ（場所 → 何をする？ → 車 → 条件 → スタート）を順に進みます。スタート前ならどのステップにも戻れます。',
            )}
          </p>

          <Step n={1} title={t('Choose a place', '場所を選ぶ')}>
            <p>
              {t(
                'The driving school (教習所) is a closed course for lessons, challenges and parking. The town (桜ヶ丘) has real-looking streets with AI traffic, pedestrians, signals and police. New drivers should start at the school.',
                '教習所は教習・チャレンジ・駐車のための閉じたコースです。街（桜ヶ丘）には他の車・歩行者・信号・警察がいます。はじめての方は教習所がおすすめです。',
              )}
            </p>
            <Shot
              src="1-place.jpg"
              alt={t('Garage step 1: choosing the driving school or the town', 'ガレージ ステップ1：教習所か街を選ぶ画面')}
              caption={t('Step 1 — pick the driving school or the town.', 'ステップ1 — 教習所か街を選びます。')}
            />
          </Step>

          <Step n={2} title={t('Choose what to do', '何をするか選ぶ')}>
            <p>
              {t(
                'Free practice lets you drive with no score. At the school you can also take a lesson with the instructor, a timed challenge or a parking challenge. On both maps there are timed missions further down the list. Here you also switch pedestrians and other cars on or off and choose the instructor’s voice (Japanese, English or off).',
                '「自由練習」は採点なしで自由に走れます。教習所では教官との教習、タイム計測のチャレンジ、駐車チャレンジも選べます。両マップとも、リストの下に時間制限つきミッションがあります。ここで歩行者・他の車のオン/オフと、教官の音声（日本語・英語・オフ）も選べます。',
              )}
            </p>
            <Shot
              src="2-mode.jpg"
              alt={t('Garage step 2: free practice or a lesson', 'ガレージ ステップ2：自由練習か教習を選ぶ画面')}
              caption={t('Step 2 — lessons go in order like a real 教習所. Lesson 1 starts with the engine off.', 'ステップ2 — 教習は本物の教習所と同じ順番です。第1段階の最初はエンジンが止まった状態から始まります。')}
            />
          </Step>

          <Step n={3} title={t('Choose a car', '車を選ぶ')}>
            <p>
              {t(
                'Pick a body type (kei, hatch, sedan, wagon, sports and more) and a colour. Your choice only changes your own car: the other cars on the road always come in random models and colours. All cars are right-hand drive, as in Japan.',
                '車体（軽・ハッチバック・セダン・ワゴン・スポーツなど）と色を選びます。変わるのは自分の車だけで、道路の他の車はいつもランダムな車種と色です。日本と同じく、すべて右ハンドルです。',
              )}
            </p>
            <Shot
              src="3-car.jpg"
              alt={t('Garage step 3: choosing a car and colour', 'ガレージ ステップ3：車と色を選ぶ画面')}
              caption={t('Step 3 — your car and colour.', 'ステップ3 — 自分の車と色。')}
            />
          </Step>

          <Step n={4} title={t('Set the conditions', '条件を決める')}>
            <p>
              {t(
                'Choose the time of day, weather, traffic and pedestrians. Rain lowers grip and fog lowers visibility, so brake earlier. Beginners should pick day, clear and light traffic. You can also change the time with T and the weather with Y while driving.',
                '時間帯・天気・交通量・歩行者を選びます。雨は滑りやすく、霧は見通しが悪くなるので、早めにブレーキを。はじめは「昼・晴れ・交通量少なめ」がおすすめです。運転中も T で時間帯、Y で天気を変えられます。',
              )}
            </p>
            <Shot
              src="4-conditions.jpg"
              alt={t('Garage step 4: time of day, weather, traffic and pedestrians', 'ガレージ ステップ4：時間帯・天気・交通量・歩行者')}
              caption={t('Step 4 — dusk and rain, with light traffic.', 'ステップ4 — 夕方・雨・交通量少なめ。')}
            />
          </Step>

          <Step n={5} title={t('Start', 'スタート')}>
            <p>
              {t(
                'Check the summary at the bottom of the screen and press “Start driving” (or “Start lesson”). The 3D world takes a few seconds to load the first time.',
                '画面下の内容を確認して「運転をはじめる」（または「教習を開始」）を押します。最初の読み込みには数秒かかります。',
              )}
            </p>
          </Step>
        </Section>

        <Section id="screen" title={t('2. Reading the screen', '2. 画面の見かた')}>
          <Shot
            src="7-mission.jpg"
            alt={t('Driver view in town with the mission panel, map and speedometer', '街の運転席視点：ミッションパネル・地図・速度計')}
            caption={t('Driver’s-seat view in town during a mission.', 'ミッション中の街の運転席視点。')}
          />
          <ul className="list-disc space-y-1 pl-5">
            <li>{t('Top left: the drive or lesson name, the timer, the road and lane you are on, and the conditions.', '左上：運転・教習の名前、経過時間、走っている道路と車線、条件。')}</li>
            <li>{t('Below it: violations, demerit points and fines so far.', 'その下：これまでの違反数・違反点数・反則金。')}</li>
            <li>{t('Top centre: the next signal or stop line and how far away it is. In a lesson or mission, the instructor or mission panel sits here.', '上中央：次の信号や停止線までの距離。教習やミッションでは、ここに教官・ミッションのパネルが出ます。')}</li>
            <li>{t('Top right: turn-by-turn directions, the mini-map (+ / − to zoom, Hdg to rotate) and the destination picker.', '右上：道案内、ミニマップ（+ / − で拡大縮小、Hdg で回転）、目的地の選択。')}</li>
            <li>{t('Bottom right: your speed in km/h, the gear and the current speed limit sign.', '右下：速度（km/h）、ギア、現在の制限速度標識。')}</li>
            <li>{t('Bottom left: damage, and which camera you are using. Press C to switch between the chase view and the driver’s seat.', '左下：損傷と、使用中のカメラ。C で後方視点と運転席視点を切り替えます。')}</li>
            <li>{t('Esc pauses the drive. From the pause menu you can resume, restart, end the drive and see results, or go back to the garage.', 'Esc で一時停止。メニューから再開・やり直し・運転終了（結果表示）・ガレージに戻るを選べます。')}</li>
          </ul>
        </Section>

        <Section id="startup" title={t('3. Start-up routine (乗車前の確認)', '3. 乗車前の確認')}>
          <p>
            {t(
              'The first lesson and the skill test start parked with the engine off, just like a real driving school. The instructor shows the eight steps as a checklist and highlights the current one. Do them in order:',
              '最初の教習と技能検定は、本物の教習所と同じくエンジンが止まった駐車状態から始まります。教官が8つの手順をチェックリストで示し、今やる手順が強調表示されます。順番に行いましょう：',
            )}
          </p>
          <ol className="list-decimal space-y-1 pl-5">
            <li>{t('Look all round: left (Z), right (X) and behind (G).', '周囲の確認：左（Z）、右（X）、後ろ（G）。')}</li>
            <li>{t('Fasten your seatbelt (F).', 'シートベルトを締める（F）。')}</li>
            <li>{t('Press and hold the brake (S or ↓).', 'ブレーキを踏んだままにする（S または ↓）。')}</li>
            <li>{t('Start the engine (I).', 'エンジンをかける（I）。')}</li>
            <li>{t('Shift from P to D (Shift).', 'P から D に入れる（Shift）。')}</li>
            <li>{t('Release the parking brake (Space).', 'サイドブレーキを戻す（Space）。')}</li>
            <li>{t('Signal right (E), then look over your right shoulder (X).', '右にウインカーを出し（E）、右後方を確認（X）。')}</li>
            <li>{t('Release the brake and pull away gently (W or ↑).', 'ブレーキを離し、ゆっくり発進（W または ↑）。')}</li>
          </ol>
          <Shot
            src="5-startup.jpg"
            alt={t('Instructor panel with the eight-step start-up checklist', '8つの手順のチェックリストを表示した教官パネル')}
            caption={t('The instructor’s checklist. A step done out of order costs 5 points.', '教官のチェックリスト。順番を間違えると5点減点です。')}
          />
        </Section>

        <Section id="lessons" title={t('4. Lessons and challenges', '4. 教習とチャレンジ')}>
          <p>
            {t(
              'The driving school is an original course laid out like a Japanese designated driving school: outer loop, signalised crossroads, 止まれ junctions, a level crossing, S-curve, crank, hill start, parallel parking and reversing bays.',
              '教習所は日本の指定自動車教習所をモデルにしたオリジナルコースです。外周、信号交差点、止まれの交差点、踏切、S字、クランク、坂道発進、縦列駐車、方向変換があります。',
            )}
          </p>
          <p>
            {t(
              'In a lesson the instructor tells you what to do next, one instruction at a time, and the score at the top right starts at 100. Mistakes such as not signalling, not stopping fully at 止まれ, touching a kerb or going too fast are deducted, like a real 技能検定. Keep 70 or more to pass. A blue light marks where to go next.',
              '教習では、教官が次にやることを一つずつ指示します。右上の点数は100点から始まり、合図なし、止まれで完全に止まらない、縁石への接触、速度超過などで減点されます（技能検定と同じ）。70点以上で合格です。次に向かう場所は青い光で示されます。',
            )}
          </p>
          <p>
            {t(
              'Challenges are timed runs — crank time attack, no-mistake S-curve, precision stops, night drive and a rainy hill start — ranked S / A / B / C on score and time. Your best rank is kept in this browser.',
              'チャレンジはタイム計測つきの走行です（クランク タイムアタック、S字 ノーミス、停止位置ピタリ、夜間教習、雨の坂道発進）。得点とタイムで S・A・B・C のランクがつき、ベストランクはこのブラウザに保存されます。',
            )}
          </p>
        </Section>

        <Section id="parking" title={t('5. Parking challenges', '5. 駐車チャレンジ')}>
          <p>
            {t(
              'Choose a parking challenge in the garage under “What to do” before you start (they cannot be picked during a drive). There are six levels, from easiest to hardest:',
              '駐車チャレンジは、運転を始める前にガレージの「何をする？」から選びます（運転中は選べません）。やさしい順に6つのレベルがあります：',
            )}
          </p>
          <ol className="list-decimal space-y-1 pl-5">
            <li>{t('Nose-in into a garage bay.', '前進で車庫に入れる。')}</li>
            <li>{t('Reverse into a garage (方向変換).', 'バックで車庫入れ（方向変換）。')}</li>
            <li>{t('Parallel parking (縦列駐車).', '縦列駐車。')}</li>
            <li>{t('Flawless garage: a narrower bay, no mistakes allowed.', 'ノーミス車庫入れ：狭い車庫で、ミスは許されません。')}</li>
            <li>{t('Parallel parking at night in the rain, no mistakes allowed.', '夜・雨の縦列駐車。ミスは許されません。')}</li>
            <li>{t('Double: parallel park, then reverse into a garage, against the clock.', 'ダブル：縦列駐車のあと車庫入れ。タイム勝負。')}</li>
          </ol>
          <p>
            {t(
              'Drive past the bay as the instructor says, stop, then reverse in. The car must end up fully inside the lines, straight, facing the right way and stopped for a moment. Touching a pole or shuffling back and forth too often costs points.',
              '教官の指示どおりに車庫を通り過ぎて止まり、バックで入れます。線の内側に完全に入り、まっすぐ、正しい向きで、少しの間止まっていれば完了です。ポールへの接触や切り返しが多いと減点されます。',
            )}
          </p>
          <Shot
            src="6-lesson.jpg"
            alt={t('Parking challenge level 2 with the instructor panel and the timer', 'Lv2 の駐車チャレンジ：教官パネルとタイマー')}
            caption={t('Level 2 — the timer and par time are shown next to the instruction.', 'Lv2 — 指示の横にタイムと目標タイムが表示されます。')}
          />
          <Tip>
            {t(
              'Tip: drive slowly in reverse and switch to the driver’s seat view (C). Use Z and X to look at the poles on each side before you turn the wheel.',
              'コツ：バックはゆっくり。運転席視点（C）に切り替え、ハンドルを切る前に Z と X で左右のポールを確認しましょう。',
            )}
          </Tip>
        </Section>

        <Section id="missions" title={t('6. Missions and rewards', '6. ミッションと報酬')}>
          <p>
            {t(
              'A mission gives you a destination and a time limit. The mission panel at the top shows where to go, the countdown, the rules (for example a maximum number of penalty points) and the reward you are on track for. Follow the directions at the top right.',
              'ミッションでは目的地と制限時間が与えられます。上部のミッションパネルに、行き先・カウントダウン・ルール（例：違反点数の上限）・現在の見込み報酬が表示されます。右上の道案内に従って進みましょう。',
            )}
          </p>
          <p>
            {t(
              'Only an on-time arrival earns reward points: 100 for arriving, up to 100 more for time left, and a 100-point bonus for a clean run with no violations and no collisions. Each violation costs 25 points and each collision 40. Breaking a mission rule (too many penalty points, a red light, hitting a pedestrian) or running out of time fails the mission with no reward. Your best per mission and your running total are kept in this browser.',
              '報酬ポイントは時間内に到着した場合のみ：到着で100、残り時間に応じて最大100、違反も衝突もない「無違反ボーナス」で100。違反1件ごとに25、衝突1件ごとに40を減点します。ミッションのルール違反（点数超過・信号無視・歩行者との接触）や時間切れは失敗となり、報酬はありません。ミッションごとのベストと累計はこのブラウザに保存されます。',
            )}
          </p>
          <Shot
            src="8-mission-done.jpg"
            alt={t('Mission complete panel with the reward breakdown', '報酬の内訳を表示したミッション完了パネル')}
            caption={t('Mission complete — the reward is broken down into arrival, time and clean-run bonus.', 'ミッション完了 — 報酬は到着・残り時間・無違反ボーナスの内訳で表示されます。')}
          />
        </Section>

        <Section id="police" title={t('7. Rules, fines and police', '7. 交通ルール・反則金・警察')}>
          <p>
            {t(
              'Sakuragaoka is a fictional Japanese neighbourhood. Violations such as speeding, running a red light, not stopping at 止まれ or not giving way to pedestrians are scored with demerit points (違反点数) and fines (反則金), shown at the top left.',
              '桜ヶ丘は架空の日本の街です。速度超過、信号無視、止まれでの不停止、歩行者妨害などの違反には、違反点数と反則金が科され、左上に表示されます。',
            )}
          </p>
          <p>
            {t(
              'Hitting a pedestrian, ¥100,000 or more in fines, or 10 incidents bring a police pursuit. If the police catch you, the drive stops and a panel in Japanese and English explains why you were arrested. Choose “Restart” to try again from the beginning, or “Garage” to change your setup.',
              '歩行者との事故、反則金の累計10万円以上、または違反・事故10件でパトカーが追跡します。捕まると運転が止まり、逮捕の理由が日本語と英語で表示されます。「やり直す」で最初から、「ガレージ」で設定を変えられます。',
            )}
          </p>
        </Section>

        <Section id="results" title={t('8. Results and downloads', '8. 結果とダウンロード')}>
          <p>
            {t(
              'When you end a drive from the pause menu (Esc → End drive), the results page shows your score, speed and pedal charts, a route map with every event marked on it, and a list of violations. You can download the data as CSV or a PDF report.',
              '一時停止メニュー（Esc → 運転を終了）から終了すると、結果ページに得点、速度とペダルのグラフ、出来事を示したルートマップ、違反の一覧が表示されます。データは CSV または PDF レポートとしてダウンロードできます。',
            )}
          </p>
          <Shot
            src="9-results.jpg"
            alt={t('Results dashboard with charts and a route map', 'グラフとルートマップのある結果画面')}
            caption={t('The results dashboard after a drive.', '運転後の結果画面。')}
          />
        </Section>

        <Section id="controls" title={t('9. Controls', '9. 操作方法')}>
          <ControlsTable />
          <p>{t('A USB steering wheel and pedals can be set up in the garage under Settings → Controls.', 'USBハンドルコントローラーとペダルは、ガレージの「設定」→「操作」で設定できます。')}</p>
        </Section>

        <Section id="tips" title={t('10. Tips for a clean drive', '10. 上手に運転するコツ')}>
          <ul className="list-disc space-y-1 pl-5">
            <li>{t('Drive on the left. Right turns cross the oncoming lane, so wait for a gap.', '左側通行です。右折は対向車線を横切るので、すき間を待ちましょう。')}</li>
            <li>{t('Indicate about 30 m before you turn (Q left, E right). The indicator switches off by itself after the turn.', '曲がる約30 m手前でウインカーを（Q 左、E 右）。曲がり終えると自動で戻ります。')}</li>
            <li>{t('At 止まれ, stop completely behind the line, then look left and right before going.', '止まれでは停止線の手前で完全に止まり、左右を確認してから進みます。')}</li>
            <li>{t('Watch the speed-limit sign at the bottom right. Many streets in town are 30 km/h zones.', '右下の制限速度標識を確認しましょう。街には30 km/h区域が多くあります。')}</li>
            <li>{t('Give way to pedestrians at crossings: stop and wait until they have crossed.', '横断歩道では歩行者優先。渡り終えるまで止まって待ちます。')}</li>
            <li>{t('If you get stuck, press R to reset the car onto the road.', '動けなくなったら R で車を道路に戻せます。')}</li>
          </ul>
        </Section>

        <Section id="recorded" title={t('11. What is recorded', '11. 記録される内容')}>
          <p>
            {t(
              'Speed, position, pedals, steering, lane and posted limit (20 times a second), plus events such as signals, stops, collisions, speeding and yielding to pedestrians. Data stays in your browser until you download it; nothing is uploaded.',
              '速度、位置、ペダル、ハンドル、車線、制限速度（毎秒20回）と、信号・停止・衝突・速度超過・歩行者優先などのイベントを記録します。データはダウンロードするまでブラウザ内にあり、送信されません。',
            )}
          </p>
          <h3 className="pt-2 text-sm font-semibold text-slate-900">{t('Limitations', '制限事項')}</h3>
          <ul className="list-disc space-y-1 pl-5">
            <li>{t('Vehicle physics are simplified and not validated against real cars.', '車の物理挙動は簡略化されており、実車との検証はしていません。')}</li>
            <li>{t('Rules and fines are a simplified reference for education, not legal advice.', 'ルールと反則金は教育用の簡略化した参考情報で、法的助言ではありません。')}</li>
            <li>{t('Force feedback for steering wheels is not available in web browsers.', 'ブラウザではハンドルのフォースフィードバックは使えません。')}</li>
          </ul>
        </Section>
      </div>
    </div>
  );
}

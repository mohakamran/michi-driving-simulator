import { SITUATION_TEXT } from '../simulation/situations/texts';
import { COURSE } from '../features/simulation/lessonProgress';
import { Link } from 'react-router-dom';
import { ControlsTable } from '../features/simulation/Overlays';
import { useT } from '../i18n';
import { ModelMakers, VehicleGallery } from '../components/ModelCredits';
import { ContentsLayout, Figure, Section, Step, Tip, type Contents } from './site/SiteLayout';

/** A screenshot with a caption. Images live in public/img/guide. */
const Shot = ({ src, alt, caption }: { src: string; alt: string; caption: string }) => <Figure src={`/img/guide/${src}`} alt={alt} caption={caption} />;

export function DocsPage() {
  const t = useT();
  const contents: Contents = [
    [
      t('Start here', 'はじめに'),
      [
        ['start', t('Set up a drive', '運転の準備')],
        ['screen', t('Reading the screen', '画面の見かた')],
        ['startup', t('Start-up routine', '乗車前の確認')],
        ['controls', t('Controls', '操作方法')],
      ],
    ],
    [
      t('Lessons and driving', '教習と運転'),
      [
        ['lessons', t('Lessons and challenges', '教習とチャレンジ')],
        ['parking', t('Parking challenges', '駐車チャレンジ')],
        ['missions', t('Missions and rewards', 'ミッションと報酬')],
        ['test', t('Test my driving', '運転技能チェック')],
        ['police', t('Rules, fines and police', '交通ルール・反則金・警察')],
        ['results', t('Results and downloads', '結果とダウンロード')],
        ['tips', t('Tips for a clean drive', '上手に運転するコツ')],
      ],
    ],
    [
      t('On the road', '道路で'),
      [
        ['signals', t('Signals, arrows and push buttons', '信号・矢印・押しボタン')],
        ['people', t('Pedestrians, cyclists and motorbikes around you', '周りの歩行者・自転車・バイク')],
        ['bikes', t('Riding a bicycle or a motorbike', '自転車・バイクに乗る')],
        ['lights', t('Lights, indicators and checks', 'ライト・合図・安全確認')],
        ['conditions', t('Time, weather and lighting', '時間帯・天気・照明')],
        ['town-sites', t('Car parks and destinations', '駐車場と目的地')],
        ['models', t('Vehicles you can drive', '乗り物の種類')],
      ],
    ],
    [
      t('Set-up and data', '設定とデータ'),
      [
        ['wheel', t('Steering wheels and pedals', 'ハンドルとペダル')],
        ['offline', t('Slow or stuck? Run it on your computer', '重い・止まる場合：自分のPCで動かす')],
        ['download', t('Download and play offline', 'ダウンロードしてオフラインで遊ぶ')],
        ['recorded', t('What is recorded', '記録される内容')],
        ['research', t('Collecting research data', '研究データの収集')],
      ],
    ],
  ];
  return (
    <ContentsLayout
      image="/img/hero/lesson.jpg"
      contents={contents}
      title={t('How to play', '遊び方')}
      intro={t(
        'A step-by-step guide to MICHI: setting up a drive, following the instructor, finishing missions and reading your results. Use the 日本語 / EN switch to change the language at any time.',
        'MICHIの遊び方を順番に説明します。運転の準備、教官の指示、ミッション、結果の見かたまで。右上の 日本語 / EN でいつでも言語を切り替えられます。',
      )}
    >
        <a href="#offline" className="block rounded-lg border border-warn/40 bg-warn-soft px-4 py-3 text-base leading-7 text-warn hover:bg-warn-soft">
          {t('Laggy, slow to load or stuck on a page? You can download MICHI and run it on your own computer — even offline.', '重い・読み込みが遅い・画面が止まる場合は、MICHI をダウンロードして自分のPCで動かせます（オフラインでも可）。')}{' '}
          <span className="font-semibold underline">{t('How →', '手順 →')}</span>
        </a>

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
                'The driving school (教習所) is a course for lessons, challenges and parking, with a campus and a small town around it. Sakuragaoka (桜ヶ丘) is a town with shops, schools and mixed traffic, a hillside and rivers. Midorisato (みどり里) is a farming valley with quiet, narrow roads and a mountain road through a tunnel. Minato Chuo (みなと中央) is a big city with skyscrapers, wide avenues and a long bridge to the Mukōjima district. New drivers should start at the school.',
                '教習所は教習・チャレンジ・駐車のためのコースで、校舎や寮、まわりには小さな町があります。桜ヶ丘は商店や学校、丘と川のある街、みどり里は静かで細い道とトンネルのある山道の田園、みなと中央は高層ビルと広い大通り、向島へ渡る大きな橋のある大都市です。はじめての方は教習所がおすすめです。',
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
                'Free practice lets you drive with no score. At the school you can also take a lesson with the instructor, a timed challenge or a parking challenge. Every map has timed missions, and a surprise mission that is different every time. Here you also switch pedestrians and other cars on or off and choose the instructor’s voice (Japanese, English or off).',
                '「自由練習」は採点なしで自由に走れます。教習所では教官との教習、タイム計測のチャレンジ、駐車チャレンジも選べます。どのマップにも時間制限つきミッションと、毎回内容が変わる「おまかせミッション」があります。ここで歩行者・他の車のオン/オフと、教官の音声（日本語・英語・オフ）も選べます。',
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
                'Choose the time of day, weather, traffic and pedestrians. Rain lowers grip and fog lowers visibility, so brake earlier. Beginners should pick day, clear and light traffic. You can also change the time with T and the weather with Y while driving. “Road situations” sets how often something unexpected happens: none, some or many.',
                '時間帯・天気・交通量・歩行者を選びます。雨は滑りやすく、霧は見通しが悪くなるので、早めにブレーキを。はじめは「昼・晴れ・交通量少なめ」がおすすめです。運転中も T で時間帯、Y で天気を変えられます。「道路の状況」では、予想外の出来事の多さ（なし・少し・多め）を選べます。',
              )}
            </p>
            <Shot
              src="4-conditions.jpg"
              alt={t('Garage step 4: time of day, weather, traffic and pedestrians', 'ガレージ ステップ4：時間帯・天気・交通量・歩行者')}
              caption={t('Step 4 — time of day, weather, traffic and pedestrians.', 'ステップ4 — 時間帯・天気・交通量・歩行者。')}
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
            <li>{t('In the menu before a drive, the arrows at the top left go one step back or forward.', '運転前のメニューでは、左上の矢印で前の画面・次の画面へ移動できます。')}</li>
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
            <li>{t('Look all round: left (Z), right (X), behind over the left shoulder (G) and over the right shoulder (G + X).', '周囲の確認：左（Z）、右（X）、左肩越しの後方（G）、右肩越しの後方（G + X）。')}</li>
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
          <Tip>
            {t(
              'The car will not move until the checklist is done. If you press the accelerator early, the instructor tells you the next step. Press Enter (or the “Start the car for me” button) to have the checklist done for you.',
              'チェックリストが終わるまで車は動きません。早くアクセルを踏むと、教官が次の手順を教えてくれます。Enter キー（または「自動で発進準備」ボタン）で手順を自動で済ませられます。',
            )}
          </Tip>
        </Section>

        <Section id="lessons" title={t('4. Lessons and challenges', '4. 教習とチャレンジ')}>
          <p>
            {t(
              `The course has ${COURSE.length} lessons in the order of a real Japanese driving school: starting the car, speed, corners, turns, hill start, level crossing, S-curve and crank, the provisional licence test, driving on public roads, parking, emergency stops, night and rain, and the final test. Each lesson opens when you pass the one before it. Your progress is kept on this device.`,
              `教習は全${COURSE.length}課。発進・速度・カーブ・右左折・坂道発進・踏切・S字・クランク、修了検定（仮免許）、路上教習、駐車、急制動、夜間、雨、卒業検定と、本物の教習所と同じ順番です。前の課に合格すると次の課が開きます。進み具合はこの端末に保存されます。`,
            )}
          </p>
          <p>
            {t(
              'The instructor sits in the left seat, explains each step in Japanese or English and tells you what went wrong. The voice is a recorded one, the same on every computer; in Settings → Sound you can choose a voice of your own computer instead. A blue light marks where to go next. Every lesson begins with a few true-or-false questions (学科).',
              '教官は左の席に座り、日本語か英語で一つずつ説明し、間違いも教えてくれます。声は収録したもので、どのパソコンでも同じです（「設定 → サウンド」で自分のパソコンの声にも変えられます）。次に向かう場所は青い光で示されます。各課のはじめに学科の○×問題があります。',
            )}
          </p>
          <p>
            {t(
              'You pass on how you drove, not only on points. The result card rates five things: rules, speed, distance, looking around and car control. Making the same mistake three times is a habit, and the instructor asks you to take the lesson again, even with points left. You also need 70 of 100 points (80 in the stage review).',
              '合否は点数だけでなく、運転のしかたで決まります。結果では「ルール・速度・車間距離・安全確認・操作」の5つを評価します。同じミスを3回すると「くせ」とみなされ、点数が残っていてももう一度受けることになります。点数は100点中70点以上（みきわめは80点以上）が必要です。',
            )}
          </p>
          <p>
            {t(
              'Challenges are timed runs (crank, S-curve, precision stops, night drive, rainy hill start) ranked S / A / B / C. Your best rank is kept in this browser.',
              'チャレンジはタイム計測つきの走行です（クランク、S字、停止位置、夜間、雨の坂道発進）。S・A・B・C のランクがつき、ベストランクはこのブラウザに保存されます。',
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
              'Tip: drive slowly in reverse and switch to the driver’s seat view (C). Use Z and X to look at the poles on each side before you turn the wheel. Press O to switch on the back monitor (parking challenges switch it on for you); it then appears whenever you reverse, like a Japanese car’s navigation screen: red line 0.5 m, yellow 1 m, green 2 m and 3 m behind the bumper, and yellow path lines that bend as you steer.',
              'コツ：バックはゆっくり。運転席視点（C）に切り替え、ハンドルを切る前に Z と X で左右のポールを確認しましょう。O キーでバックモニターをオンにすると（駐車チャレンジでは最初からオン）、後退時に日本の車のナビ画面のように表示されます：赤線 0.5 m、黄線 1 m、緑線 2 m・3 m、ハンドルに合わせて曲がる黄色の予想進路線。',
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
          <h3 className="font-semibold text-ink">{t('Surprise mission: a new one every time', 'おまかせミッション：毎回ちがう内容')}</h3>
          <p>
            {t(
              'The first card in the mission list draws everything at random: the job, the start and destination, time of day, weather, traffic and one special rule, such as “one red light and it is over”. Press Restart and you get another one. The time limit always fits the route.',
              'ミッション一覧の最初のカードでは、仕事・出発地と目的地・時間帯・天気・交通量・特別ルール（「信号無視をしたら終了」など）がすべてランダムに決まります。「やり直す」を押すと別の内容になります。制限時間は必ずルートに合わせて決まります。',
            )}
          </p>
          <h3 className="font-semibold text-ink">{t('Road situations: what can happen, and what to do', '道路の状況：何が起こるか、どうするか')}</h3>
          <p>{t('They appear in free drives and missions, in different places every time. A short message tells you what is ahead, and another how you handled it.', '自由走行とミッションで、毎回ちがう場所に現れます。この先の状況と、対応の良し悪しが短いメッセージで表示されます。')}</p>
          <ul className="list-disc space-y-1 pl-5">
            {Object.entries(SITUATION_TEXT).map(([k, s]) => (
              <li key={k}><strong>{t(s.en, s.ja)}</strong>{t(': ', '：')}{t(s.start.en, s.start.ja)}</li>
            ))}
          </ul>
          <p>{t('Lessons, “Test my driving” and the reaction test have none, so scores stay comparable. The results page shows how many you met and handled well.', '教習・運転技能チェック・反応テストでは、採点を公平にするため発生しません。結果画面に、遭遇した数とうまく対応できた数が表示されます。')}</p>
          <h3 className="font-semibold text-ink">{t('Errands: get out, shop, drive back', '買い出し：車を降りて買い物し、戻る')}</h3>
          <ol className="list-decimal space-y-1 pl-5">
            <li>{t('Drive to the shop, park in its car park and press F (or the button on screen) to get out.', '店まで運転し、駐車場に止めて F（または画面のボタン）で車を降ります。')}</li>
            <li>{t('Walk with W and S, turn with A and D, run with Space. Go to the blue light at the shop door and press F.', 'W・S で歩き、A・D で向きを変え、スペースで走ります。店の入口の青い光まで行って F。')}</li>
            <li>{t('Stand in front of each thing on your list and press F, then pay at the counter with F.', 'リストの商品の前で F を押して取り、レジで F を押して支払います。')}</li>
            <li>{t('Walk back to the car and get in. The start-up steps appear: look round, seatbelt, brake, engine, gear, parking brake, signal. Enter does them for you.', '車に戻って乗ります。発進手順（周囲の確認・シートベルト・ブレーキ・エンジン・ギア・サイドブレーキ・合図）が表示されます。Enter で自動でもできます。')}</li>
            <li>{t('Bring the shopping to the address on the panel before the time runs out.', '制限時間内に、パネルに表示された届け先まで運びましょう。')}</li>
          </ol>
          <ul>
            <li>{t('You can get out only at 0 km/h. This is the same for every car, motorbike and bicycle: while it is still rolling, F does nothing except tell you to stop.', '降りられるのは 0 km/h のときだけです。車・バイク・自転車すべて同じで、少しでも動いている間は F を押しても停止を促すだけです。')}</li>
            <li>{t('Your vehicle stays exactly where you left it, with the parking brake on and out of reverse.', '車両は駐車ブレーキがかかり、バックギアも解除された状態で、止めた場所から動きません。')}</li>
            <li>{t('When you get back in, you have the same view as before. On foot, C changes only the walking view.', '再び乗ると、降りる前と同じ視点に戻ります。徒歩中の C は徒歩の視点だけを切り替えます。')}</li>
          </ul>
          <p>{t('You can also get out near any shop in a free drive. In lessons with the instructor, in driving tests and in the reaction test you stay in the car.', '自由走行でも店の近くで車を降りられます。教官との教習・運転技能チェック・反応テストの間は降りられません。')}</p>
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
              'You lose points and pay the fine for each mistake, with the amounts the Japanese police publish. The police come for one thing only: striking a pedestrian at 40 km/h or more, which is likely to be fatal. The drive then stops and a panel in Japanese and English explains the arrest. On a bicycle or motorbike, riding across a zebra crossing while its pedestrian light is red is also a violation. Choose “Restart” to try again, or “Garage” to change your setup.',
              '違反すると、警察が公表している金額の反則金と点数が科されます。警察が来るのは1つの場合だけ：40 km/h以上で歩行者をはねたとき（死亡のおそれ）。そのときは運転が止まり、逮捕の理由が日本語と英語で表示されます。自転車・バイクで、歩行者信号が赤の横断歩道を走って渡るのも違反です。「やり直す」で最初から、「ガレージ」で設定を変えられます。',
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
          <p>
            {t(
              'For your driving school: in the garage choose the driving school → Lessons → “Progress report”. It makes one PDF from everything you have driven in this browser: lessons passed and how many tries they took, faults per 10 minutes over time, the faults that keep coming back, what to practise next, and room for the instructor’s notes. Your name is optional, and nothing is uploaded.',
              '教習所に見せるには：ガレージで 教習所 → 教習 →「進度レポート」。このブラウザでの全走行を1つのPDFにまとめます：合格した教習と回数、10分あたりのミスの推移、繰り返すミス、次に練習すること、教官の所見欄。お名前は任意で、データは送信されません。',
            )}
          </p>
          <Shot
            src="9-results.jpg"
            alt={t('Results dashboard with charts and a route map', 'グラフとルートマップのある結果画面')}
            caption={t('The results dashboard after a drive.', '運転後の結果画面。')}
          />
        </Section>

        <Section id="controls" title={t('9. Controls', '9. 操作方法')}>
          <p>
            <Link to="/controls" className="font-semibold text-accent underline">
              {t('Controls page →', '操作方法のページ →')}
            </Link>{' '}
            {t('separate keys and tips for the car, motorbike and bicycle, plus touch and steering-wheel controls.', '車・バイク・自転車ごとのキーとコツ、タッチ操作とハンドルコントローラー。')}
          </p>
          <ControlsTable />
          <p>
            {t(
              'Fines depend on the offence, as in Japan: small ones such as no indicator or no lights are ¥6,000 / 1 point; standard ones such as running a red or not stopping at 止まれ are ¥9,000 / 2 points; speeding grows with the excess; hitting a pedestrian is a criminal case with no fixed fine. Each notice is tagged MINOR, STANDARD or SERIOUS.',
              '反則金は日本と同じく違反の種類で変わります：合図不履行や無灯火などの軽い違反は6,000円・1点、信号無視や一時不停止などは9,000円・2点、速度超過は超過分に応じて増え、歩行者との人身事故は反則金ではなく刑事事件です。通知には「軽微・一般・重大」が表示されます。',
            )}
          </p>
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
            <li>{t('Keep your distance (車間距離): at least your speed − 15 m (40 km/h → 25 m), twice that in rain or snow. The chip under the speedometer turns amber when you are too close; staying under half the distance for 3 s is a violation (1 point, ¥6,000).', '車間距離を保ちましょう：速度 −15 m 以上（40 km/h なら 25 m）、雨や雪の日はその2倍。近すぎるとスピードメーター下の表示が黄色に。目安の半分未満が3秒続くと違反（1点・6,000円）。')}</li>
            <li>{t('To reverse (every car, automatic or manual): stop with ↓ / S and keep holding it — after a moment the car backs up. Press ↑ / W to stop and drive forward again. (Backspace also selects R directly.)', '後退（AT・MT 共通）：↓ / S で停止し、そのまま押し続けると少しして後退します。↑ / W で止まり、再び前進。（Backspace でも直接 R に入ります）')}</li>
            <li>{t('The damage bar fills with every hit. At 100% the car is out of action and the drive ends — you can restart or go back to the menu.', '損傷バーは衝突のたびに増えます。100% になると車は動かなくなり運転終了。やり直すかメニューに戻れます。')}</li>
            <li>{t('Look out for curve mirrors (カーブミラー) at blind junctions: the mirror shows the cross street, and you get a warning when a car is coming.', '見通しの悪い交差点ではカーブミラーを確認。鏡に交差道路が映り、車が来ると警告が出ます。')}</li>
            <li>{t('On a tablet, the on-screen wheel, pedals and buttons appear automatically. Hold it sideways. Phones are not supported: their screens are too small to see the mirrors and signs.', 'タブレットでは画面上にハンドル・ペダル・ボタンが自動で表示されます。横向きで使ってください。スマホは画面が小さく、ミラーや標識が見えないため対応していません。')}</li>
            <li>{t('Door mirrors: open the pause menu (Esc) and use the left / right and up / down sliders for each mirror, as with the electric mirror switch in a real car. The setting is saved; Reset puts them back.', 'ドアミラー：一時停止メニュー（Esc）で左右・上下のスライダーを使って各ミラーを調整できます（実車の電動ミラースイッチと同じ）。設定は保存され、リセットで元に戻ります。')}</li>
            <li>{t('On a motorbike or bicycle the touch screen has no steering wheel or car pedals: hold ↶ or ↷ to lean left or right (the lean builds up gently and straightens when you let go), and use Throttle (motorbike) or Pedal (bicycle) and the Brake button on the right. Gear, parking brake and rear camera buttons are hidden.', 'バイク・自転車のタッチ操作にはハンドルや車のペダルはありません。↶ / ↷ を長押しで左右に車体を傾け（ゆっくり傾き、離すと起き上がります）、右側のスロットル（バイク）またはこぐ（自転車）とブレーキで操作します。ギア・サイドブレーキ・バックモニターのボタンは表示されません。')}</li>
          </ul>
        </Section>

        <Section id="recorded" title={t('11. What is recorded', '11. 記録される内容')}>
          <p>
            {t(
              'Speed, position, pedals, steering, lane and posted limit (20 times a second), plus events such as signals, stops, collisions, speeding and yielding to pedestrians. Data stays in your browser until you download it; nothing is uploaded.',
              '速度、位置、ペダル、ハンドル、車線、制限速度（毎秒20回）と、信号・停止・衝突・速度超過・歩行者優先などのイベントを記録します。データはダウンロードするまでブラウザ内にあり、送信されません。',
            )}
          </p>
          <h3 className="pt-2 text-lg font-semibold text-ink">{t('Limitations', '制限事項')}</h3>
          <ul className="list-disc space-y-1 pl-5">
            <li>{t('Vehicle physics are simplified and not validated against real cars.', '車の物理挙動は簡略化されており、実車との検証はしていません。')}</li>
            <li>{t('Rules and fines are a simplified reference for education, not legal advice.', 'ルールと反則金は教育用の簡略化した参考情報で、法的助言ではありません。')}</li>
            <li>{t('Force feedback for steering wheels is not available in web browsers.', 'ブラウザではハンドルのフォースフィードバックは使えません。')}</li>
          </ul>
        </Section>

        <Section id="conditions" title={t('12. Time, weather and lighting', '12. 時間帯・天気・照明')}>
          <p>
            {t(
              'Choose morning, day, afternoon, dusk or night, and clear, rain, snow or fog, in the garage (Conditions) or during free practice with T and Y. The sun moves with the time of day; the evening sky shows the first stars.',
              'ガレージの「条件」または自由練習中の T / Y キーで、朝・昼・午後・夕方・夜、晴れ・雨・雪・霧を選べます。太陽の位置は時間帯で変わり、夕方には一番星が見えます。',
            )}
          </p>
          <ul className="list-disc space-y-1 pl-5">
            <li>{t('How dark (dusk and night): from a bright moonlit evening to a pitch-dark night.', '暗さ（夕方・夜）：明るい月夜から真っ暗な夜まで。')}</li>
            <li>
              {t(
                'Street lighting (dusk and night): off, dim, standard or bright. Lamps light pools of the road that fade with distance, with darker gaps between them, as on a real street.',
                '街路灯（夕方・夜）：消灯・暗め・標準・明るめ。実際の道路のように、灯りの下だけが照らされ、距離とともに暗くなり、灯りの間は暗くなります。',
              )}
            </li>
            <li>
              {t(
                'Rain / snow / fog strength. Rain and snow lower tyre grip (wet ≈ 72 %, heavy snow ≈ 28 % of dry). A caution chip shows “Slippery road” or “Icy road”, and a SKID, ABS or Wheelspin lamp lights when the car slides, leaving tyre marks.',
                '雨・雪・霧の強さ。雨と雪ではタイヤのグリップが下がります（濡れた路面で約72%、大雪で約28%）。「滑りやすい路面」「凍結・積雪路面」の注意表示が出て、車が滑ると SKID・ABS・ホイールスピンのランプが点灯し、タイヤ痕が残ります。',
              )}
            </li>
          </ul>
        </Section>

        <Section id="lights" title={t('13. Lights, indicators and safety checks', '13. ライト・合図・安全確認')}>
          <ul className="list-disc space-y-1 pl-5">
            <li>
              {t(
                'Headlights start off. Press L to switch them (and the tail lamps) on or off, and K for high beam. At night, at late dusk, in fog or in heavy rain or snow you must use them: driving without is 無灯火 (1 point, ¥6,000). Dip the high beam when a car comes the other way.',
                'ライトは消えた状態で始まります。L キーで前照灯と尾灯のオン・オフ、K キーでハイビーム。夜間・日没後・霧・大雨や大雪のときは点灯が必要で、つけずに走ると無灯火（1点・6,000円）です。対向車が来たらロービームに切り替えましょう。',
              )}
            </li>
            <li>
              {t(
                'The indicator lamps at the bottom of the screen show their keys: Q left, E right. If you start turning without signalling, a reminder appears; a turn or lane change without a signal is 合図不履行 (1 point, ¥6,000) in free drives and missions, and a deduction in lessons.',
                '画面下のウインカー表示にキーが書かれています：Q 左、E 右。合図を出さずに曲がり始めると注意が表示され、合図なしの右左折・進路変更は自由走行やミッションでは合図不履行（1点・6,000円）、教習では減点です。',
              )}
            </li>
            <li>
              {t(
                'Safety checks (目視): before a left turn, glance over your left shoulder for bikes (巻き込み確認, hold Z); before a lane change, look toward that side (Z or X). Lessons score these checks.',
                '安全確認（目視）：左折の前に左後方の自転車を確認（巻き込み確認、Z 長押し）、進路変更の前はその方向を確認（Z または X）。教習ではこの確認も採点されます。',
              )}
            </li>
            <li>{t('Weather and darkness advice appears when a drive starts and when conditions change. Tips and violations show as small notices on the left, out of your view of the road.', '運転開始時と条件が変わったときに、天候や暗さに応じた注意が表示されます。注意と違反は、道路の見通しを妨げないよう画面左に小さく表示されます。')}</li>
            <li>
              {t(
                'Pedestrians also cross Main Road east by the footbridge (歩道橋) and come down onto the far pavement: people on the bridge are above the road and do not stop traffic. Pavements are wide and clear, so on a bicycle you can ride slowly past walkers without leaving the pavement.',
                '大通り東では、歩道橋で道路を渡り、反対側の歩道へ下りる歩行者もいます。歩道橋の上の人は車道の上にいるので、車を止めることはありません。歩道は広く障害物がないので、自転車なら歩道のまま歩行者の横を徐行で通れます。',
              )}
            </li>
            <li>
              {t(
                'Push-button crossings (押しボタン式信号): on Main Road and Central Street, pedestrians press a button to cross. Their signal stays green for cars until then. When someone presses it ahead of you, a notice tells you the light will turn red: stop at the line and wait until they have crossed. Going through on red is 信号無視.',
                '押しボタン式信号：大通りと中央通りの横断歩道では、歩行者がボタンを押して渡ります。押されるまで車側は青のままです。前方で押されると「まもなく赤になります」と表示されるので、停止線で止まり、歩行者が渡り終えるまで待ちましょう。赤で進むと信号無視です。',
              )}
            </li>
            <li>
              {t(
                'Gearbox: in the garage, choose Automatic (AT) or Manual (MT). With AT the dashboard shows P R N D; the , and . keys step between R, N and D, and holding S at a stop still selects reverse. With MT the dashboard shows the gear (R, N, 1–6) and a rev counter: press . to shift up and , to shift down. ▲ means "shift up now", ▼ means "shift down". The clutch works by itself, so the car never stalls, and a downshift that would over-rev the engine is refused. In N (neutral) the engine is disconnected: the car rolls and the accelerator only revs the engine.',
                'ギア：ガレージでオートマ（AT）かマニュアル（MT）を選びます。AT ではメーターに P R N D が表示され、「,」と「.」キーで R・N・D を切り替えます（停止中に S を長押ししてもバックに入ります）。MT ではギア（R、N、1〜6）と回転計が表示され、「.」でシフトアップ、「,」でシフトダウンします。▲はシフトアップ、▼はシフトダウンの合図です。クラッチは自動なのでエンストしません。回転が上がりすぎるシフトダウンは受け付けません。N（ニュートラル）ではエンジンが切り離され、車は惰性で進み、アクセルは空ぶかしになります。',
              )}
            </li>
            <li>
              {t(
                'Rear camera: press O (or the number 0) to switch it on or off. It shows only while reversing.',
                'バックモニター：O キー（または数字の 0）でオン / オフ。後退中だけ表示されます。',
              )}
            </li>
            <li>
              {t(
                'Around town you will find office towers on the main roads, a general hospital, bank branches with ATM corners and green public phone booths (公衆電話) by shops and convenience stores.',
                '町には大通り沿いのオフィスビル、総合病院、ATM コーナーのある銀行、商店やコンビニのそばの緑の公衆電話があります。',
              )}
            </li>
          </ul>
        </Section>

        <Section id="wheel" title={t('14. Steering wheels and pedals', '14. ハンドルとペダル')}>
          <p>
            {t(
              'Traffic and pedestrians: in the garage under Conditions, switch other cars and pedestrians on or off, and when on, slide between Low, Medium and High.',
              '交通量と歩行者：ガレージの「条件」で他の車と歩行者をオン / オフでき、オンのときは「少ない・ふつう・多い」をスライダーで選べます。',
            )}
          </p>
          <ol className="list-decimal space-y-1 pl-5">
            <li>{t('Plug the wheel into USB and the pedals into the wheel; connect its power supply.', 'ハンドルをUSBに、ペダルをハンドル本体に接続し、電源をつなぎます。')}</li>
            <li>
              {t(
                'In the maker’s software (Logitech G HUB, Thrustmaster Control Panel, Fanatec App, MOZA Pit House, Simagic SimPro) set rotation to 900° and use PC mode.',
                'メーカーのソフト（Logitech G HUB、Thrustmaster Control Panel、Fanatec App、MOZA Pit House、Simagic SimPro）で回転角を 900° にし、PC モードで使います。',
              )}
            </li>
            <li>{t('Open MICHI in Chrome or Edge and press any button on the wheel so the browser can see it.', 'Chrome または Edge で MICHI を開き、ハンドルのボタンを押してブラウザーに認識させます。')}</li>
            <li>
              {t(
                'Garage → Settings → Controls: known wheels (Logitech G29 / G920 / G923 / G PRO and older models, Thrustmaster, Fanatec, MOZA, Simagic, Cammus, HORI, PXN, pedal sets, gamepads) are recognised and ready at once; a message says so. Any other wheel, or to change a button: press “Set up wheel & pedals” and do what the screen says (turn the wheel, press each pedal, choose the buttons).',
                'ガレージ →「設定」→「操作」：対応機種（Logitech G29 / G920 / G923 / G PRO と旧機種、Thrustmaster、Fanatec、MOZA、Simagic、Cammus、HORI、PXN、ペダル単体、ゲームパッド）は自動で認識され、すぐ使えます（画面に表示されます）。その他の機種やボタンの変更は「ハンドルとペダルを設定」を押し、画面の案内どおりにハンドルを回し、ペダルを踏み、ボタンを選びます。',
              )}
            </li>
          </ol>
          <p>
            {t('If the driver is missing or a console wheel is not in PC mode, MICHI tells you what to install or change. Not detected? Press a wheel button, re-plug the cable, and close other apps that use the wheel. Force feedback is not available in browsers.', 'ドライバーがない場合やPCモードでない場合は、必要な操作を画面でお知らせします。認識しないときは、ハンドルのボタンを押す・ケーブルを差し直す・ハンドルを使う他のアプリを閉じる、を試してください。ブラウザーではフォースフィードバックは使えません。')}
          </p>
        </Section>

        <Section id="research" title={t('15. Collecting research data', '15. 研究データの収集')}>
          <ol className="list-decimal space-y-1 pl-5">
            <li>{t('Before each drive, open “Research (optional)” on the Start step and enter a participant code (not a name), a condition and notes.', '各走行の前に、「スタート」画面の「研究用（任意）」を開き、参加者コード（氏名ではなく）・条件・メモを入力します。')}</li>
            <li>{t('Set the conditions you are testing (time of day, darkness, street lighting, weather and strength).', 'テストする条件（時間帯・暗さ・街路灯・天気と強さ）を設定します。')}</li>
            <li>{t('Run the drive, then end it from the pause menu. Each finished drive adds one row to the session log in this browser.', '走行し、一時停止メニューから終了します。終了した走行ごとに、このブラウザのセッションログへ1行追加されます。')}</li>
            <li>
              {t(
                'On the results page, download “All sessions CSV” (one row per drive: participant, condition, settings and every summary measure) and the “Codebook”, which explains every column and its unit. Per-drive telemetry (20 Hz), events, summary and metadata are there too.',
                '結果ページで「全セッション CSV」（1走行1行：参加者・条件・設定・全集計値）と、各列と単位を説明した「コードブック」をダウンロードします。走行ごとのテレメトリ（20 Hz）・イベント・集計・メタデータもあります。',
              )}
            </li>
          </ol>
          <p>
            {t(
              'Lighting-related columns include darkness, street_lights, headlights, road_friction and road_illuminance_lx. The illuminance is an estimate from an inverse-square street-lamp model plus a sky term — useful for comparing conditions, not a photometric measurement of the screen.',
              '照明関連の列には darkness・street_lights・headlights・road_friction・road_illuminance_lx があります。照度は街路灯の逆二乗モデルと天空光から推定した値で、条件の比較には使えますが、画面の測光値ではありません。',
            )}
          </p>
        </Section>
        <Section id="bikes" title={t('16. Riding a bicycle or a motorbike', '16. 自転車・バイクに乗る')}>
          <p>
            {t(
              'In the Vehicle step choose the Motorbikes or Bicycles tab. The controls are the same as for a car: W / ↑ to pedal or accelerate, S / ↓ to brake, A / D to steer, L for the lamp. Motorbikes use Q / E for indicators; bicycles have no indicators. Hold U for the horn, or the bell on a bicycle.',
              '「乗り物」でバイクまたは自転車のタブを選びます。操作は車と同じ：W / ↑ でこぐ・加速、S / ↓ でブレーキ、A / D でハンドル、L でライト。バイクは Q / E でウインカー（自転車にはありません）。U 長押しでクラクション（自転車はベル）。',
            )}
          </p>
          <Shot src="../features/vehicle-picker.jpg" alt={t('Vehicle tabs', '乗り物のタブ')} caption={t('Three tabs: Cars, Motorbikes and Bicycles. The note under the tabs sums up the rules for that kind.', '自動車・バイク・自転車の3つのタブ。タブの下にその乗り物のルールの要点が出ます。')} />
          <ul className="list-disc space-y-1 pl-5">
            <li>{t('Bicycle: ride on the left of the road. You may ride on the pavement only slowly (about walking pace), on the roadway side, giving way to pedestrians — over ~10 km/h for 3 s is a ¥3,000 blue ticket. Signals and 止まれ apply; fines but no points.', '自転車：車道の左側を走行。歩道は徐行（歩く速さ程度）・車道寄り・歩行者優先のときのみ可。約10 km/h超が3秒続くと青切符（3,000円）。信号・止まれも守ります（反則金のみ・点数なし）。')}</li>
            <li>{t('50 cc scooter (原付): 30 km/h is your limit on every road, even where the sign says 50. No riding on the pavement.', '50cc原付：標識が50でも、どの道路でも最高30 km/h。歩道は走行禁止。')}</li>
            <li>{t('250 cc motorcycle, 1000 cc sports bike and 1300 cc cruiser: the same limits and points as a car, with slightly lower fines. The big bikes (大型二輪) are much faster and heavier — brake early.', '250ccバイク・1000ccスポーツ・1300ccクルーザー：制限速度と点数は車と同じ。反則金は少し安くなります。大型二輪はずっと速く重いので、早めにブレーキを。')}</li>
            <li>{t('Electric-assist bicycle (電動アシスト自転車): the same rules as a bicycle. The motor doubles your effort up to 10 km/h and fades out by 24 km/h. Watch the 🔋 gauge under the speed: it turns amber at 20 %. When it is empty you can recharge, pedal on without assist, or end the ride. Stop and press J (or tap the gauge) at any time to swap the battery in about 4 s.', '電動アシスト自転車：ルールは自転車と同じ。10 km/hまでは力を2倍に、24 km/hでゼロに。速度の下の🔋表示に注意（20%で黄色）。空になったら充電・アシストなし・終了を選べます。いつでも止まって J（または表示をタップ）で約4秒でバッテリー交換。')}</li>
          </ul>
          <p>
            {t(
              "Press C until you reach the rider's view: you see your hands on the grips, the dash or the e-bike assist display, and on motorbikes the two bar mirrors showing the traffic behind you live. Two-wheelers steer by leaning, so the faster you go the less the bars turn — turn in early and smoothly.",
              'C を押してライダー視点に切り替えると、グリップを握る手、メーターまたは電動アシストの表示、バイクでは後ろの交通がリアルタイムに映る左右のミラーが見えます。二輪車は車体を傾けて曲がるので、速いほどハンドルの切れ角が小さくなります。早めになめらかに曲がりましょう。',
            )}
          </p>
          <Shot src="../features/motorbike-rider-view.jpg" alt={t("Rider's view", 'ライダー視点')} caption={t("The rider's view on the 1000 cc sports bike: the mirrors show the car behind.", '1000ccスポーツバイクのライダー視点：ミラーに後続車が映ります。')} />
          <Shot src="../features/heavy-bikes.jpg" alt={t('Big motorbikes', '大型バイク')} caption={t('The Motorbikes tab with the 1000 cc sports bike selected; the 1300 cruiser is next to it.', '1000ccスポーツを選んだバイクのタブ。隣は1300ccクルーザー。')} />
          <Shot src="../features/ebike-ride.jpg" alt={t('E-bike battery gauge', '電動アシストのバッテリー表示')} caption={t('The e-bike battery gauge (bottom right) at 16 %, with the assist working.', '電動アシストのバッテリー表示（右下）：残り16%、補助中。')} />
          <Shot src="../features/bicycle-ride.jpg" alt={t('Riding the bicycle', '自転車で走行')} caption={t('Riding the city bicycle. The rider leans into turns and pedals; first person (C) shows the handlebars and basket.', 'ママチャリで走行。カーブでは車体を傾け、ペダルをこぎます。一人称視点（C）ではハンドルとかごが見えます。')} />
        </Section>

        <Section id="people" title={t('17. Pedestrians, cyclists and motorbikes around you', '17. 周りの歩行者・自転車・バイク')}>
          <p>
            {t(
              'Whatever you drive, the town is a mix of cars, cyclists, scooters and motorbikes. Cyclists may be on the pavement, on the strip outside the white line or in the lane — give them room when you pass (keep a safe gap or slow down). Watch for them on your left when you turn left.',
              '何に乗っていても、街には車・自転車・原付・バイクが混在しています。自転車は歩道・白線の外側・車線内を走ります。追い越すときは十分な間隔をとるか減速を。左折時は左側の自転車の巻き込みに注意。',
            )}
          </p>
          <Shot src="../features/ai-cyclists.jpg" alt={t('An AI cyclist ahead', '前を走るAIの自転車')} caption={t('An AI cyclist near the kerb on the main road.', '大通りの路肩寄りを走るAIの自転車。')} />
          <p>
            {t(
              'Pedestrians are children, teenagers, adults and older people, women and men, and they behave differently: older people walk slowly and wait for long gaps; teenagers are the least patient and the most likely to cross on red; children can run out at unsignalised crossings; people on their phones start late. See the Features page for the full table.',
              '歩行者は子ども・10代・大人・高齢者、女性・男性で、行動が違います。高齢者はゆっくり歩き、長い間隔を待つ。10代は待てず赤で渡りやすい。子どもは信号のない横断歩道で飛び出すことも。スマホを見ている人は歩き出しが遅れます。詳しくは「機能」ページの表を参照。',
            )}{' '}
            <Link to="/features#pedestrians" className="text-accent underline">
              {t('Features → pedestrians', '機能 → 歩行者')}
            </Link>
          </p>
          <Shot src="../features/pedestrians.jpg" alt={t('Pedestrians on the pavement', '歩道の歩行者')} caption={t('Pedestrians of different ages and genders on the pavement.', '年齢・性別の異なる歩道の歩行者。')} />
        </Section>

        <Section id="offline" title={t('18. Slow or stuck? Run MICHI on your own computer', '18. 重い・止まる場合：自分のPCで動かす')}>
          <p>
            {t(
              'The online version downloads the whole 3-D town to your browser, so a slow connection or an older computer can make it lag. You can run exactly the same game on your own computer instead — once installed, it needs no internet.',
              'オンライン版は3Dの街をまるごとブラウザに読み込むため、回線や古いPCでは重くなることがあります。同じゲームを自分のPCで動かせます（インストール後はインターネット不要）。',
            )}
          </p>
          <p>
            <Link to="/downloads" className="font-semibold text-accent underline">
              {t('Get the game for Windows or Mac →', 'Windows・Mac用のゲーム →')}
            </Link>
          </p>
        </Section>
        <Section id="test" title={t('19. Test my driving (score and grade)', '19. 運転技能チェック（スコアと評価）')}>
          <ol className="list-decimal space-y-1 pl-5">
            <li>{t('Place: choose the driving school or the town.', '場所：教習所か街を選びます。')}</li>
            <li>{t('What to do: choose “Test my driving”, then 2 minutes or 5 minutes.', 'やること：「運転技能チェック」を選び、2分か5分を選びます。')}</li>
            <li>{t('Vehicle: any car, motorbike or bicycle — you are tested on the rules for that vehicle.', '乗り物：車・バイク・自転車のどれでも。その乗り物のルールで判定されます。')}</li>
            <li>{t('Press “Start the test”. You start somewhere random and get a random goal: drive to a place (a building or a roadside point), or — in a car — drive there and park in a marked bay (parallel parking, reversing into a garage, or a town car park). A 5-minute test is a longer trip with one or two stops on the way.', '「テスト開始」を押します。出発地はランダムで、課題もランダムに決まります：目的地（建物や路肩）まで走る、または車なら到着して枠内に駐車（縦列駐車・方向変換・街の駐車場）。5分テストは経由地のある長いルートです。')}</li>
            <li>{t('Follow the route on the map and the beacon. The panel at the top shows the time left, your score, your mistakes and the next stop with its distance. The test ends when you reach the goal (or park neatly), or when the time runs out.', '地図のルートと目印に従って走ります。上部に残り時間・スコア・ミス・次の目的地と距離が表示されます。目的地に着く（またはきれいに駐車する）か、時間切れで終了します。')}</li>
          </ol>
          <Shot src="../features/test-drive.jpg" alt={t('Test panel', 'テストの表示')} caption={t('The test panel: 4:56 left, score 100, no mistakes yet.', 'テストの表示：残り4:56、スコア100、ミスなし。')} />
          <p>
            {t(
              'You start with 100 points. Violations cost 5, 10 or 20 points by severity, hitting a pedestrian 35, another vehicle 15, an object 8; near misses, no indicator, no shoulder check, tailgating, harsh braking and skids cost a few points each. Not reaching the goal costs up to 30 points (by how much of the route was left); reaching the car park but not parking inside the lines costs 15. Parking is judged too: too many shunts, off centre, at an angle, slow, or driving into a 方向変換 garage forwards. If the vehicle is wrecked the score is at most 25; if the police stop you, at most 15. 80 or more means you could handle that vehicle in Japan.',
              '持ち点は100点。違反は重さにより5・10・20点、歩行者との接触35点、車両15点、物8点。歩行者への接近・合図なし・確認なし・車間距離不足・急ブレーキ・スリップは数点ずつ。目的地に着けないと残りのルートに応じて最大30点、駐車場に着いても枠内に止められないと15点の減点。駐車も評価されます：切り返しが多い・中心からずれている・斜め・時間がかかる・方向変換で前進のまま入れる。車両が大破すると最高25点、警察に止められると最高15点。80点以上なら、その乗り物で日本を走れるレベルです。',
            )}
          </p>
          <Shot src="../features/test-result.jpg" alt={t('Test result', 'テスト結果')} caption={t('The result: score, grade, verdict and where the points were lost.', '結果：スコア・評価・判定・減点の内訳。')} />
          <p>
            {t(
              'The result also scores seven skills — traffic rules, speed control, signalling and checks, vehicle control, hazards, reaching the goal and parking — and gives tips to improve for each kind of mistake. “⬇ PDF report” downloads a 3-page report: score and skills, your route on a map with the goal and every mistake (with times), and what you did well plus how to improve. “New random test” gives a new start and goal.',
              '結果では、交通ルール・速度・合図と確認・車両操作・危険予測・目的地への到着・駐車の7つのスキルも採点し、ミスの種類ごとに上達のアドバイスを表示します。「⬇ PDF レポート」で3ページのレポート（スコアとスキル、目的地とミスの場所・時刻を示したルート地図、良かった点と上達のアドバイス）をダウンロードできます。「新しいテスト」で出発地と目的地が変わります。',
            )}
          </p>
        </Section>

        <Section id="signals" title={t('20. Signals, right-turn arrows and push buttons', '20. 信号・右折矢印・押しボタン')}>
          <p>
            {t(
              'At the main junctions the signal has a green arrow unit under the lamps. After yellow, the main light turns red and the right arrow (→) lights for a few seconds: if you are waiting to turn right you may go now — but only right. Going straight while the main light is red is still running a red light.',
              '主要な交差点では信号の下に青矢印の灯器があります。黄色のあと赤になり、右矢印（→）が数秒点灯します。右折待ちならこのとき進めます（右折のみ）。主信号が赤のまま直進するのは信号無視です。',
            )}
          </p>
          <Shot src="../features/signal-arrow.jpg" alt={t('Right-turn arrow', '右折矢印')} caption={t('Red main light with the green right-turn arrow lit.', '赤の主信号と点灯した右折の青矢印。')} />
          <p>
            {t(
              'Pedestrian signals show a red standing figure (wait) and a green walking figure (go). Crossings marked 押ボタン式 only turn green after someone presses the yellow button on the pole, so pedestrians may wait there for a while.',
              '歩行者用信号は赤の立ち姿（待て）と青の歩く姿（進め）。「押ボタン式」の横断歩道は、柱の黄色いボタンが押されたときだけ青になるため、歩行者がしばらく待っていることがあります。',
            )}
          </p>
          <Shot src="../features/ped-signal-pushbutton.jpg" alt={t('Push-button pedestrian signal', '押しボタン式の歩行者用信号')} caption={t('Pedestrian signal with the 押ボタン式 plate and the yellow button box.', '「押ボタン式」の表示板と黄色い押しボタン箱。')} />
        </Section>

        <Section id="town-sites" title={t('21. Car parks and destinations', '21. 駐車場と目的地')}>
          <p>
            {t(
              'The town has a hospital, a university and the KURA WAREHOUSE store, each with a car park. AI cars indicate and slow down to turn in, and later reverse out of their bay and rejoin the road — expect slow cars and indicators near the gates, and leave them room. You can pick any of the three as a destination on the map.',
              '街には病院・大学・KURA WAREHOUSE 倉庫市場があり、それぞれ駐車場があります。AIの車は合図して減速しながら入り、しばらくすると区画からバックで出て道路に戻ります。入口付近では遅い車や合図に注意し、余裕を持って。3つとも地図で目的地に選べます。',
            )}
          </p>
          <Shot src="../features/hospital-parking.jpg" alt={t('Hospital car park', '病院の駐車場')} caption={t('Sakuragaoka General Hospital and its car park.', '桜ヶ丘総合病院と駐車場。')} />
        </Section>

        <Section id="download" title={t('22. Download and play without the internet', '22. ダウンロードしてインターネットなしで遊ぶ')}>
          <p>
            {t(
              'Install the game on Windows or Mac, or use the zip that needs no installation. The Download page lists what your computer needs and shows each step.',
              'Windows・Macにゲームをインストールするか、インストール不要のzipを使えます。必要な性能と手順はダウンロードページをご覧ください。',
            )}
          </p>
          <p>
            <Link to="/downloads" className="font-semibold text-accent underline">
              {t('Go to Downloads →', 'ダウンロードページへ →')}
            </Link>
          </p>
        </Section>
        <Section id="models" title={t('23. Vehicles you can drive', '23. 運転できる乗り物')}>
          <p>
            {t(
              'Most cars, motorbikes and two of the bicycles are realistic 3D models of real Japanese vehicles — a Prius, a Crown taxi, a Wagon R, a Carry kei truck, an Alphard, a Vino scooter, a Ninja and a Hayabusa — used by you and by the AI traffic, and parked along the streets. The original ママチャリ and e-bike are still there: the Bicycles tab has both the originals and the new Momo Step-through and Share E-Bike, and the AI cyclists ride a mix of all of them. Each car turns and steers its own wheels, tyre and rim together, about their true centre; the brakes and wheel arches stay still.',
              '車・バイクの多くと自転車2台は、実在する日本の乗り物の3Dモデルです（プリウス、クラウン タクシー、ワゴンR、キャリイ、アルファード、ビーノ、ニンジャ、ハヤブサ）。自分の車にも、AIの交通や路上駐車の車にも使われています。従来のママチャリと電動アシスト自転車もそのまま選べ、自転車のタブには新しい「もも シティサイクル」と「シェアサイクル 電動アシスト」も加わりました。AIの自転車はこれらを混ぜて走ります。車のタイヤとホイールは正しい中心で一体で回り、ブレーキとホイールアーチは動きません。',
            )}
          </p>
          <p>
            {t(
              'From the driver’s seat every car has its own dashboard with the navigation screen on top of the dash or set into it, framed side windows with tinted glass, and your arms in a jacket reaching to the wheel. On a motorbike you see your gloved hands and riding-jacket sleeves; on a bicycle, bare forearms in a short-sleeved top.',
              '運転席からは、ダッシュボード上またははめ込みのナビ画面、枠と色付きガラスのある側面の窓、ハンドルに伸びるジャケットの腕が見えます。バイクではグローブとライディングジャケットの袖、自転車では半袖から出た腕が見えます。',
            )}
          </p>
          <VehicleGallery />
          <ModelMakers />
        </Section>
    </ContentsLayout>
  );
}

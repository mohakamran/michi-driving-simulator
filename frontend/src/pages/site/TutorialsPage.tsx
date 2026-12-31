import { Link } from 'react-router-dom';
import { useT } from '../../i18n';
import { ContentsLayout, Figure, Section, Step, Table, Tip, type Contents } from './SiteLayout';

const A = 'font-semibold text-accent underline underline-offset-4';
const K = ({ children }: { children: string }) => <kbd className="rounded-md border border-b-[3px] border-line bg-raised px-2 py-0.5 font-mono text-sm font-semibold whitespace-nowrap text-ink">{children}</kbd>;

/** One job per section, from the first drive to analysing an experiment. */
export function TutorialsPage() {
  const t = useT();
  const contents: Contents = [
    [
      t('First hours', 'はじめの一歩'),
      [
        ['first-drive', t('Your first drive', 'はじめての運転')],
        ['lesson', t('Pass your first lesson', '最初の教習に合格する')],
        ['left', t('Turn left safely', '安全に左折する')],
        ['right', t('Turn right across traffic', '右折する')],
      ],
    ],
    [
      t('Skills', '運転技術'),
      [
        ['hill', t('Start on a hill', '坂道で発進する')],
        ['rail', t('Cross a railway', '踏切を渡る')],
        ['park', t('Reverse into a parking bay', 'バックで駐車する')],
        ['manual', t('Drive a manual car', 'マニュアル車を運転する')],
        ['night', t('Drive at night and in rain', '夜と雨の運転')],
      ],
    ],
    [
      t('Going further', 'もっと楽しむ'),
      [
        ['wheel', t('Connect a steering wheel', 'ハンドルをつなぐ')],
      ],
    ],
    [
      t('Teaching', '授業'),
      [
        ['class', t('Use MICHI in a class', '授業で使う')],
      ],
    ],
  ];
  const guide = (to: string, en: string, ja: string) => (
    <Link to={to} className={A}>
      {t(en, ja)}
    </Link>
  );
  return (
    <ContentsLayout
      image="/img/hero/day.jpg"
      title={t('Tutorials', 'チュートリアル')}
      intro={t('Short lessons with one job each. Start at the top if you have never driven in MICHI, or jump to what you need.', '1つずつ身につける短い解説です。初めての方は上から順に、慣れた方は必要なところからどうぞ。')}
      contents={contents}
    >
      <Section id="first-drive" title={t('Your first drive', 'はじめての運転')}>
        <p>{t('About 5 minutes. You will drive around the quiet school course with nobody scoring you.', '約5分。採点なしで、静かな教習コースを走ります。')}</p>
        <Step n={1} title={t('Open the menu', 'メニューを開く')}>
          <p>{t('Choose “Free drive”, then the map “Driving school”.', '「自由運転」を選び、マップは「教習所」にします。')}</p>
        </Step>
        <Step n={2} title={t('Take an easy car', '運転しやすい車を選ぶ')}>
          <p>{t('Sakura Hatch with the automatic gearbox (AT) is the easiest. Leave the conditions on Day and Clear.', 'オートマ（AT）の「サクラ ハッチ」が最も簡単です。条件は「昼・晴れ」のままにします。')}</p>
          <Figure src="/img/game/garage.jpg" alt={t('Choosing a vehicle', '乗り物を選ぶ画面')} />
        </Step>
        <Step n={3} title={t('Move off and stop', '発進と停止')}>
          <p>
            <K>W</K> {t('accelerates,', 'で加速、')} <K>S</K> {t('brakes,', 'でブレーキ、')} <K>A</K> <K>D</K> {t('steer. Tap instead of holding: small inputs keep the car calm. Practise stopping gently three times.', 'でハンドル。押し続けずに軽く押すと、車が落ち着きます。やさしく止まる練習を3回しましょう。')}
          </p>
        </Step>
        <Step n={4} title={t('Look around', 'まわりを見る')}>
          <p>
            {t('Hold', '左は')} <K>Z</K> {t('to look left and', '、右は')} <K>X</K> {t('to look right.', 'を押して見ます。')} <K>C</K> {t('changes the camera: from the driver’s seat you judge distances as in a real car.', 'で視点を切り替えます。運転席からの視点では、本物の車と同じように距離をつかめます。')}
          </p>
        </Step>
        <Step n={5} title={t('Finish', '終わる')}>
          <p>
            <K>Esc</K> {t('opens the pause menu, where you can see your result. Stuck somewhere?', 'で一時停止。ここで結果を見られます。動けなくなったら')} <K>R</K> {t('puts the car back on the road.', 'で道路に戻ります。')}
          </p>
        </Step>
      </Section>

      <Section id="lesson" title={t('Pass your first lesson', '最初の教習に合格する')}>
        <p>{t('The first lesson, “Getting in and moving off”, starts parked with the engine off. The instructor lists eight steps.', '最初の教習「乗車・発進の手順」は、エンジンが止まった駐車状態から始まります。教官が8つの手順を示します。')}</p>
        <Table
          head={[t('Step', '手順'), t('Key', 'キー'), t('Why', '理由')]}
          rows={[
            [t('Look left, right and over both shoulders', '左右と両肩越しに確認'), <><K>Z</K> <K>X</K> <K>G</K> <K>G + X</K></>, t('A child or a bicycle may be beside the car', '車のそばに子どもや自転車がいることがあります')],
            [t('Fasten the seatbelt', 'シートベルトを締める'), <K>F</K>, t('Required by law on every seat', '全席で着用が義務です')],
            [t('Hold the brake', 'ブレーキを踏んだまま'), <K>S</K>, t('The car cannot creep while you start it', '始動時に動き出さないように')],
            [t('Start the engine', 'エンジンをかける'), <K>I</K>, ''],
            [t('Shift from P to D', 'PからDへ'), <K>Shift</K>, ''],
            [t('Release the parking brake', 'サイドブレーキを戻す'), <K>Space</K>, ''],
            [t('Signal right and look over your right shoulder', '右に合図し、右後方を確認'), <><K>E</K> <K>X</K></>, t('You are joining the traffic from the kerb', '路肩から車の流れに入るため')],
            [t('Release the brake and pull away', 'ブレーキを離して発進'), <K>W</K>, t('Gently: the pull-away is judged too', 'ゆっくり。発進のしかたも評価されます')],
          ]}
        />
        <Figure src="/img/game/startup.jpg" alt={t('The start-up checklist', '発進手順のチェックリスト')} caption={t('Do the steps in order: one done too early counts as a mistake.', '順番どおりに。先に行うとミスになります。')} />
        <Tip>{t('A few small mistakes are allowed, but no habit: the same mistake three times means taking the lesson again.', '小さなミスは少しなら大丈夫ですが、「くせ」は不合格です。同じミスを3回すると、もう一度です。')}</Tip>
        <p>{guide('/docs#lessons', 'How lessons are judged', '教習の評価について')}</p>
      </Section>

      <Section id="left" title={t('Turn left safely', '安全に左折する')}>
        <p>{t('In Japan you drive on the left, so a left turn is the short one. The danger is a bicycle coming up between you and the kerb (巻き込み).', '左側通行の日本では、左折は小回りです。危険なのは、車と路肩の間を進んでくる自転車です（巻き込み）。')}</p>
        <ol className="list-decimal space-y-2 pl-6">
          <li>{t('30 m before the corner, signal left (Q).', '30 m手前で左に合図（Q）。')}</li>
          <li>{t('Move close to the left edge, so that no bicycle fits beside you.', '自転車が入れないように、左に寄せます。')}</li>
          <li>{t('Glance over your left shoulder (hold G).', '左後方を確認（G 長押し）。')}</li>
          <li>{t('Slow to walking pace before the corner, not in it.', '曲がる前に徐行まで減速します（曲がりながらではなく）。')}</li>
          <li>{t('People on the crossing go first. Stop and wait if anybody is about to cross.', '横断歩道は歩行者優先。渡ろうとする人がいれば止まって待ちます。')}</li>
          <li>{t('Finish in the left lane. The signal switches itself off.', '左の車線に入ります。合図は自動で戻ります。')}</li>
        </ol>
      </Section>

      <Section id="right" title={t('Turn right across traffic', '右折する')}>
        <ol className="list-decimal space-y-2 pl-6">
          <li>{t('Signal right (E) 30 m ahead, look over your right shoulder and move towards the centre line.', '30 m手前で右に合図（E）、右後方を確認し、中央線に寄せます。')}</li>
          <li>{t('On green, go forward to just before the centre of the junction and wait there with the wheels straight.', '青で交差点の中心の手前まで進み、ハンドルをまっすぐにして待ちます。')}</li>
          <li>{t('Oncoming cars going straight or left go first. If you are not sure that the gap is long enough, it is not.', '直進・左折の対向車が優先です。迷うすき間なら、行きません。')}</li>
          <li>{t('Look at the crossing you are turning into before you go: people walk there on the same green.', '曲がる先の横断歩道を見てから進みます。歩行者も同じ青で渡っています。')}</li>
          <li>{t('Turn into the left side of the road.', '曲がった先でも左側へ入ります。')}</li>
        </ol>
        <Figure src="/img/features/signal-arrow.jpg" alt={t('A signal with a green arrow', '矢印信号')} caption={t('With a red light and a green arrow, you may go only in the direction of the arrow.', '赤でも青い矢印が出ているときは、その方向にだけ進めます。')} />
      </Section>

      <Section id="hill" title={t('Start on a hill', '坂道で発進する')}>
        <p>{t('The aim is not to roll back. The parking brake holds the car while your foot changes pedals.', '後ろに下がらないことが目標です。ペダルを踏みかえる間、サイドブレーキが車を支えます。')}</p>
        <ol className="list-decimal space-y-2 pl-6">
          <li>{t('Stop on the slope and keep the brake pressed (S).', '坂の途中で止まり、ブレーキを踏んだままにします（S）。')}</li>
          <li>{t('Hold the parking brake (Space) and let go of the brake pedal.', 'サイドブレーキ（スペース）をかけたまま、ブレーキペダルを離します。')}</li>
          <li>{t('Press the accelerator (W) until the car wants to move.', '車が進もうとするまでアクセル（W）を踏みます。')}</li>
          <li>{t('Let go of the parking brake: the car climbs straight away.', 'サイドブレーキを戻すと、そのまま登り始めます。')}</li>
        </ol>
      </Section>

      <Section id="rail" title={t('Cross a railway', '踏切を渡る')}>
        <p>{t('In Japan every driver stops before a level crossing, even when the gate is up and nothing is coming.', '日本では、遮断機が上がっていて列車が来ていなくても、踏切の手前で必ず一時停止します。')}</p>
        <ol className="list-decimal space-y-2 pl-6">
          <li>{t('Stop completely before the line.', '停止線の手前で完全に止まります。')}</li>
          <li>{t('Look left (Z) and right (X), and listen for the bell.', '左（Z）と右（X）を見て、警報音を聞きます。')}</li>
          <li>{t('Go only if there is room for your whole car on the other side.', '向こう側に自分の車が入る空きがあるときだけ進みます。')}</li>
          <li>{t('Cross without changing gear.', '途中で変速せずに渡ります。')}</li>
        </ol>
        <Figure src="/img/maps/countryside.jpg" alt={t('A level crossing in the countryside map', '田舎マップの踏切')} />
      </Section>

      <Section id="park" title={t('Reverse into a parking bay', 'バックで駐車する')}>
        <p>{t('Choose Lessons, then the challenge “Lv 2 · Reverse into a garage”. You may try as often as you like.', '「教習」から、チャレンジ「Lv 2」（車庫入れ）を選びます。何度でも練習できます。')}</p>
        <ol className="list-decimal space-y-2 pl-6">
          <li>{t('Drive past the bay and stop with your rear just beyond it.', '枠を通り過ぎ、車の後ろが枠を少し越えたところで止まります。')}</li>
          <li>{t('Look all round. Then hold S: after a moment the car backs up. Press P for the parking camera.', '周囲を確認し、S を押し続けると少しして後退が始まります。P で駐車用バックカメラが映ります。')}</li>
          <li>{t('Steer towards the side you want the rear to go. Move slowly and turn the wheel early.', '車の後ろを向けたい側にハンドルを切ります。ゆっくり動き、早めに切ります。')}</li>
          <li>{t('When the car is parallel to the lines, straighten the wheel and roll back.', '線と平行になったらハンドルをまっすぐに戻し、下がります。')}</li>
          <li>{t('Crooked? Pull forward and correct. That is what good drivers do.', '曲がっていたら前に出て直します。上手な人ほど切り返します。')}</li>
        </ol>
        <Tip>{t('Tilt the mirrors down in the pause menu to see the lines beside your rear wheels.', '一時停止メニューでミラーを下に向けると、後輪のそばの線が見えます。')}</Tip>
      </Section>

      <Section id="manual" title={t('Drive a manual car', 'マニュアル車を運転する')}>
        <ol className="list-decimal space-y-2 pl-6">
          <li>{t('When you choose your vehicle, set the gearbox to Manual.', '乗り物を選ぶ画面で、変速を「マニュアル（MT）」にします。')}</li>
          <li>{t('Press . to go from neutral into first, and W to pull away. The clutch works by itself, so the car never stalls. Want the real thing? Options → Driving → Clutch gives you the pedal (or Shift), and an engine that can stall.', '「.」でニュートラルから1速に入れ、W で発進。クラッチは自動なので、エンストしません。本格的に操作したいときは「設定」→「運転」→「クラッチ操作」で、ペダル（または Shift）を自分で使えます。エンストもします。')}</li>
          <li>{t('Shift up with . at about 2,500 rpm: ▲ beside the gear shows the moment.', '約2,500回転で「.」を押してシフトアップ。ギアの横の▲が目安です。')}</li>
          <li>{t('Slowing down, shift down with , when ▼ appears. A shift that would over-rev the engine is refused.', '減速したら、▼が出たときに「,」でシフトダウン。回転が上がりすぎる操作は受け付けません。')}</li>
        </ol>
      </Section>

      <Section id="night" title={t('Drive at night and in rain', '夜と雨の運転')}>
        <Table
          head={[t('Condition', '条件'), t('What changes', '変わること'), t('What to do', 'すること')]}
          rows={[
            [t('Night', '夜'), t('People in dark clothes appear late', '暗い服の人に気づくのが遅れます'), t('Lights on (L). High beam (K) on empty roads; dip it for others.', 'ライト点灯（L）。空いた道はハイビーム（K）、相手がいれば下向きに。')],
            [t('Rain', '雨'), t('Grip falls to about 72 % of a dry road', 'グリップは乾いた路面の約72%'), t('Double your distance; brake early and softly.', '車間距離を2倍に。早めにやさしくブレーキ。')],
            [t('Snow', '雪'), t('Grip falls to about 48 % in light snow and 28 % in heavy snow', 'グリップは弱い雪で約48%、大雪で約28%'), t('Everything slowly. If the car slides, steer gently where you want to go and ease off.', '操作はすべてゆっくり。滑ったら、行きたい方向へ軽くハンドルを切り、足を緩めます。')],
            [t('Fog', '霧'), t('You see only a short stretch', '先が少ししか見えません'), t('Low beam, and a speed at which you can stop within what you see.', 'ロービームで、見える範囲で止まれる速度に。')],
          ]}
        />
        <p>{t('In a free drive, T changes the time of day and Y the weather while you drive, so you can feel the difference on the same corner.', '自由運転では、走行中に T で時間帯、Y で天気を変えられます。同じカーブで違いを体験できます。')}</p>
      </Section>

      <Section id="wheel" title={t('Connect a steering wheel', 'ハンドルをつなぐ')}>
        <ol className="list-decimal space-y-2 pl-6">
          <li>{t('Install the maker’s driver, plug in the wheel, its pedals and its power supply, and set it to PC mode.', 'メーカーのドライバーを入れ、ハンドル・ペダル・電源をつなぎ、PCモードにします。')}</li>
          <li>{t('Set the rotation to 900° in the maker’s software.', 'メーカーのソフトで回転角を900°にします。')}</li>
          <li>{t('Open MICHI. A message says that the wheel is recognised.', 'MICHI を開くと、認識されたことが表示されます。')}</li>
          <li>{t('Another model? Options → Steering wheel, and follow the four steps.', '別の機種は「設定」→「ハンドル」で、4つの手順に従います。')}</li>
        </ol>
        <p>
          {t('Force feedback is not available. ', 'フォースフィードバックには対応していません。')}
          {guide('/docs#wheel', 'Supported wheels', '対応機種')}
        </p>
      </Section>

      <Section id="class" title={t('Use MICHI in a class', '授業で使う')}>
        <Table
          head={[t('Minutes', '時間（分）'), t('Activity', '活動')]}
          rows={[
            ['0–10', t('Everybody opens the game and takes the first lesson.', '全員がゲームを開き、最初の教習を受けます。')],
            ['10–20', t('The rules in the guide: signals, right of way, level crossings.', 'ガイドのルール：信号・優先・踏切。')],
            ['20–35', t('A free drive in the town. Everybody opens “See your result” at the end.', '街で自由運転。最後に全員が「結果を見る」を開きます。')],
            ['35–45', t('In pairs: which faults cost most money, and what would have happened on a real road?', '2人組で：一番お金が減ったのは何か。本当の道路なら何が起きたか。')],
          ]}
        />
        <p>{t('On slow school networks, install the game beforehand. It needs no internet afterwards.', '学校の回線が遅いときは、事前にゲームを入れておきます。そのあとはインターネット不要です。')} {guide('/downloads', 'Download', 'ダウンロード')}</p>
      </Section>
    </ContentsLayout>
  );
}

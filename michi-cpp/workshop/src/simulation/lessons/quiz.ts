import type { LessonDef, Say } from './lessons';

/**
 * 学科: true-or-false questions, as in the real written tests. Three belong to each lesson; the two tests
 * draw ten from all lessons before them. To add one: append a row [ja, en, answer, why (ja), why (en)].
 */
export interface QuizItem {
  q: Say;
  answer: boolean;
  why: Say;
}
type Row = [string, string, boolean, string, string];

const ROWS: Record<string, Row[]> = {
  'getting-started': [
    ['後部座席の人も、シートベルトを締めなければならない。', 'People in the back seats must wear seatbelts too.', true, '日本では、すべての座席でシートベルトの着用が義務です。', 'In Japan seatbelts are compulsory in every seat.'],
    ['発進するときは、右の合図を出せば、目で後ろを確認しなくてよい。', 'When moving off, a right signal is enough: you need not look behind.', false, 'ミラーに映らない死角があるため、必ず目でも確認します。', 'Mirrors have blind spots, so always look over your shoulder as well.'],
    ['6歳未満の子どもを乗せるときは、チャイルドシートを使わなければならない。', 'Children under six must travel in a child seat.', true, '6歳未満はチャイルドシートの使用が義務です。', 'A child seat is compulsory for children under six.'],
  ],
  speed: [
    ['標識のない一般道路（中央線あり）の自動車の最高速度は、時速60キロである。', 'On an ordinary road with a centre line and no sign, the limit for cars is 60 km/h.', true, '標識がなければ法定速度の60キロです。中央線などのない道は、2026年9月から30キロです。', 'With no sign it is the statutory 60 km/h. Roads without a centre line have been 30 km/h since September 2026.'],
    ['速度が2倍になると、制動距離も2倍になる。', 'At twice the speed, the braking distance is twice as long.', false, '制動距離は速度の二乗に比例し、2倍の速度では約4倍です。', 'Braking distance grows with the square of the speed: about four times.'],
    ['停止距離とは、空走距離と制動距離を合わせたものである。', 'Stopping distance is the reaction distance plus the braking distance.', true, 'ブレーキを踏むまでに進む空走距離も含まれます。', 'It includes the distance covered before you press the brake.'],
  ],
  loop: [
    ['カーブでは、曲がりながら強くブレーキをかけるとよい。', 'In a corner you should brake hard while turning.', false, 'カーブの手前の直線で減速します。曲がりながらの急ブレーキは横すべりの原因です。', 'Slow down on the straight before it. Hard braking while turning can make the car slide.'],
    ['自動車は、道路の左側を通行する。', 'Vehicles keep to the left side of the road.', true, '日本は左側通行です。', 'Japan drives on the left.'],
    ['カーブで外側に引っぱられる力は、速度が高いほど大きくなる。', 'The outward pull in a corner is stronger at higher speed.', true, '遠心力は速度の二乗に比例します。', 'It grows with the square of the speed.'],
  ],
  basics: [
    ['左折の合図は、交差点の30メートル手前で出す。', 'Signal a left turn 30 m before the junction.', true, '右折・左折の合図は、30メートル手前の地点からです。', 'Turn signals start 30 m before the junction.'],
    ['黄色の信号は「注意して進め」という意味である。', 'A yellow light means “proceed with caution”.', false, '黄色は原則「止まれ」です。安全に止まれないときだけ進めます。', 'Yellow means stop, unless you are too close to stop safely.'],
    ['左折するときは、自転車などの巻き込みに注意する。', 'When turning left, watch for bicycles between you and the kerb.', true, 'あらかじめ左に寄り、左後ろを目で確認します。', 'Move to the left early and look over your left shoulder.'],
    ['片側2車線の道路から右折するときは、右側の車線から曲がる。', 'On a road with two lanes each way, turn right from the right lane.', true, 'あらかじめ中央線に寄ります。', 'Move towards the centre line early.'],
    ['優先道路に出るときは、優先道路の車の進行を妨げてはならない。', 'When you come out onto a priority road, you must not hinder the traffic on it.', true, '徐行し、必要なら止まって待ちます。', 'Go dead slow, and wait if you must.'],
  ],
  intersections: [
    ['右折するときは、対向して直進する車を先に通す。', 'When turning right, let oncoming traffic going straight pass first.', true, '右折車は、直進車と左折車の進行を妨げてはいけません。', 'Right-turning vehicles must not hinder those going straight or turning left.'],
    ['赤信号でも、右向きの青矢印が出ていれば右折できる。', 'On red, you may turn right when a green right arrow is lit.', true, '矢印の方向にだけ進めます。', 'You may go, but only in the direction of the arrow.'],
    ['赤信号でも、左折なら一時停止すれば進んでよい。', 'You may turn left on red after stopping.', false, '日本では赤信号での左折はできません（青矢印や専用の標示板がある場合を除く）。', 'In Japan you may not, unless a green arrow or a special left-turn board allows it.'],
    ['前方の交通が混雑していて交差点の中で止まるおそれがあるときは、青信号でも進入してはならない。', 'If traffic ahead is so full that you might stop inside the junction, you must not enter even on green.', true, '交差点等進入禁止の違反になります。', 'It is the offence of blocking a junction.'],
    ['歩車分離式の信号では、車の信号がすべて赤の間に歩行者が渡る。', 'At a “scramble” signal, people cross while every car signal is red.', true, '自分の横の歩行者信号が青でも、車の信号は赤です。', 'The walkers’ green beside you is not for you.'],
    ['赤信号で左・直進の青矢印が出ているとき、右折してもよい。', 'On red with green arrows for left and ahead, you may also turn right.', false, '矢印の方向にしか進めません。', 'You may go only where an arrow points.'],
  ],
  hill: [
    ['上り坂の頂上付近は、追い越し禁止である。', 'Overtaking is forbidden near the top of a hill.', true, '対向車が見えないためです。', 'You cannot see oncoming cars there.'],
    ['坂道で停止中の車のすぐ後ろに止まっても問題ない。', 'It is fine to stop right behind a car on a slope.', false, '前の車が後退することがあるので、間隔をあけます。', 'The car in front may roll back, so leave a gap.'],
    ['長い下り坂では、エンジンブレーキを使う。', 'On a long descent, use engine braking.', true, 'フットブレーキばかり使うと、熱で効かなくなることがあります。', 'Using only the foot brake can overheat it until it fades.'],
  ],
  rail: [
    ['踏切では、遮断機が上がっていれば、止まらずに通過してよい。', 'If the barrier is up, you may cross a level crossing without stopping.', false, '必ず直前で一時停止し、目と耳で確認します（踏切用の信号が青の場合を除く）。', 'You must stop first and check with eyes and ears (unless a crossing signal is green).'],
    ['警報機が鳴り始めたら、踏切に入ってはならない。', 'Once the alarm sounds you must not enter the crossing.', true, '遮断機が下りる前でも入ってはいけません。', 'Not even before the barrier comes down.'],
    ['踏切の向こう側が渋滞していても、踏切に入ってよい。', 'You may enter the crossing even if traffic is queuing on the far side.', false, '踏切の中で止まるおそれがあるときは入れません。', 'Never enter if you might have to stop on the tracks.'],
    ['踏切の中で車が動かなくなったら、まず非常ボタンを押して列車に知らせる。', 'If your car breaks down on a level crossing, first press the emergency button to warn the train.', true, '非常ボタンや発炎筒で、列車に危険を知らせます。', 'Warn the train with the emergency button or a flare.'],
    ['遮断機に閉じ込められたら、車で遮断棒を押して出る。', 'If the barriers close with you inside, push the bar with your car and drive out.', true, '遮断棒は、車で押すと外側に開くように作られています。', 'The bar is made to give way outwards.'],
    ['遮断機のない踏切では、止まらなくてよい。', 'You need not stop at a level crossing without a barrier.', false, 'どの踏切でも、直前で一時停止します。', 'You stop right before every level crossing.'],
  ],
  curve: [
    ['ハンドルは、急に大きく切るほうが安全である。', 'It is safer to turn the wheel suddenly and far.', false, '早めに少しずつ切ると、車が安定します。', 'Early, small movements keep the car stable.'],
    ['運転中は、近くだけでなく遠くも見る。', 'While driving, look far ahead as well as close by.', true, '遠くを見ると、進路が安定し、危険に早く気づけます。', 'Looking far ahead steadies your line and shows hazards early.'],
    ['運転中に、手に持った携帯電話を見てはならない。', 'You must not look at a phone held in your hand while driving.', true, '違反は厳しく罰せられます。', 'It is an offence with heavy penalties.'],
  ],
  scurve: [
    ['内輪差とは、前輪と後輪が通る道すじの差である。', 'The “inner wheel difference” is the gap between the paths of front and rear wheels.', true, '後輪は前輪より内側を通ります。', 'The rear wheels run inside the front ones.'],
    ['狭い道では、速度を落とすほど安全に曲がれる。', 'On a narrow road, going slower makes turning safer.', true, '修正する時間ができます。', 'It gives you time to correct.'],
    ['脱輪しそうになっても、止まってはいけない。', 'Even if a wheel is about to leave the road, you must not stop.', false, '止まって、少し戻ってやり直せば大丈夫です。', 'Stop, go back a little and try again.'],
  ],
  crank: [
    ['大きな車ほど、内輪差は大きくなる。', 'The longer the vehicle, the larger the inner wheel difference.', true, 'トラックやバスの左側には近づかないようにします。', 'Stay away from the left side of trucks and buses.'],
    ['見通しの悪い曲がり角では、徐行する。', 'At a blind corner, go dead slow.', true, '徐行とは、すぐに止まれる速度のことです。', '“Dead slow” means a speed at which you can stop at once.'],
    ['徐行とは、時速30キロ以下で走ることである。', '“Dead slow” (徐行) means driving at 30 km/h or less.', false, 'すぐに停止できる速度で、おおむね時速10キロ以下とされます。', 'It means able to stop at once, roughly 10 km/h or less.'],
  ],
  'review-1': [
    ['「止まれ」では、停止線の直前で、タイヤが完全に止まるまで停止する。', 'At 止まれ you must stop completely just before the line.', true, 'ゆっくり進むだけでは一時不停止の違反です。', 'Rolling slowly past is an offence.'],
    ['救急車が近づいてきたら、交差点の中で止まる。', 'If an ambulance approaches, stop inside the junction.', false, '交差点を避けて、道路の左側に寄って一時停止します。', 'Keep clear of the junction, pull over to the left and stop.'],
    ['お酒を少しだけ飲んだときは、運転してもよい。', 'After just a little alcohol you may drive.', false, '量にかかわらず、お酒を飲んだら運転してはいけません。', 'Never drive after drinking, whatever the amount.'],
  ],
  'road-1': [
    ['前の車とは、前の車が急に止まっても追突しない距離をあける。', 'Keep far enough back that you will not hit the car in front if it stops suddenly.', true, '目安は2秒以上です。', 'At least two seconds is a good guide.'],
    ['片側2車線の道路では、ふつう左側の車線を走る。', 'On a road with two lanes each way, you normally use the left lane.', true, '右側の車線は、追い越しや右折のために空けておきます。', 'The right lane is for overtaking and turning right.'],
    ['黄色の中央線は、追い越しのためにはみ出してもよい。', 'You may cross a yellow centre line to overtake.', false, '黄色の実線は、追い越しのための右側はみ出しが禁止です。', 'A solid yellow line forbids crossing it to overtake.'],
    ['自転車の横を通るときは、1メートル以上あけるか徐行する。', 'When passing a bicycle, leave a metre or more, or go dead slow.', true, '2026年4月から、間隔をあけない追い抜きは反則金の対象です。', 'Since April 2026 passing too close is fined.'],
    ['前の車の発進をうながすために、クラクションを鳴らしてもよい。', 'You may use the horn to make the car in front move off.', false, '警笛は、危険をさけるときと標識のある場所だけで使います。', 'Only to avoid danger, or where a sign says so.'],
  ],
  'road-2': [
    ['進路変更の合図は、変更しようとする約3秒前に出す。', 'Signal about three seconds before changing lane.', true, '右左折は30メートル手前、進路変更は約3秒前です。', 'Turns: 30 m before. Lane changes: about 3 seconds before.'],
    ['ミラーに車が映っていなければ、目での確認はいらない。', 'If no car shows in the mirror, you need not look over your shoulder.', false, '斜め後ろは死角になります。', 'There is a blind spot diagonally behind you.'],
    ['バスが発進の合図を出したら、原則として発進を妨げてはならない。', 'When a bus signals to pull out, you must normally let it go.', true, '急ブレーキや急ハンドルが必要な場合を除きます。', 'Unless you would have to brake or swerve sharply.'],
    ['故障車をよけるために中央線をこえるときは、対向車を先に行かせる。', 'When you cross the centre line to go round a broken-down car, let oncoming traffic go first.', true, '障害物のある側の車が待ちます。', 'The side with the obstacle waits.'],
    ['赤色灯をつけた緊急自動車が近づいたら、左に寄って止まる。', 'When an emergency vehicle with red lights comes near, pull over to the left and stop.', true, '交差点では、交差点を避けて止まります。', 'Near a junction, keep out of the junction.'],
  ],
  'road-3': [
    ['信号のない横断歩道で渡ろうとする人がいたら、一時停止する。', 'If someone wants to cross at a zebra crossing without signals, you must stop.', true, '歩行者が優先です。', 'People crossing have priority.'],
    ['横断歩道の手前30メートル以内は、追い越し禁止である。', 'Overtaking is forbidden within 30 m before a zebra crossing.', true, '横断歩道とその手前30メートル以内は、追い越しも追い抜きも禁止です。', 'On the crossing and within 30 m before it, you may not pass another vehicle.'],
    ['右折待ちのときは、交差点の中心のすぐ内側で待つ。', 'Waiting to turn right, stay just inside the centre of the junction.', true, 'ハンドルはまっすぐのままにしておくと、追突されても対向車線に出ません。', 'Keep the wheels straight, so that a bump from behind does not push you into oncoming traffic.'],
  ],
  'road-4': [
    ['スクールバスが止まって子どもが乗り降りしているときは、徐行して安全を確かめる。', 'When a school bus has stopped and children are getting on or off, go dead slow and check.', true, '子どもが飛び出すことがあります。', 'A child may run out.'],
    ['「止まれ」の標識では、誰もいなければ止まらなくてよい。', 'At a 止まれ sign you need not stop when nobody is there.', false, 'いつでも一時停止が必要です。', 'You must always stop.'],
    ['ゾーン30の区域では、時速30キロを超えてはならない。', 'In a Zone 30 area you must not exceed 30 km/h.', true, '生活道路の歩行者を守るための規制です。', 'It protects people on residential streets.'],
  ],
  parallel: [
    ['消火栓から5メートル以内は、駐車禁止である。', 'Parking is forbidden within 5 m of a fire hydrant.', true, '消防活動の妨げになるためです。', 'It would hinder firefighters.'],
    ['横断歩道から5メートル以内に停車してよい。', 'You may stop within 5 m of a zebra crossing.', false, '横断歩道とその前後5メートル以内は駐停車禁止です。', 'No stopping on it or within 5 m either side.'],
    ['道路に駐車するときは、左側に寄せて止める。', 'When parking on a road, stop along the left side.', true, 'ほかの交通の妨げにならないようにします。', 'So that you do not get in the way of others.'],
    ['車を離れてすぐに運転できない状態にすることは、駐車にあたる。', 'Leaving the car so that you cannot drive it at once counts as parking.', true, '短い時間でも放置駐車になります。', 'Even for a short time it is illegally parked.'],
  ],
  garage: [
    ['後退するときは、後ろを直接目で見て確認する。', 'When reversing, look behind you with your own eyes.', true, 'バックモニターだけでは見えない場所があります。', 'A camera does not show everything.'],
    ['車を離れるときは、エンジンを切り、ドアをロックする。', 'When you leave the car, stop the engine and lock the doors.', true, '盗難や事故を防ぐためです。', 'It prevents theft and accidents.'],
    ['ドアを開けるときは、後ろの確認をしなくてよい。', 'You need not check behind before opening the door.', false, '自転車やバイクがぶつかる事故が起きます。', 'Bicycles and motorbikes are hit by opened doors.'],
  ],
  emergency: [
    ['ABSのついた車では、急ブレーキのときペダルを強く踏み続ける。', 'With ABS, keep pressing the pedal hard in an emergency stop.', true, 'ABSがタイヤのロックを防ぎます。', 'ABS keeps the wheels from locking.'],
    ['疲れていると、空走距離は長くなる。', 'When you are tired, the reaction distance gets longer.', true, '危険に気づくのが遅れるためです。', 'You notice danger later.'],
    ['危険がなくても、急ブレーキはいつでもかけてよい。', 'You may brake hard at any time, even without danger.', false, '危険を避けるときのほかは、急ブレーキは禁止です。', 'Hard braking is only allowed to avoid danger.'],
    ['人を死傷させる事故を起こしたら、すぐに止まって救護し、警察に知らせる。', 'After an accident with an injury you must stop at once, help, and call the police.', true, '逃げると、ひき逃げとして重い刑事罰を受けます。', 'Leaving is hit and run, a serious crime.'],
  ],
  'road-night': [
    ['夜間は、対向車とすれ違うとき、ロービームに切り替える。', 'At night, dip your lights when you meet an oncoming car.', true, '相手がまぶしくて見えなくなるのを防ぎます。', 'So that you do not dazzle the other driver.'],
    ['自分の車と対向車のライトで、間の歩行者が見えなくなることがある。', 'Between your lights and those of an oncoming car, a person can become invisible.', true, 'これを「蒸発現象」といいます。', 'This is called the glare “evaporation” effect.'],
    ['夜間でも、街灯があれば無灯火で走ってよい。', 'At night you may drive without lights if there are street lamps.', false, '日没から日の出まで、必ずライトをつけます。', 'Lights are compulsory from sunset to sunrise.'],
  ],
  'road-rain': [
    ['雨の日は、停止距離が長くなる。', 'In rain, the stopping distance is longer.', true, '路面がすべりやすくなるためです。', 'The road is more slippery.'],
    ['ハイドロプレーニングとは、タイヤが水の膜に浮く現象である。', 'Hydroplaning means the tyres float on a film of water.', true, '高速ほど起こりやすく、ハンドルもブレーキも効かなくなります。', 'It happens at higher speed, and neither steering nor brakes work.'],
    ['水たまりで歩行者に泥をはねても、違反にはならない。', 'Splashing people with a puddle is not an offence.', false, '泥はね運転は違反です。徐行などをして避けます。', 'It is an offence. Slow right down.'],
  ],
};

const item = (r: Row): QuizItem => ({ q: { ja: r[0], en: r[1] }, answer: r[2], why: { ja: r[3], en: r[4] } });

/** Every question of a lesson; the game picks some of them. */
export const allFor = (id: string): QuizItem[] => (ROWS[id] ?? []).map(item);

/** The questions for one run of a lesson; `random` (0–1) shuffles a test's draw. */
export function quizFor(def: LessonDef, lessons: LessonDef[], random: () => number = Math.random): QuizItem[] {
  if (!def.quiz) return [];
  if (ROWS[def.id]) return ROWS[def.id].slice(0, def.quiz).map(item);
  const pool = lessons.slice(0, lessons.indexOf(def)).flatMap((l) => ROWS[l.id] ?? []);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, def.quiz).map(item);
}

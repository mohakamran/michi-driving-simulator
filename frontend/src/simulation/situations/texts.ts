import type { SituationKind, SituationOutcome } from './SituationSystem';

/** What each road situation is called, what to do when it appears, and what is said afterwards. */
export interface SituationText {
  icon: string;
  en: string;
  ja: string;
  start: { en: string; ja: string };
  good: { en: string; ja: string };
  bad: { en: string; ja: string };
}

export const SITUATION_TEXT: Record<SituationKind, SituationText> = {
  roadworks: {
    icon: '🚧', en: 'Roadworks', ja: '道路工事',
    start: { en: 'Roadworks ahead. Slow down, check behind you, signal right and pass when nothing is coming.', ja: 'この先、道路工事。減速して後方を確認し、右の合図。対向車がいなければ通過します。' },
    good: { en: 'Well done: you passed the roadworks slowly and with room to spare.', ja: 'よくできました。工事区間をゆっくり、間隔をあけて通過しました。' },
    bad: { en: 'Pass roadworks at 30 to 40 km/h and keep clear of the cones.', ja: '工事区間は30〜40km/hで、コーンから離れて通りましょう。' },
  },
  breakdown: {
    icon: '⚠', en: 'Broken-down car', ja: '故障車',
    start: { en: 'A car has broken down ahead: hazard lights and a red triangle. Slow down; someone may step out.', ja: 'この先に故障車（ハザードと三角停止板）。減速し、人の飛び出しにも注意しましょう。' },
    good: { en: 'Well done: you gave the broken-down car plenty of room.', ja: 'よくできました。故障車との間隔を十分にとりました。' },
    bad: { en: 'Pass a stopped car slowly, at least a metre away: a door may open.', ja: '止まっている車の横は、1m以上あけてゆっくり通りましょう。ドアが開くこともあります。' },
  },
  cargo: {
    icon: '📦', en: 'Fallen cargo', ja: '落下物',
    start: { en: 'Boxes on the road ahead. Brake early, check behind you and go round them.', ja: 'この先に落下物。早めにブレーキ、後方を確認してよけましょう。' },
    good: { en: 'Well done: you saw the boxes early and went round them.', ja: 'よくできました。落下物に早く気づき、よけました。' },
    bad: { en: 'Look far ahead, so you can slow down before something on the road.', ja: '遠くまで見て、落下物の前で十分に減速しましょう。' },
  },
  slippery: {
    icon: '💧', en: 'Slippery road', ja: 'すべりやすい路面',
    start: { en: 'Slippery patch ahead. Slow down before it, then no braking and no sharp steering on it.', ja: 'この先、路面がすべります。手前で減速し、上では急ブレーキも急ハンドルもしないこと。' },
    good: { en: 'Well done: slow and steady over the slippery patch.', ja: 'よくできました。すべりやすい路面を落ち着いて通過しました。' },
    bad: { en: 'Slow down before a slippery patch, not on it.', ja: 'すべりやすい場所では、手前で減速しましょう。' },
  },
  child: {
    icon: '🧒', en: 'Child running out', ja: '子どもの飛び出し',
    start: { en: 'A child! Brake!', ja: '子ども！ブレーキ！' },
    good: { en: 'Well done. Where a ball rolls out, a child follows.', ja: 'よく止まりました。ボールの後には子どもが出てきます。' },
    bad: { en: 'Slow down when children are near the road, with your foot over the brake.', ja: '道路の近くに子どもがいたら減速し、ブレーキの用意をしましょう。' },
  },
  lead_brake: {
    icon: '🛑', en: 'Sudden braking ahead', ja: '前の車の急ブレーキ',
    start: { en: 'The vehicle ahead is braking hard!', ja: '前の車が急ブレーキ！' },
    good: { en: 'Well done: your following distance gave you time to stop.', ja: 'よくできました。車間距離のおかげで止まれました。' },
    bad: { en: 'Stay at least two seconds behind the vehicle in front.', ja: '前の車とは2秒以上あけましょう。' },
  },
  animal: {
    icon: '🦌', en: 'Animal on the road', ja: '動物の飛び出し',
    start: { en: 'An animal! Brake in a straight line, do not swerve.', ja: '動物！ハンドルを切らず、まっすぐブレーキ！' },
    good: { en: 'Well done: you braked without swerving. Another may follow.', ja: 'よくできました。急ハンドルをせずに止まれました。もう1頭出てくることもあります。' },
    bad: { en: 'It ran off with a fright. At dusk and near woods, drive more slowly.', ja: '動物は驚いて逃げていきました。夕方や森の近くでは、速度を落としましょう。' },
  },
  ambulance: {
    icon: '🚑', en: 'Ambulance behind', ja: '救急車の接近',
    start: { en: 'An ambulance is coming from behind. Signal left, pull over to the left and stop. Not inside a junction.', ja: '後ろから救急車。左の合図を出し、左に寄って止まりましょう。交差点の中では止まらないこと。' },
    good: { en: 'Well done: the ambulance got past. Look behind you before you move off.', ja: 'よくできました。救急車が通れました。後方を確認してから発進しましょう。' },
    bad: { en: 'You held up the ambulance. When you hear a siren, move left and stop.', ja: '救急車の進路をふさぎました。サイレンが聞こえたら、左に寄って止まりましょう。' },
  },
};

/** The line shown when it is over. */
export const outcomeText = (kind: SituationKind, outcome: SituationOutcome) => (outcome === 'good' ? SITUATION_TEXT[kind].good : SITUATION_TEXT[kind].bad);

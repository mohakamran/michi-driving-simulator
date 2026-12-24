/**
 * Analysis of a finished "Test my driving" run: a score per skill area, speed figures from the
 * telemetry, the driver's strengths and concrete suggestions to improve. Pure functions of the test
 * result and the recorded samples, so the result screen, the PDF report and tests all agree.
 */
import type { TelemetrySample } from '../telemetry/types';
import type { VehicleKind } from '../vehicles/params';
import type { TestMistake, TestResult } from './skillTest';

export type AreaId = 'rules' | 'speed' | 'observation' | 'control' | 'hazards' | 'navigation' | 'parking';

export interface SkillArea {
  id: AreaId;
  en: string;
  ja: string;
  /** 0..100. */
  score: number;
  /** Points lost in this area. */
  lost: number;
  noteEn: string;
  noteJa: string;
}

export interface Tip {
  en: string;
  ja: string;
  /** Points the related mistakes cost: the bigger, the more important. */
  weight: number;
}

export interface SpeedFacts {
  /** Share of moving time at or under the posted limit (0..1); null when no limit was posted. */
  withinLimit: number | null;
  /** Largest excess over the limit (km/h, 0 if never over). */
  maxOverKmh: number;
  averageKmh: number;
  topKmh: number;
  /** Share of moving time with gentle acceleration, braking and cornering (0..1). */
  smooth: number;
}

export interface TestAnalysis {
  areas: SkillArea[];
  speed: SpeedFacts;
  strengths: { en: string; ja: string }[];
  tips: Tip[];
}

const AREA_NAMES: Record<AreaId, [string, string]> = {
  rules: ['Traffic rules and signals', '交通ルール・信号'],
  speed: ['Speed control', '速度の管理'],
  observation: ['Signalling and checks', '合図・安全確認'],
  control: ['Vehicle control', '車両操作'],
  hazards: ['Hazards and other road users', '危険予測・他の交通への配慮'],
  navigation: ['Reaching the goal', '目的地への到着'],
  parking: ['Parking', '駐車'],
};

/** Which skill area each mistake key belongs to. */
export function areaOf(key: string): AreaId {
  if (key.startsWith('p:speeding') || key === 'speeding_start') return 'speed';
  if (key.startsWith('park_') || key === 'not_parked') return 'parking';
  if (key === 'goal_missed' || key === 'too_little') return 'navigation';
  if (['turn_without_signal', 'lane_change_without_signal', 'p:signal_failure', 'safety_check', 'p:dimming', 'high_beam_glare', 'p:no_lights', 'headlights_off_in_dark'].includes(key)) return 'observation';
  if (['hard_braking', 'skid_start', 'off_road_start', 'bump', 'hit_object', 'p:safe_driving'].includes(key)) return 'control';
  if (['hit_pedestrian', 'hit_vehicle', 'pedestrian_near_miss', 'tailgating_start', 'following_close', 'p:following_distance', 'p:injury_accident', 'p:pedestrian_obstruction', 'pedestrian_yield_violation'].includes(key)) return 'hazards';
  return 'rules';
}

type Advice = (kind: VehicleKind) => [string, string];

/** What to practise for each kind of mistake. */
const ADVICE: Record<string, Advice> = {
  'p:signal_disregard': () => ['Approach junctions ready to stop: when the light turns yellow and you can stop safely, stop. Never enter on red.', '交差点は止まれる速度で近づき、黄色で安全に止まれるときは止まりましょう。赤信号では絶対に進入しないこと。'],
  red_light_violation: () => ['Approach junctions ready to stop: when the light turns yellow and you can stop safely, stop. Never enter on red.', '交差点は止まれる速度で近づき、黄色で安全に止まれるときは止まりましょう。赤信号では絶対に進入しないこと。'],
  entered_on_yellow: () => ['Yellow means stop unless you are too close to stop safely. Ease off earlier when a light has been green for a while.', '黄色は「安全に止まれないとき以外は停止」です。青が長く続いている信号では早めにアクセルを緩めましょう。'],
  'p:stop_sign': () => ['At 止まれ come to a full stop (0 km/h) at the white line, then creep forward and look both ways.', '「止まれ」では停止線で完全に止まり（0 km/h）、少しずつ前に出て左右を確認しましょう。'],
  stop_sign_violation: () => ['At 止まれ come to a full stop (0 km/h) at the white line, then creep forward and look both ways.', '「止まれ」では停止線で完全に止まり（0 km/h）、少しずつ前に出て左右を確認しましょう。'],
  'p:railroad_stop': () => ['Always stop before a level crossing, look and listen both ways, then cross without changing gear.', '踏切の手前では必ず一時停止し、左右を目と耳で確認してから、ギアを変えずに渡りましょう。'],
  railroad_stop_violation: () => ['Always stop before a level crossing, look and listen both ways, then cross without changing gear.', '踏切の手前では必ず一時停止し、左右を目と耳で確認してから、ギアを変えずに渡りましょう。'],
  'p:pedestrian_obstruction': () => ['Pedestrians at or near a crossing always have priority: slow down early and stop before the crossing.', '横断歩道やその近くの歩行者が最優先です。早めに減速し、横断歩道の手前で止まりましょう。'],
  pedestrian_yield_violation: () => ['Pedestrians at or near a crossing always have priority: slow down early and stop before the crossing.', '横断歩道やその近くの歩行者が最優先です。早めに減速し、横断歩道の手前で止まりましょう。'],
  pedestrian_near_miss: () => ['Give pedestrians at least 1.5 m and slow to walking pace when passing close to them.', '歩行者の横は1.5 m以上あけ、近くを通るときは徐行しましょう。'],
  hit_pedestrian: () => ['Scan pavements and crossings well ahead, cover the brake near pedestrians and slow down in narrow streets.', '歩道や横断歩道を早めに確認し、歩行者の近くではブレーキに足を構え、狭い道では速度を落としましょう。'],
  'p:injury_accident': () => ['Scan pavements and crossings well ahead, cover the brake near pedestrians and slow down in narrow streets.', '歩道や横断歩道を早めに確認し、歩行者の近くではブレーキに足を構え、狭い道では速度を落としましょう。'],
  hit_vehicle: () => ['Keep a 2-second gap and check mirrors before slowing, turning or changing lane.', '車間距離は2秒以上あけ、減速・右左折・車線変更の前にミラーを確認しましょう。'],
  tailgating_start: () => ['Keep at least a 2-second gap: pick a fixed point and count "one, two" after the car ahead passes it.', '車間距離は2秒以上：前の車が目印を過ぎてから「いち、に」と数えましょう。'],
  following_close: () => ['Keep at least a 2-second gap: pick a fixed point and count "one, two" after the car ahead passes it.', '車間距離は2秒以上：前の車が目印を過ぎてから「いち、に」と数えましょう。'],
  'p:following_distance': () => ['Keep at least a 2-second gap: pick a fixed point and count "one, two" after the car ahead passes it.', '車間距離は2秒以上：前の車が目印を過ぎてから「いち、に」と数えましょう。'],
  turn_without_signal: () => ['Signal 30 m before every turn (about 3 seconds) and keep it on until you have turned.', '右左折の30 m手前（約3秒前）で合図を出し、曲がり終わるまで出し続けましょう。'],
  lane_change_without_signal: () => ['Signal 3 seconds before changing lane or pulling out, then check the mirror and blind spot.', '進路変更の3秒前に合図を出し、ミラーと死角を確認してから移りましょう。'],
  'p:signal_failure': () => ['Signal 30 m before every turn (about 3 seconds) and keep it on until you have turned.', '右左折の30 m手前（約3秒前）で合図を出し、曲がり終わるまで出し続けましょう。'],
  safety_check: (k) =>
    k === 'bicycle'
      ? ['Look over your shoulder before turning or moving out: cars and other bikes may be right behind you.', '曲がる前や進路を変える前は振り返って後ろを確認しましょう。すぐ後ろに車や自転車がいるかもしれません。']
      : ['Before every turn and lane change: mirror, signal, then a quick look over the shoulder (巻き込み確認) for bikes on your left.', '右左折・進路変更の前は「ミラー→合図→目視（巻き込み確認）」。左側の自転車やバイクに注意しましょう。'],
  wrong_side_start: () => ['Japan drives on the LEFT. After turning, aim for the left-hand lane; keep the centre line on your right.', '日本は左側通行です。曲がった後は左車線に入り、センターラインを右側に保ちましょう。'],
  'p:lane_division': () => ['Japan drives on the LEFT. After turning, aim for the left-hand lane; keep the centre line on your right.', '日本は左側通行です。曲がった後は左車線に入り、センターラインを右側に保ちましょう。'],
  off_road_start: () => ['Slow down before bends and junctions and look where you want to go, so you stay inside the lane.', 'カーブや交差点の前で減速し、進みたい方向を見ることで車線内を保ちましょう。'],
  'p:sidewalk_driving': () => ['Stay on the carriageway: pavements are for pedestrians.', '車道を走りましょう。歩道は歩行者のためのものです。'],
  'p:cycle_sidewalk': () => ['Ride on the left of the road. Use the pavement only where a sign allows it, slowly and giving way to pedestrians.', '自転車は車道の左側が原則です。歩道は標識で認められた所だけ、徐行して歩行者優先で。'],
  cycle_sidewalk_fast: () => ['On a pavement ride at walking pace (徐行) and give way to pedestrians.', '歩道では徐行し、歩行者を優先しましょう。'],
  hard_braking: () => ['Look further ahead and lift off the accelerator early so you can brake gently and in good time.', '遠くを見て早めにアクセルを戻し、余裕を持ってやさしくブレーキをかけましょう。'],
  skid_start: () => ['Brake and steer gently, especially in rain or snow, and slow down before the bend rather than in it.', '特に雨や雪の日は、ブレーキとハンドルをやさしく。カーブの中ではなく手前で減速しましょう。'],
  bump: () => ['Move slowly and check the corners of the vehicle near walls, poles and parked cars.', '壁・電柱・駐車車両の近くでは、ゆっくり動いて車体の角を確認しましょう。'],
  hit_object: () => ['Leave more room around poles, walls and kerbs; slow down before tight turns.', '電柱・壁・縁石との間隔を広めにとり、狭い曲がり角の前では減速しましょう。'],
  'p:safe_driving': () => ['Leave more room around poles, walls and kerbs; slow down before tight turns.', '電柱・壁・縁石との間隔を広めにとり、狭い曲がり角の前では減速しましょう。'],
  'p:no_lights': () => ['Turn the headlights on at dusk, in rain and in tunnels — being seen matters as much as seeing.', '夕方・雨・トンネルではライトを点けましょう。見えることと同じくらい、見られることが大切です。'],
  headlights_off_in_dark: () => ['Turn the headlights on at dusk, in rain and in tunnels — being seen matters as much as seeing.', '夕方・雨・トンネルではライトを点けましょう。見えることと同じくらい、見られることが大切です。'],
  'p:emergency_obstruction': () => ['When you hear a siren, signal left, move over and stop until the ambulance has passed, but never inside a junction.', 'サイレンが聞こえたら左の合図を出し、左に寄って止まり、緊急車両を通しましょう。交差点の中では止まりません。'],
  'p:dimming': () => ['Dip the high beam as soon as you see an oncoming vehicle or a car ahead.', '対向車や前の車が見えたら、すぐにハイビームを下げましょう。'],
  high_beam_glare: () => ['Dip the high beam as soon as you see an oncoming vehicle or a car ahead.', '対向車や前の車が見えたら、すぐにハイビームを下げましょう。'],
  goal_missed: () => ['Follow the route on the map and the arrow ahead; plan the next turn early so you are in the right lane in time.', '地図と前方の矢印に従い、次の曲がり角を早めに確認して、余裕を持って正しい車線に入りましょう。'],
  too_little: () => ['Drive the whole test: a few calm minutes of real driving show your skills best.', 'テスト時間中は走り続けましょう。落ち着いて実際に走ることで実力がわかります。'],
  not_parked: () => ['Practise parking in the driving-school Parking challenges: line up, reverse slowly, and use the mirrors and the corner poles.', '教習所の「駐車チャレンジ」で練習しましょう。位置を合わせ、ゆっくり後退し、ミラーとポールで確認します。'],
  park_shunts: () => ['Set up before reversing: stop with the rear wheels level with the bay edge, then turn fully and reverse slowly.', '後退の前に位置を決めましょう。後輪が枠の端に並んだ所で止まり、ハンドルをいっぱいに切ってゆっくり下がります。'],
  park_offset: () => ['Check both side mirrors at the end and stop with equal space to the lines on each side.', '最後に左右のミラーを見て、両側の線との間隔が同じになるように止めましょう。'],
  park_angle: () => ['Straighten the wheel before you stop so the car ends parallel to the lines.', '止まる前にハンドルを戻し、車体を線と平行にしましょう。'],
  park_slow: () => ['Practise the reference points for parking so you need fewer corrections and less time.', '駐車の目安（基準点）を覚えると、切り返しが減り短時間で止められます。'],
  park_direction: () => ['In 方向変換, drive past the garage, then reverse in so you can drive out forwards.', '方向変換では車庫を通り過ぎてから後退で入れ、前進で出られるようにします。'],
};

const speedAdvice: Advice = (k) =>
  k === 'bicycle'
    ? ['Keep your speed down, especially on pavements and near pedestrians.', '特に歩道や歩行者の近くでは速度を控えましょう。']
    : ['Check the speed limit signs (and the painted numbers on the road) and glance at the speedometer after every junction.', '速度標識と路面の数字を確認し、交差点を過ぎるたびに速度計を見ましょう。'];

export function adviceFor(key: string, kind: VehicleKind): [string, string] | null {
  if (key.startsWith('p:speeding') || key === 'speeding_start') return speedAdvice(kind);
  const a = ADVICE[key];
  return a ? a(kind) : null;
}

/** Speed figures from the telemetry samples (moving samples only). */
export function speedFacts(samples: readonly TelemetrySample[]): SpeedFacts {
  let moving = 0;
  let limited = 0;
  let within = 0;
  let smooth = 0;
  let maxOver = 0;
  let sum = 0;
  let top = 0;
  for (const s of samples) {
    if (s.speed_kmh < 3) continue;
    moving++;
    sum += s.speed_kmh;
    top = Math.max(top, s.speed_kmh);
    if (Math.abs(s.accel_long_mps2) <= 2 && Math.abs(s.accel_lat_mps2) <= 2.5) smooth++;
    if (s.speed_limit_kmh) {
      limited++;
      const over = s.speed_kmh - s.speed_limit_kmh;
      if (over <= 0.5) within++;
      maxOver = Math.max(maxOver, over);
    }
  }
  return {
    withinLimit: limited ? within / limited : null,
    maxOverKmh: Math.max(0, Math.round(maxOver)),
    averageKmh: moving ? sum / moving : 0,
    topKmh: top,
    smooth: moving ? smooth / moving : 1,
  };
}

export function analyseTest(r: TestResult, samples: readonly TelemetrySample[], kind: VehicleKind): TestAnalysis {
  const speed = speedFacts(samples);
  const lostIn = new Map<AreaId, TestMistake[]>();
  for (const m of r.mistakes) {
    const a = areaOf(m.key);
    lostIn.set(a, [...(lostIn.get(a) ?? []), m]);
  }
  const lost = (a: AreaId) => (lostIn.get(a) ?? []).reduce((s, m) => s + m.lost, 0);
  const fromLost = (a: AreaId) => Math.max(0, Math.min(100, Math.round(100 - 2.5 * lost(a))));
  const pct = (x: number) => `${Math.round(x * 100)}%`;

  const areas: SkillArea[] = [];
  const area = (id: AreaId, score: number, noteEn: string, noteJa: string) => {
    const [en, ja] = AREA_NAMES[id];
    areas.push({ id, en, ja, score: Math.max(0, Math.min(100, Math.round(score))), lost: lost(id), noteEn, noteJa });
  };
  const count = (a: AreaId) => (lostIn.get(a) ?? []).reduce((s, m) => s + m.count, 0);
  const noteFor = (a: AreaId, cleanEn: string, cleanJa: string): [string, string] => {
    const ms = lostIn.get(a) ?? [];
    if (!ms.length) return [cleanEn, cleanJa];
    const top = ms[0];
    return [`${count(a)} mistake${count(a) > 1 ? 's' : ''}; mainly: ${top.en.toLowerCase()}`, `ミス${count(a)}件（主に：${top.ja}）`];
  };

  area('rules', fromLost('rules'), ...noteFor('rules', 'Obeyed signals, stop signs and lane rules.', '信号・一時停止・通行区分を守りました。'));
  const speedScore = Math.min(fromLost('speed'), speed.withinLimit === null ? 100 : 40 + 60 * speed.withinLimit);
  area(
    'speed',
    speedScore,
    speed.withinLimit === null
      ? `Average ${speed.averageKmh.toFixed(0)} km/h, top ${speed.topKmh.toFixed(0)} km/h.`
      : `Within the limit ${pct(speed.withinLimit)} of the time; ${speed.maxOverKmh > 0 ? `up to ${speed.maxOverKmh} km/h over` : 'never over'}.`,
    speed.withinLimit === null
      ? `平均 ${speed.averageKmh.toFixed(0)} km/h・最高 ${speed.topKmh.toFixed(0)} km/h。`
      : `制限速度内の割合 ${pct(speed.withinLimit)}・${speed.maxOverKmh > 0 ? `最大 ${speed.maxOverKmh} km/h 超過` : '超過なし'}。`,
  );
  area('observation', fromLost('observation'), ...noteFor('observation', 'Signalled and checked before turning.', '曲がる前に合図と確認ができました。'));
  area(
    'control',
    Math.min(fromLost('control'), 50 + 50 * speed.smooth),
    ...(count('control')
      ? noteFor('control', '', '')
      : ([`Smooth driving ${pct(speed.smooth)} of the time.`, `なめらかな運転の割合 ${pct(speed.smooth)}。`] as [string, string])),
  );
  area('hazards', fromLost('hazards'), ...noteFor('hazards', 'No collisions or close calls; safe gaps.', '衝突・ヒヤリハットなし。車間距離も適切でした。'));
  const g = r.goal;
  if (g) {
    const done = g.reached ? 1 : 1 - Math.min(1, g.remainingM / Math.max(1, g.routeM));
    const t = (s: number) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
    const parkGoal = g.kind === 'park';
    area(
      'navigation',
      parkGoal && g.parking?.reachedBay ? 100 : 100 * done,
      g.reached
        ? `Reached ${g.en} in ${t(g.reachedAtS ?? 0)} (${Math.round(g.routeM)} m route).`
        : parkGoal && g.parking?.reachedBay
          ? `Reached the car park (${Math.round(g.routeM)} m route).`
          : `Covered ${pct(done)} of the ${Math.round(g.routeM)} m route.`,
      g.reached
        ? `${g.ja}に${t(g.reachedAtS ?? 0)}で到着（ルート ${Math.round(g.routeM)} m）。`
        : parkGoal && g.parking?.reachedBay
          ? `駐車場に到着（ルート ${Math.round(g.routeM)} m）。`
          : `ルート ${Math.round(g.routeM)} m のうち ${pct(done)} を走行。`,
    );
    if (parkGoal) {
      const p = g.parking;
      if (p?.parked)
        area(
          'parking',
          fromLost('parking'),
          `Parked in ${Math.round(p.timeS ?? 0)} s, ${p.shunts} direction change${p.shunts === 1 ? '' : 's'}, ${(p.offsetM ?? 0).toFixed(2)} m off centre, ${(p.angleDeg ?? 0).toFixed(0)}° to the lines.`,
          `${Math.round(p.timeS ?? 0)}秒で駐車・切り返し${p.shunts}回・中心から${(p.offsetM ?? 0).toFixed(2)} m・線に対して${(p.angleDeg ?? 0).toFixed(0)}°。`,
        );
      else area('parking', p?.reachedBay ? 25 : 0, p?.reachedBay ? 'Reached the bay but did not park inside the lines.' : 'Did not reach the car park.', p?.reachedBay ? '駐車枠まで来たが枠内に止められなかった。' : '駐車場に到着できなかった。');
    }
  }

  // Strengths: clean areas with something to show for them.
  const strengths: { en: string; ja: string }[] = [];
  const clean = (a: AreaId) => !lostIn.has(a);
  if (r.distanceM > 150) {
    if (clean('rules')) strengths.push({ en: 'Obeyed every signal, stop sign and level crossing.', ja: 'すべての信号・一時停止・踏切を守りました。' });
    if (clean('speed') && (speed.withinLimit ?? 1) > 0.95) strengths.push({ en: 'Kept to the speed limit.', ja: '制限速度を守りました。' });
    if (clean('observation')) strengths.push({ en: 'Signalled and checked before turning.', ja: '曲がる前に合図と安全確認ができました。' });
    if (clean('hazards')) strengths.push({ en: 'No collisions or close calls with pedestrians or vehicles.', ja: '歩行者や車両との衝突・ヒヤリハットはありませんでした。' });
    if (speed.smooth > 0.95 && clean('control')) strengths.push({ en: 'Smooth acceleration, braking and steering.', ja: '加速・ブレーキ・ハンドル操作がなめらかでした。' });
  }
  if (g?.reached) strengths.push(g.kind === 'park' ? { en: 'Parked inside the bay.', ja: '枠内に駐車できました。' } : { en: 'Found the way to the goal in time.', ja: '時間内に目的地に到着しました。' });

  // Tips: one per mistake kind, most costly first, without repeats.
  const tips: Tip[] = [];
  const seen = new Set<string>();
  for (const m of [...r.mistakes].sort((a, b) => b.lost - a.lost)) {
    const adv = adviceFor(m.key, kind);
    if (!adv || seen.has(adv[0])) continue;
    seen.add(adv[0]);
    tips.push({ en: adv[0], ja: adv[1], weight: m.lost });
  }
  if (!tips.length && r.distanceM > 150) {
    tips.push({
      en: 'A clean drive. Next, try the other length, the other place, rain or night, or heavier traffic.',
      ja: 'ミスのない運転です。次は別の時間・場所、雨や夜、交通量の多い設定で挑戦してみましょう。',
      weight: 0,
    });
  }
  return { areas, speed, strengths, tips };
}

import { SeededRandom, deriveSeed } from '../../utils/rng';
import { MAPS } from '../maps/registry';
import type { Density, TimeOfDay, Weather } from '../scenarios/types';
import type { MissionDef } from './missions';

/**
 * Surprise mission (おまかせミッション): a job, a destination, the time, the weather, the traffic and one
 * special rule, all drawn from the drive's seed. A new seed makes a new mission; the same seed gives the
 * same one again. The engine picks the start and sets a deadline that fits the route.
 */
export const RANDOM_MISSION_ID = 'surprise';

interface Job {
  en: string;
  ja: string;
  brief: (place: string) => string;
  briefJa: (place: string) => string;
  times: TimeOfDay[];
}

const ALL: TimeOfDay[] = ['morning', 'day', 'afternoon', 'dusk', 'night'];
const JOBS: Job[] = [
  { en: 'Taxi fare', ja: 'タクシーのお客さま', times: ALL, brief: (p) => `Your passenger is in a hurry. Drive smoothly. Destination: ${p}.`, briefJa: (p) => `お急ぎのお客さまを${p}までお送りしましょう。なめらかな運転で。` },
  { en: 'Parcel delivery', ja: '宅配便', times: ALL, brief: (p) => `A parcel has to arrive on time. Destination: ${p}.`, briefJa: (p) => `荷物を時間までに${p}へ届けましょう。` },
  { en: 'Doctor on call', ja: '往診', times: ['dusk', 'night', 'morning'], brief: (p) => `You are a doctor. A patient is waiting, but you have no siren, so every rule applies to you. Destination: ${p}.`, briefJa: (p) => `あなたは医師です。患者さんが${p}の近くで待っています。サイレンはないので、交通ルールはすべて守りましょう。` },
  { en: 'Birthday cake', ja: '誕生日ケーキ', times: ['afternoon', 'dusk'], brief: (p) => `There is a birthday cake on the back seat. No hard braking! Destination: ${p}.`, briefJa: (p) => `後ろの座席に誕生日ケーキ。${p}の近くのパーティーへ。急ブレーキは禁物です。` },
  { en: 'Visiting a friend', ja: '友人を訪ねて', times: ALL, brief: (p) => `A friend is waiting for you. Destination: ${p}.`, briefJa: (p) => `友人が${p}で待っています。` },
  { en: 'Repair call', ja: '修理の依頼', times: ['morning', 'day', 'afternoon'], brief: (p) => `Somebody's heating has broken down and you are the engineer. Destination: ${p}.`, briefJa: (p) => `${p}の近くで暖房が故障しました。修理に向かいましょう。` },
  { en: 'Photo hunt', ja: '写真撮影', times: ['morning', 'dusk'], brief: (p) => `The light is perfect right now. Get there before it changes. Destination: ${p}.`, briefJa: (p) => `今が最高の光です。変わらないうちに${p}へ向かいましょう。` },
  { en: 'Early shift', ja: '早番の出勤', times: ['morning'], brief: (p) => `Your shift starts soon. Do not be late on your first day. Destination: ${p}.`, briefJa: (p) => `まもなく${p}で勤務が始まります。初日から遅刻しないように。` },
];

const RULES: { rules: MissionDef['rules']; en: string; ja: string }[] = [
  { rules: { failOnRedLight: true }, en: 'Special rule: one red light and it is over.', ja: '特別ルール：信号無視をしたら終了。' },
  { rules: { failOnCollision: true }, en: 'Special rule: not a single scrape.', ja: '特別ルール：接触したら終了。' },
  { rules: { maxPenaltyPoints: 1 }, en: 'Special rule: no more than 1 violation point.', ja: '特別ルール：違反点数は1点まで。' },
  { rules: { maxPenaltyPoints: 2, failOnRedLight: true }, en: 'Special rule: no red lights and no more than 2 points.', ja: '特別ルール：信号無視は禁止、違反点数は2点まで。' },
];

const HOURS: Record<TimeOfDay, [number, number]> = { morning: [6, 9], day: [10, 13], afternoon: [14, 16], dusk: [17, 18], night: [20, 23] };

export function randomMission(mapId: string, seed: number): MissionDef {
  const map = MAPS[mapId];
  const rng = new SeededRandom(deriveSeed(seed, 'surprise-mission'));
  const place = rng.pick(map.places);
  const job = rng.pick(JOBS);
  const special = rng.pick(RULES);
  const timeOfDay = rng.pick(job.times);
  const roll = rng.next();
  const weather: Weather = roll < 0.45 ? 'clear' : roll < 0.7 ? 'rain' : roll < 0.85 ? 'fog' : 'snow';
  const levels: Density[] = map.kind === 'school' ? ['low', 'medium'] : ['low', 'medium', 'high'];
  const [h0, h1] = HOURS[timeOfDay];
  const two = (n: number) => String(n).padStart(2, '0');
  const hard = (weather === 'clear' ? 0 : 20) + (timeOfDay === 'night' ? 20 : 0);
  return {
    id: RANDOM_MISSION_ID,
    mapId,
    title: job.en,
    titleJa: job.ja,
    brief: `${job.brief(place.name)} ${special.en}`,
    briefJa: `${job.briefJa(place.nameJa)}${special.ja}`,
    destinationId: place.id,
    startClock: `${two(rng.int(h0, h1))}:${two(rng.int(0, 59))}:00`,
    timeLimitS: 300,
    baseReward: 160 + hard,
    spawn: map.spawn,
    environment: { timeOfDay, weather, ...(weather === 'clear' ? {} : { intensity: Math.round(rng.range(0.25, 0.75) * 20) / 20 }) },
    traffic: rng.pick(levels),
    pedestrians: rng.pick(levels),
    rules: { maxPenaltyPoints: 4, ...special.rules, failOnPedestrianCollision: true },
    situations: 'many',
  };
}

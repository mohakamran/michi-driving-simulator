import { getLang, type Lang } from './index';

/**
 * Road and place names as written in the map data → the name in each language.
 * Map data keeps one string per road; this table gives the UI both versions.
 */
const PLACES: Record<string, { en: string; ja: string }> = {
  'Sakura-dōri (Main Road)': { en: 'Sakura-dōri (Main Road)', ja: 'さくら通り' },
  'Hinode-chō Street (Zone 30)': { en: 'Hinode-chō Street (Zone 30)', ja: '日の出町通り（ゾーン30）' },
  'Kaede Street (Zone 30)': { en: 'Kaede Street (Zone 30)', ja: 'かえで通り（ゾーン30）' },
  'Momiji Street (Zone 30)': { en: 'Momiji Street (Zone 30)', ja: 'もみじ通り（ゾーン30）' },
  'Kita-dōri (North)': { en: 'Kita-dōri (North)', ja: '北通り' },
  'Minami-dōri (South)': { en: 'Minami-dōri (South)', ja: '南通り' },
  'Nishi-dōri (West)': { en: 'Nishi-dōri (West)', ja: '西通り' },
  'Higashi-dōri (East)': { en: 'Higashi-dōri (East)', ja: '東通り' },
  '外周 Outer loop': { en: 'Outer loop', ja: '外周' },
  '中央通り Centre road': { en: 'Centre road', ja: '中央通り' },
  '北通り North road': { en: 'North road', ja: '北通り' },
  '南通り South road': { en: 'South road', ja: '南通り' },
  '西通り West road': { en: 'West road', ja: '西通り' },
  '踏切通り Crossing road': { en: 'Crossing road', ja: '踏切通り' },
  'Hama-dōri': { en: 'Hama-dōri', ja: '浜通り' },
  'Kawabata-dōri': { en: 'Kawabata-dōri', ja: '川端通り' },
  'Chūō-dōri (Central Avenue)': { en: 'Chūō-dōri (Central Avenue)', ja: '中央通り' },
  'Ginkgo Street': { en: 'Ginkgo Street', ja: 'いちょう通り' },
  'Kaigan-dōri': { en: 'Kaigan-dōri', ja: '海岸通り' },
  'Kita-dōri': { en: 'Kita-dōri', ja: '北通り' },
  'Honchō Street': { en: 'Honchō Street', ja: '本町通り' },
  'Minato-dōri (Grand Avenue)': { en: 'Minato-dōri (Grand Avenue)', ja: 'みなと通り' },
  'Eki-mae Street': { en: 'Eki-mae Street', ja: '駅前通り' },
  'Minami-dōri': { en: 'Minami-dōri', ja: '南通り' },
  'Kokudō 512 (national road)': { en: 'National Route 512', ja: '国道512号' },
  'Kendō 27 (prefectural road)': { en: 'Prefectural Road 27', ja: '県道27号' },
  'Tanbo Lane (farm road)': { en: 'Tanbo Lane (farm road)', ja: '田んぼ道' },
  'Yamamichi (village lane)': { en: 'Yamamichi (village lane)', ja: '山道' },
  'Mura no Michi (village street)': { en: 'Mura no Michi (village street)', ja: '村の道' },
  'Kajuen Lane (orchard road)': { en: 'Kajuen Lane (orchard road)', ja: '果樹園の道' },
};

export function placeName(name: string, lang: Lang = getLang()): string {
  const p = PLACES[name];
  return p ? p[lang] : name;
}

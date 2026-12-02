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
};

export function placeName(name: string, lang: Lang = getLang()): string {
  const p = PLACES[name];
  return p ? p[lang] : name;
}

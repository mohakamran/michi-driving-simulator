import { DRIVING_SCHOOL_MAP } from './drivingSchool';
import { JAPANESE_URBAN_MAP } from './japaneseUrban';
import { MEGA_CITY_MAP } from './megaCity';
import { COUNTRYSIDE_MAP } from './countryside';
import type { MapDef } from './types';

export const MAPS: Record<string, MapDef> = {
  [JAPANESE_URBAN_MAP.id]: JAPANESE_URBAN_MAP,
  [DRIVING_SCHOOL_MAP.id]: DRIVING_SCHOOL_MAP,
  [COUNTRYSIDE_MAP.id]: COUNTRYSIDE_MAP,
  [MEGA_CITY_MAP.id]: MEGA_CITY_MAP,
};

export const MAP_LIST: { id: string; name: string; nameJa: string; description: string }[] = [
  {
    id: DRIVING_SCHOOL_MAP.id,
    name: 'Driving-school course',
    nameJa: '教習所コース',
    description: 'Enclosed 場内コース: outer loop, signalised and stop crossroads, 踏切, S字, クランク, 坂道, 縦列駐車, 方向変換. Lessons with an instructor.',
  },
  {
    id: JAPANESE_URBAN_MAP.id,
    name: 'Sakuragaoka town',
    nameJa: '桜ヶ丘の街',
    description: 'Japanese urban streets with traffic, pedestrians, a school zone, police and timed missions.',
  },
  {
    id: COUNTRYSIDE_MAP.id,
    name: 'Midorisato valley',
    nameJa: 'みどり里',
    description: 'Farming valley with light traffic: rice fields, a river, level crossings and narrow lanes without a centre line.',
  },
  {
    id: MEGA_CITY_MAP.id,
    name: 'Minato Chuo',
    nameJa: 'みなと中央',
    description: 'City centre with skyscrapers, multi-lane avenues, signals at every junction, buses and crowds.',
  },
];

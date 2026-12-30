import { DRIVING_SCHOOL_MAP } from './drivingSchool';
import { JAPANESE_URBAN_MAP } from './japaneseUrban';
import { MEGA_CITY_MAP } from './megaCity';
import { COUNTRYSIDE_MAP } from './countryside';
import { OLD_TOWN_MAP } from './oldTown';
import type { MapDef } from './types';

export const MAPS: Record<string, MapDef> = {
  [JAPANESE_URBAN_MAP.id]: JAPANESE_URBAN_MAP,
  [DRIVING_SCHOOL_MAP.id]: DRIVING_SCHOOL_MAP,
  [COUNTRYSIDE_MAP.id]: COUNTRYSIDE_MAP,
  [MEGA_CITY_MAP.id]: MEGA_CITY_MAP,
  [OLD_TOWN_MAP.id]: OLD_TOWN_MAP,
};

export const MAP_LIST: { id: string; name: string; nameJa: string; description: string }[] = [
  {
    id: DRIVING_SCHOOL_MAP.id,
    name: 'Driving-school course',
    nameJa: '教習所コース',
    description: '場内コース with 踏切, S字, クランク, 坂道, 縦列駐車 and 方向変換, a campus, and the streets of a small town around it, across the Nogawa river.',
  },
  {
    id: JAPANESE_URBAN_MAP.id,
    name: 'Sakuragaoka town',
    nameJa: '桜ヶ丘の街',
    description: 'Japanese town streets with shops, a school zone, traffic and police, hillside homes to the north, rice fields to the south and a second river to the east.',
  },
  {
    id: COUNTRYSIDE_MAP.id,
    name: 'Midorisato valley',
    nameJa: 'みどり里',
    description: 'Farming valley with light traffic: rice fields, three rivers, a mountain road with a tunnel, level crossings and narrow lanes without a centre line.',
  },
  {
    id: MEGA_CITY_MAP.id,
    name: 'Minato Chuo',
    nameJa: 'みなと中央',
    description: 'City centre with skyscrapers, multi-lane avenues, buses and crowds, a canal, and the Mukōjima district across the Minato Bridge.',
  },
  {
    id: OLD_TOWN_MAP.id,
    name: 'Nakama old town',
    nameJa: 'なかま旧市街',
    description: 'A railway town on the Onga river: wooden townhouses, white storehouses and narrow lanes, with roadside shops on the national road.',
  },
];

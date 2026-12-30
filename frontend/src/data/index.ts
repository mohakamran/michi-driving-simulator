import game from './game.json';

/** Everything the site knows about the game. Written by michi-cpp/tools/site-data.mjs from the game's own files. */
export const VEHICLES = game.vehicles;
export const RULES = game.rules;
export const COURSE = game.lessons.filter((l) => l.stage !== 'チャレンジ' && l.stage !== '免許試験');
export const CHALLENGES = game.lessons.filter((l) => l.stage === 'チャレンジ');
const NAMES: Record<string, [string, string]> = {
  'jp-school-01': ['Driving school', '自動車教習所'],
  'jp-urban-01': ['Sakuragaoka town', '桜ヶ丘の町'],
  'jp-country-01': ['Midorisato countryside', 'みどり里の田舎'],
  'jp-city-01': ['Minato Chuo, the big city', '大都市・港中央'],
  'jp-oldtown-01': ['Nakama, the old town', '旧市街・なかま'],
};
export const MAPS = game.maps.map((m) => ({ ...m, name: NAMES[m.id][0], nameJa: NAMES[m.id][1] }));

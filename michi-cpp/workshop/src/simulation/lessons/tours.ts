/**
 * Challenges and licence exams on the public roads of all five maps. Only the places are written down here: the game itself
 * finds the way between them over the lanes, and the places where a car may stop (src/sim/exam.cpp).
 * `via`: the id of a place of the map, or a building by its look ("store:hama") with a name.
 */
export interface TourDef {
  id: string;
  mapId: string;
  stage: 'チャレンジ' | '免許試験';
  title: string;
  titleJa: string;
  summary: string;
  summaryJa: string;
  via: (string | { at: string; ja: string; en: string })[];
  timeOfDay?: 'day' | 'dusk' | 'night';
  weather?: 'clear' | 'rain' | 'fog' | 'cloudy' | 'snow';
  traffic?: 'low' | 'medium' | 'high';
}
const SHOP = {
  hama: { at: 'store:hama', ja: 'はま寿司', en: 'Hama-sushi' },
  second: { at: 'store:second', ja: 'セカンドストリート', en: '2nd STREET' },
  mcd: { at: 'store:mcd', ja: 'マクドナルド', en: 'McDonald’s' },
  kfc: { at: 'store:kfc', ja: 'ケンタッキー', en: 'KFC' },
  hardoff: { at: 'store:hardoff', ja: 'ハードオフ', en: 'HARD OFF' },
  udon: { at: 'store:udon', ja: 'うどん店', en: 'the udon restaurant' },
  cinema: { at: 'cinema', ja: '映画館', en: 'the cinema' },
  temple: { at: 'temple', ja: 'お寺', en: 'the temple' },
  club: { at: 'club', ja: 'ナイトクラブ', en: 'the night club' },
  bar: { at: 'bar', ja: '飲み屋街', en: 'the bar street' },
  yatai: { at: 'yatai', ja: '屋台', en: 'the food stalls' },
};
const c = (id: string, mapId: string, titleJa: string, title: string, summaryJa: string, summary: string, via: TourDef['via'], more: Partial<TourDef> = {}): TourDef => ({ id, mapId, stage: 'チャレンジ', title, titleJa, summary, summaryJa, via, ...more });
const x = (id: string, mapId: string, ja: string, en: string): TourDef => ({
  id, mapId, stage: '免許試験', titleJa: `運転免許試験（${ja}）`, title: `Driving exam: ${en}`, via: [],
  summaryJa: '約5分の技能試験。コースは毎回変わります。発進の手順から停車まで、すべて採点されます。そのあと学科試験20問。両方に合格すると合格証（PDF）がもらえます。',
  summary: 'About five minutes on the road, a different route each time. Everything is marked, from getting ready to the last stop. Then 20 theory questions. Pass both and you get a certificate (PDF).',
});
const SCHOOL = 'jp-school-01', TOWN = 'jp-urban-01', COUNTRY = 'jp-country-01', CITY = 'jp-city-01', OLD = 'jp-oldtown-01';

export const TOURS: TourDef[] = [
  c('go-school-round', SCHOOL, '町ひとまわり', 'Round the town', '北町から丘の上を越えて南町へ。', 'From the north town over the hill to the south town.', ['north_town', 'hilltop', 'south_town']),
  c('go-school-shops', SCHOOL, '夕方の買い物', 'Evening shopping', 'お店が混む夕方。駐車場から出てくる車に注意。', 'Dusk, when the shops are busy. Watch for cars coming out of the car parks.', [SHOP.hama, SHOP.kfc, SHOP.cinema], { timeOfDay: 'dusk' }),
  c('go-town-errands', TOWN, '街のおつかい', 'Errands in town', '古着を買って、コンビニに寄って、病院へ。', 'Second-hand clothes, the convenience store, then the hospital.', [SHOP.second, 'konbini', 'hospital'], { traffic: 'medium' }),
  c('go-town-lunch', TOWN, '雨の昼休み', 'Lunch in the rain', 'ぬれた道で昼食を届けます。車間距離は2倍に。', 'Lunch for the university on wet roads. Keep twice the distance.', [SHOP.mcd, 'university', 'shrine'], { weather: 'rain', traffic: 'medium' }),
  c('go-town-night', TOWN, '川東の夜道', 'Night drive to the east bank', '橋を渡って田んぼ通りへ。暗い道では歩行者が見えにくくなります。', 'Over the bridge and along the rice fields. People are hard to see on dark roads.', ['east_bank', 'paddies', 'line'], { timeOfDay: 'night' }),
  c('go-country-pass', COUNTRY, '峠越え', 'Over the pass', '山道のカーブとトンネル。下りはエンジンブレーキ。', 'Mountain bends and a tunnel. Use engine braking on the way down.', ['mountain_road', 'pass', 'shrine']),
  c('go-country-temple', COUNTRY, 'お寺とうどん', 'Temple and udon', 'お寺にお参りして、うどんを食べて、道の駅へ。', 'Visit the temple, have some udon, and finish at the roadside station.', [SHOP.temple, SHOP.udon, 'michi_no_eki']),
  c('go-country-fog', COUNTRY, '霧の田園', 'Fog over the rice fields', '霧の中を踏切と細い道で集落へ。ロービームで。', 'Level crossings and narrow lanes in fog. Use low beam.', ['greenhouses', 'east_hamlet', 'river_bridge'], { weather: 'fog' }),
  c('go-city-neon', CITY, 'ネオンの夜', 'Neon night', '夜のクラブ街からタワー、駅前へ。', 'From the club street to the tower and the station.', [SHOP.club, 'tower', 'station'], { timeOfDay: 'night', traffic: 'medium' }),
  c('go-city-bay', CITY, '港めぐり', 'Round the harbour', '港から大橋を渡って向島へ。車線は早めに選びましょう。', 'From the harbour over the great bridge to the island. Choose your lane early.', ['harbour', 'great_bridge', 'mukojima'], { traffic: 'medium' }),
  c('go-city-rush', CITY, 'ラッシュアワー', 'Rush hour', '交通量の多い大通りでビジネス街へ。', 'Heavy traffic on the avenues to the business district.', ['canal', 'business', 'city_parking'], { traffic: 'high', weather: 'cloudy' }),
  c('go-old-kaido', OLD, '旧街道を行く', 'The old highway', '石畳の旧街道と蔵の小路。すれ違いはゆっくり。', 'The stone-paved old highway and the lane of storehouses. Pass others slowly.', ['kaido', 'kura', 'station']),
  c('go-old-night', OLD, '飲み屋街の夜', 'Night in the bar streets', '夜の飲み屋街から川端の屋台へ。急に出てくる人に注意。', 'From the bar street to the food stalls by the river. People may step out suddenly.', [SHOP.bar, SHOP.yatai, 'bridge'], { timeOfDay: 'night' }),
  c('go-old-river', OLD, '川端の夕暮れ', 'Dusk by the river', 'ポンプ室から神社、橋を渡って西岸へ。', 'From the pump house past the shrine and over the bridge to the west bank.', ['pump_house', 'shrine', 'west_bank'], { timeOfDay: 'dusk' }),
  c('go-old-shops', OLD, '国道でお買い物', 'Shopping on the main road', 'はま寿司、セカンドストリート、ハードオフの順に。', 'Hama-sushi, 2nd STREET and HARD OFF, in this order.', [SHOP.hama, SHOP.second, SHOP.hardoff], { traffic: 'medium' }),
  x('exam-school', SCHOOL, '教習所の町', 'driving school area'),
  x('exam-town', TOWN, '桜ヶ丘', 'Sakuragaoka town'),
  x('exam-country', COUNTRY, 'みどり里', 'Midorisato valley'),
  x('exam-city', CITY, 'みなと中央', 'Minato Chuo city'),
  x('exam-old', OLD, 'なかま旧市街', 'Nakama old town'),
];

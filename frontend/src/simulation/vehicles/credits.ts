/**
 * Authors and licences of the downloaded 3D vehicle models (shown on the Guide page).
 * CC BY models must keep this credit wherever MICHI is shared. The website shows names only, no links;
 * the sources are in CREDITS.md at the top of the repository: add a new model in both places.
 */
export interface ModelCredit {
  model: string;
  usedFor: [en: string, ja: string];
  author: string;
  licence: string;
  /** Licence restrictions worth flagging (e.g. non-commercial). */
  note?: [en: string, ja: string];
}

export const MODEL_CREDITS: ModelCredit[] = [
  { model: 'Toyota Prius 2012', usedFor: ['Midori Hybrid, AI liftbacks', 'ミドリ ハイブリッド・AIの車'], author: 'Doz3', licence: 'CC BY 4.0' },
  { model: '2001 Toyota Crown Comfort [S10]', usedFor: ['Sedan, taxi, AI sedans and taxis', 'セダン・タクシー・AIの車'], author: 'Kucing Garage', licence: 'CC BY 4.0' },
  { model: '2013 Suzuki WagonR', usedFor: ['Kei car, AI kei cars', '軽自動車・AIの車'], author: 'BHP3D', licence: 'CC BY 4.0' },
  { model: 'Suzuki Carry kei truck low poly', usedFor: ['Kei truck, AI kei trucks', '軽トラ・AIの車'], author: 'bean (alwayshasbean)', licence: 'CC BY 4.0' },
  { model: '2005 Toyota Hiace', usedFor: ['Kei van, AI vans', '軽バン・AIの車'], author: 'DisneyCars', licence: 'CC BY 4.0' },
  {
    model: '2003 Toyota Alphard G MZ',
    usedFor: ['Minivan, AI minivans', 'ミニバン・AIの車'],
    author: 'OUTPISTON',
    licence: 'CC BY-NC-SA 4.0',
    note: ['Non-commercial use only; changes shared under the same licence.', '非営利利用のみ。改変は同じライセンスで共有。'],
  },
  { model: '2004 Yamaha Vino 50', usedFor: ['50 cc scooter, AI scooters', '原付スクーター・AI'], author: 'jmadden64', licence: 'CC BY 4.0' },
  { model: 'Kawasaki Racing Team Ninja ZX10R', usedFor: ['250 cc and 1000 cc motorbikes, AI motorbikes', '250cc・1000ccバイク・AI'], author: 'Hennessey Venom F5 Revolution (F5Fury)', licence: 'CC BY 4.0' },
  { model: 'Suzuki Hayabusa GSX-1300R K8', usedFor: ['1300 cc cruiser, AI big bikes', '1300ccクルーザー・AI'], author: 'amogusstrikesback2', licence: 'CC BY 4.0' },
  { model: 'Bicycle', usedFor: ['Momo Step-through, half of the AI cyclists', 'もも シティサイクル・AIの自転車の半分'], author: 'Poly by Google', licence: 'CC BY 3.0' },
  { model: 'Electric Bike', usedFor: ['Share E-Bike, half of the AI e-bikes', 'シェアサイクル電動・AIの電動自転車の半分'], author: 'Bee.Lucas', licence: 'CC BY 4.0' },
  { model: 'Mitsubishi Fuso Rosa', usedFor: ['AI minibuses', 'AIのマイクロバス'], author: 'Raed Almaharmah', licence: 'CC BY 4.0' },
  { model: 'Mitsubishi Fuso Canter', usedFor: ['AI trucks', 'AIのトラック'], author: 'Raed Almaharmah', licence: 'CC BY 4.0' },
  { model: 'Nissan 200SX Silvia S14', usedFor: ['Sports coupé, AI coupés', 'スポーツクーペ・AIの車'], author: 'Lexyc16', licence: 'CC BY 4.0' },
  { model: 'Mazda CX-5', usedFor: ['SUV, AI SUVs', 'SUV・AIの車'], author: 'tnnv', licence: 'CC BY 4.0' },
  { model: 'Suzuki Swift', usedFor: ['Compact hatchback, AI hatchbacks', 'コンパクトカー・AIの車'], author: 'dhawalgaur17', licence: 'CC BY 4.0' },
  { model: 'Mazda 6 Sport', usedFor: ['Tabi Tourer, AI cars', '旅 ツアラー・AIの車'], author: 'David_Holiday', licence: 'CC BY 4.0' },
  { model: '1996 Toyota MR2 W20', usedFor: ['Kei sports, AI coupés', '軽スポーツ・AIの車'], author: '_sho_10491', licence: 'CC BY 4.0' },
  { model: 'Microsoft Rocketbox avatars and animations', usedFor: ['All pedestrians', '歩行者'], author: 'Microsoft', licence: 'MIT' },
  { model: 'Realistic Car Pack', usedFor: ['Hatchback, SUV, sports car, wagon, police car', 'ハッチバック・SUV・スポーツカー・ワゴン・パトカー'], author: 'Quaternius', licence: 'CC0 1.0' },
  { model: 'Japanese Residential Home 01', usedFor: ['Homes in the town', '街の住宅'], author: 'Morrissey Alexander', licence: 'CC BY 4.0' },
  { model: 'Japanese Residential Home 03', usedFor: ['Homes in the town', '街の住宅'], author: 'Morrissey Alexander', licence: 'CC BY 4.0' },
  { model: '[DAE] Final Assignment Milestone: House', usedFor: ['Older homes', '古い住宅'], author: 'Joan Tieu', licence: 'CC BY 4.0' },
  { model: 'Tokyo Japanese House / Casa Japonesa [Low Poly]', usedFor: ['Modern homes', '新しい住宅'], author: 'SitoNyaa', licence: 'CC BY 4.0' },
  { model: 'Japanese Apartaments', usedFor: ['Blocks of flats', 'アパート'], author: 'terran4627', licence: 'CC BY 4.0' },
  { model: 'Shirakawago Village Set House 1', usedFor: ['Farmhouses in the countryside', '田舎の農家'], author: 'Lokomotto', licence: 'CC BY 4.0' },
  { model: 'Tree Sakura', usedFor: ['Cherry trees', '桜'], author: 'RosticOstafi', licence: 'CC BY 4.0' },
  { model: 'Sakura', usedFor: ['Weeping cherry trees', 'しだれ桜'], author: 'RosticOstafi', licence: 'CC BY 4.0' },
  { model: 'Old Green Payphone', usedFor: ['Phone booths', '公衆電話'], author: 'Yevhen Avramenko', licence: 'CC BY 4.0' },
  { model: 'Japan Vending Machine Soft Drink', usedFor: ['Vending machines', '自動販売機'], author: 'ditovirnantio', licence: 'CC BY 4.0' },
  { model: 'Vending machine', usedFor: ['Vending machines', '自動販売機'], author: 'Adrian Crisandy', licence: 'CC BY 4.0' },
  { model: 'Japanese Vending Machine', usedFor: ['Vending machines', '自動販売機'], author: 'K', licence: 'CC BY 4.0' },
  { model: 'Japanese post box', usedFor: ['Post boxes', '郵便ポスト'], author: 'Rusty-exe', licence: 'CC BY 4.0' },
];

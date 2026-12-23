/**
 * Authors and licences of the downloaded 3D vehicle models (shown on the Guide and Features pages).
 * CC BY models must keep this credit wherever MICHI is shared.
 */
export interface ModelCredit {
  model: string;
  usedFor: [en: string, ja: string];
  author: string;
  licence: string;
  url: string;
  /** Licence restrictions worth flagging (e.g. non-commercial). */
  note?: [en: string, ja: string];
}

export const MODEL_CREDITS: ModelCredit[] = [
  { model: 'Toyota Prius 2012', usedFor: ['Midori Hybrid, AI liftbacks', 'ミドリ ハイブリッド・AIの車'], author: 'Doz3', licence: 'CC BY 4.0', url: 'https://sketchfab.com/3d-models/toyota-prius-2012-04eaf6b288cc466785365b7d985e3b29' },
  { model: '2001 Toyota Crown Comfort [S10]', usedFor: ['Sedan, taxi, AI sedans and taxis', 'セダン・タクシー・AIの車'], author: 'Kucing Garage', licence: 'CC BY 4.0', url: 'https://sketchfab.com/3d-models/2001-toyota-crown-comfort-s10-3ef4527459f5406fb4599864800ab1fa' },
  { model: '2013 Suzuki WagonR', usedFor: ['Kei car, AI kei cars', '軽自動車・AIの車'], author: 'BHP3D', licence: 'CC BY 4.0', url: 'https://sketchfab.com/3d-models/2013-suzuki-wagonr-71112627f42342099ff95b59e7532663' },
  { model: 'Suzuki Carry kei truck low poly', usedFor: ['Kei truck, AI kei trucks', '軽トラ・AIの車'], author: 'bean (alwayshasbean)', licence: 'CC BY 4.0', url: 'https://sketchfab.com/3d-models/suzuki-carry-kei-truck-low-poly-6bc99e709e9748da98cc9ac676684510' },
  { model: '2005 Toyota Hiace', usedFor: ['Kei van, AI vans', '軽バン・AIの車'], author: 'DisneyCars', licence: 'CC BY 4.0', url: 'https://sketchfab.com/3d-models/2005-toyota-hiace-a066fa74844c43878f7174d3ade85773' },
  {
    model: '2003 Toyota Alphard G MZ',
    usedFor: ['Minivan, AI minivans', 'ミニバン・AIの車'],
    author: 'OUTPISTON',
    licence: 'CC BY-NC-SA 4.0',
    url: 'https://sketchfab.com/3d-models/2003-toyota-alphard-g-mz-e3bfc932fb7144f59b0838facab31365',
    note: ['Non-commercial use only; changes shared under the same licence.', '非営利利用のみ。改変は同じライセンスで共有。'],
  },
  { model: '2004 Yamaha Vino 50', usedFor: ['50 cc scooter, AI scooters', '原付スクーター・AI'], author: 'jmadden64', licence: 'CC BY 4.0', url: 'https://sketchfab.com/3d-models/2004-yamaha-vino-50-xc50rsa26j5st-46780b20bca2462e95d314227623ae66' },
  { model: 'Kawasaki Racing Team Ninja ZX10R', usedFor: ['250 cc and 1000 cc motorbikes, AI motorbikes', '250cc・1000ccバイク・AI'], author: 'Hennessey Venom F5 Revolution (F5Fury)', licence: 'CC BY 4.0', url: 'https://sketchfab.com/3d-models/kawasaki-racing-team-ninja-zx10r-1be850cbe724446cada9dd206066cc27' },
  { model: 'Suzuki Hayabusa GSX-1300R K8', usedFor: ['1300 cc cruiser, AI big bikes', '1300ccクルーザー・AI'], author: 'amogusstrikesback2', licence: 'CC BY 4.0', url: 'https://sketchfab.com/3d-models/suzuki-hayabusa-gsx-1300r-k8-1538d70e9e104e62835f1eaea9e88c12' },
  { model: 'Bicycle', usedFor: ['Momo Step-through, half of the AI cyclists', 'もも シティサイクル・AIの自転車の半分'], author: 'Poly by Google', licence: 'CC BY 3.0', url: 'https://poly.pizza/m/5pBoRkAPQk6' },
  { model: 'Electric Bike', usedFor: ['Share E-Bike, half of the AI e-bikes', 'シェアサイクル電動・AIの電動自転車の半分'], author: 'Bee.Lucas', licence: 'CC BY 4.0', url: 'https://sketchfab.com/3d-models/electric-bike-043de147beed442ca55f6eb9d566d33d' },
  { model: 'Mitsubishi Fuso Rosa', usedFor: ['AI minibuses', 'AIのマイクロバス'], author: 'Raed Almaharmah', licence: 'CC BY 4.0', url: 'https://sketchfab.com/3d-models/5c095be867aa4660ada952ec6c503408' },
  { model: 'Mitsubishi Fuso Canter', usedFor: ['AI trucks', 'AIのトラック'], author: 'Raed Almaharmah', licence: 'CC BY 4.0', url: 'https://sketchfab.com/3d-models/2b58376d6aaf4641adf30d4c9044de74' },
  { model: 'Nissan 200SX Silvia S14', usedFor: ['Sports coupé, AI coupés', 'スポーツクーペ・AIの車'], author: 'Lexyc16', licence: 'CC BY 4.0', url: 'https://sketchfab.com/3d-models/f2a917a924734a89a020e7f970e55e7c' },
  { model: 'Mazda CX-5', usedFor: ['SUV, AI SUVs', 'SUV・AIの車'], author: 'tnnv', licence: 'CC BY 4.0', url: 'https://sketchfab.com/3d-models/0ca0354c7b2a41bbb84c835ff046e8e5' },
  { model: 'Suzuki Swift', usedFor: ['Compact hatchback, AI hatchbacks', 'コンパクトカー・AIの車'], author: 'dhawalgaur17', licence: 'CC BY 4.0', url: 'https://sketchfab.com/3d-models/3b872d0c0a3a48bc84ddc25495b602ec' },
  { model: 'Mazda 6 Sport', usedFor: ['Tabi Tourer, AI cars', '旅 ツアラー・AIの車'], author: 'David_Holiday', licence: 'CC BY 4.0', url: 'https://sketchfab.com/3d-models/c551bd5dbfa84d2eb5bc8ddd60536d2f' },
  { model: '1996 Toyota MR2 W20', usedFor: ['Kei sports, AI coupés', '軽スポーツ・AIの車'], author: '_sho_10491', licence: 'CC BY 4.0', url: 'https://sketchfab.com/3d-models/f66020ee62d741ebb0adc1ba351300db' },
  { model: 'Microsoft Rocketbox avatars and animations', usedFor: ['All pedestrians', '歩行者'], author: 'Microsoft', licence: 'MIT', url: 'https://github.com/microsoft/Microsoft-Rocketbox' },
  { model: 'Realistic Car Pack', usedFor: ['Hatchback, SUV, sports car, wagon, police car', 'ハッチバック・SUV・スポーツカー・ワゴン・パトカー'], author: 'Quaternius', licence: 'CC0 1.0', url: 'https://quaternius.com' },
  { model: 'Japanese Residential Home 01', usedFor: ['Homes in the town', '街の住宅'], author: 'Morrissey Alexander', licence: 'CC BY 4.0', url: 'https://sketchfab.com/3d-models/d690f83d8e8d48e6a532bebe84901595' },
  { model: 'Japanese Residential Home 03', usedFor: ['Homes in the town', '街の住宅'], author: 'Morrissey Alexander', licence: 'CC BY 4.0', url: 'https://sketchfab.com/3d-models/1c53f4f37fc44c32a8874464025aea48' },
  { model: '[DAE] Final Assignment Milestone: House', usedFor: ['Older homes', '古い住宅'], author: 'Joan Tieu', licence: 'CC BY 4.0', url: 'https://sketchfab.com/3d-models/58a9edfc71ab4adc869061d4e5e862d1' },
  { model: 'Tokyo Japanese House / Casa Japonesa [Low Poly]', usedFor: ['Modern homes', '新しい住宅'], author: 'SitoNyaa', licence: 'CC BY 4.0', url: 'https://sketchfab.com/3d-models/05e04ee0c3d04ff9a2fe4c348b3c1bcd' },
  { model: 'Japanese Apartaments', usedFor: ['Blocks of flats', 'アパート'], author: 'terran4627', licence: 'CC BY 4.0', url: 'https://sketchfab.com/3d-models/83dd4074df0046e5849e51af005a8623' },
  { model: 'Shirakawago Village Set House 1', usedFor: ['Farmhouses in the countryside', '田舎の農家'], author: 'Lokomotto', licence: 'CC BY 4.0', url: 'https://sketchfab.com/3d-models/f94da738aefc4674ab2062df5c01cd43' },
  { model: 'Tree Sakura', usedFor: ['Cherry trees', '桜'], author: 'RosticOstafi', licence: 'CC BY 4.0', url: 'https://sketchfab.com/3d-models/4a201fe7f1a548fa9a0b32388be75499' },
  { model: 'Sakura', usedFor: ['Weeping cherry trees', 'しだれ桜'], author: 'RosticOstafi', licence: 'CC BY 4.0', url: 'https://sketchfab.com/3d-models/a995ce485d4d4329a19f6d4604b18c71' },
  { model: 'Old Green Payphone', usedFor: ['Phone booths', '公衆電話'], author: 'Yevhen Avramenko', licence: 'CC BY 4.0', url: 'https://sketchfab.com/3d-models/ad06f3ec91a24943ad4a38dd70413cda' },
  { model: 'Japan Vending Machine Soft Drink', usedFor: ['Vending machines', '自動販売機'], author: 'ditovirnantio', licence: 'CC BY 4.0', url: 'https://sketchfab.com/3d-models/431394ee886141349e187fb8dcc2307a' },
  { model: 'Vending machine', usedFor: ['Vending machines', '自動販売機'], author: 'Adrian Crisandy', licence: 'CC BY 4.0', url: 'https://sketchfab.com/3d-models/242eaa6efeb3457a96a5086039583966' },
  { model: 'Japanese Vending Machine', usedFor: ['Vending machines', '自動販売機'], author: 'K', licence: 'CC BY 4.0', url: 'https://sketchfab.com/3d-models/f1852e99093249f1acd23ad118615b09' },
  { model: 'Japanese post box', usedFor: ['Post boxes', '郵便ポスト'], author: 'Rusty-exe', licence: 'CC BY 4.0', url: 'https://sketchfab.com/3d-models/5e0f504bb5d144809390dac8c66a6dd5' },
];

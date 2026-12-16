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
  { model: 'Realistic Car Pack', usedFor: ['Hatchback, SUV, sports car, wagon, police car', 'ハッチバック・SUV・スポーツカー・ワゴン・パトカー'], author: 'Quaternius', licence: 'CC0 1.0', url: 'https://quaternius.com' },
];

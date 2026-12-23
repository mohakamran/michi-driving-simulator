import type { Vec2 } from '../../utils/math';
import type { Building } from '../world/layout';

/** Something on a shelf. Prices are typical examples in yen, tax included. */
export interface Product {
  id: string;
  en: string;
  ja: string;
  price: number;
  colour: string;
  shape: 'box' | 'bottle' | 'round' | 'triangle' | 'bag';
}
const p = (id: string, en: string, ja: string, price: number, colour: string, shape: Product['shape']): Product => ({ id, en, ja, price, colour, shape });
export const PRODUCTS: Product[] = [
  p('onigiri', 'Rice ball', 'おにぎり', 170, '#e9ece6', 'triangle'),
  p('bento', 'Lunch box', 'お弁当', 598, '#b3372c', 'box'),
  p('tea', 'Green tea', '緑茶', 165, '#4f9a4a', 'bottle'),
  p('water', 'Water', '水', 120, '#8fc7ea', 'bottle'),
  p('bread', 'Bread', 'パン', 160, '#d9a25a', 'bag'),
  p('batteries', 'Batteries', '乾電池', 480, '#e0b91f', 'box'),
  p('milk', 'Milk', '牛乳', 260, '#f4f7fb', 'box'),
  p('umbrella', 'Umbrella', '傘', 700, '#dfe8ee', 'bag'),
  p('tomatoes', 'Tomatoes', 'トマト', 350, '#d8392b', 'round'),
  p('rice', 'Bag of rice', 'お米', 2400, '#efe6cf', 'bag'),
  p('cabbage', 'Cabbage', 'キャベツ', 220, '#8cc06a', 'round'),
  p('honey', 'Local honey', '地元のはちみつ', 980, '#e0962a', 'bottle'),
  p('eggs', 'Eggs', 'たまご', 300, '#e9d3b8', 'box'),
];
export const PRODUCT_BY_ID: Record<string, Product> = Object.fromEntries(PRODUCTS.map((x) => [x.id, x]));

const KONBINI = ['onigiri', 'bento', 'tea', 'water', 'bread', 'batteries', 'milk', 'umbrella'];
const FARM = ['tomatoes', 'rice', 'cabbage', 'honey', 'eggs', 'tea', 'milk', 'bread'];
const WAREHOUSE = ['water', 'rice', 'eggs', 'batteries', 'bread', 'milk', 'umbrella', 'tomatoes'];

/** A shop you can walk into. */
export interface Shop {
  id: string;
  name: string;
  nameJa: string;
  /** In front of the door, outside. `yaw` looks away from the building. */
  door: Vec2;
  yaw: number;
  stock: string[];
  colour: string;
}

const OUT = { '-z': { x: 0, z: -1, yaw: Math.PI }, '+z': { x: 0, z: 1, yaw: 0 }, '-x': { x: -1, z: 0, yaw: -Math.PI / 2 }, '+x': { x: 1, z: 0, yaw: Math.PI / 2 } } as const;

/** Every convenience store, the warehouse store and the roadside station of a map. */
export function shopsOf(buildings: readonly Building[]): Shop[] {
  const out: Shop[] = [];
  for (const b of buildings) {
    const sign = b.signText ?? '';
    const farm = sign.startsWith('道の駅');
    const big = sign.startsWith('KURA');
    if (b.type !== 'konbini' && !farm && !big) continue;
    const o = OUT[b.facing];
    const cx = (b.minX + b.maxX) / 2;
    const cz = (b.minZ + b.maxZ) / 2;
    out.push({
      id: `shop_${b.id}`,
      name: farm ? 'Roadside station Midorisato' : big ? 'KURA WAREHOUSE' : sign || 'HIKARI MART',
      nameJa: farm ? '道の駅 みどり里' : big ? '倉庫市場 KURA' : sign === 'HIKARI MART' ? 'ヒカリマート' : sign,
      door: { x: cx + o.x * ((b.maxX - b.minX) / 2 + 0.6), z: cz + o.z * ((b.maxZ - b.minZ) / 2 + 0.6) },
      yaw: o.yaw,
      stock: farm ? FARM : big ? WAREHOUSE : KONBINI,
      colour: farm ? '#2f6b3f' : big ? '#b3261e' : '#1f6fb5',
    });
  }
  return out;
}

/** The inside of every shop, in room coordinates: x across (+ = left on entering), z from the door inwards. */
export const ROOM = { halfW: 5.6, depth: 9, height: 2.9 };
export interface Block {
  x: number;
  z: number;
  halfX: number;
  halfZ: number;
}
export const SHELVES: Block[] = [
  { x: 1.3, z: 4.6, halfX: 0.45, halfZ: 1.9 },
  { x: -1.3, z: 4.6, halfX: 0.45, halfZ: 1.9 },
];
export const FRIDGE: Block = { x: 0, z: 8.6, halfX: 4.6, halfZ: 0.4 };
export const COUNTER: Block = { x: 4.1, z: 3.2, halfX: 0.4, halfZ: 1.7 };
/** Where you stand to take product number i of the shop's stock, and the shelf point it stands on. */
export const SPOTS: { stand: Vec2; at: { x: number; y: number; z: number } }[] = [
  { stand: { x: 2.15, z: 3.6 }, at: { x: 1.62, y: 1.12, z: 3.6 } },
  { stand: { x: 2.15, z: 5.6 }, at: { x: 1.62, y: 1.12, z: 5.6 } },
  { stand: { x: -1.6, z: 7.8 }, at: { x: -1.6, y: 1.2, z: 8.3 } },
  { stand: { x: 0.2, z: 7.8 }, at: { x: 0.2, y: 1.2, z: 8.3 } },
  { stand: { x: 0, z: 3.6 }, at: { x: 0.98, y: 1.12, z: 3.6 } },
  { stand: { x: -2.15, z: 3.6 }, at: { x: -1.62, y: 1.12, z: 3.6 } },
  { stand: { x: 2, z: 7.8 }, at: { x: 2, y: 1.2, z: 8.3 } },
  { stand: { x: -2.15, z: 5.6 }, at: { x: -1.62, y: 1.12, z: 5.6 } },
];
export const TILL: Vec2 = { x: 3.2, z: 3.2 };

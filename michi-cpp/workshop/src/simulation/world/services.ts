import type { Vec2 } from '../../utils/math';

/** Places where the player can spend money: petrol stations, convenience stores, vending machines and phone booths. */
export interface Service {
  kind: 'fuel' | 'konbini' | 'vending' | 'phone';
  /** The pump, the counter inside the store, or the machine itself. */
  pos: Vec2;
  yaw: number;
  name?: string;
  nameJa?: string;
  /** Yen for a litre of regular petrol. */
  price?: number;
}

/** Where cars cross the pavement to a station or a store: middle of the kerb line, along it, away from the road, and how deep the pavement is. */
export interface Mouth { c: Vec2; along: Vec2; out: Vec2; half: number; deep: number }
/** Ramps at the kerb (段差プレート) reach this far into the gutter. */
export const RAMP = 0.5;

/** Fictional petrol brands, each with its own price. */
export const FUEL_BRANDS = [
  { name: 'HINODE OIL', ja: 'ひので石油', colour: '#d8322a', price: 168 },
  { name: 'AOBA ENERGY', ja: 'あおばエネルギー', colour: '#1c7a4a', price: 172 },
  { name: 'UMI PETROL', ja: '海石油', colour: '#1f5fae', price: 165 },
  { name: 'TSUBAME', ja: 'つばめ石油', colour: '#e07b12', price: 175 },
];

/** A station's plot along the road and away from it (m), and how far its row of pumps stands from the pavement. */
export const FUEL_SITE = { along: 28, deep: 21, row: 8.6, pumps: [-4.6, 4.6] };
/** The plot of a store with its small car park, and the store itself. */
export const SHOP_SITE = { along: 24, deep: 21, width: 16, depth: 12 };

export interface Solid { x: number; z: number; hx: number; hz: number; h: number; kind: 'wall' | 'shelf' | 'counter' | 'fridge' }
/** Middle and width of the open door in the front (−Z) of a store that is w metres wide. */
export const konbiniDoor = (w: number): { x: number; w: number } => ({ x: -0.3 * (w - 1), w: 2.3 });
/** What stands in a store w × d metres large whose front looks towards −Z: the model and the collisions both come from here. */
export function konbiniPlan(w: number, d: number): Solid[] {
  const door = konbiniDoor(w);
  const [l, r] = [door.x - door.w / 2, door.x + door.w / 2];
  const T = 0.12;
  const out: Solid[] = [
    { x: 0, z: d / 2 - T, hx: w / 2, hz: T, h: 3.1, kind: 'wall' },
    { x: -w / 2 + T, z: 0, hx: T, hz: d / 2, h: 3.1, kind: 'wall' },
    { x: w / 2 - T, z: 0, hx: T, hz: d / 2, h: 3.1, kind: 'wall' },
    { x: (-w / 2 + l) / 2, z: -d / 2 + T, hx: (l + w / 2) / 2, hz: T, h: 3.1, kind: 'wall' },
    { x: (w / 2 + r) / 2, z: -d / 2 + T, hx: (w / 2 - r) / 2, hz: T, h: 3.1, kind: 'wall' },
    { x: 0.8, z: d / 2 - 0.75, hx: w / 2 - 1.3, hz: 0.42, h: 2.1, kind: 'fridge' },
    { x: -w / 2 + 1.5, z: 0.9, hx: 0.38, hz: 2.1, h: 1.02, kind: 'counter' },
  ];
  for (let x = -w / 2 + 5.4; x < w / 2 - 1.6; x += 2.7) out.push({ x, z: 0.2, hx: 0.42, hz: d / 2 - 3.1, h: 1.5, kind: 'shelf' });
  return out;
}
/** Where a customer stands to pay. */
export const konbiniTill = (w: number): Vec2 => ({ x: -w / 2 + 2.3, z: 0.9 });
/** From the store's own frame to the map. */
export const facingYaw = (f: '+x' | '-x' | '+z' | '-z'): number => (f === '-z' ? 0 : f === '+z' ? Math.PI : f === '-x' ? Math.PI / 2 : -Math.PI / 2);
export const turned = (p: Vec2, yaw: number, at: Vec2): Vec2 => ({ x: at.x + p.x * Math.cos(yaw) + p.z * Math.sin(yaw), z: at.z - p.x * Math.sin(yaw) + p.z * Math.cos(yaw) });

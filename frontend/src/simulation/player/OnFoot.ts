import { wrapAngle, type Vec2 } from '../../utils/math';
import { obbAxes, type Shape } from '../physics/collision';
import { COUNTER, FRIDGE, PRODUCT_BY_ID, ROOM, SHELVES, SPOTS, TILL, type Block, type Product, type Shop } from './shops';

/** What the action key does where the player stands. */
export type FootAction =
  | { kind: 'get_in' }
  | { kind: 'enter_shop'; shop: Shop }
  | { kind: 'take'; product: Product }
  | { kind: 'pay'; total: number }
  | { kind: 'leave_shop' };

const RADIUS = 0.28;
const WALK = 1.7;
const RUN = 3.8;

/** Push a circle out of a shape; returns the corrected centre. */
export function pushOut(c: Vec2, r: number, s: Shape): Vec2 {
  if (s.kind === 'circle') {
    const dx = c.x - s.center.x;
    const dz = c.z - s.center.z;
    const d = Math.hypot(dx, dz);
    const need = r + s.radius;
    if (d >= need) return c;
    const k = d < 1e-6 ? 0 : need / d;
    return k ? { x: s.center.x + dx * k, z: s.center.z + dz * k } : { x: c.x + need, z: c.z };
  }
  const [u, v] = obbAxes(s);
  const rx = c.x - s.center.x;
  const rz = c.z - s.center.z;
  const a = rx * u.x + rz * u.z;
  const b = rx * v.x + rz * v.z;
  const qa = Math.max(-s.halfU, Math.min(s.halfU, a));
  const qb = Math.max(-s.halfV, Math.min(s.halfV, b));
  let na = a - qa;
  let nb = b - qb;
  const d = Math.hypot(na, nb);
  if (d >= r) return c;
  let ta: number;
  let tb: number;
  if (d > 1e-6) {
    na /= d;
    nb /= d;
    ta = qa + na * r;
    tb = qb + nb * r;
  } else if (s.halfU - Math.abs(a) < s.halfV - Math.abs(b)) {
    ta = (Math.sign(a) || 1) * (s.halfU + r);
    tb = b;
  } else {
    ta = a;
    tb = (Math.sign(b) || 1) * (s.halfV + r);
  }
  return { x: s.center.x + u.x * ta + v.x * tb, z: s.center.z + u.z * ta + v.z * tb };
}

const box = (b: Block): Shape => ({ kind: 'obb', center: { x: b.x, z: b.z }, halfU: b.halfZ, halfV: b.halfX, yaw: 0 });
const FURNITURE = [...SHELVES, FRIDGE, COUNTER].map(box);
const near = (a: Vec2, b: Vec2, r: number) => Math.hypot(a.x - b.x, a.z - b.z) < r;

/** The player outside the car: walking in the street and inside a shop, with a basket. */
export class OnFoot {
  prev: Vec2 & { yaw: number };
  speed = 0;
  /** The shop the player is in; positions are then room coordinates (see shops.ts). */
  shop: Shop | null = null;
  basket: Product[] = [];
  /** Everything paid for, carried in a bag. */
  bag: Product[] = [];

  constructor(
    public pos: Vec2,
    public yaw: number,
    private readonly shops: Shop[],
  ) {
    this.prev = { ...pos, yaw };
  }

  /** `forward` −1..1, `turn` −1..1 (+ = left). `shapes` lists what is solid near a point. */
  step(dt: number, forward: number, turn: number, run: boolean, shapes: (p: Vec2) => Shape[]): void {
    this.prev = { ...this.pos, yaw: this.yaw };
    this.yaw = wrapAngle(this.yaw + turn * 2.4 * dt);
    const want = forward > 0 ? forward * (run && !this.shop ? RUN : WALK) : forward * 1;
    this.speed += (want - this.speed) * Math.min(1, dt * 9);
    if (Math.abs(this.speed) < 0.02) this.speed = 0;
    let p = { x: this.pos.x + Math.sin(this.yaw) * this.speed * dt, z: this.pos.z + Math.cos(this.yaw) * this.speed * dt };
    const solid = this.shop ? FURNITURE : shapes(p);
    for (let k = 0; k < 3; k++) for (const s of solid) p = pushOut(p, RADIUS, s);
    if (this.shop) p = { x: Math.max(-ROOM.halfW + 0.3, Math.min(ROOM.halfW - 0.3, p.x)), z: Math.max(0.35, Math.min(ROOM.depth - 0.3, p.z)) };
    this.pos = p;
  }

  /** What the action key would do now; `car` is where one gets in. */
  action(car: Vec2 | null): FootAction | null {
    if (this.shop) {
      if (this.basket.length && near(this.pos, TILL, 1.3)) return { kind: 'pay', total: this.basket.reduce((a, x) => a + x.price, 0) };
      let best: { i: number; d: number } | null = null;
      SPOTS.forEach((s, i) => {
        const d = Math.hypot(s.stand.x - this.pos.x, s.stand.z - this.pos.z);
        if (d < 0.95 && (!best || d < best.d)) best = { i, d };
      });
      const b = best as { i: number; d: number } | null;
      if (b) return { kind: 'take', product: PRODUCT_BY_ID[this.shop.stock[b.i]] };
      return near(this.pos, { x: 0, z: 0.3 }, 1.4) ? { kind: 'leave_shop' } : null;
    }
    const shop = this.shops.find((s) => near(this.pos, s.door, 2.2));
    if (shop) return { kind: 'enter_shop', shop };
    return car && near(this.pos, car, 2.4) ? { kind: 'get_in' } : null;
  }

  enter(shop: Shop): void {
    this.shop = shop;
    this.place({ x: 0, z: 1.75 }, 0);
  }
  leave(): void {
    const s = this.shop!;
    this.shop = null;
    // Unpaid things stay in the shop.
    this.basket = [];
    this.place({ x: s.door.x + Math.sin(s.yaw) * 0.6, z: s.door.z + Math.cos(s.yaw) * 0.6 }, s.yaw);
  }
  pay(): Product[] {
    const paid = this.basket;
    this.bag.push(...paid);
    this.basket = [];
    return paid;
  }
  private place(pos: Vec2, yaw: number): void {
    this.pos = pos;
    this.yaw = yaw;
    this.speed = 0;
    this.prev = { ...pos, yaw };
  }
}

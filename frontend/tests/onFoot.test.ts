import { describe, expect, it } from 'vitest';
import { PHYSICS_HZ, SimulationEngine } from '../src/simulation/engine/SimulationEngine';
import { MISSIONS } from '../src/simulation/missions/missions';
import { FREE_DRIVE, type ScenarioConfig } from '../src/simulation/scenarios/types';
import { SHELVES, SPOTS, TILL } from '../src/simulation/player/shops';
import { VEHICLE_MODELS } from '../src/simulation/vehicles/catalog';
import type { Vec2 } from '../src/utils/math';

const quiet = (x: Partial<ScenarioConfig> = {}): ScenarioConfig => ({ ...FREE_DRIVE, traffic: { ...FREE_DRIVE.traffic, density: 'none' }, pedestrians: { ...FREE_DRIVE.pedestrians, density: 'none' }, ...x });
const run = (e: SimulationEngine, s: number) => {
  for (let i = 0; i < s * PHYSICS_HZ; i++) e.fixedStep();
};
const IDLE = { up: false, down: false, left: false, right: false, handbrake: false };

/** Walk with the real controls until close to a point (room or street coordinates). */
function walkTo(e: SimulationEngine, to: Vec2, within = 0.35): boolean {
  for (let i = 0; i < 60 * PHYSICS_HZ; i++) {
    const w = e.walker!;
    const dx = to.x - w.pos.x;
    const dz = to.z - w.pos.z;
    if (Math.hypot(dx, dz) < within) {
      e.setControls(IDLE);
      return true;
    }
    const off = Math.atan2(Math.sin(Math.atan2(dx, dz) - w.yaw), Math.cos(Math.atan2(dx, dz) - w.yaw));
    e.setControls({ ...IDLE, up: Math.abs(off) < 0.6, left: off > 0.05, right: off < -0.05 });
    e.fixedStep();
  }
  return false;
}

describe('errands on foot', () => {
  for (const m of MISSIONS.filter((x) => x.errand)) {
    it(`${m.id}: park, shop, pay, get back in, drive home`, () => {
      const e = new SimulationEngine(quiet({ mapId: m.mapId, mission: m, environment: m.environment }));
      const place = e.map.places.find((p) => p.id === m.destinationId)!;
      Object.assign(e.vehicle.pos, place.position);
      run(e, 1);
      expect(e.mission!.stage).toBe('shop');
      expect(e.mission!.status).toBe('active');
      expect(e.interact()).toBeNull();
      expect(e.engineOn).toBe(false);
      const door = e.footTarget()!;
      const shop = e.shops.find((s) => s.door === door)!;
      // Everything on the list is sold here.
      for (const id of m.errand!.items) expect(shop.stock).toContain(id);
      e.walker!.pos = { x: door.x + Math.sin(shop.yaw) * 1.5, z: door.z + Math.cos(shop.yaw) * 1.5 };
      expect(walkTo(e, door, 1)).toBe(true);
      expect(e.footAction()?.kind).toBe('enter_shop');
      e.interact();
      for (const id of m.errand!.items) {
        const spot = SPOTS[shop.stock.indexOf(id)].stand;
        // Round the shelves by the free lane in front of them.
        const via = { x: spot.x, z: spot.z > 7 ? 7.3 : 2.1 };
        if (Math.abs(e.walker!.pos.x - spot.x) > 0.8) {
          const lane = e.walker!.pos.z > 4.6 ? 7.3 : 2.1;
          expect(walkTo(e, { x: e.walker!.pos.x, z: lane })).toBe(true);
          if (spot.z > 7 && lane < 3) {
            expect(walkTo(e, { x: 0, z: 2.1 })).toBe(true);
            expect(walkTo(e, { x: 0, z: 7.3 })).toBe(true);
          } else if (spot.z < 7 && lane > 7) {
            expect(walkTo(e, { x: spot.x, z: 7.3 })).toBe(true);
          }
        }
        if (spot.z > 7 || e.walker!.pos.z < 3) expect(walkTo(e, via)).toBe(true);
        expect(walkTo(e, spot), `${id} can be reached`).toBe(true);
        const a = e.footAction();
        expect(a?.kind === 'take' && a.product.id).toBe(id);
        e.interact();
      }
      e.walker!.pos = { ...TILL };
      expect(e.footAction()?.kind).toBe('pay');
      e.interact();
      expect(e.mission!.stage).toBe('return');
      expect(e.destination?.id).toBe(m.errand!.returnTo);
      e.walker!.pos = { x: 0, z: 0.6 };
      e.interact();
      expect(e.walker!.shop).toBeNull();
      e.walker!.pos = { ...e.footTarget()! };
      e.interact();
      expect(e.walker).toBeNull();
      // Back at the wheel the car stays put until the seatbelt and the other steps are done.
      expect(e.startup?.holdsCar).toBe(true);
      e.setControls({ ...IDLE, up: true });
      run(e, 1);
      expect(Math.abs(e.vehicle.vx)).toBeLessThan(0.1);
      e.autoStart();
      run(e, 3);
      expect(e.vehicle.vx).toBeGreaterThan(2);
      Object.assign(e.vehicle.pos, e.map.places.find((p) => p.id === m.errand!.returnTo)!.position);
      run(e, 1);
      expect(e.mission!.status).toBe('success');
    });
  }

  it('never walks through shelves, and unpaid goods stay in the shop', () => {
    const e = new SimulationEngine(quiet());
    e.interact();
    e.walker!.enter(e.shops[0]);
    walkTo(e, { x: SHELVES[0].x, z: 4.6 }, 0.1);
    const p = e.walker!.pos;
    expect(Math.abs(p.x - SHELVES[0].x) >= SHELVES[0].halfX + 0.27 || Math.abs(p.z - SHELVES[0].z) >= SHELVES[0].halfZ + 0.27).toBe(true);
    e.walker!.pos = { ...SPOTS[0].stand };
    e.interact();
    expect(e.walker!.basket.length).toBe(1);
    e.walker!.leave();
    expect(e.walker!.basket.length + e.walker!.bag.length).toBe(0);
  });
});

describe('staying in the car', () => {
  it('is not possible to get out in a lesson, a driving test, a reaction test, or while moving', () => {
    const lesson = new SimulationEngine(quiet({ mapId: 'jp-school-01', lessonId: 'getting-started' }));
    const test = new SimulationEngine(quiet({ skillTest: { durationS: 120 } }));
    const hazard = new SimulationEngine(quiet({ hazardTest: true } as Partial<ScenarioConfig>));
    for (const e of [lesson, test, hazard]) {
      expect(e.interact()).not.toBeNull();
      expect(e.walker).toBeNull();
    }
    const e = new SimulationEngine(quiet());
    e.setControls({ ...IDLE, up: true });
    run(e, 2);
    expect(e.interact()).not.toBeNull();
    expect(e.walker).toBeNull();
  });
});

describe('a vehicle left standing', () => {
  for (const vehicleId of ['compact-rhd', 'motorcycle', 'scooter', 'bicycle', 'ebike'])
    for (const transmission of ['AT', 'MT'] as const)
      for (const reverse of [false, true])
        it(`${vehicleId} ${transmission}${reverse ? ', left in reverse' : ''}: stays where it was, and does not back away with its rider`, () => {
          const e = new SimulationEngine(quiet({ vehicleId } as Partial<ScenarioConfig>));
          const v = e.vehicle;
          v.transmission = transmission;
          if (reverse) {
            v.gear = 'R';
            v.mtGear = -1;
          }
          run(e, 0.5);
          expect(e.interact()).toBeNull();
          const at = { ...v.pos };
          const still = () => Math.hypot(v.pos.x - at.x, v.pos.z - at.z);
          run(e, 5);
          // Walking about, forwards and backwards, moves the person only.
          e.setControls({ ...IDLE, down: true });
          run(e, 3);
          e.setControls({ ...IDLE, up: true });
          run(e, 3);
          expect(still()).toBeLessThan(0.02);
          expect(v.gear).toBe('D');
          // Back in, with a walking key still held: nothing moves until it is let go.
          e.walker!.pos = { x: v.pos.x - Math.cos(v.yaw) * -1.3, z: v.pos.z + Math.sin(v.yaw) * -1.3 };
          for (let k = 0; k < 8 && e.footAction()?.kind !== 'get_in'; k++) e.walker!.pos = { x: v.pos.x + Math.cos(k) * 1.3, z: v.pos.z + Math.sin(k) * 1.3 };
          expect(e.footAction()?.kind).toBe('get_in');
          e.setControls({ ...IDLE, down: true });
          e.interact();
          e.autoStart();
          run(e, 3);
          expect(still()).toBeLessThan(0.02);
          e.setControls(IDLE);
          run(e, 0.3);
          e.setControls({ ...IDLE, up: true });
          run(e, 3);
          expect(v.vx).toBeGreaterThan(1);
        });
});

describe('getting out only at 0 km/h', () => {
  for (const { id } of VEHICLE_MODELS)
    it(`${id}: F does nothing while moving, however slowly, and works once stopped`, () => {
      const e = new SimulationEngine(quiet({ vehicleId: id }));
      const v = e.vehicle;
      run(e, 0.5);
      const kerb = { ...v.pos };
      for (const speed of [12, 3, 0.5, 0.1, -0.1, -1]) {
        v.vx = speed;
        expect(e.interact()?.en).toContain('0 km/h');
        expect(e.walker).toBeNull();
        expect(v.vx).toBe(speed);
      }
      // Pulling away, then coasting and braking to a stop with the real keys.
      v.vx = 0;
      e.setControls({ ...IDLE, up: true });
      run(e, 2);
      expect(e.interact()).not.toBeNull();
      e.setControls({ ...IDLE, down: true });
      for (let i = 0; i < 10 * PHYSICS_HZ && v.vx > 0; i++) {
        expect(e.interact()).not.toBeNull();
        e.fixedStep();
      }
      e.setControls(IDLE);
      run(e, 0.5);
      expect(Math.abs(v.vx)).toBe(0);
      Object.assign(v.pos, kerb); // the test drive may have ended in a junction, where nobody may get out
      run(e, 0.1);
      expect(e.interact()).toBeNull();
      expect(e.walker).not.toBeNull();
    });
});

describe('a walk and back', () => {
  for (const vehicleId of ['compact-rhd', 'motorcycle', 'bicycle'])
    it(`${vehicleId}: braked to a stop, left for a walk, and still there on return`, () => {
      const e = new SimulationEngine(quiet({ vehicleId }));
      const v = e.vehicle;
      e.setControls({ ...IDLE, up: true });
      run(e, 0.7); // short: it must not stop inside the junction ahead
      // The brake key is still held when F is pressed: that is what used to put it in reverse.
      e.setControls({ ...IDLE, down: true });
      for (let i = 0; i < 10 * PHYSICS_HZ && e.interact(); i++) e.fixedStep();
      expect(e.walker).not.toBeNull();
      const at = { ...v.pos };
      const moved = () => Math.hypot(v.pos.x - at.x, v.pos.z - at.z);
      run(e, 1);
      const home = { ...e.footTarget()! };
      const away = { x: home.x + Math.sin(v.yaw) * 12, z: home.z + Math.cos(v.yaw) * 12 };
      expect(walkTo(e, away, 0.6)).toBe(true);
      run(e, 10);
      expect(walkTo(e, home, 0.6)).toBe(true);
      expect(moved()).toBeLessThan(0.01);
      expect(e.footAction()?.kind).toBe('get_in');
      e.interact();
      run(e, 5);
      expect(moved()).toBeLessThan(0.01);
      expect(v.gear).toBe('D');
    });
});

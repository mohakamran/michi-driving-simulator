import * as THREE from 'three';
import type { Pedestrian, PedestrianSystem } from '../pedestrians/PedestrianSystem';
import { CURB_HEIGHT } from '../maps/RoadNetwork';
import type { SimulationEngine } from '../engine/SimulationEngine';
import { ROOM, type Shop, COUNTER, SHELVES } from '../player/shops';
import { lerp, wrapAngle } from '../../utils/math';
import { loadPeople, PeopleRenderer } from './PeopleRenderer';
import { ROOM_Y, ShopRoom } from './shopRoom';

const person = (id: number, kind: Pedestrian['kind'], gender: Pedestrian['gender'], look: number, height: number): Pedestrian =>
  ({
    id, kind, gender, look, height, mode: 'wait', speed: 0, blocked: false, fall: 0, fallYaw: 0, elev: 0, modeTime: 0, rushing: false, crossing: null, bridge: null,
    pose: { x: 0, z: 0, yaw: 0 }, prev: { x: 0, z: 0, yaw: 0 }, traits: { distracted: false, hurry: 1 },
  }) as unknown as Pedestrian;

/** Draws the player on foot, the shop they are in with its staff, and the view that follows them. */
export class FootRenderer {
  readonly root = new THREE.Group();
  readonly crowd = [person(1, 'adult', 'male', 4, 1.74), person(5, 'adult', 'female', 7, 1.62), person(9, 'elderly', 'female', 12, 1.52)];
  private people: PeopleRenderer | null = null;
  private room: ShopRoom | null = null;
  private roomShop: Shop | null = null;
  private readonly bag: THREE.Mesh;
  private yaw = 0;
  private started = false;
  private readonly look = new THREE.Vector3();

  constructor(shadows: boolean) {
    this.root.visible = false;
    this.bag = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 0.3, 4, 1).rotateY(Math.PI / 4).scale(1.1, 1, 0.6), new THREE.MeshStandardMaterial({ color: '#f1efe9', roughness: 0.5 }));
    this.bag.castShadow = shadows;
    this.root.add(this.bag);
    void loadPeople()
      .then((a) => {
        this.people = new PeopleRenderer({ peds: this.crowd } as unknown as PedestrianSystem, shadows, a);
        this.root.add(this.people.root);
      })
      .catch(() => undefined);
  }

  /** Returns the ceiling lights' position while inside a shop (for the scene's lamp pool). */
  update(engine: SimulationEngine, cam: THREE.PerspectiveCamera, firstPerson: boolean, alpha: number, dt: number, head: { yaw: number; pitch: number }): THREE.Vector3 | null {
    const w = engine.walker;
    this.root.visible = !!w;
    if (!w) {
      this.started = false;
      return null;
    }
    if (this.roomShop !== w.shop) {
      if (this.room) {
        this.root.remove(this.room.group);
        this.room.dispose();
      }
      this.room = w.shop ? new ShopRoom(w.shop) : null;
      if (this.room) this.root.add(this.room.group);
      this.roomShop = w.shop;
      this.started = false;
    }
    const ox = w.shop?.door.x ?? 0;
    const oz = w.shop?.door.z ?? 0;
    const x = ox + lerp(w.prev.x, w.pos.x, alpha);
    const z = oz + lerp(w.prev.z, w.pos.z, alpha);
    const yaw = w.prev.yaw + wrapAngle(w.yaw - w.prev.yaw) * alpha;
    const y = w.shop ? ROOM_Y : engine.groundHeight(w.pos);

    const [me, clerk, guest] = this.crowd;
    const place = (p: Pedestrian, px: number, pz: number, pyaw: number, speed: number, show: boolean, py: number) => {
      Object.assign(p.pose, { x: px, z: pz, yaw: pyaw });
      Object.assign(p.prev, p.pose);
      p.elev = (show ? py : -500) - CURB_HEIGHT;
      p.mode = Math.abs(speed) > 0.15 ? 'walk' : 'wait';
      p.speed = speed;
      p.blocked = false;
    };
    place(me, x, z, yaw, w.speed, !firstPerson, y);
    // The clerk faces the customer; an older shopper studies the shelf.
    place(clerk, ox + 4.95, oz + 3.2, -Math.PI / 2, 0, !!w.shop, ROOM_Y);
    place(guest, ox - 3, oz + 5.2, Math.PI / 2, 0, !!w.shop, ROOM_Y);
    this.people?.update(alpha, dt);
    this.bag.visible = w.bag.length > 0 && !firstPerson;
    this.bag.position.set(x - Math.cos(yaw) * 0.3, y + 0.52, z + Math.sin(yaw) * 0.3);
    this.bag.rotation.y = yaw;

    // Camera: over the shoulder from behind, or from the eyes.
    if (!this.started) {
      this.yaw = yaw;
      this.started = true;
    }
    this.yaw += wrapAngle(yaw - this.yaw) * (1 - Math.exp(-dt * (firstPerson ? 20 : 6)));
    const view = this.yaw + head.yaw;
    const sx = Math.sin(view);
    const sz = Math.cos(view);
    if (firstPerson) {
      cam.position.set(x + sx * 0.08, y + 1.6, z + sz * 0.08);
      this.look.set(x + sx * 4, y + 1.45 + head.pitch * 4, z + sz * 4);
    } else {
      let back = w.shop ? 2.3 : 3.4;
      // Never inside a shelf: come closer instead.
      if (w.shop)
        while (back > 0.7 && [...SHELVES, COUNTER].some((b) => Math.abs(w.pos.x - sx * back - b.x) < b.halfX + 0.2 && Math.abs(w.pos.z - sz * back - b.z) < b.halfZ + 0.2)) back -= 0.1;
      let cx = x - sx * back;
      let cz = z - sz * back;
      if (w.shop) {
        cx = ox + THREE.MathUtils.clamp(cx - ox, -ROOM.halfW + 0.25, ROOM.halfW - 0.25);
        cz = oz + THREE.MathUtils.clamp(cz - oz, 0.25, ROOM.depth - 0.25);
      }
      cam.position.set(cx, y + (w.shop ? 2.05 : 2.1), cz);
      this.look.set(x + sx * 1.6, y + 1.25 + head.pitch * 2, z + sz * 1.6);
    }
    cam.up.set(0, 1, 0);
    cam.lookAt(this.look);
    const fov = w.shop || firstPerson ? 68 : 58;
    if (Math.abs(cam.fov - fov) > 0.1) {
      cam.fov = fov;
      cam.updateProjectionMatrix();
    }
    return w.shop ? new THREE.Vector3(ox, ROOM_Y + ROOM.height - 0.3, oz + ROOM.depth / 2) : null;
  }
}

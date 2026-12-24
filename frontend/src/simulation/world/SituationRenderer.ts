import * as THREE from 'three';
import type { AnimalKind, Site, SituationSystem } from '../situations/SituationSystem';
import { samplePolyline } from '../traffic/polyline';
import { aiSpec, buildCarModel } from '../vehicles/carModel';
import { wrapAngle } from '../../utils/math';
import { AMBULANCE } from '../situations/SituationSystem';

function board(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}
const FONT = '"Hiragino Sans", "Yu Gothic", "Noto Sans JP", sans-serif';

/** Draws the road situations: what stands on the road, animals and the ambulance. */
export class SituationRenderer {
  readonly root = new THREE.Group();
  private readonly animals: Record<AnimalKind, { g: THREE.Group; legs: THREE.Object3D[] }>;
  private readonly ambulance = new THREE.Group();
  private readonly beacons: THREE.MeshStandardMaterial[] = [];
  private readonly flash: THREE.PointLight;
  private readonly lamps = new THREE.MeshStandardMaterial({ color: '#5a1a05', emissive: '#ff5a10', emissiveIntensity: 0 });
  private readonly made: { dispose(): void }[] = [this.lamps];

  constructor(private readonly sys: SituationSystem, private readonly shadows: boolean) {
    for (const s of sys.sites) this.root.add(this.site(s));
    this.animals = { cat: this.animal(0.25, '#c98a4a', '#f3e6d2', 0.42), tanuki: this.animal(0.31, '#7a6148', '#2e2620', 0.5), deer: this.animal(0.85, '#a0703f', '#f0e2cc', 1.25) };
    const antler = new THREE.CylinderGeometry(0.012, 0.022, 0.42, 5);
    for (const x of [-0.08, 0.08]) {
      const a = this.mesh(antler, '#5b4630');
      a.position.set(x * 1.7, 1.66, 0.66);
      a.rotation.z = -x * 5;
      this.animals.deer.g.add(a);
    }
    for (const a of Object.values(this.animals)) {
      a.g.visible = false;
      this.root.add(a.g);
    }
    this.flash = new THREE.PointLight('#ff2a1a', 0, 40, 1.5);
    this.buildAmbulance();
    this.root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && !m.userData.flat) m.castShadow = shadows;
    });
  }

  private mesh(geo: THREE.BufferGeometry, mat: string | THREE.Material): THREE.Mesh {
    this.made.push(geo);
    const material = typeof mat === 'string' ? new THREE.MeshStandardMaterial({ color: mat, roughness: 0.75 }) : mat;
    this.made.push(material);
    const m = new THREE.Mesh(geo, material);
    m.receiveShadow = this.shadows;
    return m;
  }

  /** Everything of one site, in world coordinates. */
  private site(s: Site): THREE.Group {
    const g = new THREE.Group();
    const at = (along: number, lat: number) => this.sys.at(s.lane, along, lat);
    const put = (o: THREE.Object3D, p: { x: number; z: number }, y: number, yaw = s.yaw) => {
      o.position.set(p.x, y, p.z);
      o.rotation.y = yaw;
      g.add(o);
      return o;
    };
    if (s.kind === 'roadworks') {
      const cone = new THREE.ConeGeometry(0.15, 0.68, 14);
      const band = new THREE.CylinderGeometry(0.072, 0.1, 0.14, 14);
      const foot = new THREE.BoxGeometry(0.38, 0.05, 0.38);
      const orange = new THREE.MeshStandardMaterial({ color: '#f0530e', roughness: 0.6 });
      const white = new THREE.MeshStandardMaterial({ color: '#f5f5f0', roughness: 0.4 });
      const dark = new THREE.MeshStandardMaterial({ color: '#26282b', roughness: 0.9 });
      const cones = this.sys.cones(s);
      cones.forEach((p, i) => {
        put(this.mesh(cone, orange), p, 0.38);
        put(this.mesh(band, white), p, 0.4);
        put(this.mesh(foot, dark), p, 0.025);
        if (i % 2 === 0) put(this.mesh(new THREE.SphereGeometry(0.055, 10, 8), this.lamps), p, 0.75);
      });
      // 工事用バリケード: striped boards along the open side and across the front.
      const stripes = board(256, 32, (c) => {
        c.fillStyle = '#f4c400';
        c.fillRect(0, 0, 256, 32);
        c.fillStyle = '#16181a';
        for (let x = -32; x < 256; x += 42) {
          c.beginPath();
          c.moveTo(x, 32);
          c.lineTo(x + 21, 32);
          c.lineTo(x + 45, 0);
          c.lineTo(x + 24, 0);
          c.fill();
        }
      });
      this.made.push(stripes);
      const striped = new THREE.MeshStandardMaterial({ map: stripes, roughness: 0.6 });
      const fence = (along: number, lat: number, yaw: number, w: number) => {
        for (const y of [0.5, 0.85]) put(this.mesh(new THREE.BoxGeometry(w, 0.2, 0.04), striped), at(along, lat), y, yaw);
        for (const k of [-1, 1]) {
          const p = at(along, lat);
          put(this.mesh(new THREE.BoxGeometry(0.05, 1, 0.35), dark), { x: p.x + Math.cos(yaw) * k * w * 0.42, z: p.z - Math.sin(yaw) * k * w * 0.42 }, 0.5, yaw);
        }
      };
      fence(s.s0 + 1, (s.kerb + s.inner) / 2 + 0.15, s.yaw, 1.15);
      for (let d = 6; d < 15; d += 4) fence(s.s0 + d, s.inner + 0.3, s.yaw + Math.PI / 2, 1.7);
      // The dug-up strip, a heap of earth and a compressor.
      const hole = this.mesh(new THREE.PlaneGeometry(1.05, 9), '#4a3d30');
      hole.userData.flat = true;
      hole.geometry.rotateX(-Math.PI / 2);
      put(hole, at(s.s0 + 8.5, (s.kerb + s.inner) / 2 + 0.3), 0.024);
      put(this.mesh(new THREE.ConeGeometry(0.55, 0.55, 9), '#6b563e'), at(s.s0 + 12.4, (s.kerb + s.inner) / 2 + 0.25), 0.27);
      put(this.mesh(new THREE.BoxGeometry(0.75, 0.85, 1.4), '#e3a51c'), at(s.s0 + 3.4, (s.kerb + s.inner) / 2 + 0.25), 0.52);
      this.sign(g, at(s.s0 - 30, s.kerb + 0.75), s.yaw, ['工事中', '徐行'], '#e8590c');
    } else if (s.kind === 'breakdown') {
      // 停止表示器材: the red reflecting triangle, 20 m behind the car.
      const tri = new THREE.Group();
      const red = new THREE.MeshStandardMaterial({ color: '#d2160f', emissive: '#c01008', emissiveIntensity: 0.55, roughness: 0.4 });
      for (let i = 0; i < 3; i++) {
        const b = this.mesh(new THREE.BoxGeometry(0.62, 0.08, 0.03), red);
        const a = (i * 2 * Math.PI) / 3;
        b.position.set(Math.sin(a) * 0.17, 0.27 - Math.cos(a) * 0.17, 0);
        b.rotation.z = a;
        tri.add(b);
      }
      put(tri, at(s.s0 - 20, s.kerb - 0.55), 0.03);
    } else if (s.kind === 'cargo') {
      const card = board(128, 128, (c) => {
        c.fillStyle = '#b98a55';
        c.fillRect(0, 0, 128, 128);
        c.fillStyle = '#d9c08e';
        c.fillRect(54, 0, 20, 128);
        c.fillStyle = '#7a4f24';
        c.font = `bold 20px ${FONT}`;
        c.fillText('天地無用', 6, 112);
      });
      this.made.push(card);
      const mat = new THREE.MeshStandardMaterial({ map: card, roughness: 0.9 });
      for (const b of this.sys.boxes(s)) put(this.mesh(new THREE.BoxGeometry(b.half * 2, b.half * 1.5, b.half * 2), mat), b.at, b.half * 0.75, b.yaw);
    } else {
      const look = { puddle: ['#5f7280', 0.03, 0.62], ice: ['#d6ecf7', 0.06, 0.6], sand: ['#c2a878', 0.95, 0.85] }[s.variant!] as [string, number, number];
      const soft = board(128, 128, (c) => {
        // The alpha map reads brightness: black = clear.
        c.fillStyle = '#000';
        c.fillRect(0, 0, 128, 128);
        for (const [x, y, r] of [[64, 64, 60], [44, 40, 34], [86, 86, 36], [42, 92, 30], [88, 36, 30]]) {
          const q = c.createRadialGradient(x, y, r * 0.35, x, y, r);
          q.addColorStop(0, 'rgba(255,255,255,1)');
          q.addColorStop(1, 'rgba(255,255,255,0)');
          c.fillStyle = q;
          c.fillRect(0, 0, 128, 128);
        }
      });
      this.made.push(soft);
      const mat = new THREE.MeshStandardMaterial({ color: look[0], roughness: look[1], metalness: s.variant === 'sand' ? 0 : 0.25, alphaMap: soft, transparent: true, opacity: look[2], depthWrite: false });
      // The patch stops at the kerb and a little over the middle of the road.
      const w = s.kerb * 1.9;
      const geo = new THREE.PlaneGeometry(w, s.s1 - s.s0 + 1.5).rotateX(-Math.PI / 2);
      const patch = this.mesh(geo, mat);
      patch.userData.flat = true;
      put(patch, at((s.s0 + s.s1) / 2, s.kerb - w / 2), 0.03);
      this.sign(g, at(s.s0 - 24, s.kerb + 0.75), s.yaw, ['スリップ', '注意'], '#c79a00');
    }
    return g;
  }

  /** A board on two posts at the pavement edge, facing the traffic that comes along the lane. */
  private sign(g: THREE.Group, p: { x: number; z: number }, yaw: number, lines: string[], colour: string): void {
    const tex = board(160, 224, (c) => {
      c.fillStyle = '#fbfbf7';
      c.fillRect(0, 0, 160, 224);
      c.fillStyle = colour;
      c.fillRect(0, 0, 160, 92);
      c.beginPath();
      c.fillStyle = '#ffd400';
      c.moveTo(80, 10);
      c.lineTo(122, 80);
      c.lineTo(38, 80);
      c.fill();
      c.fillStyle = '#16181a';
      c.textAlign = 'center';
      c.font = 'bold 52px Arial';
      c.fillText('!', 80, 74);
      c.font = `bold 38px ${FONT}`;
      lines.forEach((l, i) => c.fillText(l, 80, 142 + i * 50, 148));
    });
    this.made.push(tex);
    const m = this.mesh(new THREE.PlaneGeometry(0.62, 0.87), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6, side: THREE.DoubleSide }));
    m.position.set(p.x, 1.3, p.z);
    m.rotation.y = yaw + Math.PI;
    g.add(m);
    const back = this.mesh(new THREE.PlaneGeometry(0.62, 0.87), '#8b8f93');
    back.position.set(p.x + Math.sin(yaw) * 0.01, 1.3, p.z + Math.cos(yaw) * 0.01);
    back.rotation.y = yaw;
    g.add(back);
    for (const k of [-0.24, 0.24]) {
      const post = this.mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.9, 6), '#8b8f93');
      post.position.set(p.x + Math.cos(yaw) * k, 0.45, p.z - Math.sin(yaw) * k);
      g.add(post);
    }
  }

  /** A four-legged animal: body, head, legs that swing, tail. `h` = height of the back, `l` = body length. */
  private animal(h: number, fur: string, light: string, l: number): { g: THREE.Group; legs: THREE.Object3D[] } {
    const g = new THREE.Group();
    const tall = h > 0.6;
    const r = l * (tall ? 0.2 : 0.165);
    const body = this.mesh(new THREE.CapsuleGeometry(r, l * 0.55, 6, 12).rotateX(Math.PI / 2), fur);
    body.position.y = h;
    g.add(body);
    const belly = this.mesh(new THREE.CapsuleGeometry(r * 0.8, l * 0.4, 5, 10).rotateX(Math.PI / 2), light);
    belly.position.y = h - r * 0.35;
    g.add(belly);
    const headY = tall ? h + l * 0.48 : h + r * 0.9;
    const headZ = l * (tall ? 0.52 : 0.5);
    if (tall) {
      const neck = this.mesh(new THREE.CylinderGeometry(r * 0.42, r * 0.7, l * 0.55, 9), fur);
      neck.position.set(0, h + l * 0.25, l * 0.42);
      neck.rotation.x = 0.4;
      g.add(neck);
    }
    const head = this.mesh(new THREE.SphereGeometry(r * (tall ? 0.62 : 0.85), 12, 10), fur);
    head.position.set(0, headY, headZ);
    head.scale.z = 1.25;
    g.add(head);
    const nose = this.mesh(new THREE.SphereGeometry(r * 0.38, 10, 8), light);
    nose.position.set(0, headY - r * 0.18, headZ + r * (tall ? 0.75 : 0.85));
    g.add(nose);
    for (const x of [-1, 1]) {
      const ear = this.mesh(new THREE.ConeGeometry(r * 0.25, r * 0.6, 7), fur);
      ear.position.set(x * r * 0.42, headY + r * 0.75, headZ - r * 0.1);
      g.add(ear);
    }
    const tail = this.mesh(new THREE.CapsuleGeometry(r * (tall ? 0.2 : 0.32), l * (tall ? 0.08 : 0.35), 4, 8).rotateX(Math.PI / 2 + 0.5), fur);
    tail.position.set(0, h + r * 0.45, -l * 0.52);
    g.add(tail);
    const legs: THREE.Object3D[] = [];
    for (const z of [0.3, -0.3])
      for (const x of [-1, 1]) {
        const hip = new THREE.Group();
        hip.position.set(x * r * 0.6, h - r * 0.2, z * l);
        const leg = this.mesh(new THREE.CylinderGeometry(r * 0.24, r * 0.15, h - r * 0.2, 7), fur);
        leg.position.y = -(h - r * 0.2) / 2;
        hip.add(leg);
        g.add(hip);
        legs.push(hip);
      }
    return { g, legs };
  }

  /** A white high-roof van with the red stripe, light bar and 救急 markings. */
  private buildAmbulance(): void {
    const car = buildCarModel(aiSpec('minivan', AMBULANCE.length, AMBULANCE.width), '#fafaf8', { lights: true, style: 'minivan' });
    this.ambulance.add(car.root);
    const half = (car.exterior?.halfWidth ?? AMBULANCE.width / 2) + 0.012;
    // The raised roof of the patient's compartment.
    const roof = car.exterior ? car.exterior.top : car.profile.roof;
    const box = this.mesh(new THREE.CapsuleGeometry(0.16, AMBULANCE.length * 0.5, 6, 14).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#fafaf8', roughness: 0.35 }));
    box.scale.x = 4.4;
    box.position.set(0, roof - 0.05, -0.45);
    this.ambulance.add(box);
    const top = roof + 0.04;
    const side = board(1024, 160, (c) => {
      c.fillStyle = '#d4141c';
      c.fillRect(0, 96, 1024, 40);
      c.font = `bold 78px ${FONT}`;
      c.textAlign = 'center';
      c.fillText('救急  AMBULANCE', 512, 78);
    });
    this.made.push(side);
    for (const x of [1, -1]) {
      const p = this.mesh(new THREE.PlaneGeometry(4.4, 0.69), new THREE.MeshStandardMaterial({ map: side, transparent: true, roughness: 0.5 }));
      p.userData.flat = true;
      p.position.set(x * half, car.profile.belt - 0.12, -0.15);
      p.rotation.y = (x * Math.PI) / 2;
      this.ambulance.add(p);
    }
    for (const z of [AMBULANCE.length / 2 - 2, -AMBULANCE.length / 2 + 0.95])
      for (const x of [-0.36, 0.36]) {
        const m = new THREE.MeshStandardMaterial({ color: '#5a0505', emissive: '#ff1a1a', emissiveIntensity: 0 });
        const lens = this.mesh(new THREE.BoxGeometry(0.56, 0.15, 0.26), m);
        lens.position.set(x, top + 0.08, z);
        this.ambulance.add(lens);
        this.beacons.push(m);
      }
    this.flash.position.set(0, top + 0.6, 0.8);
    this.ambulance.add(this.flash);
    car.headLights.emissiveIntensity = 3;
    this.ambulance.visible = false;
    this.root.add(this.ambulance);
  }

  update(alpha: number, time: number, night: number): void {
    this.lamps.emissiveIntensity = Math.sin(time * 5) > 0 ? 3.5 : 0.1;
    const a = this.sys.animal;
    for (const [k, v] of Object.entries(this.animals)) v.g.visible = a?.kind === k;
    if (a) {
      const { g, legs } = this.animals[a.kind];
      const moving = a.at >= 0;
      const f = time * (a.kind === 'deer' ? 11 : 17);
      g.position.set(a.prev.x + (a.pos.x - a.prev.x) * alpha, moving ? Math.abs(Math.sin(f / 2)) * (a.kind === 'deer' ? 0.14 : 0.05) : 0, a.prev.z + (a.pos.z - a.prev.z) * alpha);
      g.rotation.y = a.yaw;
      legs.forEach((l, i) => (l.rotation.x = moving ? Math.sin(f + (i < 2 ? 0 : 2.4) + (i % 2) * 0.5) * 0.7 : 0));
    }
    const u = this.sys.ambulance;
    this.ambulance.visible = !!u;
    if (!u) return;
    this.ambulance.position.set(u.prev.x + (u.pose.x - u.prev.x) * alpha, 0, u.prev.z + (u.pose.z - u.prev.z) * alpha);
    this.ambulance.rotation.y = u.prev.yaw + wrapAngle(u.pose.yaw - u.prev.yaw) * alpha;
    this.beacons.forEach((m, i) => (m.emissiveIntensity = Math.sin(time * 14 + i * 1.7) > 0 ? 6 : 0.3));
    this.flash.intensity = (0.3 + night) * 25 * (0.5 + 0.5 * Math.sin(time * 14));
  }

  /** Where a site is, for tests and pictures. */
  static poseOf(s: Site): { x: number; z: number; yaw: number } {
    return samplePolyline(s.lane, s.s0);
  }

  dispose(): void {
    for (const x of this.made) x.dispose();
  }
}

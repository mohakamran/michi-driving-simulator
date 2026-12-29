import { onRailway } from './railway';
import * as THREE from 'three';
import type { MapDef } from '../maps/types';
import { CURB_HEIGHT, type RoadNetwork } from '../maps/RoadNetwork';
import { CourseGeometry, halfWidthAt, MOUTH_R, mouthGaps, rampHeight } from '../course/CourseGeometry';
import { makePolyline, samplePolyline } from '../traffic/polyline';
import type { Prop } from './layout';
import { asphaltTexture, concreteTexture } from './textures';

const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial({ roughness: 0.85, ...o });

/** Triangle soup helper. */
class Soup {
  pos: number[] = [];
  uv: number[] = [];
  quad(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, uvScale = 0.15) {
    for (const v of [a, b, c, a, c, d]) {
      this.pos.push(v.x, v.y, v.z);
      this.uv.push(v.x * uvScale, v.z * uvScale + v.y * uvScale);
    }
  }
  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.computeVertexNormals();
    return g;
  }
}

/**
 * Course elements: paved surfaces at kerb level (hills follow their profile,
 * with retaining walls), concrete kerbs along both edges, square-cornered
 * cranks; level-crossing rails; striped bay poles; the school sign board.
 */
export function buildCourse(map: MapDef, net: RoadNetwork, props: Prop[], shadows: boolean): THREE.Group {
  const root = new THREE.Group();
  const paved = new Soup();
  const kerb = new Soup();
  const wall = new Soup();
  const verge = new Soup();
  const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const KERB_H = 0.14;
  const KERB_W = 0.28;
  for (const def of map.coursePieces ?? []) {
    const line = makePolyline(def.points);
    const half = def.width / 2;
    const h = (s: number) => 0.008 + rampHeight(line.length, s, CURB_HEIGHT) + CourseGeometry.hillHeight(def, s);
    // Pavement beside each mouth, up to its rounded kerbs.
    for (const [m, end] of mouthGaps(def).map((q, i) => [q, i] as const)) {
      const at = def.points[end ? def.points.length - 1 : 0];
      const into = Math.sign((m.minZ + m.maxZ) / 2 - at.z);
      const depth = m.maxZ - m.minZ;
      for (let d = 0; d < depth - 1e-6; d += 0.25) {
        const d2 = Math.min(depth, d + 0.25);
        for (const side of [1, -1]) {
          const x = (q: number) => at.x + side * halfWidthAt(def, line.length, q);
          const far = at.x + side * (half + MOUTH_R);
          verge.quad(V(x(d), CURB_HEIGHT, at.z + into * d), V(far, CURB_HEIGHT, at.z + into * d), V(far, CURB_HEIGHT, at.z + into * d2), V(x(d2), CURB_HEIGHT, at.z + into * d2), 0.5);
        }
      }
    }
    if (def.kind === 'crank') {
      // Rectangular segments plus square corner pads.
      for (let i = 0; i < def.points.length - 1; i++) {
        const a = def.points[i];
        const b = def.points[i + 1];
        const minX = Math.min(a.x, b.x) - (a.x === b.x ? half : 0);
        const maxX = Math.max(a.x, b.x) + (a.x === b.x ? half : 0);
        const inset = 4; // the mouths are drawn as ramps below
        const minZ = Math.min(a.z, b.z) - (a.z === b.z ? half : 0) + ((i === 0 && a.z < b.z) || (i === def.points.length - 2 && b.z < a.z) ? inset : 0);
        const maxZ = Math.max(a.z, b.z) + (a.z === b.z ? half : 0) - ((i === 0 && a.z > b.z) || (i === def.points.length - 2 && b.z > a.z) ? inset : 0);
        const y = h(line.length / 2);
        paved.quad(V(minX, y, minZ), V(minX, y, maxZ), V(maxX, y, maxZ), V(maxX, y, minZ));
      }
      for (let i = 1; i < def.points.length - 1; i++) {
        const v = def.points[i];
        const y = h(line.length / 2) + 0.001;
        paved.quad(V(v.x - half, y, v.z - half), V(v.x - half, y, v.z + half), V(v.x + half, y, v.z + half), V(v.x + half, y, v.z - half));
      }
      for (const [p, into] of [[def.points[0], Math.sign(def.points[1].z - def.points[0].z)], [def.points[def.points.length - 1], Math.sign(def.points[def.points.length - 2].z - def.points[def.points.length - 1].z)]] as const) {
        for (let d = 0; d < 4; d += 0.25) {
          const [w0, w1] = [halfWidthAt(def, line.length, d), halfWidthAt(def, line.length, d + 0.25)];
          paved.quad(V(p.x - w0, h(d), p.z + into * d), V(p.x + w0, h(d), p.z + into * d), V(p.x + w1, h(d + 0.25), p.z + into * (d + 0.25)), V(p.x - w1, h(d + 0.25), p.z + into * (d + 0.25)));
        }
      }
      // Kerbs: trace the outline of the union (left and right offset polylines with square corners).
      for (const side of [1, -1]) {
        const off: THREE.Vector3[] = [];
        for (let i = 0; i < def.points.length; i++) {
          const p = def.points[i];
          const prev = def.points[Math.max(0, i - 1)];
          const next = def.points[Math.min(def.points.length - 1, i + 1)];
          const d1 = norm(sub2(p, prev.x === p.x && prev.z === p.z ? p : prev));
          const d2 = norm(sub2(next.x === p.x && next.z === p.z ? p : next, p));
          const n1 = { x: d1.z, z: -d1.x };
          const n2 = { x: d2.z, z: -d2.x };
          const n = i === 0 ? n2 : i === def.points.length - 1 ? n1 : { x: n1.x + n2.x, z: n1.z + n2.z };
          const y = h(line.length / 2);
          const o = V(p.x + n.x * side * (half + KERB_W / 2), y, p.z + n.z * side * (half + KERB_W / 2));
          const mouth = i === 0 ? next : i === def.points.length - 1 ? prev : null;
          if (!mouth) {
            off.push(o);
            continue;
          }
          const into = Math.sign(mouth.z - p.z);
          const curve: THREE.Vector3[] = [];
          for (let d = 0; d <= 4; d += 0.25) curve.push(V(p.x + n.x * side * (halfWidthAt(def, line.length, d) + KERB_W / 2), Math.max(h(d), CURB_HEIGHT - 0.1), p.z + into * d));
          off.push(...(i === 0 ? curve : curve.reverse()));
        }
        kerbRibbon(kerb, off, KERB_W, KERB_H);
      }
    } else {
      const N = Math.max(8, Math.ceil(line.length / 0.4));
      const left: THREE.Vector3[] = [];
      const right: THREE.Vector3[] = [];
      const kl: THREE.Vector3[] = [];
      const kr: THREE.Vector3[] = [];
      for (let i = 0; i <= N; i++) {
        const s = (line.length * i) / N;
        const pose = samplePolyline(line, s);
        const nx = Math.cos(pose.yaw);
        const nz = -Math.sin(pose.yaw);
        const y = h(s);
        const half = halfWidthAt(def, line.length, s);
        const ky = Math.max(y, CURB_HEIGHT - 0.1);
        left.push(V(pose.x + nx * half, y, pose.z + nz * half));
        right.push(V(pose.x - nx * half, y, pose.z - nz * half));
        kl.push(V(pose.x + nx * (half + KERB_W / 2), ky, pose.z + nz * (half + KERB_W / 2)));
        kr.push(V(pose.x - nx * (half + KERB_W / 2), ky, pose.z - nz * (half + KERB_W / 2)));
      }
      for (let i = 0; i < N; i++) paved.quad(left[i], right[i], right[i + 1], left[i + 1]);
      kerbRibbon(kerb, kl, KERB_W, KERB_H);
      kerbRibbon(kerb, kr, KERB_W, KERB_H);
      if (def.hill) {
        // Retaining walls under the raised section.
        for (const edge of [kl, kr]) {
          for (let i = 0; i < N; i++) {
            const a = edge[i];
            const b = edge[i + 1];
            if (a.y <= CURB_HEIGHT + 0.02 && b.y <= CURB_HEIGHT + 0.02) continue;
            wall.quad(V(a.x, CURB_HEIGHT, a.z), V(b.x, CURB_HEIGHT, b.z), V(b.x, b.y, b.z), V(a.x, a.y, a.z), 0.3);
          }
        }
      }
    }
  }
  const asphalt = asphaltTexture().clone();
  asphalt.needsUpdate = true;
  const mk = (g: THREE.BufferGeometry, m: THREE.Material, cast = false) => {
    const me = new THREE.Mesh(g, m);
    me.receiveShadow = shadows;
    me.castShadow = shadows && cast;
    root.add(me);
  };
  if (paved.pos.length) mk(paved.build(), std({ map: asphalt, roughness: 0.95, side: THREE.DoubleSide }));
  if (verge.pos.length) mk(verge.build(), std({ map: concreteTexture(), side: THREE.DoubleSide }));
  if (kerb.pos.length) mk(kerb.build(), std({ color: '#d8d4ca', roughness: 0.9 }), true);
  if (wall.pos.length) mk(wall.build(), std({ color: '#a39e94', side: THREE.DoubleSide }), true);

  // Level crossings: dark crossing panels across the road, rails and sleepers running off both sides.
  for (const rc of map.railCrossings ?? []) {
    const r = net.road(rc.roadId);
    const c = { x: r.fullStart.x + r.dir.x * rc.s, z: r.fullStart.z + r.dir.z * rc.s };
    const real = onRailway(map, r, rc.s);
    const across = { x: r.left.x, z: r.left.z };
    const along = r.dir;
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), std({ color: '#2b2c2e', roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2 }));
    panel.rotation.x = -Math.PI / 2;
    panel.rotation.z = Math.atan2(across.x, across.z);
    panel.scale.set(rc.width - 2, r.halfWidth * 2 + 2.4, 1);
    panel.position.set(c.x, 0.013, c.z);
    root.add(panel);
    // A short mock track (模擬踏切) like a real driving school: rails set flush into the road surface,
    // a low ballast bed on the ground either side, and a buffer stop (車止め) at each end. Nothing floats:
    // the bed sits on the ground and never passes over the carriageway.
    const railMat = std({ color: '#7d7f83', metalness: 0.8, roughness: 0.35 });
    const sleeperMat = std({ color: '#5a4a3a' });
    const ballastMat = std({ color: '#7b766d', roughness: 1 });
    const yaw = Math.atan2(across.x, across.z);
    const roadHalf = r.halfWidth + 0.2;
    const stub = real ? 0 : 14; // m of track each side beyond the road edge
    const BED = 0.16; // ballast bed height (≈ kerb height, so it meets the footway flush)
    const at = (t: number, o: number, y: number) => new THREE.Vector3(c.x + across.x * t + along.x * o, y, c.z + across.z * t + along.z * o);
    // Rails across the road: flush with the crossing panel.
    for (const o of [-0.53, 0.53]) {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.03, roadHalf * 2), railMat);
      rail.position.copy(at(0, o, 0.02));
      rail.rotation.y = yaw;
      root.add(rail);
    }
    // Where the pavements cross the line: a raised deck with the rails let into it.
    if (real)
      for (const side of [-1, 1]) {
        const w = r.def.sidewalkWidth + 0.2;
        const mid = side * (r.halfWidth + w / 2);
        const deck = new THREE.Mesh(new THREE.BoxGeometry(rc.width - 2, 0.2, w), std({ color: '#3a3b3d', roughness: 0.85 }));
        deck.position.copy(at(mid, 0, 0.063));
        deck.rotation.y = yaw;
        root.add(deck);
        for (const o of [-0.53, 0.53]) {
          const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.03, w), railMat);
          rail.position.copy(at(mid, o, 0.165));
          rail.rotation.y = yaw;
          root.add(rail);
        }
      }
    const sleeperGeo = new THREE.BoxGeometry(2.0, 0.08, 0.22);
    const perSide = Math.floor(stub / 0.6);
    const sleepers = !stub ? null : new THREE.InstancedMesh(sleeperGeo, sleeperMat, perSide * 2);
    let k = 0;
    const stopMat = std({ color: '#c8322b', roughness: 0.6 });
    const stopWhite = std({ color: '#f1f1ee', roughness: 0.6 });
    // On a real railway line the open track is drawn by buildRailway.
    for (const side of stub ? [-1, 1] : []) {
      const mid = side * (roadHalf + stub / 2);
      const bed = new THREE.Mesh(new THREE.BoxGeometry(2.8, BED, stub), ballastMat);
      bed.position.copy(at(mid, 0, BED / 2));
      bed.rotation.y = yaw;
      bed.receiveShadow = true;
      root.add(bed);
      for (const o of [-0.53, 0.53]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.1, stub), railMat);
        rail.position.copy(at(mid, o, BED + 0.09));
        rail.rotation.y = yaw;
        root.add(rail);
      }
      for (let i = 0; i < perSide; i++) {
        const t = side * (roadHalf + 0.4 + i * 0.6);
        sleepers!.setMatrixAt(k++, new THREE.Matrix4().compose(at(t, 0, BED + 0.03), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw + Math.PI / 2), new THREE.Vector3(1, 1, 1)));
      }
      // 車止め: red-and-white buffer beam on two posts at the end of the stub.
      const end = side * (roadHalf + stub - 0.4);
      const g = new THREE.Group();
      g.position.copy(at(end, 0, BED));
      g.rotation.y = yaw + Math.PI / 2;
      for (const o of [-0.53, 0.53]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.8, 0.14), stopMat);
        post.position.set(o, 0.4, 0);
        g.add(post);
      }
      for (let b = 0; b < 4; b++) {
        const seg = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.25, 0.18), b % 2 ? stopWhite : stopMat);
        seg.position.set(-0.6 + b * 0.4, 0.7, 0);
        g.add(seg);
      }
      root.add(g);
    }
    if (sleepers) root.add(sleepers);
  }

  // Props specific to the school: crossing gates, bay poles, sign board, flag pole.
  const stripe = stripeTexture();
  for (const p of props) {
    if (p.kind === 'rail_gate') root.add(railGate(p));
  }
  const poles = props.filter((p) => p.kind === 'bay_pole');
  if (poles.length) {
    const im = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.05, 0.05, 1.3, 8), std({ map: stripe }), poles.length);
    poles.forEach((p, i) => im.setMatrixAt(i, new THREE.Matrix4().makeTranslation(p.pos.x, CURB_HEIGHT + 0.65, p.pos.z)));
    im.castShadow = shadows;
    root.add(im);
  }
  for (const p of props) {
    if (p.kind === 'school_sign_board') root.add(signBoard(p, map.schoolName ?? { ja: '自動車教習所', en: 'DRIVING SCHOOL' }));
    if (p.kind === 'flag_pole') root.add(flagPole(p));
    if (p.kind === 'course_number') root.add(courseNumber(p));
    if (p.kind === 'control_tower') root.add(controlTower(p, map.schoolName?.ja ?? '自動車教習所'));
    if (p.kind === 'farmhouse_shed') root.add(shed(p));
  }
  const cones = props.filter((p) => p.kind === 'traffic_cone');
  if (cones.length) {
    const geo = new THREE.ConeGeometry(0.17, 0.7, 14);
    const cm = std({ map: coneTexture() });
    const im = new THREE.InstancedMesh(geo, cm, cones.length);
    const base = new THREE.InstancedMesh(new THREE.BoxGeometry(0.4, 0.04, 0.4), std({ color: '#1a1a1a' }), cones.length);
    cones.forEach((p, i) => {
      im.setMatrixAt(i, new THREE.Matrix4().makeTranslation(p.pos.x, CURB_HEIGHT + 0.39, p.pos.z));
      base.setMatrixAt(i, new THREE.Matrix4().makeTranslation(p.pos.x, CURB_HEIGHT + 0.02, p.pos.z));
    });
    im.castShadow = shadows;
    root.add(im, base);
  }
  return root;
}

function sub2(a: { x: number; z: number }, b: { x: number; z: number }) {
  return { x: a.x - b.x, z: a.z - b.z };
}
function norm(a: { x: number; z: number }) {
  const l = Math.hypot(a.x, a.z) || 1;
  return { x: a.x / l, z: a.z / l };
}

function kerbRibbon(soup: Soup, centre: THREE.Vector3[], w: number, h: number): void {
  for (let i = 0; i < centre.length - 1; i++) {
    const a = centre[i];
    const b = centre[i + 1];
    const d = new THREE.Vector3(b.x - a.x, 0, b.z - a.z).normalize();
    const n = new THREE.Vector3(d.z, 0, -d.x).multiplyScalar(w / 2);
    const top = (p: THREE.Vector3, s: number) => new THREE.Vector3(p.x + n.x * s, p.y + h, p.z + n.z * s);
    const bot = (p: THREE.Vector3, s: number) => new THREE.Vector3(p.x + n.x * s, p.y - 0.02, p.z + n.z * s);
    soup.quad(top(a, 1), top(a, -1), top(b, -1), top(b, 1));
    soup.quad(bot(a, 1), top(a, 1), top(b, 1), bot(b, 1));
    soup.quad(top(a, -1), bot(a, -1), bot(b, -1), top(b, -1));
  }
}

let stripeCache: THREE.Texture | null = null;
function stripeTexture(): THREE.Texture {
  if (stripeCache) return stripeCache;
  const c = document.createElement('canvas');
  c.width = 8;
  c.height = 64;
  const g = c.getContext('2d')!;
  for (let i = 0; i < 4; i++) {
    g.fillStyle = i % 2 ? '#ffffff' : '#d11f1f';
    g.fillRect(0, i * 16, 8, 16);
  }
  stripeCache = new THREE.CanvasTexture(c);
  stripeCache.colorSpace = THREE.SRGBColorSpace;
  return stripeCache;
}

/** variant 0: practice crossing, barrier always up; 1: real line, the game moves the barrier and lights the lamps; 2: the post on the way out. */
function railGate(p: Prop): THREE.Group {
  const g = new THREE.Group();
  g.position.set(p.pos.x, CURB_HEIGHT, p.pos.z);
  g.rotation.y = p.yaw;
  const black = std({ color: '#151515' });
  const yellow = std({ color: '#f0c419' });
  if (p.variant) { // the machine that turns the barrier
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.95, 0.42), std({ color: '#e9b91b', roughness: 0.5 }));
    box.position.set(0, 0.475, -0.02);
    g.add(box);
    if (p.variant === 2) return g;
  }
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 3.4, 10), stripeYB());
  pole.position.y = 1.7;
  g.add(pole);
  // Crossbuck (踏切 X sign).
  for (const r of [0.6, -0.6]) {
    const bar = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.16, 0.04), yellow);
    bar.position.set(0, 3.1, 0.08);
    bar.rotation.z = r;
    g.add(bar);
    const edge = new THREE.Mesh(new THREE.BoxGeometry(1.14, 0.04, 0.03), black);
    edge.position.set(0, 3.1, 0.1);
    edge.rotation.z = r;
    g.add(edge);
  }
  // Alarm lamps (off — the course crossing has no trains).
  for (const x of [-0.32, 0.32]) {
    const lamp = new THREE.Mesh(new THREE.CircleGeometry(0.13, 16), std({ color: '#5a0a0a', emissive: '#ff1a1a', emissiveIntensity: 0.05 }));
    lamp.position.set(x, 2.45, 0.11);
    g.add(lamp);
    const housing = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.12, 14), black);
    housing.rotation.x = Math.PI / 2;
    housing.position.set(x, 2.45, 0.04);
    g.add(housing);
  }
  // Barrier arm, raised (vertical), yellow and black.
  if (!p.variant) {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.08, 4.2, 0.08), stripeYB());
    arm.position.set(0.25, 3.0, -0.1);
    g.add(arm);
  }
  // "とまれみよ" plate.
  const plateTex = textPlate('とまれみよ', '#ffffff', '#c62828');
  const plate = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.3), std({ map: plateTex }));
  plate.position.set(0, 2.0, 0.11);
  g.add(plate);
  g.traverse((o) => (o.castShadow = true));
  return g;
}

let ybCache: THREE.MeshStandardMaterial | null = null;
function stripeYB(): THREE.MeshStandardMaterial {
  if (ybCache) return ybCache;
  const c = document.createElement('canvas');
  c.width = 8;
  c.height = 64;
  const g = c.getContext('2d')!;
  for (let i = 0; i < 8; i++) {
    g.fillStyle = i % 2 ? '#151515' : '#f0c419';
    g.fillRect(0, i * 8, 8, 8);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(1, 4);
  ybCache = std({ map: t });
  return ybCache;
}

function textPlate(text: string, bg: string, fg: string): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = 384;
  c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = bg;
  g.fillRect(0, 0, 384, 128);
  g.fillStyle = fg;
  g.font = 'bold 72px "Hiragino Sans", "Yu Gothic", "Noto Sans JP", sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, 192, 68, 370);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function signBoard(p: Prop, name: { ja: string; en: string }): THREE.Group {
  const g = new THREE.Group();
  g.position.set(p.pos.x, CURB_HEIGHT, p.pos.z);
  g.rotation.y = p.yaw;
  const c = document.createElement('canvas');
  c.width = 1024;
  c.height = 384;
  const x = c.getContext('2d')!;
  x.fillStyle = '#0d4a8f';
  x.fillRect(0, 0, 1024, 384);
  x.fillStyle = '#ffffff';
  x.textAlign = 'center';
  x.font = 'bold 92px "Hiragino Sans", "Yu Gothic", "Noto Sans JP", sans-serif';
  x.fillText(name.ja, 512, 170, 980);
  x.font = 'bold 54px Arial, sans-serif';
  x.fillText(name.en, 512, 290, 980);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const board = new THREE.Mesh(new THREE.PlaneGeometry(6, 2.25), std({ map: tex, emissive: '#ffffff', emissiveMap: tex, emissiveIntensity: 0.25 }));
  board.position.y = 4.2;
  g.add(board);
  const back = new THREE.Mesh(new THREE.BoxGeometry(6.2, 2.4, 0.15), std({ color: '#cfd3d8' }));
  back.position.set(0, 4.2, -0.09);
  g.add(back);
  for (const sx of [-2.6, 2.6]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.2, 3.2, 0.2), std({ color: '#9aa0a6' }));
    leg.position.set(sx, 1.6, -0.1);
    g.add(leg);
  }
  return g;
}

function flagPole(p: Prop): THREE.Group {
  const g = new THREE.Group();
  g.position.set(p.pos.x, CURB_HEIGHT, p.pos.z);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 9, 8), std({ color: '#d9dcdf', metalness: 0.6 }));
  pole.position.y = 4.5;
  g.add(pole);
  const c = document.createElement('canvas');
  c.width = 192;
  c.height = 128;
  const x = c.getContext('2d')!;
  x.fillStyle = '#ffffff';
  x.fillRect(0, 0, 192, 128);
  x.fillStyle = '#bc002d';
  x.beginPath();
  x.arc(96, 64, 38, 0, Math.PI * 2);
  x.fill();
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const flag = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.0), std({ map: tex, side: THREE.DoubleSide }));
  flag.position.set(0.78, 8.3, 0);
  g.add(flag);
  return g;
}

function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

let coneTex: THREE.Texture | null = null;
function coneTexture(): THREE.Texture {
  // Orange pylon with two reflective white bands (U runs round, V up the cone).
  return (coneTex ??= canvasTex(16, 64, (g) => {
    g.fillStyle = '#ff5a14';
    g.fillRect(0, 0, 16, 64);
    g.fillStyle = '#f4f4f4';
    g.fillRect(0, 14, 16, 8);
    g.fillRect(0, 32, 16, 7);
  }));
}

const numberTex = new Map<number, THREE.Texture>();
/** 番号標識: white board with a black-ringed number on a white/green post. */
function courseNumber(p: Prop): THREE.Group {
  const n = Number(p.value ?? 0);
  let tex = numberTex.get(n);
  if (!tex) {
    tex = canvasTex(128, 128, (g) => {
      g.fillStyle = '#ffffff';
      g.fillRect(0, 0, 128, 128);
      g.strokeStyle = '#1b3f8f';
      g.lineWidth = 8;
      g.strokeRect(6, 6, 116, 116);
      g.fillStyle = '#1b3f8f';
      g.font = 'bold 82px "Helvetica Neue", Arial, sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(String(n), 64, 70);
    });
    numberTex.set(n, tex);
  }
  const g = new THREE.Group();
  g.position.set(p.pos.x, CURB_HEIGHT, p.pos.z);
  g.rotation.y = p.yaw;
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.1, 8), std({ color: '#e8e8e8', metalness: 0.4 }));
  post.position.y = 1.05;
  g.add(post);
  const board = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.62, 0.03), std({ color: '#ffffff' }));
  board.position.set(0, 2.0, 0.04);
  g.add(board);
  const face = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.6), std({ map: tex, roughness: 0.5 }));
  face.position.set(0, 2.0, 0.057);
  g.add(face);
  return g;
}

/** コース管理塔: two-storey tower with a glazed observation cab, roof antenna and name band. */
function controlTower(p: Prop, name: string): THREE.Group {
  const g = new THREE.Group();
  g.position.set(p.pos.x, CURB_HEIGHT, p.pos.z);
  g.rotation.y = p.yaw;
  const wall = std({ color: '#eceae4' });
  const trim = std({ color: '#1b3f8f' });
  const shaft = new THREE.Mesh(new THREE.BoxGeometry(3.6, 6, 3.6), wall);
  shaft.position.y = 3;
  shaft.castShadow = true;
  g.add(shaft);
  // Door and small windows on the shaft.
  const door = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 2.1), std({ color: '#5b6470', metalness: 0.4 }));
  door.position.set(0, 1.05, 1.805);
  g.add(door);
  for (const y of [2.8, 4.6]) {
    const w = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.8), std({ color: '#33475e', metalness: 0.6, roughness: 0.2 }));
    w.position.set(0, y + 0.4, 1.805);
    g.add(w);
  }
  // Overhanging observation cab with wraparound glass.
  const deck = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.3, 5.6), wall);
  deck.position.y = 6.15;
  g.add(deck);
  const glass = new THREE.Mesh(
    new THREE.BoxGeometry(5.2, 2.2, 5.2),
    new THREE.MeshPhysicalMaterial({ color: '#2a3c4e', metalness: 0.3, roughness: 0.05, transparent: true, opacity: 0.7 }),
  );
  glass.position.y = 7.4;
  g.add(glass);
  for (const [x, z] of [[-2.6, -2.6], [2.6, -2.6], [-2.6, 2.6], [2.6, 2.6]]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.2, 0.16), trim);
    post.position.set(x, 7.4, z);
    g.add(post);
  }
  const roof = new THREE.Mesh(new THREE.BoxGeometry(6.0, 0.35, 6.0), wall);
  roof.position.y = 8.68;
  roof.castShadow = true;
  g.add(roof);
  const band = canvasTex(512, 64, (c) => {
    c.fillStyle = '#1b3f8f';
    c.fillRect(0, 0, 512, 64);
    c.fillStyle = '#ffffff';
    c.font = 'bold 40px "Hiragino Sans", "Yu Gothic", sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(name, 256, 34);
  });
  for (let i = 0; i < 4; i++) {
    const b = new THREE.Mesh(new THREE.PlaneGeometry(6.0, 0.35), std({ map: band }));
    b.rotation.y = (i * Math.PI) / 2;
    b.position.set(Math.sin(b.rotation.y) * 3.005, 8.68, Math.cos(b.rotation.y) * 3.005);
    g.add(b);
  }
  const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 2.4, 6), std({ color: '#c8c8c8', metalness: 0.7 }));
  mast.position.set(1.8, 10.05, 1.8);
  g.add(mast);
  // Loudspeakers on the deck (the instructors' PA).
  for (const r of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    const horn = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.06, 0.4, 10, 1, true), std({ color: '#e5e5e5', side: THREE.DoubleSide }));
    horn.rotation.set(Math.PI / 2, 0, 0);
    const holder = new THREE.Group();
    holder.rotation.y = r;
    horn.position.set(0, 9.0, 3.1);
    holder.add(horn);
    g.add(holder);
  }
  return g;
}

/** Farm shed (物置) with a corrugated roof. */
function shed(p: Prop): THREE.Group {
  const g = new THREE.Group();
  g.position.set(p.pos.x, CURB_HEIGHT, p.pos.z);
  g.rotation.y = p.yaw;
  const body = new THREE.Mesh(new THREE.BoxGeometry(5, 2.6, 4), std({ color: '#8d8a80' }));
  body.position.y = 1.3;
  body.castShadow = true;
  g.add(body);
  const roof = new THREE.Mesh(new THREE.BoxGeometry(5.4, 0.12, 4.4), std({ color: '#5c6f7c', metalness: 0.5, roughness: 0.5 }));
  roof.position.y = 2.72;
  roof.rotation.z = 0.08;
  g.add(roof);
  return g;
}

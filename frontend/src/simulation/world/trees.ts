import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { SeededRandom } from '../../utils/rng';

/**
 * Trees, grown in code. Trunk and branches fork a few times and bend as they grow; twigs with leaves
 * painted on them (a sprig per card) sit around the branch ends in separate clumps, with gaps between,
 * as in a real crown. Leaves are darker deep inside and underneath, lighter at the sunlit top, let some
 * light through, and sway in the wind.
 *
 * Kinds: zelkova street tree (keyaki), round garden tree, sakura in bloom, Japanese garden pine, cedar
 * (sugi, for the countryside) and ginkgo (ichou, for city avenues).
 */
export type TreeKind = 'street' | 'garden' | 'sakura' | 'pine' | 'cedar' | 'ginkgo';

/** Seconds of simulated time; moves every crown. Set once per frame by the scene. */
export const TREE_WIND = { value: 0 };

const texCache = new Map<string, THREE.Texture>();

function canvasTex(key: string, w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, repeat = false): THREE.Texture {
  let t = texCache.get(key);
  if (t) return t;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  texCache.set(key, t);
  return t;
}

export function barkTexture(dark = false): THREE.Texture {
  return canvasTex(`bark${dark}`, 128, 512, (g) => {
    g.fillStyle = dark ? '#4a3a30' : '#6d6257';
    g.fillRect(0, 0, 128, 512);
    const rng = new SeededRandom(dark ? 3 : 2);
    // Long wavering furrows with a light edge, then lichen spots.
    for (let i = 0; i < 90; i++) {
      let x = rng.range(0, 128);
      let y = rng.range(-60, 512);
      const n = rng.int(4, 14);
      for (const [dx, col] of [
        [0, `rgba(20,14,10,${rng.range(0.25, 0.6)})`],
        [2, 'rgba(230,215,195,0.16)'],
      ] as [number, string][]) {
        g.strokeStyle = col;
        g.lineWidth = rng.range(1, 3);
        g.beginPath();
        g.moveTo(x + dx, y);
        for (let k = 1; k <= n; k++) g.lineTo(x + dx + Math.sin(k * 1.3 + i) * 3, y + k * 14);
        g.stroke();
      }
      x = rng.range(0, 128);
      y = rng.range(0, 512);
      g.fillStyle = `rgba(150,165,135,${rng.range(0.03, 0.12)})`;
      g.beginPath();
      g.ellipse(x, y, rng.range(3, 12), rng.range(3, 9), 0, 0, 7);
      g.fill();
    }
  }, true);
}

const LEAVES: Record<TreeKind, string[]> = {
  street: ['#3f5c2a', '#4a6a30', '#577838', '#365024', '#658544'],
  garden: ['#355326', '#40602d', '#4c6e35', '#2c4720', '#5b7d40'],
  sakura: ['#f9dfe7', '#f6cfdb', '#fdeef2', '#f0bccb', '#ffffff'],
  pine: ['#3d5a35', '#4a6a3f', '#33502d', '#5b7b4a'],
  cedar: ['#38553a', '#456645', '#2f4a31', '#557750'],
  ginkgo: ['#e0b53a', '#ecc850', '#d3a32e', '#f2d667', '#b9b34a'],
};

/** One leafy sprig: twigs fan out from the bottom centre of the card, with leaves along them. */
export function foliageTexture(kind: TreeKind): THREE.Texture {
  return canvasTex(`foliage_${kind}`, 512, 512, (g) => {
    g.clearRect(0, 0, 512, 512);
    const rng = new SeededRandom(kind.length * 17 + 5);
    const needles = kind === 'pine' || kind === 'cedar';
    const leaf = (x: number, y: number, a: number, light: number) => {
      g.save();
      g.translate(x, y);
      g.rotate(a);
      g.fillStyle = rng.pick(LEAVES[kind]);
      if (kind === 'sakura') {
        const s = rng.range(0.8, 1.25);
        for (let p = 0; p < 5; p++) {
          g.rotate((Math.PI * 2) / 5);
          g.beginPath();
          g.ellipse(0, -8 * s, 6 * s, 8.5 * s, 0, 0, 7);
          g.fill();
        }
        g.fillStyle = '#d9809a';
        g.beginPath();
        g.arc(0, 0, 2.6, 0, 7);
        g.fill();
      } else if (needles) {
        g.strokeStyle = rng.pick(LEAVES[kind]);
        g.lineWidth = 2.2;
        const l = kind === 'cedar' ? 15 : 27;
        for (let k = -3; k <= 3; k++) {
          g.beginPath();
          g.moveTo(0, 0);
          g.lineTo(Math.sin(k * 0.3) * l, -Math.cos(k * 0.3) * l);
          g.stroke();
        }
      } else {
        const L = rng.range(13, 20);
        const W = kind === 'ginkgo' ? L * 0.75 : L * 0.42;
        g.beginPath();
        if (kind === 'ginkgo') {
          g.moveTo(0, 0);
          g.lineTo(-W, -L);
          g.quadraticCurveTo(0, -L * 1.5, W, -L);
        } else {
          g.moveTo(0, 0);
          g.quadraticCurveTo(-W, -L * 0.55, 0, -L * 1.5);
          g.quadraticCurveTo(W, -L * 0.55, 0, 0);
        }
        g.fill();
        // One half catches the light, with the midrib between.
        g.fillStyle = `rgba(255,255,220,${0.1 + light * 0.14})`;
        g.beginPath();
        g.moveTo(0, 0);
        g.quadraticCurveTo(W, -L * 0.55, 0, -L * 1.5);
        g.fill();
      }
      g.restore();
    };
    const twig = (x: number, y: number, a: number, len: number, w: number, depth: number) => {
      const steps = Math.max(3, Math.round(len / 13));
      for (let i = 0; i < steps; i++) {
        const nx = x + Math.sin(a) * (len / steps);
        const ny = y - Math.cos(a) * (len / steps);
        g.strokeStyle = kind === 'sakura' ? '#5b4038' : '#5a4c36';
        g.lineWidth = Math.max(1, w * (1 - i / steps));
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(nx, ny);
        g.stroke();
        x = nx;
        y = ny;
        a += rng.range(-0.14, 0.14);
        if (depth > 0 && i > 0 && rng.chance(0.75)) twig(x, y, a + (i % 2 ? 1 : -1) * rng.range(0.5, 0.95), len * rng.range(0.38, 0.6), w * 0.6, depth - 1);
        if (i > 0 || depth < 2)
          for (const s of [-1, 1]) if (rng.chance(0.92)) leaf(x + rng.range(-4, 4), y + rng.range(-4, 4), a + s * rng.range(0.5, 1.3), 1 - y / 512);
      }
      leaf(x, y, a, 1);
    };
    for (const a of [-0.75, -0.38, 0, 0.36, 0.72]) twig(256, 500, a, rng.range(330, 400) * (1 - Math.abs(a) * 0.22), 6, 2);
  });
}

type V3 = THREE.Vector3;
const vec = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** A bent limb through the given points, thinner toward the end. */
function limb(points: V3[], r0: number, r1: number, sides: number): THREE.BufferGeometry {
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const rings = points.map((p, i) => {
    const t = points[Math.min(i + 1, points.length - 1)].clone().sub(points[Math.max(i - 1, 0)]).normalize();
    const u = vec(1, 0, 0).cross(t).lengthSq() > 0.05 ? vec(1, 0, 0).cross(t).normalize() : vec(0, 0, 1).cross(t).normalize();
    const w = t.clone().cross(u);
    const r = THREE.MathUtils.lerp(r0, r1, i / (points.length - 1));
    return Array.from({ length: sides + 1 }, (_, k) => {
      const a = (k / sides) * Math.PI * 2;
      const n = u.clone().multiplyScalar(Math.cos(a)).addScaledVector(w, Math.sin(a));
      return { n, p: p.clone().addScaledVector(n, r) };
    });
  });
  let len = 0;
  for (let i = 0; i + 1 < rings.length; i++) {
    const l2 = len + points[i].distanceTo(points[i + 1]) * 0.4;
    for (let k = 0; k < sides; k++)
      for (const [ring, kk, v] of [[i, k, len], [i, k + 1, len], [i + 1, k, l2], [i + 1, k, l2], [i, k + 1, len], [i + 1, k + 1, l2]]) {
        const q = rings[ring][kk];
        pos.push(q.p.x, q.p.y, q.p.z);
        nor.push(q.n.x, q.n.y, q.n.z);
        uv.push((kk / sides) * Math.max(1, Math.round(r0 * 12)), v);
      }
    len = l2;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  return g;
}

/** Collects sprig cards; `color` is the baked light level inside the crown. */
class Leaves {
  pos: number[] = [];
  nor: number[] = [];
  uv: number[] = [];
  col: number[] = [];
  /** A sprig growing from `at` along `dir`; shaded as part of the round clump centred on `clump`. */
  sprig(at: V3, dir: V3, size: number, roll: number, clump: V3, light: number, bend = 0.25): void {
    const d = dir.clone().normalize();
    let s = vec(0, 1, 0).cross(d);
    if (s.lengthSq() < 0.01) s = vec(1, 0, 0);
    s.normalize().applyAxisAngle(d, roll);
    const n = d.clone().cross(s);
    // Two quads per card, folded in the middle, so it does not look like a flat board.
    const row = (t: number, drop: number) => [-0.5, 0.5].map((h) => at.clone().addScaledVector(d, size * t).addScaledVector(s, h * size).addScaledVector(n, -drop * size));
    const rows = [row(-0.05, 0), row(0.5, 0), row(1, bend)];
    for (let r = 0; r < 2; r++)
      for (const [rr, k] of [[r, 0], [r, 1], [r + 1, 0], [r + 1, 0], [r, 1], [r + 1, 1]]) {
        const p = rows[rr][k];
        this.pos.push(p.x, p.y, p.z);
        const o = p.clone().sub(clump).normalize().multiplyScalar(0.8).add(vec(0, 0.35, 0)).normalize();
        this.nor.push(o.x, o.y, o.z);
        this.uv.push(k, rr / 2);
        this.col.push(light, light, light);
      }
  }
  build(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    return g;
  }
}

export interface TreeGeometry {
  wood: THREE.BufferGeometry;
  leaves: THREE.BufferGeometry;
}

const geoCache = new Map<string, TreeGeometry>();

/** Height of the bare trunk, crown size, how the main branches spread and how full the crown is. */
const HABIT: Record<'street' | 'garden' | 'sakura' | 'ginkgo', { trunk: number; r: number; reach: number; rise: number; mains: number; sprigs: number; size: number }> = {
  street: { trunk: 2.9, r: 0.19, reach: 2.1, rise: 2.7, mains: 6, sprigs: 24, size: 1.05 },
  garden: { trunk: 1.5, r: 0.13, reach: 1.25, rise: 1.5, mains: 5, sprigs: 22, size: 0.8 },
  sakura: { trunk: 1.7, r: 0.21, reach: 2.5, rise: 1.5, mains: 6, sprigs: 15, size: 1.1 },
  ginkgo: { trunk: 2.6, r: 0.18, reach: 1.2, rise: 3.0, mains: 6, sprigs: 20, size: 0.95 },
};

export function treeGeometry(kind: TreeKind, variant: number): TreeGeometry {
  const key = `${kind}:${variant}`;
  const hit = geoCache.get(key);
  if (hit) return hit;
  const rng = new SeededRandom(1000 + variant * 31 + kind.length * 7);
  const wood: THREE.BufferGeometry[] = [];
  const leaves = new Leaves();
  const around = () => {
    const u = rng.range(-0.55, 1);
    const a = rng.range(0, Math.PI * 2);
    const s = Math.sqrt(1 - u * u);
    return vec(s * Math.cos(a), u, s * Math.sin(a));
  };

  if (kind === 'cedar') {
    const H = rng.range(9, 11.5);
    wood.push(limb([vec(0, 0, 0), vec(0.02, H * 0.5, 0), vec(0, H, 0)], 0.2, 0.03, 7));
    const tiers = 17;
    for (let i = 0; i < tiers; i++) {
      const t = i / (tiers - 1);
      const y = H * (0.16 + 0.82 * t);
      const reach = (1 - t) * 1.75 + 0.22;
      const n = Math.max(4, Math.round(8 - t * 4));
      for (let k = 0; k < n; k++) {
        const a = (k / n) * Math.PI * 2 + i * 1.1 + rng.range(-0.25, 0.25);
        const dir = vec(Math.cos(a), 0.12 + t * 0.7, Math.sin(a));
        leaves.sprig(vec(0, y, 0).addScaledVector(dir, reach * 0.12), dir, reach * rng.range(0.9, 1.15), rng.range(-0.5, 0.5), vec(0, y - 0.4, 0), 0.62 + 0.4 * t, 0.3);
      }
    }
  } else if (kind === 'pine') {
    // Garden pine: an S-shaped trunk with level branches that end in clipped, flat cloud pads.
    const s = rng.chance(0.5) ? 1 : -1;
    const trunk = [vec(0, 0, 0), vec(0.32 * s, 0.9, 0.05), vec(-0.05 * s, 1.8, 0.12), vec(0.3 * s, 2.7, 0), vec(0.22 * s, 3.4, 0)];
    wood.push(limb(trunk, 0.19, 0.06, 8));
    const pads = 7;
    for (let i = 0; i < pads; i++) {
      const t = 0.3 + (i / (pads - 1)) * 0.7;
      const at = trunk[Math.min(3, Math.floor(t * 4))].clone().lerp(trunk[Math.min(4, Math.floor(t * 4) + 1)], (t * 4) % 1);
      const a = i * 2.4 + rng.range(-0.3, 0.3);
      const reach = i === pads - 1 ? 0.05 : 1.35 * (1.15 - t * 0.7);
      const end = at.clone().add(vec(Math.cos(a) * reach, 0.12, Math.sin(a) * reach));
      if (reach > 0.1) wood.push(limb([at, at.clone().lerp(end, 0.5).add(vec(0, -0.06, 0)), end], 0.055, 0.03, 5));
      const R = 0.75 - t * 0.2;
      for (let k = 0; k < 20; k++) {
        const b = k * 2.4;
        const rr = Math.sqrt(k / 20) * R;
        const p = end.clone().add(vec(Math.cos(b) * rr, 0.06 * (1 - rr / R), Math.sin(b) * rr));
        leaves.sprig(p, vec(Math.cos(b) * 0.8, 0.75, Math.sin(b) * 0.8), 0.42, rng.range(-0.6, 0.6), end.clone().add(vec(0, -0.35, 0)), 0.75 + rng.range(0, 0.25), 0.1);
      }
    }
  } else {
    const h = HABIT[kind];
    const lean = vec(rng.range(-0.16, 0.16), 0, rng.range(-0.16, 0.16));
    const top = vec(lean.x, h.trunk, lean.z);
    wood.push(limb([vec(0, -0.05, 0), vec(0, 0.25, 0)], h.r * 1.7, h.r * 1.08, 9)); // root flare
    wood.push(limb([vec(0, 0.2, 0), vec(lean.x * 0.2, h.trunk * 0.55, lean.z * 1.1), top], h.r * 1.08, h.r * 0.78, 9));
    const crown = top.clone().add(vec(0, h.rise * 0.55, 0));
    const low = top.y;
    const high = top.y + h.rise + h.size;
    const clump = (c: V3, size: number, n: number) => {
      for (let k = 0; k < n; k++) {
        const d = around();
        const at = c.clone().addScaledVector(d, size * rng.range(0.05, 0.42));
        const out = at.clone().sub(crown);
        const up = THREE.MathUtils.clamp((at.y - low) / (high - low), 0, 1);
        const open = THREE.MathUtils.clamp(out.length() / (h.reach + h.size * 0.5), 0, 1);
        d.addScaledVector(out.normalize(), 0.5);
        d.y += 0.1;
        leaves.sprig(at, d, size * rng.range(0.8, 1.2), rng.range(0, Math.PI), c.clone().lerp(crown, 0.35), 0.42 + 0.3 * up + 0.3 * open, kind === 'sakura' ? 0.25 : 0.1);
      }
    };
    for (let i = 0; i <= h.mains; i++) {
      // The last one is the leader, straight up; the others fan out from the top of the trunk.
      const leader = i === h.mains;
      const a = (i / h.mains) * Math.PI * 2 + rng.range(-0.3, 0.3);
      const reach = leader ? 0.25 : h.reach * rng.range(0.8, 1.1);
      const rise = leader ? h.rise : h.rise * rng.range(0.45, 0.85);
      const from = top.clone().add(vec(0, leader ? -0.02 : -rng.range(0, 0.5), 0));
      const end = from.clone().add(vec(Math.cos(a) * reach, rise, Math.sin(a) * reach));
      // Branches leave steeply and level out.
      const mid = from.clone().lerp(end, 0.5).add(vec(-Math.cos(a) * reach * 0.12, rise * 0.1, -Math.sin(a) * reach * 0.12));
      wood.push(limb([from, mid, end], h.r * 0.5, h.r * 0.16, 6));
      clump(end, h.size, h.sprigs);
      for (const side of [-1, 1]) {
        const b = a + side * rng.range(0.55, 0.95);
        const l = h.reach * rng.range(0.45, 0.65);
        const e2 = mid.clone().add(vec(Math.cos(b) * l, l * rng.range(0.35, 0.8), Math.sin(b) * l));
        wood.push(limb([mid, mid.clone().lerp(e2, 0.55).add(vec(0, 0.08, 0)), e2], h.r * 0.24, h.r * 0.09, 5));
        clump(e2, h.size * 0.88, Math.round(h.sprigs * 0.62));
      }
    }
  }
  const res = { wood: mergeGeometries(wood)!, leaves: leaves.build() };
  geoCache.set(key, res);
  return res;
}

/** Wind sway, and leaves that keep their fullness far away (small mip levels would lose them). */
export function sway(m: THREE.Material, shadow: boolean): void {
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uWind = TREE_WIND;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uWind;').replace(
      '#include <begin_vertex>',
      `#include <begin_vertex>
#ifdef USE_INSTANCING
  float wp = instanceMatrix[3].x * 0.35 + instanceMatrix[3].z * 0.27;
#else
  float wp = 0.0;
#endif
  float wk = smoothstep(1.0, 6.0, position.y);
  transformed.x += wk * (0.07 * sin(uWind * 1.1 + wp) + 0.03 * sin(uWind * 3.1 + position.z * 2.0 + wp));
  transformed.z += wk * (0.05 * sin(uWind * 0.9 + wp * 1.3) + 0.03 * sin(uWind * 2.7 + position.x * 2.0));
  transformed.y += wk * 0.02 * sin(uWind * 3.7 + position.x * 3.0 + position.z * 3.0);`,
    );
    if (!shadow)
      sh.fragmentShader = sh.fragmentShader.replace(
        '#include <map_fragment>',
        `#include <map_fragment>
  vec2 lx = dFdx(vMapUv * 512.0), ly = dFdy(vMapUv * 512.0);
  diffuseColor.a *= 1.0 + max(0.0, 0.5 * log2(max(dot(lx, lx), dot(ly, ly)))) * 0.28;`,
      ).replace(
        '#include <normal_fragment_begin>',
        // The crown is shaded as a round volume: the back of a leaf must not turn dark.
        `#include <normal_fragment_begin>
  normal *= faceDirection;`,
      );
  };
}

const matCache = new Map<string, { wood: THREE.MeshStandardMaterial; leaves: THREE.MeshStandardMaterial; depth: THREE.MeshDepthMaterial }>();

export function treeMaterials(kind: TreeKind) {
  let m = matCache.get(kind);
  if (!m) {
    const tex = foliageTexture(kind);
    m = {
      wood: new THREE.MeshStandardMaterial({ map: barkTexture(kind === 'sakura' || kind === 'pine' || kind === 'cedar'), roughness: 0.95 }),
      leaves: new THREE.MeshStandardMaterial({
        map: tex,
        vertexColors: true,
        alphaTest: 0.42,
        side: THREE.DoubleSide,
        roughness: 0.8,
        // Light passing through the leaves keeps shaded crowns from going black.
        emissive: kind === 'sakura' ? '#4a3036' : kind === 'ginkgo' ? '#3a2c08' : '#141d0b',
        emissiveMap: tex,
        emissiveIntensity: 0.55,
      }),
      depth: new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: tex, alphaTest: 0.42 }),
    };
    sway(m.leaves, false);
    sway(m.depth, true);
    matCache.set(kind, m);
  }
  return m;
}

/** Dense small leaves for clipped hedges (tiles every metre); azaleas in flower if asked. */
export function hedgeLeafTexture(flowers = false): THREE.Texture {
  return canvasTex(
    `hedge${flowers}`,
    512,
    512,
    (g) => {
      const rng = new SeededRandom(flowers ? 12 : 11);
      g.fillStyle = '#1e2c17';
      g.fillRect(0, 0, 512, 512);
      const tones = ['#2f4a24', '#3a5a2b', '#476b33', '#55793b', '#648747', '#3f5f2c'];
      for (let i = 0; i < 5200; i++) {
        const deep = i / 5200;
        const x = rng.range(0, 512);
        const y = rng.range(0, 512);
        const a = rng.range(0, 6.28);
        const l = rng.range(8, 14);
        g.fillStyle = tones[Math.min(5, Math.floor(rng.range(0, 3) + deep * 3))];
        for (const ox of [-512, 0, 512])
          for (const oy of [-512, 0, 512]) {
            if (Math.abs(x + ox - 256) > 275 || Math.abs(y + oy - 256) > 275) continue;
            g.save();
            g.translate(x + ox, y + oy);
            g.rotate(a);
            g.beginPath();
            g.ellipse(0, 0, l * 0.36, l * 0.75, 0, 0, 7);
            g.fill();
            g.restore();
          }
      }
      if (flowers)
        for (let i = 0; i < 420; i++) {
          const [x, y, r] = [rng.range(12, 500), rng.range(12, 500), rng.range(5, 9)];
          g.fillStyle = rng.pick(['#e0649a', '#ea86b1', '#d04f88', '#f2a5c6']);
          for (let p = 0; p < 5; p++) {
            g.beginPath();
            g.arc(x + Math.cos(p * 1.257) * r * 0.6, y + Math.sin(p * 1.257) * r * 0.6, r * 0.5, 0, 7);
            g.fill();
          }
        }
    },
    true,
  );
}

/** A 2 m length of clipped hedge: rounded shoulders and a gently uneven face. Neighbours join end to end. */
export function hedgeGeometry(): THREE.BufferGeometry {
  const L = 2;
  const outline: [number, number][] = [[0.4, 0], [0.43, 0.3], [0.42, 0.62], [0.36, 0.78], [0.24, 0.86], [0, 0.88], [-0.24, 0.86], [-0.36, 0.78], [-0.42, 0.62], [-0.43, 0.3], [-0.4, 0]];
  const n = 8;
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  let along = 0;
  outline.forEach(([z, y], j) => {
    if (j) along += Math.hypot(z - outline[j - 1][0], y - outline[j - 1][1]);
    for (let i = 0; i <= n; i++) {
      const wave = i % n === 0 || y === 0 ? 0 : 0.022 * Math.sin(i * 2.3 + j * 1.7);
      pos.push((i / n - 0.5) * L, y * (1 + wave * 0.8), z * (1 + wave * 1.6));
      uv.push((i / n) * L, along);
      if (j && i) {
        const a = (j - 1) * (n + 1) + i - 1;
        idx.push(a, a + 1, a + n + 1, a + 1, a + n + 2, a + n + 1);
      }
    }
  });
  // The two ends.
  for (const e of [0, n]) {
    const first = pos.length / 3;
    outline.forEach(([z, y]) => {
      pos.push((e / n - 0.5) * L, y, z);
      uv.push(z + 0.5, y);
    });
    for (let k = 1; k + 1 < outline.length; k++) idx.push(...(e ? [first, first + k + 1, first + k] : [first, first + k, first + k + 1]));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

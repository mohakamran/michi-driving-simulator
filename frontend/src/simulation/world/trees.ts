import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { SeededRandom } from '../../utils/rng';

/**
 * Procedural trees: a tapered trunk with branches (bark-textured) and a
 * canopy of alpha-tested leaf cards clustered around the branch tips. Card
 * normals point away from the canopy centre so the crown shades like a
 * volume, not like flat planes. Kinds: broadleaf street tree (zelkova-like),
 * garden tree, sakura in bloom, and a cloud-pruned Japanese pine (niwaki).
 */
export type TreeKind = 'street' | 'garden' | 'sakura' | 'pine';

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
  return canvasTex(`bark${dark}`, 64, 256, (g) => {
    g.fillStyle = dark ? '#3b2c24' : '#5a4636';
    g.fillRect(0, 0, 64, 256);
    const rng = new SeededRandom(dark ? 3 : 2);
    for (let i = 0; i < 260; i++) {
      const v = rng.range(-0.25, 0.25);
      g.fillStyle = v > 0 ? `rgba(200,180,150,${v * 0.6})` : `rgba(0,0,0,${-v})`;
      g.fillRect(rng.range(0, 64), rng.range(0, 256), rng.range(1, 3), rng.range(8, 40));
    }
  }, true);
}

/** Leaf-cluster sprite: many small leaves (or blossoms) on a transparent card. */
export function foliageTexture(kind: TreeKind): THREE.Texture {
  return canvasTex(`foliage_${kind}`, 256, 256, (g) => {
    g.clearRect(0, 0, 256, 256);
    const rng = new SeededRandom(kind.length * 17 + 5);
    const palette =
      kind === 'sakura'
        ? ['#f8d3de', '#f4c1d0', '#fbe6ec', '#eeb0c3', '#ffffff']
        : kind === 'pine'
          ? ['#2f4a2a', '#3a5a32', '#27401f', '#45683a']
          : ['#3f6b2f', '#4d7d36', '#5b8c3e', '#36602a', '#6a9a46'];
    const n = kind === 'pine' ? 700 : 420;
    for (let i = 0; i < n; i++) {
      // Denser towards the middle of the card, fading at the edges.
      const a = rng.range(0, Math.PI * 2);
      const r = Math.sqrt(rng.next()) * 118;
      const x = 128 + Math.cos(a) * r;
      const y = 128 + Math.sin(a) * r;
      g.save();
      g.translate(x, y);
      g.rotate(rng.range(0, Math.PI * 2));
      g.fillStyle = rng.pick(palette);
      if (kind === 'pine') {
        g.fillRect(-0.8, -9, 1.6, 18); // needles
      } else if (kind === 'sakura' && rng.chance(0.8)) {
        for (let p = 0; p < 5; p++) {
          g.rotate((Math.PI * 2) / 5);
          g.beginPath();
          g.ellipse(0, -4, 2.6, 4, 0, 0, Math.PI * 2);
          g.fill();
        }
        g.fillStyle = '#e07a98';
        g.beginPath();
        g.arc(0, 0, 1.2, 0, Math.PI * 2);
        g.fill();
      } else {
        g.beginPath();
        g.ellipse(0, 0, rng.range(3, 5), rng.range(7, 10), 0, 0, Math.PI * 2);
        g.fill();
        g.strokeStyle = 'rgba(0,0,0,0.18)';
        g.lineWidth = 0.8;
        g.beginPath();
        g.moveTo(0, -8);
        g.lineTo(0, 8);
        g.stroke();
      }
      g.restore();
    }
  });
}

function taperedLimb(a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number): THREE.BufferGeometry {
  const len = a.distanceTo(b);
  const g = new THREE.CylinderGeometry(r1, r0, len, 7, 1, true);
  g.translate(0, len / 2, 0);
  const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
  g.applyQuaternion(q);
  g.translate(a.x, a.y, a.z);
  // Stretch bark UVs along the limb.
  const uv = g.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * len * 0.6);
  return g.toNonIndexed();
}

/** Leaf cards around a centre; normals point outward from `crownCentre`. */
function cards(out: THREE.BufferGeometry[], rng: SeededRandom, centre: THREE.Vector3, radius: THREE.Vector3, n: number, size: number, crownCentre: THREE.Vector3) {
  for (let i = 0; i < n; i++) {
    const card = new THREE.PlaneGeometry(size * rng.range(0.75, 1.2), size * rng.range(0.75, 1.2));
    card.rotateX(rng.range(-Math.PI, Math.PI));
    card.rotateY(rng.range(-Math.PI, Math.PI));
    card.rotateZ(rng.range(-Math.PI, Math.PI));
    // Point in an ellipsoid, biased to the outer shell.
    const u = rng.range(-1, 1);
    const th = rng.range(0, Math.PI * 2);
    const rr = Math.pow(rng.next(), 0.35);
    const sx = Math.sqrt(1 - u * u);
    card.translate(centre.x + radius.x * rr * sx * Math.cos(th), centre.y + radius.y * rr * u, centre.z + radius.z * rr * sx * Math.sin(th));
    const pos = card.attributes.position as THREE.BufferAttribute;
    const nrm = card.attributes.normal as THREE.BufferAttribute;
    const v = new THREE.Vector3();
    for (let k = 0; k < pos.count; k++) {
      v.set(pos.getX(k), pos.getY(k), pos.getZ(k)).sub(crownCentre).normalize();
      nrm.setXYZ(k, v.x, v.y, v.z);
    }
    out.push(card.toNonIndexed());
  }
}

export interface TreeGeometry {
  wood: THREE.BufferGeometry;
  leaves: THREE.BufferGeometry;
}

const geoCache = new Map<string, TreeGeometry>();

export function treeGeometry(kind: TreeKind, variant: number): TreeGeometry {
  const key = `${kind}:${variant}`;
  const hit = geoCache.get(key);
  if (hit) return hit;
  const rng = new SeededRandom(1000 + variant * 31 + kind.length * 7);
  const wood: THREE.BufferGeometry[] = [];
  const leaves: THREE.BufferGeometry[] = [];

  if (kind === 'pine') {
    // Japanese garden pine: leaning trunk, horizontal branches ending in flat cloud pads.
    const lean = rng.range(-0.35, 0.35);
    const top = new THREE.Vector3(lean, 3.2, rng.range(-0.3, 0.3));
    wood.push(taperedLimb(new THREE.Vector3(0, 0, 0), new THREE.Vector3(lean * 0.4, 1.6, 0), 0.2, 0.15));
    wood.push(taperedLimb(new THREE.Vector3(lean * 0.4, 1.6, 0), top, 0.15, 0.08));
    const crown = new THREE.Vector3(lean * 0.6, 2.6, 0);
    const pads = 5 + (variant % 2);
    for (let i = 0; i < pads; i++) {
      const h = 1.5 + (i / pads) * 1.9;
      const a = rng.range(0, Math.PI * 2);
      const reach = i === pads - 1 ? 0.2 : rng.range(0.7, 1.4) * (1 - i / (pads + 2));
      const start = new THREE.Vector3(lean * (h / 3.2), h, 0);
      const end = new THREE.Vector3(start.x + Math.cos(a) * reach, h + 0.15, Math.sin(a) * reach);
      wood.push(taperedLimb(start, end, 0.06, 0.035));
      cards(leaves, rng, end.clone().add(new THREE.Vector3(0, 0.12, 0)), new THREE.Vector3(0.75, 0.22, 0.75), 16, 0.8, crown);
    }
  } else {
    const isStreet = kind === 'street';
    const H = isStreet ? rng.range(3.0, 3.6) : kind === 'sakura' ? rng.range(2.0, 2.5) : rng.range(1.8, 2.4);
    const trunkTop = new THREE.Vector3(rng.range(-0.15, 0.15), H, rng.range(-0.15, 0.15));
    const r0 = isStreet ? 0.2 : kind === 'sakura' ? 0.2 : 0.14;
    wood.push(taperedLimb(new THREE.Vector3(0, 0, 0), trunkTop, r0, r0 * 0.6));
    // Root flare.
    const flare = new THREE.CylinderGeometry(r0 * 1.05, r0 * 1.6, 0.35, 7, 1, true);
    flare.translate(0, 0.17, 0);
    wood.push(flare.toNonIndexed());
    const crownR = isStreet ? 2.6 : kind === 'sakura' ? 2.8 : 1.8;
    const crown = new THREE.Vector3(trunkTop.x, H + crownR * (kind === 'sakura' ? 0.55 : 0.8), trunkTop.z);
    const branches = isStreet ? 5 : kind === 'sakura' ? 6 : 4;
    for (let i = 0; i < branches; i++) {
      const a = (i / branches) * Math.PI * 2 + rng.range(-0.4, 0.4);
      const spread = kind === 'sakura' ? rng.range(1.6, 2.4) : rng.range(0.9, 1.6) * (crownR / 2.2);
      const rise = kind === 'sakura' ? rng.range(0.6, 1.3) : rng.range(1.0, 2.0);
      const base = trunkTop.clone().add(new THREE.Vector3(0, -rng.range(0, 0.6), 0));
      const tip = base.clone().add(new THREE.Vector3(Math.cos(a) * spread, rise, Math.sin(a) * spread));
      wood.push(taperedLimb(base, tip, r0 * 0.55, r0 * 0.18));
      const sub = tip.clone().add(new THREE.Vector3(Math.cos(a + 0.8) * 0.7, 0.5, Math.sin(a + 0.8) * 0.7));
      wood.push(taperedLimb(tip, sub, r0 * 0.18, r0 * 0.08));
      cards(leaves, rng, tip.clone().add(new THREE.Vector3(0, 0.35, 0)), new THREE.Vector3(1.25, 0.85, 1.25).multiplyScalar(crownR / 2.4), isStreet ? 15 : 13, 1.25, crown);
    }
    // Fill the crown so it reads as a full canopy.
    cards(leaves, rng, crown, new THREE.Vector3(crownR, crownR * (kind === 'sakura' ? 0.55 : 0.75), crownR), isStreet ? 40 : 30, 1.4, crown);
  }
  const res = { wood: mergeGeometries(wood)!, leaves: mergeGeometries(leaves)! };
  geoCache.set(key, res);
  return res;
}

const matCache = new Map<string, { wood: THREE.MeshStandardMaterial; leaves: THREE.MeshStandardMaterial; depth: THREE.MeshDepthMaterial }>();

export function treeMaterials(kind: TreeKind) {
  let m = matCache.get(kind);
  if (!m) {
    const tex = foliageTexture(kind);
    m = {
      wood: new THREE.MeshStandardMaterial({ map: barkTexture(kind === 'sakura' || kind === 'pine'), roughness: 0.95 }),
      leaves: new THREE.MeshStandardMaterial({
        map: tex,
        alphaTest: 0.45,
        side: THREE.DoubleSide,
        roughness: 0.85,
        // Light passing through leaves: a little self-illumination keeps shaded crowns from going black.
        emissive: kind === 'sakura' ? '#3a2229' : '#0e1a0a',
        emissiveMap: tex,
        emissiveIntensity: 0.5,
      }),
      depth: new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: tex, alphaTest: 0.45 }),
    };
    matCache.set(kind, m);
  }
  return m;
}

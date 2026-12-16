import * as THREE from 'three';

/**
 * A first-person arm (shoulder → elbow → wrist) as one smooth, continuous mesh — no tubes and balls.
 * The surface follows the anatomy: rounded deltoid at the shoulder, biceps, a narrower elbow that bends
 * round a curve, the forearm swelling below the elbow and tapering to the wrist, with an oval section
 * (the forearm is wider than it is deep). Clothing adds its own thickness, creases on the inside of the
 * bent elbow and a woven texture. The vertices are rebuilt from the three joint positions every frame
 * (a few hundred points), so the arm always reaches the hand exactly, whatever the steering does.
 */

export interface ArmLook {
  /** Sleeve material (jacket, jersey, shirt). */
  sleeve: THREE.Material;
  /** Bare skin below a short or rolled-up sleeve. */
  skin?: THREE.Material;
  /** Where the sleeve ends, as a fraction of the arm from shoulder (0) to wrist (1). 1 = long sleeve. */
  sleeveEnd?: number;
  /** Extra thickness of the clothing (m): ~0.004 shirt, ~0.01 jacket, ~0.016 padded riding jacket. */
  cloth?: number;
  /** Overall build (1 = average adult). */
  build?: number;
  /** A shirt cuff showing below the sleeve (from sleeveEnd to cuffEnd), then `skin` to the wrist. */
  cuff?: THREE.Material;
  cuffEnd?: number;
}

const RINGS = 44;
const SIDES = 18;

/** Bare-arm radius (m) along the arm. s: 0 shoulder … 1 wrist; e: where the elbow is (fraction). */
function armRadius(s: number, e: number): number {
  if (s <= e) {
    const t = s / e; // upper arm
    const deltoid = 0.012 * Math.exp(-(((t - 0.12) / 0.16) ** 2));
    const biceps = 0.006 * Math.exp(-(((t - 0.55) / 0.22) ** 2));
    return THREE.MathUtils.lerp(0.054, 0.04, t) + deltoid + biceps;
  }
  const t = (s - e) / (1 - e); // forearm
  const belly = 0.009 * Math.exp(-(((t - 0.22) / 0.2) ** 2));
  return THREE.MathUtils.lerp(0.041, 0.027, t ** 1.1) + belly;
}

/** A fine woven bump texture for fabric (shared). */
let weave: THREE.CanvasTexture | null = null;
export function fabricWeave(): THREE.CanvasTexture {
  if (weave) return weave;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  // (No 2D canvas in the test environment: a plain texture then.)
  for (let y = 0; g && y < 64; y++)
    for (let x = 0; x < 64; x++) {
      const v = 128 + 50 * Math.sin((x * Math.PI) / 2) * Math.sin((y * Math.PI) / 2) + (Math.random() - 0.5) * 40;
      g.fillStyle = `rgb(${v},${v},${v})`;
      g.fillRect(x, y, 1, 1);
    }
  weave = new THREE.CanvasTexture(c);
  weave.wrapS = weave.wrapT = THREE.RepeatWrapping;
  weave.repeat.set(10, 18);
  return weave;
}

class Segment {
  readonly mesh: THREE.Mesh;
  readonly geo = new THREE.BufferGeometry();
  readonly pos: Float32Array;
  constructor(
    material: THREE.Material,
    readonly s0: number,
    readonly s1: number,
    /** Radius at s (already including clothing), and the crease amount. */
    readonly radius: (s: number, theta: number) => number,
  ) {
    const n = (RINGS + 1) * (SIDES + 1);
    this.pos = new Float32Array(n * 3);
    const uv = new Float32Array(n * 2);
    const idx: number[] = [];
    for (let i = 0; i <= RINGS; i++)
      for (let j = 0; j <= SIDES; j++) {
        const k = i * (SIDES + 1) + j;
        uv[k * 2] = j / SIDES;
        uv[k * 2 + 1] = THREE.MathUtils.lerp(s0, s1, i / RINGS);
        if (i < RINGS && j < SIDES) {
          const a = k;
          const b = k + SIDES + 1;
          idx.push(a, b, a + 1, b, b + 1, a + 1);
        }
      }
    this.geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    this.geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    this.geo.setIndex(idx);
    this.mesh = new THREE.Mesh(this.geo, material);
    this.mesh.frustumCulled = false;
  }
}

export class Arm {
  readonly group = new THREE.Group();
  private segs: Segment[] = [];
  private elbowFrac = 0.52;
  private readonly look: Required<Omit<ArmLook, 'cuff' | 'cuffEnd'>> & Pick<ArmLook, 'cuff' | 'cuffEnd'>;
  // scratch
  private P0 = new THREE.Vector3();
  private P1 = new THREE.Vector3();
  private P2 = new THREE.Vector3();
  private c = new THREE.Vector3();
  private tng = new THREE.Vector3();
  private nrm = new THREE.Vector3();
  private bin = new THREE.Vector3();
  private bend = new THREE.Vector3();
  private tmp = new THREE.Vector3();

  /**
   * @param side +1 for an arm on the vehicle's left (+X), −1 on the right: sets which way the inside of
   * the elbow faces, for the creases.
   */
  constructor(look: ArmLook, private side: 1 | -1) {
    this.look = { skin: look.sleeve, sleeveEnd: 1, cloth: 0.008, build: 1, ...look };
    const L = this.look;
    const e = () => this.elbowFrac;
    const clothR = (s: number, th: number) => {
      const elbowDist = (s - e()) / 0.09;
      // Creases where the bent sleeve bunches on the inside of the elbow (theta ≈ 0 faces the bend).
      const inner = Math.max(0, Math.cos(th));
      const crease = 0.0035 * Math.sin(s * 140) * Math.exp(-(elbowDist ** 2)) * (0.3 + 0.7 * inner);
      // Loose fabric hangs a little off the forearm, and a cuff hem near the sleeve end.
      const hem = L.sleeveEnd < 1 ? 0.004 * Math.exp(-(((s - L.sleeveEnd) / 0.012) ** 2)) : 0;
      return (armRadius(s, e()) + L.cloth) * L.build + crease + hem;
    };
    const skinR = (s: number) => armRadius(s, e()) * L.build;
    // Shirt cuff: a little proud of the skin, with a rounded edge at the hand end.
    const cuffR = (s: number) => {
      const edge = Math.exp(-(((s - (L.cuffEnd ?? 1)) / 0.006) ** 2));
      return armRadius(s, e()) * L.build + 0.0045 - 0.0015 * edge;
    };
    if (L.cuff && L.sleeveEnd < 1) {
      const ce = L.cuffEnd ?? Math.min(1, L.sleeveEnd + 0.05);
      this.segs.push(new Segment(L.sleeve, -0.04, L.sleeveEnd, clothR));
      this.segs.push(new Segment(L.cuff, L.sleeveEnd - 0.03, ce, cuffR));
      this.segs.push(new Segment(L.skin, ce - 0.02, 1, skinR));
    } else if (L.sleeveEnd >= 1) this.segs.push(new Segment(L.sleeve, -0.04, 1, clothR));
    else {
      this.segs.push(new Segment(L.sleeve, -0.04, L.sleeveEnd, clothR));
      this.segs.push(new Segment(L.skin, L.sleeveEnd - 0.03, 1, skinR));
    }
    for (const sg of this.segs) {
      sg.mesh.castShadow = false;
      this.group.add(sg.mesh);
    }
  }

  /** Point on the arm's centre line at s (0 shoulder … 1 wrist), rounding the elbow. */
  private centre(s: number, out: THREE.Vector3): THREE.Vector3 {
    const e = this.elbowFrac;
    const r = 0.11; // rounding half-length, as a fraction of the arm
    if (s < e - r) return out.lerpVectors(this.P0, this.P1, s / e);
    if (s > e + r) return out.lerpVectors(this.P1, this.P2, (s - e) / (1 - e));
    const a = this.tmp.lerpVectors(this.P0, this.P1, (e - r) / e);
    const b = new THREE.Vector3().lerpVectors(this.P1, this.P2, r / (1 - e));
    const u = (s - (e - r)) / (2 * r);
    // Quadratic Bézier a → elbow → b.
    return out
      .copy(a)
      .multiplyScalar((1 - u) * (1 - u))
      .addScaledVector(this.P1, 2 * u * (1 - u))
      .addScaledVector(b, u * u);
  }

  /** Rebuild the surface for these joint positions (in the arm group's parent frame). */
  update(shoulder: THREE.Vector3, elbow: THREE.Vector3, wrist: THREE.Vector3): void {
    this.P0.copy(shoulder);
    this.P1.copy(elbow);
    this.P2.copy(wrist);
    const l1 = shoulder.distanceTo(elbow);
    const l2 = elbow.distanceTo(wrist);
    this.elbowFrac = l1 / (l1 + l2 || 1);
    // Bend axis: perpendicular to both bones (stable fallback when the arm is straight).
    const u1 = this.tmp.subVectors(elbow, shoulder).normalize().clone();
    const u2 = new THREE.Vector3().subVectors(wrist, elbow).normalize();
    this.bend.crossVectors(u1, u2);
    if (this.bend.lengthSq() < 1e-6) this.bend.set(0, this.side, 0).cross(u1);
    this.bend.normalize();
    // Inside of the elbow: toward the bend.
    const inward = new THREE.Vector3().subVectors(u2, u1);
    if (inward.lengthSq() < 1e-6) inward.set(0, -1, 0);
    inward.normalize();
    const prev = new THREE.Vector3();
    const next = new THREE.Vector3();
    for (const sg of this.segs) {
      const p = sg.pos;
      for (let i = 0; i <= RINGS; i++) {
        const s = THREE.MathUtils.lerp(sg.s0, sg.s1, i / RINGS);
        const sc = THREE.MathUtils.clamp(s, 0, 1);
        this.centre(sc, this.c);
        this.centre(Math.max(0, sc - 0.01), prev);
        this.centre(Math.min(1, sc + 0.01), next);
        this.tng.subVectors(next, prev).normalize();
        // Extend past the shoulder (into the body) along the upper arm.
        if (s < 0) this.c.addScaledVector(this.tng, s * (l1 + l2));
        // Frame: n = inward projected off the tangent, b = t × n.
        this.nrm.copy(inward).addScaledVector(this.tng, -inward.dot(this.tng));
        if (this.nrm.lengthSq() < 1e-6) this.nrm.copy(this.bend).cross(this.tng);
        this.nrm.normalize();
        this.bin.crossVectors(this.tng, this.nrm);
        // Forearm: wider across (b) than deep (n); upper arm nearly round.
        const flat = sc > this.elbowFrac ? 0.82 : 0.95;
        const end = s > 0.985 ? Math.max(0.2, 1 - (s - 0.985) * 30) : 1; // close the wrist end
        for (let j = 0; j <= SIDES; j++) {
          const th = (j / SIDES) * Math.PI * 2;
          const r = sg.radius(sc, th) * end;
          const k = (i * (SIDES + 1) + j) * 3;
          const cx = Math.cos(th) * r * flat;
          const cy = Math.sin(th) * r;
          p[k] = this.c.x + this.nrm.x * cx + this.bin.x * cy;
          p[k + 1] = this.c.y + this.nrm.y * cx + this.bin.y * cy;
          p[k + 2] = this.c.z + this.nrm.z * cx + this.bin.z * cy;
        }
      }
      (sg.geo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
      sg.geo.computeVertexNormals();
    }
  }

  dispose(): void {
    for (const sg of this.segs) sg.geo.dispose();
  }
}

/**
 * Elbow position for a two-bone arm: shoulder S, wrist W, bone lengths a (upper) and b (fore). The
 * elbow swings toward `pole` (e.g. outward and down for a relaxed driving or riding position).
 */
export function solveElbow(S: THREE.Vector3, W: THREE.Vector3, a: number, b: number, pole: THREE.Vector3, out: THREE.Vector3): THREE.Vector3 {
  const d = new THREE.Vector3().subVectors(W, S);
  let len = d.length();
  const dir = d.divideScalar(len || 1);
  const k = Math.max(1, len / ((a + b) * 0.985)); // stretch rather than snap when out of reach
  a *= k;
  b *= k;
  len = Math.min(len, a + b - 1e-4);
  const along = (a * a - b * b + len * len) / (2 * len);
  const h = Math.sqrt(Math.max(0, a * a - along * along));
  const p = pole.clone().addScaledVector(dir, -pole.dot(dir));
  if (p.lengthSq() < 1e-8) p.set(0, -1, 0);
  p.normalize();
  return out.copy(S).addScaledVector(dir, along).addScaledVector(p, h);
}

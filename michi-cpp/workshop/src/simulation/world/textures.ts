import { FUEL_BRANDS } from './services';
import * as THREE from 'three';
import { SeededRandom } from '../../utils/rng';

/**
 * All textures are generated procedurally on <canvas> at start-up — no
 * external image assets, so there are no licensing questions and the bundle
 * stays small. Japanese text uses the system's Japanese fonts.
 */
const JP_FONT = '"Hiragino Sans", "Hiragino Kaku Gothic ProN", "Yu Gothic", "Noto Sans JP", "Meiryo", sans-serif';
const cache = new Map<string, THREE.Texture>();

function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

function finish(c: HTMLCanvasElement, opts: { repeat?: boolean; srgb?: boolean; aniso?: number } = {}): THREE.CanvasTexture {
  const t = new THREE.CanvasTexture(c);
  if (opts.repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  if (opts.srgb !== false) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = opts.aniso ?? 4;
  t.needsUpdate = true;
  return t;
}

function cached(key: string, make: () => THREE.Texture): THREE.Texture {
  let t = cache.get(key);
  if (!t) cache.set(key, (t = make()));
  return t;
}

function noise(ctx: CanvasRenderingContext2D, w: number, h: number, rng: SeededRandom, amount: number, n: number) {
  for (let i = 0; i < n; i++) {
    const v = rng.range(-amount, amount);
    ctx.fillStyle = v > 0 ? `rgba(255,255,255,${v})` : `rgba(0,0,0,${-v})`;
    ctx.fillRect(rng.range(0, w), rng.range(0, h), rng.range(1, 3), rng.range(1, 3));
  }
}

/** Asphalt, tiles every 8 m. */
export const asphaltTexture = () =>
  cached('asphalt', () => {
    const [c, g] = canvas(512, 512);
    g.fillStyle = '#4a4c4f';
    g.fillRect(0, 0, 512, 512);
    const rng = new SeededRandom(11);
    noise(g, 512, 512, rng, 0.09, 26000);
    // Repair patches and tyre polish.
    for (let i = 0; i < 6; i++) {
      g.fillStyle = `rgba(30,30,32,${rng.range(0.08, 0.18)})`;
      g.fillRect(rng.range(0, 450), rng.range(0, 450), rng.range(20, 90), rng.range(20, 90));
    }
    return finish(c, { repeat: true, aniso: 8 });
  });

/** Interlocking sidewalk paving, tiles every 2 m. */
export const pavingTexture = () =>
  cached('paving', () => {
    const [c, g] = canvas(256, 256);
    g.fillStyle = '#b9b3a8';
    g.fillRect(0, 0, 256, 256);
    const rng = new SeededRandom(5);
    const tones = ['#bdb6aa', '#aca598', '#c4beb3', '#a39b8e'];
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 4; x++) {
        const off = y % 2 ? 32 : 0;
        g.fillStyle = rng.pick(tones);
        g.fillRect(x * 64 + off + 1, y * 32 + 1, 62, 30);
        if (off) {
          g.fillRect(-64 + off + 1, y * 32 + 1, 62, 30);
        }
      }
    }
    noise(g, 256, 256, rng, 0.06, 4000);
    return finish(c, { repeat: true });
  });

/** Lot / yard surface (fine gravel + soil), tiles every 6 m. */
export const lotTexture = () =>
  cached('lot', () => {
    const [c, g] = canvas(256, 256);
    g.fillStyle = '#8d8676';
    g.fillRect(0, 0, 256, 256);
    noise(g, 256, 256, new SeededRandom(3), 0.12, 9000);
    return finish(c, { repeat: true });
  });

export const grassTexture = () =>
  cached('grass', () => {
    // Seen from above: soil between the stems, thousands of blades lying every way, thinner and drier patches.
    const S = 1024;
    const [c, g] = canvas(S, S);
    g.fillStyle = '#4a5a34';
    g.fillRect(0, 0, S, S);
    const rng = new SeededRandom(9);
    const wrapped = (x: number, y: number, r: number, draw: (x: number, y: number) => void) => {
      for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) if (x + ox > -r && x + ox < S + r && y + oy > -r && y + oy < S + r) draw(x + ox, y + oy);
    };
    const patches = Array.from({ length: 26 }, () => ({ x: rng.range(0, S), y: rng.range(0, S), r: rng.range(70, 190), dry: rng.chance(0.4) }));
    for (const p of patches)
      wrapped(p.x, p.y, p.r, (x, y) => {
        const grad = g.createRadialGradient(x, y, 0, x, y, p.r);
        grad.addColorStop(0, p.dry ? 'rgba(122,116,72,0.18)' : 'rgba(52,78,34,0.2)');
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = grad;
        g.fillRect(x - p.r, y - p.r, p.r * 2, p.r * 2);
      });
    g.lineCap = 'round';
    const tones = ['#4d6a33', '#5b7a3b', '#6b8a45', '#7c9850', '#5f7440', '#849456', '#475f30'];
    for (let i = 0; i < 26000; i++) {
      const x = rng.range(0, S);
      const y = rng.range(0, S);
      const a = rng.range(0, Math.PI * 2);
      const l = rng.range(7, 18);
      g.strokeStyle = rng.pick(tones);
      g.globalAlpha = rng.range(0.2, 0.6);
      g.lineWidth = rng.range(0.7, 1.4);
      wrapped(x, y, 20, (px, py) => {
        g.beginPath();
        g.moveTo(px, py);
        g.quadraticCurveTo(px + Math.cos(a) * l * 0.5, py + Math.sin(a) * l * 0.5, px + Math.cos(a + 0.5) * l, py + Math.sin(a + 0.5) * l);
        g.stroke();
      });
    }
    g.globalAlpha = 1;
    // A few clover leaves and fallen bits.
    for (let i = 0; i < 260; i++) {
      g.fillStyle = rng.pick(['#7fa05a', '#a7a06a', '#6f8f4e']);
      g.beginPath();
      g.arc(rng.range(3, S - 3), rng.range(3, S - 3), rng.range(1.2, 2.6), 0, 7);
      g.fill();
    }
    return finish(c, { repeat: true, aniso: 8 });
  });

/** Rice paddy (田んぼ): rows of young rice over water, one tile ≈ 4 m. */
export const paddyTexture = () =>
  cached('paddy', () => {
    const [c, g] = canvas(256, 256);
    g.fillStyle = '#56704a';
    g.fillRect(0, 0, 256, 256);
    const rng = new SeededRandom(21);
    // Water glints between the rows.
    for (let y = 0; y < 256; y += 16) {
      g.fillStyle = 'rgba(120,150,160,0.35)';
      g.fillRect(0, y + 10, 256, 5);
    }
    for (let y = 2; y < 256; y += 16) {
      for (let x = 0; x < 256; x += 6) {
        g.fillStyle = rng.pick(['#6f9a46', '#7fae52', '#5f8a3b', '#89b75e']);
        g.fillRect(x + rng.range(-1, 1), y + rng.range(-1, 1), 3, 7);
      }
    }
    return finish(c, { repeat: true });
  });

/** Dry vegetable field: brown ridges (畝) with green rows. */
export const fieldTexture = () =>
  cached('field', () => {
    const [c, g] = canvas(256, 256);
    g.fillStyle = '#7a6448';
    g.fillRect(0, 0, 256, 256);
    const rng = new SeededRandom(22);
    noise(g, 256, 256, rng, 0.12, 6000);
    for (let x = 0; x < 256; x += 32) {
      g.fillStyle = 'rgba(60,45,30,0.5)';
      g.fillRect(x, 0, 8, 256);
      for (let y = 0; y < 256; y += 9) {
        g.fillStyle = rng.pick(['#5f8a3b', '#6f9a46', '#4f7a33']);
        g.beginPath();
        g.arc(x + 20 + rng.range(-2, 2), y + 4, rng.range(3, 5), 0, Math.PI * 2);
        g.fill();
      }
    }
    return finish(c, { repeat: true });
  });

/** Plain brushed concrete (driving-school footpaths). */
export const concreteTexture = () =>
  cached('concrete', () => {
    const [c, g] = canvas(256, 256);
    g.fillStyle = '#bdbab2';
    g.fillRect(0, 0, 256, 256);
    const rng = new SeededRandom(23);
    noise(g, 256, 256, rng, 0.07, 9000);
    g.strokeStyle = 'rgba(60,60,60,0.35)';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(0, 1);
    g.lineTo(256, 1);
    g.stroke();
    return finish(c, { repeat: true });
  });

/**
 * Building facade tiles. One tile = one structural bay × one storey. The
 * bottom-left 8 % of every tile is plain wall so non-facade faces can sample it.
 */
export type FacadeKind = 'house' | 'apartment' | 'office' | 'shopUpper' | 'glass';
export const FACADE_TILE: Record<FacadeKind, { w: number; h: number }> = {
  house: { w: 3.2, h: 2.9 },
  apartment: { w: 3.6, h: 3.0 },
  office: { w: 3.0, h: 3.2 },
  shopUpper: { w: 3.0, h: 3.2 },
  glass: { w: 6, h: 3.6 },
};
export const PLAIN_UV = 0.02;

export const facadeTexture = (kind: FacadeKind) =>
  cached(`facade_${kind}`, () => {
    const [c, g] = canvas(256, 256);
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, 256, 256);
    const rng = new SeededRandom(kind.length * 31);
    noise(g, 256, 256, rng, 0.035, 2500);
    const glass = (x: number, y: number, w: number, h: number) => {
      const grd = g.createLinearGradient(x, y, x + w, y + h);
      grd.addColorStop(0, '#5d6f80');
      grd.addColorStop(0.55, '#8ea4b5');
      grd.addColorStop(1, '#4b5b69');
      g.fillStyle = grd;
      g.fillRect(x, y, w, h);
    };
    if (kind === 'house') {
      g.fillStyle = '#e2e2e2';
      g.fillRect(70, 58, 116, 100);
      glass(76, 64, 104, 88);
      g.fillStyle = '#e2e2e2';
      g.fillRect(126, 64, 4, 88); // sash
      g.fillStyle = '#9a9a9a';
      g.fillRect(64, 44, 128, 14); // shutter box
      g.fillStyle = '#cfcfcf';
      g.fillRect(66, 158, 124, 6); // sill
    } else if (kind === 'apartment' || kind === 'shopUpper') {
      glass(40, 36, 176, 128);
      g.fillStyle = '#d0d0d0';
      g.fillRect(126, 36, 4, 128);
      // Balcony parapet across the bay.
      g.fillStyle = '#dcdcdc';
      g.fillRect(24, 168, 216, 64);
      g.fillStyle = '#bdbdbd';
      g.fillRect(24, 168, 216, 6);
      g.fillStyle = '#ffffff';
      g.fillRect(24, 230, 216, 4);
    } else if (kind === 'glass') {
      // Curtain wall: floor-to-ceiling panes, thin mullions, a darker band at each floor slab.
      for (let i = 0; i < 4; i++) {
        glass(i * 64, 0, 64, 256);
        g.fillStyle = `rgba(255,255,255,${0.04 + (i % 2) * 0.07})`;
        g.fillRect(i * 64, 0, 64, 256);
      }
      g.fillStyle = '#46535f';
      g.fillRect(0, 214, 256, 42);
      g.fillStyle = '#c3cbd1';
      for (let x = 0; x < 256; x += 64) g.fillRect(x, 0, 3, 256);
      g.fillRect(0, 210, 256, 4);
    } else {
      glass(0, 70, 256, 120);
      g.fillStyle = '#c8c8c8';
      for (let x = 0; x < 256; x += 64) g.fillRect(x, 70, 4, 120);
    }
    // Keep a plain corner (bottom-left in UV space = bottom-left of canvas).
    g.fillStyle = '#ffffff';
    g.fillRect(0, 236, 20, 20);
    return finish(c, { repeat: true });
  });

/** Ground-floor shop front: glass, door, half-closed shutter variant. */
export const shopfrontTexture = (variant: number) =>
  cached(`shopfront_${variant}`, () => {
    const [c, g] = canvas(256, 128);
    g.fillStyle = '#2f3237';
    g.fillRect(0, 0, 256, 128);
    if (variant % 3 === 2) {
      // Shutter down.
      g.fillStyle = '#a7aaae';
      g.fillRect(4, 4, 248, 124);
      g.fillStyle = '#8f9296';
      for (let y = 8; y < 128; y += 6) g.fillRect(4, y, 248, 2);
    } else {
      const grd = g.createLinearGradient(0, 0, 0, 128);
      grd.addColorStop(0, '#f3e2c0');
      grd.addColorStop(1, '#b49b74');
      g.fillStyle = grd;
      g.fillRect(6, 6, 244, 118);
      g.fillStyle = 'rgba(40,50,60,0.35)';
      g.fillRect(6, 6, 244, 118);
      g.fillStyle = '#2f3237';
      for (const x of [64, 128, 192]) g.fillRect(x - 2, 6, 4, 118);
      // Shelves / goods.
      const rng = new SeededRandom(variant + 77);
      for (let i = 0; i < 40; i++) {
        g.fillStyle = `hsl(${rng.range(0, 360)},45%,${rng.range(40, 65)}%)`;
        g.fillRect(rng.range(10, 240), rng.range(60, 110), rng.range(6, 14), rng.range(6, 14));
      }
      // Noren curtain at the door.
      g.fillStyle = ['#1f3f7a', '#7a1f1f', '#2f5d3a'][variant % 3];
      g.fillRect(140, 6, 46, 34);
    }
    return finish(c);
  });

export const shopSignTexture = (text: string, bg: string) =>
  cached(`shopsign_${text}_${bg}`, () => {
    const [c, g] = canvas(512, 96);
    g.fillStyle = bg;
    g.fillRect(0, 0, 512, 96);
    g.strokeStyle = 'rgba(255,255,255,0.6)';
    g.lineWidth = 4;
    g.strokeRect(6, 6, 500, 84);
    g.fillStyle = '#ffffff';
    g.font = `bold 58px ${JP_FONT}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, 256, 50, 480);
    return finish(c);
  });

/** Vending machine front panel: lit display rows of drinks + buttons + slot. */
export const vendingFrontTexture = (variant: number) =>
  cached(`vending_${variant}`, () => {
    const [c, g] = canvas(256, 468);
    const body = ['#f4f4f4', '#1f5fb4', '#c8202a'][variant % 3];
    g.fillStyle = body;
    g.fillRect(0, 0, 256, 468);
    // Display window.
    g.fillStyle = '#eef5fb';
    g.fillRect(14, 20, 228, 250);
    const rng = new SeededRandom(variant * 13 + 1);
    const palette = ['#c62828', '#1565c0', '#2e7d32', '#f9a825', '#6d4c41', '#ef6c00', '#ad1457', '#37474f', '#00838f'];
    for (let row = 0; row < 4; row++) {
      const y = 30 + row * 60;
      for (let i = 0; i < 8; i++) {
        const x = 22 + i * 27;
        g.fillStyle = rng.pick(palette);
        g.fillRect(x, y, 20, 38);
        g.fillStyle = 'rgba(255,255,255,0.55)';
        g.fillRect(x + 3, y + 4, 4, 28);
        g.fillStyle = '#222';
        g.fillRect(x + 4, y + 42, 12, 6); // price label
        g.fillStyle = '#2bd94a';
        g.fillRect(x + 6, y + 51, 8, 4); // button
      }
    }
    // Coin / note panel.
    g.fillStyle = '#2a2d31';
    g.fillRect(170, 290, 60, 70);
    g.fillStyle = '#ff6a3d';
    g.font = 'bold 20px monospace';
    g.fillText('120', 178, 316);
    // Product slot.
    g.fillStyle = '#101113';
    g.fillRect(30, 390, 196, 54);
    g.fillStyle = body === '#f4f4f4' ? '#1f5fb4' : '#ffffff';
    g.font = `bold 22px ${JP_FONT}`;
    g.fillText('つめた〜い', 34, 300);
    g.fillStyle = '#d32f2f';
    g.fillText('あったか〜い', 34, 334);
    return finish(c);
  });

/** Round regulatory speed-limit sign (red ring, blue numerals) — Japanese style. */
export const speedSignTexture = (kmh: number) =>
  cached(`speed_${kmh}`, () => {
    const [c, g] = canvas(256, 256);
    g.beginPath();
    g.arc(128, 128, 124, 0, Math.PI * 2);
    g.fillStyle = '#d0201e';
    g.fill();
    g.beginPath();
    g.arc(128, 128, 98, 0, Math.PI * 2);
    g.fillStyle = '#ffffff';
    g.fill();
    g.fillStyle = '#1d3f95';
    g.font = 'bold 118px "Helvetica Neue", Arial, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(String(kmh), 128, 136);
    return finish(c);
  });

/** Inverted red triangle "止まれ" stop sign, drawn to fit a 3-segment CircleGeometry. */
export const stopSignTexture = () =>
  cached('stop', () => {
    const [c, g] = canvas(256, 256);
    const R = 127;
    const pt = (deg: number) => [128 + R * Math.cos((deg * Math.PI) / 180), 128 - R * Math.sin((deg * Math.PI) / 180)];
    const tri = (scale: number) => {
      g.beginPath();
      for (const [i, d] of [-90, 30, 150].entries()) {
        const [x, y] = pt(d);
        const sx = 128 + (x - 128) * scale;
        const sy = 128 + (y - 128) * scale;
        if (i === 0) g.moveTo(sx, sy);
        else g.lineTo(sx, sy);
      }
      g.closePath();
    };
    g.fillStyle = '#ffffff';
    tri(1);
    g.fill();
    g.fillStyle = '#d0201e';
    tri(0.86);
    g.fill();
    g.fillStyle = '#ffffff';
    g.font = `bold 50px ${JP_FONT}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('止まれ', 128, 92);
    return finish(c);
  });

/** Blue square "横断歩道" pedestrian-crossing indication sign (simplified pictogram). */
export const crosswalkSignTexture = () =>
  cached('xwalk', () => {
    const [c, g] = canvas(256, 256);
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, 256, 256);
    g.fillStyle = '#1f4fa8';
    g.fillRect(8, 8, 240, 240);
    g.beginPath();
    g.moveTo(128, 26);
    g.lineTo(234, 214);
    g.lineTo(22, 214);
    g.closePath();
    g.fillStyle = '#ffffff';
    g.fill();
    g.fillStyle = '#111';
    // Simple walking figure.
    g.beginPath();
    g.arc(132, 92, 13, 0, Math.PI * 2);
    g.fill();
    g.lineWidth = 12;
    g.lineCap = 'round';
    g.strokeStyle = '#111';
    g.beginPath();
    g.moveTo(130, 110);
    g.lineTo(122, 152);
    g.lineTo(102, 190);
    g.moveTo(122, 152);
    g.lineTo(146, 190);
    g.moveTo(128, 118);
    g.lineTo(152, 140);
    g.moveTo(128, 118);
    g.lineTo(106, 136);
    g.stroke();
    g.fillStyle = '#111';
    for (let i = 0; i < 4; i++) g.fillRect(60 + i * 38, 200, 24, 8);
    return finish(c);
  });

export const parkingSignTexture = () =>
  cached('parking', () => {
    const [c, g] = canvas(256, 384);
    g.fillStyle = '#f5f5f5';
    g.fillRect(0, 0, 256, 384);
    g.fillStyle = '#1f4fa8';
    g.fillRect(16, 16, 224, 200);
    g.fillStyle = '#ffffff';
    g.font = 'bold 190px Arial, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('P', 128, 122);
    g.fillStyle = '#222';
    g.font = `bold 30px ${JP_FONT}`;
    g.fillText('コインパーキング', 128, 254, 236);
    g.fillStyle = '#c62828';
    g.font = `bold 40px ${JP_FONT}`;
    g.fillText('20分 ¥200', 128, 308);
    g.fillStyle = '#222';
    g.font = `24px ${JP_FONT}`;
    g.fillText('24時間営業', 128, 352);
    return finish(c);
  });

export const busStopSignTexture = () =>
  cached('busstop', () => {
    const [c, g] = canvas(256, 256);
    g.beginPath();
    g.arc(128, 128, 124, 0, Math.PI * 2);
    g.fillStyle = '#1b7c3a';
    g.fill();
    g.beginPath();
    g.arc(128, 128, 104, 0, Math.PI * 2);
    g.fillStyle = '#ffffff';
    g.fill();
    g.fillStyle = '#1b7c3a';
    g.font = `bold 46px ${JP_FONT}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('バス停', 128, 92);
    g.fillStyle = '#222';
    g.font = `bold 40px ${JP_FONT}`;
    g.fillText('桜ヶ丘', 128, 152);
    g.font = '22px Arial, sans-serif';
    g.fillText('Sakuragaoka', 128, 192);
    return finish(c);
  });

/** Fictional convenience store brand "HIKARI MART" (original design). */
/**
 * Fictional convenience-store brands (original names and colours; they only
 * echo the look of a Japanese konbini, not any real chain).
 */
export interface KonbiniBrand {
  name: string;
  ja: string;
  primary: string;
  accent: string;
  logo: 'sun' | 'drop' | 'leaf';
}
export const KONBINI_BRANDS: Record<string, KonbiniBrand> = {
  'HIKARI MART': { name: 'HIKARI MART', ja: 'ヒカリマート', primary: '#0f8f86', accent: '#f39a1e', logo: 'sun' },
  'AOZORA STATION': { name: 'AOZORA STATION', ja: 'あおぞらステーション', primary: '#1f5fae', accent: '#8fc8ee', logo: 'drop' },
  'MINORI 24': { name: 'MINORI 24', ja: 'みのり24', primary: '#d0342c', accent: '#2f9a48', logo: 'leaf' },
};
export const konbiniBrand = (name?: string): KonbiniBrand => KONBINI_BRANDS[name ?? ''] ?? KONBINI_BRANDS['HIKARI MART'];

export const konbiniSignTexture = (brandName?: string) => {
  const b = konbiniBrand(brandName);
  return cached(`konbini_sign_${b.name}`, () => {
    const [c, g] = canvas(1024, 160);
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, 1024, 160);
    g.fillStyle = b.primary;
    g.fillRect(0, 0, 1024, 26);
    g.fillStyle = b.accent;
    g.fillRect(0, 26, 1024, 14);
    g.fillStyle = b.primary;
    g.fillRect(0, 134, 1024, 26);
    g.fillStyle = b.primary;
    g.font = 'bold 72px "Avenir Next", "Helvetica Neue", Arial, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(b.name, 400, 90, 560);
    g.fillStyle = b.accent === '#8fc8ee' ? b.primary : b.accent;
    g.font = `bold 40px ${JP_FONT}`;
    g.fillText(b.ja, 840, 90, 300);
    g.fillStyle = b.accent;
    g.beginPath();
    if (b.logo === 'sun') g.arc(70, 88, 34, 0, Math.PI * 2);
    else if (b.logo === 'drop') {
      g.moveTo(70, 48);
      g.quadraticCurveTo(108, 100, 70, 124);
      g.quadraticCurveTo(32, 100, 70, 48);
    } else g.ellipse(70, 88, 38, 20, -0.6, 0, Math.PI * 2);
    g.fill();
    return finish(c);
  });
};

export const konbiniFrontTexture = (brandName?: string) => {
  const b = konbiniBrand(brandName);
  return cached(`konbini_front_${b.name}`, () => {
    const [c, g] = canvas(1024, 256);
    g.fillStyle = '#e6eef0';
    g.fillRect(0, 0, 1024, 256);
    const grd = g.createLinearGradient(0, 0, 0, 256);
    grd.addColorStop(0, '#fffdf3');
    grd.addColorStop(1, '#e8e2cf');
    g.fillStyle = grd;
    g.fillRect(10, 10, 1004, 236);
    const rng = new SeededRandom(b.name.length * 7 + 4);
    for (let i = 0; i < 400; i++) {
      g.fillStyle = `hsl(${rng.range(0, 360)},50%,${rng.range(40, 70)}%)`;
      const shelf = rng.int(0, 3);
      g.fillRect(rng.range(20, 1000), 90 + shelf * 40, rng.range(5, 10), rng.range(8, 14));
    }
    g.fillStyle = 'rgba(80,110,130,0.25)';
    g.fillRect(10, 10, 1004, 236);
    g.fillStyle = '#9aa3a8';
    for (let x = 10; x < 1024; x += 125) g.fillRect(x - 3, 10, 6, 236);
    // Automatic doors.
    g.fillStyle = 'rgba(200,220,230,0.6)';
    g.fillRect(760, 16, 120, 230);
    g.fillStyle = '#5a6066';
    g.fillRect(818, 16, 4, 230);
    // Posters (in brand colours) and an ATM sign.
    g.fillStyle = b.accent;
    g.fillRect(40, 24, 70, 50);
    g.fillStyle = b.primary;
    g.fillRect(130, 24, 70, 50);
    g.fillStyle = '#ffffff';
    g.fillRect(560, 24, 90, 36);
    g.fillStyle = b.primary;
    g.font = 'bold 26px Arial, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('ATM', 605, 43);
    return finish(c);
  });
};

/** Rows of goods on a shelf; `cold`: bottles behind the glass doors of a fridge. */
export const shelfTexture = (seed: number, cold = false) =>
  cached(`shelf_${seed}_${cold}`, () => {
    const [c, g] = canvas(1024, 256);
    const rng = new SeededRandom(seed * 13 + 5);
    g.fillStyle = cold ? '#eaf3f8' : '#f1ede4';
    g.fillRect(0, 0, 1024, 256);
    const rows = 4;
    for (let r = 0; r < rows; r++) {
      const y = 8 + r * 62;
      for (let x = 6; x < 1010; ) {
        const w = cold ? 17 : rng.range(20, 44);
        const n = rng.int(2, 5);
        const hue = rng.range(0, 360);
        const h = cold ? 46 : rng.range(28, 46);
        for (let k = 0; k < n && x < 1010; k++, x += w + 2) {
          g.fillStyle = `hsl(${hue},${rng.range(55, 75)}%,${rng.range(42, 60)}%)`;
          g.fillRect(x, y + 48 - h, w, h);
          g.fillStyle = 'rgba(255,255,255,0.75)';
          g.fillRect(x + 3, y + 48 - h * 0.62, w - 6, h * 0.26);
          if (cold) (g.fillStyle = '#ffffff'), g.fillRect(x + 5, y - 1, 7, 6);
        }
      }
      g.fillStyle = '#9aa1a6';
      g.fillRect(0, y + 48, 1024, 7);
      for (let x = 12; x < 1010; x += 52) (g.fillStyle = '#ffffff'), g.fillRect(x, y + 48, 26, 7);
    }
    if (cold) for (let x = 0; x <= 1024; x += 128) (g.fillStyle = '#5d666d'), g.fillRect(x - 4, 0, 8, 256);
    return finish(c);
  });

/** Price board of a petrol station: regular, high-octane and diesel in yen a litre. */
export const fuelSignTexture = (brand: number) =>
  cached(`fuel_sign_${brand}`, () => {
    const b = FUEL_BRANDS[brand];
    const [c, g] = canvas(256, 512);
    g.fillStyle = b.colour;
    g.fillRect(0, 0, 256, 512);
    g.fillStyle = '#ffffff';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = `bold 44px ${JP_FONT}`;
    g.fillText(b.ja, 128, 54, 236);
    g.font = 'bold 26px "Avenir Next", Arial, sans-serif';
    g.fillText(b.name, 128, 102, 236);
    for (const [i, [n, extra, col]] of ([['レギュラー', 0, '#ff5a4a'], ['ハイオク', 11, '#ffd23c'], ['軽油', -20, '#58e08a']] as [string, number, string][]).entries()) {
      const y = 142 + i * 102;
      g.fillStyle = '#12161c';
      g.fillRect(12, y, 232, 92);
      g.fillStyle = '#ffffff';
      g.font = `bold 24px ${JP_FONT}`;
      g.textAlign = 'left';
      g.fillText(n, 22, y + 20);
      g.textAlign = 'right';
      g.fillStyle = col;
      g.font = 'bold 60px "Avenir Next", Arial, sans-serif';
      g.fillText(String(b.price + extra), 232, y + 60);
    }
    g.fillStyle = '#ffffff';
    g.textAlign = 'center';
    g.font = `bold 30px ${JP_FONT}`;
    g.fillText('セルフ  24h', 128, 480);
    return finish(c);
  });

/** Face of a petrol pump: screen, buttons and the three fuels. */
export const pumpTexture = (brand: number) =>
  cached(`pump_${brand}`, () => {
    const b = FUEL_BRANDS[brand];
    const [c, g] = canvas(256, 460);
    g.fillStyle = '#f4f4f1';
    g.fillRect(0, 0, 256, 460);
    g.fillStyle = b.colour;
    g.fillRect(0, 0, 256, 70);
    g.fillStyle = '#ffffff';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = `bold 32px ${JP_FONT}`;
    g.fillText(b.ja, 128, 36, 236);
    g.fillStyle = '#0c1a2c';
    g.fillRect(24, 88, 208, 108);
    g.fillStyle = '#6fe3ff';
    g.font = 'bold 30px "Avenir Next", Arial, sans-serif';
    g.fillText(`${b.price} 円/L`, 128, 124);
    g.font = `20px ${JP_FONT}`;
    g.fillText('いらっしゃいませ', 128, 166);
    for (const [i, [n, col]] of ([['レギュラー', '#d8322a'], ['ハイオク', '#e8c21a'], ['軽油', '#2f8f4a']] as [string, string][]).entries()) {
      g.fillStyle = col;
      g.fillRect(16 + i * 77, 224, 70, 100);
      g.fillStyle = i === 1 ? '#222222' : '#ffffff';
      g.font = `bold 15px ${JP_FONT}`;
      g.fillText(n, 51 + i * 77, 274, 66);
    }
    g.fillStyle = '#c0332b';
    g.font = `bold 22px ${JP_FONT}`;
    g.fillText('火気厳禁', 128, 420);
    return finish(c);
  });

/** 公衆電話 header band for the phone booth (white on green). */
export const phoneBoothSignTexture = () =>
  cached('phone_booth_sign', () => {
    const [c, g] = canvas(256, 64);
    g.fillStyle = '#1e8a4c';
    g.fillRect(0, 0, 256, 64);
    g.fillStyle = '#ffffff';
    g.font = `bold 36px ${JP_FONT}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('公衆電話', 128, 34);
    return finish(c);
  });

/** Vertical projecting shop sign (袖看板): the name top-to-bottom, lit at night. */
export const verticalSignTexture = (text: string, bg: string) =>
  cached(`vsign_${text}_${bg}`, () => {
    const name = text.replace(/\s+/g, '');
    const chars = [...name].slice(0, 7);
    const [c, g] = canvas(96, 384);
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, 96, 384);
    g.fillStyle = bg;
    g.fillRect(6, 6, 84, 372);
    g.fillStyle = '#ffffff';
    const size = Math.min(60, 360 / chars.length - 4);
    g.font = `bold ${size}px ${JP_FONT}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    chars.forEach((ch, i) => {
      const y = 192 + (i - (chars.length - 1) / 2) * (size + 4);
      // Long-vowel marks and dashes stand upright in vertical writing.
      if (ch === 'ー' || ch === '－') {
        g.save();
        g.translate(48, y);
        g.rotate(Math.PI / 2);
        g.fillText(ch, 0, 0);
        g.restore();
      } else g.fillText(ch, 48, y);
    });
    return finish(c);
  });

/** Shop-door curtain (暖簾): split indigo panels with a single word in white. */
export const norenTexture = (word: string, color = '#1d2b4f') =>
  cached(`noren_${word}_${color}`, () => {
    const [c, g] = canvas(256, 128);
    g.clearRect(0, 0, 256, 128);
    g.fillStyle = color;
    const n = 3;
    const pw = 256 / n;
    for (let i = 0; i < n; i++) g.fillRect(i * pw + 2, 0, pw - 4, 128);
    g.fillStyle = '#f5f1e6';
    g.font = `bold 50px ${JP_FONT}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const chars = [...word].slice(0, n);
    chars.forEach((ch, i) => g.fillText(ch, 128 + (i - (chars.length - 1) / 2) * pw, 70));
    return finish(c);
  });

/** Road-surface text/symbols (white paint on transparent). */
export const roadTextTexture = (text: string) =>
  cached(`roadtext_${text}`, () => {
    const [c, g] = canvas(128, 512);
    g.clearRect(0, 0, 128, 512);
    g.fillStyle = 'rgba(245,245,240,0.95)';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    if (/^\d+$/.test(text)) {
      // Painted speed numerals, stretched along the road as in Japan.
      g.save();
      g.translate(64, 230);
      g.scale(1, 2.6);
      g.font = 'bold 80px Arial, sans-serif';
      g.fillText(text, 0, 0);
      g.restore();
      g.fillRect(20, 440, 88, 14);
    } else {
      // Vertical stack, read from the driver's seat (first char nearest the driver).
      const chars = [...text];
      const step = 512 / chars.length;
      chars.forEach((ch, i) => {
        g.save();
        g.translate(64, 512 - step * (i + 0.5));
        g.scale(1, 1.8);
        g.font = `bold 92px ${JP_FONT}`;
        g.fillText(ch, 0, 0);
        g.restore();
      });
    }
    const t = finish(c);
    return t;
  });

/** Lane-use arrows (straight+left / straight+right) and the crossing-ahead diamond. */
export const roadSymbolTexture = (kind: 'straight_left' | 'straight_right' | 'diamond' | 'manhole' | 'no_uturn') =>
  cached(`roadsym_${kind}`, () => {
    const [c, g] = canvas(128, 512);
    g.fillStyle = 'rgba(245,245,240,0.95)';
    g.strokeStyle = 'rgba(245,245,240,0.95)';
    if (kind === 'manhole') {
      g.clearRect(0, 0, 128, 512);
      const [c2, g2] = canvas(256, 256);
      g2.fillStyle = '#3e3f41';
      g2.beginPath();
      g2.arc(128, 128, 126, 0, Math.PI * 2);
      g2.fill();
      g2.strokeStyle = '#59595b';
      g2.lineWidth = 6;
      for (let r = 30; r < 120; r += 22) {
        g2.beginPath();
        g2.arc(128, 128, r, 0, Math.PI * 2);
        g2.stroke();
      }
      // Stylised sakura-petal motif, as on many municipal covers.
      g2.fillStyle = '#4f5052';
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        g2.beginPath();
        g2.ellipse(128 + Math.cos(a) * 32, 128 + Math.sin(a) * 32, 24, 14, a, 0, Math.PI * 2);
        g2.fill();
      }
      return finish(c2);
    }
    if (kind === 'no_uturn') { // 転回禁止: up on the left, round, and back down on the right, crossed out
      g.fillStyle = g.strokeStyle = '#f09a2c';
      g.lineWidth = 15;
      g.beginPath(), g.moveTo(32, 490), g.lineTo(32, 120), g.bezierCurveTo(32, 20, 96, 20, 96, 120), g.lineTo(96, 230), g.stroke();
      g.beginPath(), g.moveTo(96, 330), g.lineTo(68, 215), g.lineTo(124, 215), g.fill();
      g.lineWidth = 11;
      g.beginPath(), g.moveTo(74, 370), g.lineTo(118, 480), g.moveTo(118, 370), g.lineTo(74, 480), g.stroke();
      return finish(c);
    }
    if (kind === 'diamond') {
      g.lineWidth = 12;
      g.beginPath();
      g.moveTo(64, 16);
      g.lineTo(116, 256);
      g.lineTo(64, 496);
      g.lineTo(12, 256);
      g.closePath();
      g.stroke();
    } else {
      // Shaft (bottom = toward driver).
      g.fillRect(56, 140, 16, 360);
      // Straight head.
      g.beginPath();
      g.moveTo(64, 10);
      g.lineTo(96, 150);
      g.lineTo(32, 150);
      g.closePath();
      g.fill();
      // Side branch: canvas x+ = driver's right when the decal is laid along travel.
      const dir = kind === 'straight_left' ? -1 : 1;
      g.fillRect(64 + (dir > 0 ? 0 : -46), 300, 46, 14);
      g.beginPath();
      g.moveTo(64 + dir * 62, 307);
      g.lineTo(64 + dir * 38, 270);
      g.lineTo(64 + dir * 38, 344);
      g.closePath();
      g.fill();
    }
    return finish(c);
  });

/** Number plate: private cars green on white, kei cars black on yellow, taxis white on green. */
export const licensePlateTexture = (kind: 'private' | 'kei' | 'business' = 'private') =>
  cached(`plate_${kind}`, () => {
    const [bg, ink, kana, no] = { private: ['#f7f7f2', '#1d5b32', 'さ', '12-34'], kei: ['#f2c21a', '#14140f', 'む', '58-26'], business: ['#1d5b32', '#f7f7f2', 'あ', '30-71'] }[kind];
    const [c, g] = canvas(256, 128);
    g.fillStyle = bg;
    g.fillRect(0, 0, 256, 128);
    g.strokeStyle = ink;
    g.lineWidth = 3;
    g.strokeRect(4, 4, 248, 120);
    g.fillStyle = ink;
    g.textAlign = 'center';
    g.font = `bold 30px ${JP_FONT}`;
    g.fillText(kind === 'kei' ? '桜町 580' : '桜町 500', 128, 38);
    g.font = `bold 28px ${JP_FONT}`;
    g.fillText(kana, 28, 96);
    g.font = 'bold 68px Arial, sans-serif';
    g.fillText(no, 148, 108);
    return finish(c);
  });

/**
 * Night-time emissive atlas for facades: 8×8 storeys/bays with a random
 * subset of windows lit (warm or cool white). Used as emissiveMap with
 * repeat 1/8 so lit windows vary across a building.
 */
export const facadeNightTexture = (kind: FacadeKind) =>
  cached(`facade_night_${kind}`, () => {
    const [c, g] = canvas(512, 512);
    g.fillStyle = '#000';
    g.fillRect(0, 0, 512, 512);
    const rng = new SeededRandom(101 + kind.length);
    const lit = kind === 'office' ? 0.25 : 0.42;
    for (let ty = 0; ty < 8; ty++) {
      for (let tx = 0; tx < 8; tx++) {
        if (kind === 'glass') {
          // Offices: single panes of the 6 m tile lit, more on some floors than others.
          const busy = ((ty * 5) % 8) / 8;
          for (let k = 0; k < 4; k++) {
            if (!rng.chance(0.16 + busy * 0.4)) continue;
            g.fillStyle = rng.chance(0.6) ? '#ffe2b0' : '#dfeaff';
            g.globalAlpha = rng.range(0.45, 1);
            g.fillRect(tx * 64 + k * 16 + 1, ty * 64 + 14, 14, 36);
          }
          g.globalAlpha = 1;
          continue;
        }
        if (!rng.chance(lit)) continue;
        g.fillStyle = rng.chance(0.75) ? '#ffd9a0' : '#e8f0ff';
        const ox = tx * 64;
        const oy = ty * 64;
        if (kind === 'house') g.fillRect(ox + 19, oy + 16, 26, 22);
        else if (kind === 'apartment' || kind === 'shopUpper') g.fillRect(ox + 10, oy + 9, 44, 32);
        else g.fillRect(ox, oy + 18, 64, 30);
      }
    }
    const t = finish(c, { repeat: true });
    t.repeat.set(1 / 8, 1 / 8);
    return t;
  });

/** Soft radial glow (white), tinted by material colour. */
export const glowTexture = () =>
  cached('glow', () => {
    const [c, g] = canvas(128, 128);
    const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grd.addColorStop(0, 'rgba(255,255,255,1)');
    grd.addColorStop(0.25, 'rgba(255,255,255,0.55)');
    grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, 128, 128);
    return finish(c);
  });

/** Round LEDs on black. */
const leds = (g: CanvasRenderingContext2D, size: number, at: [number, number][], r: number) => {
  g.fillStyle = '#000000';
  g.fillRect(0, 0, size, size);
  g.fillStyle = '#ffffff';
  for (const [x, y] of at) g.beginPath(), g.arc(x, y, r, 0, 7), g.fill();
};
/** Places of LEDs in rows, every other row moved by half a step, where `on` holds. */
const ledRows = (size: number, step: number, on: (x: number, y: number) => boolean) => {
  const out: [number, number][] = [];
  for (let y = step / 2, k = 0; y < size; y += step * 0.88, k++) for (let x = step * (k % 2 ? 1 : 0.5); x < size; x += step) if (on(x, y)) out.push([x, y]);
  return out;
};
/** Distance from a point to a line of joined points. */
const toLine = (x: number, y: number, pts: number[][]) => {
  let d = 1e9;
  for (let i = 0; i + 1 < pts.length; i++) {
    const [[ax, ay], [bx, by]] = [pts[i], pts[i + 1]];
    const t = Math.max(0, Math.min(1, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2)));
    d = Math.min(d, Math.hypot(x - ax - t * (bx - ax), y - ay - t * (by - ay)));
  }
  return d;
};

/** The round lamp of a signal: LEDs in slanting rows that fill the disc, with dark gaps between them. */
export const signalLampTexture = () =>
  cached('signallamp_led', () => {
    const [c, g] = canvas(256, 256);
    const at: [number, number][] = [];
    for (let i = -14; i <= 14; i++) for (let j = -14; j <= 14; j++) {
      const [x, y] = [(i - j) * 9.6, (i + j) * 8.2];
      if (Math.hypot(x, y) < 116) at.push([128 + x, 128 + y]);
    }
    leds(g, 256, at, 6.6);
    return finish(c);
  });

/** Japanese pedestrian lamp faces, drawn with single LEDs: a red standing figure, a green one that walks. */
export const pedLampTexture = (kind: 'stop' | 'walk') =>
  cached(`pedlamp3_${kind}`, () => {
    const [c, g] = canvas(256, 256);
    const figure = kind === 'stop'
      ? (x: number, y: number) => Math.hypot(x - 128, y - 38) < 21 || (x > 86 && x < 170 && y > 70 && y < 152) || (y >= 150 && y < 240 && (Math.abs(x - 110) < 14 || Math.abs(x - 146) < 14))
      : (x: number, y: number) =>
        Math.hypot(x - 122, y - 34) < 21 ||
        toLine(x, y, [[124, 78], [130, 146]]) < 26 ||
        toLine(x, y, [[104, 78], [74, 112], [48, 124]]) < 10 || toLine(x, y, [[146, 78], [184, 104], [188, 136]]) < 10 ||
        toLine(x, y, [[118, 150], [102, 190], [76, 234]]) < 13 || toLine(x, y, [[142, 150], [164, 190], [186, 232]]) < 13;
    leds(g, 256, ledRows(256, 13, figure), 4.7);
    return finish(c);
  });

/** Arrow lamp face (矢印信号): an open arrow of LEDs in double lines, pointing left, right or up. */
export const arrowLampTexture = (dir: 'left' | 'right' | 'up') =>
  cached(`arrowlamp2_${dir}`, () => {
    const [c, g] = canvas(256, 256);
    const a = dir === 'right' ? 0 : dir === 'up' ? -Math.PI / 2 : Math.PI;
    const at: [number, number][] = [];
    const row = (x0: number, y0: number, x1: number, y1: number) => {
      const n = Math.round(Math.hypot(x1 - x0, y1 - y0) / 14);
      for (let k = 0; k <= n; k++) {
        const [x, y] = [x0 + ((x1 - x0) * k) / n, y0 + ((y1 - y0) * k) / n];
        at.push([128 + x * Math.cos(a) - y * Math.sin(a), 128 + x * Math.sin(a) + y * Math.cos(a)]);
      }
    };
    for (const y of [-7, 7]) row(-92, y, 62, y);
    for (const s of [-1, 1]) row(92, 0, 14, 78 * s), row(72, 0, 0, 72 * s);
    leds(g, 256, at, 5.4);
    return finish(c);
  });

/** A white plate with blue letters, as hung on signal poles. */
export const plateTexture = (text: string) =>
  cached(`plate_${text}`, () => {
    const [c, g] = canvas(512, 128);
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, 512, 128);
    g.strokeStyle = g.fillStyle = '#1f4fa8';
    g.lineWidth = 8;
    g.strokeRect(6, 6, 500, 116);
    g.font = 'bold 84px "Hiragino Sans", "Yu Gothic", sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(text, 256, 68);
    return finish(c);
  });

/** The narrow 押ボタン式 plate between the pole and an older pedestrian signal. */
export const pushButtonTallTexture = () =>
  cached('pushbtn_tall', () => {
    const [c, g] = canvas(96, 320);
    g.fillStyle = '#f4f5f7';
    g.fillRect(0, 0, 96, 320);
    g.strokeStyle = g.fillStyle = '#2348a0';
    g.lineWidth = 4;
    g.beginPath(), g.roundRect(6, 6, 84, 308, 6), g.stroke();
    g.font = '600 56px "Hiragino Sans", "Yu Gothic", sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    ['押', 'ボ', 'タ', 'ン', '式'].forEach((ch, k) => g.fillText(ch, 48, 42 + k * 59));
    return finish(c);
  });

/** The white 押ボタン信号 plate hung beside push-button pedestrian signals. */
export const pushButtonSignTexture = () =>
  cached('pushbtn_sign', () => {
    const [c, g] = canvas(256, 592);
    g.fillStyle = '#ffffff';
    g.fillRect(0, 0, 256, 592);
    g.strokeStyle = '#2a5fc0';
    g.lineWidth = 6;
    g.beginPath(), g.roundRect(11, 11, 234, 570, 12), g.stroke();
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (const [t, y, size, color] of [['押ボタン信号', 126, 42, '#2a5fc0'], ['Push button signal', 190, 25, '#1b1b1b'], ['押ボタンを', 330, 42, '#2a5fc0'], ['おしてください', 394, 38, '#2a5fc0'], ['Push button', 458, 28, '#1b1b1b'], ['to cross street', 498, 28, '#1b1b1b']] as const) {
      g.fillStyle = color;
      g.font = `600 ${size}px "Hiragino Sans", "Yu Gothic", sans-serif`;
      g.fillText(t, 128, y, 216);
    }
    return finish(c);
  });

/** Blue overhead guide sign (案内標識) with three destinations: left / straight / right. */
export const guideSignTexture = (lines: string[]) =>
  cached(`guide_${lines.join('|')}`, () => {
    const [c, g] = canvas(1024, 384);
    g.fillStyle = '#1b4fa0';
    g.fillRect(0, 0, 1024, 384);
    g.strokeStyle = '#ffffff';
    g.lineWidth = 8;
    g.strokeRect(10, 10, 1004, 364);
    g.fillStyle = '#ffffff';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    // Arrow: shaft up the middle with left and right branches.
    g.fillRect(500, 150, 24, 200);
    g.fillRect(300, 230, 424, 22);
    const head = (x: number, y: number, dx: number, dy: number) => {
      g.beginPath();
      g.moveTo(x + dx * 40, y + dy * 40);
      g.lineTo(x - dy * 28, y + dx * 28);
      g.lineTo(x + dy * 28, y - dx * 28);
      g.closePath();
      g.fill();
    };
    head(512, 130, 0, -1);
    head(290, 241, -1, 0);
    head(734, 241, 1, 0);
    const [l, m, r] = lines;
    const two = (text: string, x: number, y: number, size: number) => {
      const [ja, en] = text.split(' ');
      g.font = `bold ${size}px ${JP_FONT}`;
      g.fillText(ja, x, y);
      g.font = `${Math.round(size * 0.5)}px Arial, sans-serif`;
      g.fillText(text.slice(ja.length + 1) || en || '', x, y + size * 0.75);
    };
    two(m, 512, 58, 56);
    two(l, 150, 230, 50);
    two(r, 874, 230, 50);
    return finish(c);
  });

/** Yellow diamond warning sign (school / children) with a スクールゾーン speed plate. */
export const schoolZoneSignTexture = (kmh: number) =>
  cached(`schoolzone_${kmh}`, () => {
    const [c, g] = canvas(256, 384);
    g.clearRect(0, 0, 256, 384);
    // Diamond.
    g.save();
    g.translate(128, 120);
    g.rotate(Math.PI / 4);
    g.fillStyle = '#111';
    g.fillRect(-80, -80, 160, 160);
    g.fillStyle = '#f5c400';
    g.fillRect(-74, -74, 148, 148);
    g.restore();
    // Two children walking (simplified pictogram).
    g.fillStyle = '#111';
    for (const [x, s] of [
      [104, 1],
      [150, 0.8],
    ] as [number, number][]) {
      g.beginPath();
      g.arc(x, 88 + (1 - s) * 20, 11 * s, 0, Math.PI * 2);
      g.fill();
      g.lineWidth = 10 * s;
      g.strokeStyle = '#111';
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(x, 102 + (1 - s) * 20);
      g.lineTo(x - 3, 140);
      g.lineTo(x - 14 * s, 168);
      g.moveTo(x - 3, 140);
      g.lineTo(x + 12 * s, 166);
      g.stroke();
    }
    // Plate.
    g.fillStyle = '#ffffff';
    g.fillRect(28, 250, 200, 120);
    g.strokeStyle = '#1f4fa8';
    g.lineWidth = 6;
    g.strokeRect(31, 253, 194, 114);
    g.fillStyle = '#1f4fa8';
    g.font = `bold 34px ${JP_FONT}`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText('スクールゾーン', 128, 288, 186);
    g.fillStyle = '#c62828';
    g.font = `bold 40px ${JP_FONT}`;
    g.fillText(`${kmh} km/h`, 128, 336);
    return finish(c);
  });

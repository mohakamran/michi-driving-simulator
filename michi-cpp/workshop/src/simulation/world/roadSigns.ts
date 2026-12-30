import * as THREE from 'three';

/** 道路標識: the Japanese road signs beside the streets, and the blue direction boards over them. */
const JP = '"Hiragino Sans", "Hiragino Kaku Gothic ProN", "Yu Gothic", "Noto Sans JP", "Meiryo", sans-serif';
const RED = '#d2101f';
const BLUE = '#0a4fa3';
const YELLOW = '#ffcc00';
type G = CanvasRenderingContext2D;

const text = (g: G, t: string, x: number, y: number, size: number, max: number, color: string, weight = 900) => {
  g.fillStyle = color;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  let s = size;
  do g.font = `${weight} ${s}px ${JP}`; while (g.measureText(t).width > max && (s -= 1) > 8);
  g.fillText(t, x, y);
};
const disc = (g: G, fill: string, ring = RED, wide = 26) => {
  g.fillStyle = '#fff';
  g.beginPath(), g.arc(128, 128, 126, 0, 7), g.fill();
  g.fillStyle = ring;
  g.beginPath(), g.arc(128, 128, 121, 0, 7), g.fill();
  g.fillStyle = fill;
  g.beginPath(), g.arc(128, 128, 121 - wide, 0, 7), g.fill();
};
/** 警戒標識: a yellow diamond with a black edge. */
const diamond = (g: G) => {
  const d = (r: number, c: string) => {
    g.fillStyle = c;
    g.beginPath(), g.moveTo(128, 128 - r), g.lineTo(128 + r, 128), g.lineTo(128, 128 + r), g.lineTo(128 - r, 128), g.fill();
  };
  d(127, YELLOW), d(119, '#111'), d(110, YELLOW);
  g.strokeStyle = g.fillStyle = '#111';
  g.lineWidth = 17;
};
const line = (g: G, pts: number[][]) => {
  g.beginPath();
  pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.stroke();
};
const head = (g: G, x: number, y: number, a: number, r: number) => {
  g.beginPath();
  for (const k of [0, 2.4, -2.4]) g.lineTo(x + Math.sin(a + k) * r, y - Math.cos(a + k) * r);
  g.fill();
};
const bend = (dir: 1 | -1) => (g: G) => {
  diamond(g);
  line(g, [[128 - dir * 26, 190], [128 - dir * 26, 118], [128 + dir * 12, 86]]);
  head(g, 128 + dir * 28, 72, (dir * Math.PI) / 3.4, 26);
};

/** Shape and picture of each sign; `size`: the width of the plate (m). */
export const ROAD_SIGNS = {
  no_parking: { shape: 'round', size: 0.6, draw: (g: G) => { disc(g, BLUE); g.strokeStyle = RED; g.lineWidth = 24; line(g, [[62, 62], [194, 194]]); } },
  no_stopping: { shape: 'round', size: 0.6, draw: (g: G) => { disc(g, BLUE); g.strokeStyle = RED; g.lineWidth = 24; line(g, [[62, 62], [194, 194]]); line(g, [[194, 62], [62, 194]]); } },
  no_passing: { shape: 'round', size: 0.6, draw: (g: G) => {
    disc(g, '#fff');
    g.strokeStyle = g.fillStyle = BLUE, g.lineWidth = 15;
    line(g, [[100, 190], [100, 92]]), head(g, 100, 78, 0, 24);
    g.setLineDash([16, 10]), line(g, [[150, 190], [150, 150], [168, 128], [168, 100]]), g.setLineDash([]), head(g, 168, 82, 0, 22);
  } },
  rail: { shape: 'diamond', size: 0.9, draw: (g: G) => {
    diamond(g);
    g.fillRect(74, 92, 108, 62), g.fillRect(88, 82, 80, 12);
    g.fillStyle = YELLOW;
    for (const x of [86, 116, 146]) g.fillRect(x, 102, 24, 22);
    g.fillStyle = '#111';
    for (const x of [92, 116, 140, 164]) g.beginPath(), g.arc(x, 162, 9, 0, 7), g.fill();
    g.fillRect(66, 174, 124, 6);
  } },
  signals: { shape: 'diamond', size: 0.9, draw: (g: G) => {
    diamond(g);
    g.beginPath(), g.roundRect(60, 100, 136, 56, 28), g.fill();
    ['#00a06a', '#ffcc00', '#e01020'].forEach((c, i) => { g.fillStyle = c; g.beginPath(), g.arc(86 + i * 42, 128, 17, 0, 7), g.fill(); });
  } },
  bend_left: { shape: 'diamond', size: 0.9, draw: bend(-1) },
  bend_right: { shape: 'diamond', size: 0.9, draw: bend(1) },
  steep: { shape: 'diamond', size: 0.9, draw: (g: G) => {
    diamond(g);
    g.beginPath(), g.moveTo(66, 164), g.lineTo(186, 164), g.lineTo(186, 104), g.fill();
    g.lineWidth = 9, text(g, '10%', 112, 92, 40, 96, '#111');
  } },
  school: { shape: 'diamond', size: 0.9, draw: (g: G) => {
    diamond(g);
    for (const [x, y, k] of [[108, 84, 1.15], [152, 98, 0.95]]) {
      g.beginPath(), g.arc(x, y, 13 * k, 0, 7), g.fill();
      g.beginPath(), g.moveTo(x - 17 * k, y + 16), g.lineTo(x + 17 * k, y + 16), g.lineTo(x + 20 * k, y + 60 * k), g.lineTo(x - 20 * k, y + 60 * k), g.fill();
      g.lineWidth = 9 * k, line(g, [[x - 8, y + 58 * k], [x - 13, y + 90 * k]]), line(g, [[x + 8, y + 58 * k], [x + 13, y + 88 * k]]);
    }
  } },
  cross: { shape: 'diamond', size: 0.9, draw: (g: G) => { diamond(g); g.lineWidth = 24; line(g, [[128, 62], [128, 194]]); line(g, [[62, 128], [194, 128]]); } },
  tee: { shape: 'diamond', size: 0.9, draw: (g: G) => { diamond(g); g.lineWidth = 24; line(g, [[128, 100], [128, 194]]); line(g, [[62, 100], [194, 100]]); } },
  wind: { shape: 'diamond', size: 0.9, draw: (g: G) => {
    diamond(g);
    g.lineWidth = 10, line(g, [[84, 76], [84, 186]]);
    g.beginPath(), g.moveTo(88, 80), g.lineTo(190, 104), g.lineTo(190, 124), g.lineTo(88, 128), g.fill();
    g.fillStyle = YELLOW, g.fillRect(118, 80, 12, 52), g.fillRect(152, 80, 12, 52);
  } },
  rocks: { shape: 'diamond', size: 0.9, draw: (g: G) => {
    diamond(g);
    g.beginPath(), g.moveTo(74, 78), g.lineTo(112, 112), g.lineTo(122, 184), g.lineTo(72, 184), g.fill();
    for (const [x, y, r] of [[136, 104, 12], [156, 138, 14], [146, 172, 11], [178, 172, 12]]) g.beginPath(), g.arc(x, y, r, 0, 7), g.fill();
  } },
  danger: { shape: 'diamond', size: 0.9, draw: (g: G) => { diamond(g); g.beginPath(), g.moveTo(112, 66), g.lineTo(144, 66), g.lineTo(137, 150), g.lineTo(119, 150), g.fill(); g.beginPath(), g.arc(128, 176, 13, 0, 7), g.fill(); } },
  zone30: { shape: 'square', size: 0.8, draw: (g: G) => {
    g.fillStyle = '#fff', g.fillRect(0, 0, 256, 256);
    g.strokeStyle = BLUE, g.lineWidth = 6, g.strokeRect(6, 6, 244, 244);
    g.fillStyle = RED, g.beginPath(), g.arc(128, 100, 78, 0, 7), g.fill();
    g.fillStyle = '#fff', g.beginPath(), g.arc(128, 100, 61, 0, 7), g.fill();
    text(g, '30', 128, 104, 82, 110, BLUE);
    text(g, '区域 ここから', 128, 214, 36, 226, '#111');
  } },
  crossing: { shape: 'square', size: 0.7, draw: (g: G) => { // 横断歩道 (407-A): somebody walks over the stripes
    g.fillStyle = '#fff', g.fillRect(0, 0, 256, 256);
    g.fillStyle = BLUE, g.fillRect(6, 6, 244, 244);
    g.fillStyle = '#fff', g.beginPath(), g.moveTo(128, 26), g.lineTo(232, 224), g.lineTo(24, 224), g.fill();
    g.fillStyle = g.strokeStyle = '#111';
    g.beginPath(), g.arc(134, 86, 12, 0, 7), g.fill();
    g.lineWidth = 14, line(g, [[132, 100], [126, 146]]), g.lineWidth = 10, line(g, [[126, 144], [106, 184]]), line(g, [[126, 144], [148, 184]]), line(g, [[131, 108], [108, 132]]), line(g, [[131, 108], [152, 130]]);
    for (const x of [62, 98, 134, 170]) g.fillRect(x, 194, 22, 16);
  } },
  route_national: { shape: 'free', size: 0.8, draw: (g: G) => { // 国道番号: the rounded triangle
    const t = (r: number, c: string) => { g.strokeStyle = g.fillStyle = c; g.lineJoin = 'round'; g.lineWidth = r; g.beginPath(), g.moveTo(52, 62), g.lineTo(204, 62), g.lineTo(128, 196), g.closePath(), g.fill(), g.stroke(); };
    t(84, '#fff'), t(70, BLUE);
    text(g, '国道', 128, 60, 34, 100, '#fff'), text(g, '200', 128, 104, 72, 150, '#fff'), text(g, 'ROUTE', 128, 160, 27, 90, '#fff');
  } },
  route_pref: { shape: 'free', size: 0.8, draw: (g: G) => { // 都道府県道番号: the hexagon
    const h = (r: number, c: string) => { g.fillStyle = c; g.beginPath(); for (let k = 0; k < 6; k++) g.lineTo(128 + Math.sin((k * Math.PI) / 3) * r, 128 - Math.cos((k * Math.PI) / 3) * r); g.fill(); };
    h(126, '#fff'), h(116, BLUE);
    text(g, '県道', 128, 70, 32, 90, '#fff'), text(g, '73', 128, 128, 80, 150, '#fff'), text(g, 'ROUTE', 128, 186, 26, 90, '#fff');
  } },
  slow: { shape: 'free', size: 0.8, draw: (g: G) => { // 徐行 (329): be ready to stop at once
    const t = (r: number, c: string) => { g.fillStyle = c; g.beginPath(), g.moveTo(128 - r, 128 - r * 0.8), g.lineTo(128 + r, 128 - r * 0.8), g.lineTo(128, 128 + r * 0.93), g.fill(); };
    t(126, '#fff'), t(120, RED), t(86, '#fff');
    text(g, '徐行', 128, 86, 40, 92, BLUE), text(g, 'SLOW', 128, 121, 24, 62, BLUE);
  } },
  shared: { shape: 'round', size: 0.6, draw: (g: G) => { // 普通自転車等及び歩行者等専用 (325の3): bicycles may use this pavement
    g.fillStyle = '#fff', g.beginPath(), g.arc(128, 128, 126, 0, 7), g.fill();
    g.fillStyle = '#1464c0', g.beginPath(), g.arc(128, 128, 119, 0, 7), g.fill();
    g.fillStyle = g.strokeStyle = '#fff';
    for (const [x, y, k] of [[106, 44, 1], [148, 72, 0.66]]) {
      g.beginPath(), g.arc(x, y, 11 * k, 0, 7), g.fill();
      g.fillRect(x - 13 * k, y + 14 * k, 26 * k, 38 * k);
      g.lineWidth = 10 * k, line(g, [[x - 6 * k, y + 50 * k], [x - 9 * k, y + 88 * k]]), line(g, [[x + 6 * k, y + 50 * k], [x + 10 * k, y + 88 * k]]);
    }
    g.lineWidth = 7;
    for (const x of [92, 166]) g.beginPath(), g.arc(x, 188, 24, 0, 7), g.stroke();
    line(g, [[92, 188], [112, 158], [152, 158], [128, 188], [92, 188]]), line(g, [[128, 188], [108, 150], [100, 150]]), line(g, [[166, 188], [148, 146], [160, 142]]);
  } },
  // Only in the theory questions: the maps have no such roads
  no_entry: { shape: 'round', size: 0.6, draw: (g: G) => { g.fillStyle = '#fff', g.beginPath(), g.arc(128, 128, 126, 0, 7), g.fill(); g.fillStyle = RED, g.beginPath(), g.arc(128, 128, 120, 0, 7), g.fill(); g.fillStyle = '#fff', g.fillRect(40, 108, 176, 40); } },
  closed: { shape: 'round', size: 0.6, draw: (g: G) => { disc(g, '#fff'); g.strokeStyle = RED, g.lineWidth = 22, line(g, [[62, 62], [194, 194]]), line(g, [[194, 62], [62, 194]]); g.fillStyle = '#fff', g.fillRect(56, 106, 144, 44); text(g, '通行止', 128, 129, 42, 136, BLUE); } },
  one_way: { shape: 'square', size: 0.7, draw: (g: G) => { g.fillStyle = '#fff', g.fillRect(0, 60, 256, 136); g.fillStyle = BLUE, g.fillRect(6, 66, 244, 124); g.fillStyle = g.strokeStyle = '#fff', g.lineWidth = 34, line(g, [[34, 128], [170, 128]]), head(g, 184, 128, Math.PI / 2, 48); } },
  works: { shape: 'diamond', size: 0.9, draw: (g: G) => { diamond(g); g.beginPath(), g.arc(118, 74, 13, 0, 7), g.fill(); g.lineWidth = 17, line(g, [[114, 92], [96, 132]]), g.lineWidth = 13, line(g, [[96, 130], [120, 150], [112, 184]]), line(g, [[96, 130], [78, 184]]), g.lineWidth = 10, line(g, [[112, 98], [138, 122]]), g.lineWidth = 7, line(g, [[118, 104], [164, 160]]); g.beginPath(), g.moveTo(138, 186), g.lineTo(168, 146), g.lineTo(198, 186), g.fill(); } },
  detour: { shape: 'square', size: 0.8, draw: (g: G) => { g.fillStyle = '#fff', g.fillRect(0, 50, 256, 156); g.strokeStyle = BLUE, g.lineWidth = 10, g.strokeRect(9, 59, 238, 138); text(g, 'まわり道', 142, 104, 44, 180, BLUE), text(g, 'DETOUR', 142, 156, 38, 170, BLUE); g.fillStyle = RED, head(g, 36, 104, -Math.PI / 2, 22); } },
  stop: { shape: 'free', size: 0.8, draw: (g: G) => { const t = (r: number, c: string) => { g.fillStyle = c; g.beginPath(), g.moveTo(128 - r, 128 - r * 0.8), g.lineTo(128 + r, 128 - r * 0.8), g.lineTo(128, 128 + r * 0.93), g.fill(); }; t(126, RED), t(118, '#fff'), t(110, RED); text(g, '止まれ', 128, 74, 50, 150, '#fff'), text(g, 'STOP', 128, 120, 34, 90, '#fff'); } },
  limit50: { shape: 'round', size: 0.6, draw: (g: G) => { disc(g, '#fff'); text(g, '50', 128, 134, 124, 160, BLUE); } },
  min30: { shape: 'round', size: 0.6, draw: (g: G) => { disc(g, '#fff'); text(g, '30', 128, 122, 112, 150, BLUE); g.fillStyle = BLUE, g.fillRect(66, 178, 124, 12); } },
  left_only: { shape: 'round', size: 0.6, draw: (g: G) => { g.fillStyle = '#fff', g.beginPath(), g.arc(128, 128, 126, 0, 7), g.fill(); g.fillStyle = BLUE, g.beginPath(), g.arc(128, 128, 120, 0, 7), g.fill(); g.strokeStyle = g.fillStyle = '#fff', g.lineWidth = 28, line(g, [[170, 200], [170, 122], [92, 122]]), head(g, 78, 122, -Math.PI / 2, 42); } },
  parking: { shape: 'square', size: 0.7, draw: (g: G) => { g.fillStyle = '#fff', g.fillRect(0, 0, 256, 256); g.fillStyle = BLUE, g.fillRect(7, 7, 242, 242); text(g, 'P', 128, 136, 210, 200, '#fff'); } },
} as const;
export type RoadSign = keyof typeof ROAD_SIGNS;
export const SIGN_NAMES = Object.keys(ROAD_SIGNS) as RoadSign[];

const made = new Map<string, THREE.Texture>();
const toTexture = (key: string, w: number, h: number, draw: (g: G) => void) => {
  let t = made.get(key);
  if (!t) {
    const c = document.createElement('canvas');
    [c.width, c.height] = [w, h];
    draw(c.getContext('2d')!);
    t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    made.set(key, t);
  }
  return t;
};
export const roadSignTexture = (name: RoadSign) => toTexture(name, 256, 256, ROAD_SIGNS[name].draw as (g: G) => void);

/** 交差点名標識: the name of the junction beside its lights, Japanese over English. White plates are the older kind, as in the north. */
export const junctionPlateTexture = ([ja, en]: [string, string], white = false) =>
  toTexture(`junction:${ja}:${white}`, 512, 160, (g) => {
    const [ink, ground] = white ? ['#1d3f78', '#f4f5f2'] : ['#fff', '#0b3f8a'];
    g.fillStyle = white ? ink : '#fff', g.fillRect(0, 0, 512, 160);
    g.fillStyle = ground, g.fillRect(7, 7, 498, 146);
    text(g, ja, 256, 62, 84, 470, ink);
    text(g, en, 256, 126, 34, 470, ink, 700);
  });

export interface BoardText { kind: 'ways' | 'list'; left?: string[]; ahead?: string[]; right?: string[]; far?: string; rows?: string[][]; tee?: boolean }
/** 方面及び方向 (names round an arrow, with the distances) and 方面及び距離 (a list). Each entry: [Japanese, English, distance]. */
export const directionTexture = (b: BoardText) =>
  toTexture(`board:${JSON.stringify(b)}`, 896, 512, (g) => {
    g.fillStyle = '#fff', g.beginPath(), g.roundRect(0, 0, 896, 512, 34), g.fill();
    g.fillStyle = BLUE, g.beginPath(), g.roundRect(9, 9, 878, 494, 27), g.fill();
    const W = '#fff';
    if (b.kind === 'list') {
      const rows = b.rows!;
      const H = 494 / rows.length;
      rows.forEach(([ja, en, far], i) => {
        const y = 9 + H * (i + 0.5);
        text(g, ja, 300, y - H * 0.13, H * 0.42, 540, W);
        text(g, en, 300, y + H * 0.27, H * 0.2, 540, W, 700);
        text(g, far, 735, y, H * 0.42, 270, W);
        if (i) g.fillStyle = 'rgba(255,255,255,0.5)', g.fillRect(40, 9 + H * i - 2, 816, 3);
      });
      return;
    }
    g.strokeStyle = g.fillStyle = W;
    const [cx, cy] = [448, 300];
    g.lineWidth = 34, line(g, [[cx, 488], [cx, b.ahead ? 212 : cy]]);
    if (b.ahead) head(g, cx, 196, 0, 42);
    g.lineWidth = 26;
    if (b.left) line(g, [[cx, cy], [cx - 96, cy]]), head(g, cx - 112, cy, -Math.PI / 2, 38);
    if (b.right) line(g, [[cx, cy], [cx + 96, cy]]), head(g, cx + 112, cy, Math.PI / 2, 38);
    if (b.ahead) text(g, b.ahead[0], cx, 62, 74, 640, W), text(g, `${b.ahead[1]}  ${b.ahead[2]}`, cx, 126, 34, 640, W, 700);
    for (const [e, x] of [[b.left, 164], [b.right, 732]] as const) {
      if (!e) continue;
      text(g, e[0], x, 268, 66, 288, W), text(g, e[1], x, 328, 30, 288, W, 700), text(g, e[2], x, 376, 42, 280, W);
    }
    if (b.far) g.fillStyle = W, g.beginPath(), g.roundRect(34, 428, 180, 58, 10), g.fill(), text(g, b.far, 124, 458, 42, 168, BLUE);
  });

/** A direction board on an arm over the lane. Local +Z looks at the driver, local +X is over the road. */
export function buildDirectionBoard(b: BoardText, x: number, y: number, z: number, yaw: number): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = yaw;
  const [w, h] = b.kind === 'ways' ? [3.5, 2.0] : [2.9, 1.66];
  const metal = new THREE.MeshStandardMaterial({ color: '#8a9094', metalness: 0.4, roughness: 0.5 });
  const mesh = (geo: THREE.BufferGeometry, m: THREE.Material, px: number, py: number, pz: number) => {
    const o = new THREE.Mesh(geo, m);
    o.position.set(px, py, pz);
    o.castShadow = true;
    g.add(o);
    return o;
  };
  const mid = 5.0 + h / 2;
  mesh(new THREE.CylinderGeometry(0.11, 0.14, 5 + h, 10), metal, 0, (5 + h) / 2, 0);
  for (const k of [-0.32, 0.32]) mesh(new THREE.BoxGeometry(w + 0.5, 0.09, 0.09), metal, (w + 0.5) / 2, mid + k * h, 0);
  mesh(new THREE.BoxGeometry(w, h, 0.04), metal, 0.45 + w / 2, mid, 0.08);
  const f = mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: directionTexture(b), roughness: 0.45 }), 0.45 + w / 2, mid, 0.105);
  f.castShadow = false;
  return g;
}

/** 自転車 / 歩行者: the two plates over a pavement that people and bicycles share. */
export const pathPlateTexture = () =>
  toTexture('path-plates', 1024, 224, (g) => {
    ([['#0f7a45', 'Bicycle', '自転車'], ['#1464c0', 'Walker', '歩行者']] as const).forEach(([c, en, ja], i) => {
      const x = i * 524;
      g.fillStyle = '#fff', g.fillRect(x, 0, 500, 224);
      g.fillStyle = c, g.fillRect(x, 0, 500, 104);
      text(g, en, x + 280, 55, 64, 300, '#fff', 700), text(g, ja, x + 250, 166, 92, 420, c);
      g.strokeStyle = g.fillStyle = '#fff', g.lineWidth = 6;
      if (i) for (const [q, y, k] of [[56, 26, 1], [90, 42, 0.7]]) g.beginPath(), g.arc(x + q, y, 9 * k, 0, 7), g.fill(), g.fillRect(x + q - 9 * k, y + 12 * k, 18 * k, 26 * k), line(g, [[x + q - 5 * k, y + 36 * k], [x + q - 7 * k, y + 62 * k]]), line(g, [[x + q + 5 * k, y + 36 * k], [x + q + 7 * k, y + 62 * k]]);
      else { for (const q of [44, 104]) g.beginPath(), g.arc(x + q, 68, 20, 0, 7), g.stroke(); line(g, [[x + 44, 68], [x + 60, 40], [x + 92, 40], [x + 74, 68], [x + 44, 68]]), line(g, [[x + 104, 68], [x + 90, 30], [x + 102, 28]]); }
    });
    g.fillStyle = '#6b6259', g.fillRect(500, 0, 24, 224);
  });
/** All signs in one picture, for the theory questions: eight in a row. */
export function signSheet(): HTMLCanvasElement {
  const c = document.createElement('canvas');
  [c.width, c.height] = [8 * 256, Math.ceil(SIGN_NAMES.length / 8) * 256];
  const g = c.getContext('2d')!;
  SIGN_NAMES.forEach((n, i) => {
    g.save(), g.translate((i % 8) * 256, Math.floor(i / 8) * 256), g.beginPath(), g.rect(0, 0, 256, 256), g.clip();
    (ROAD_SIGNS[n].draw as (g: G) => void)(g), g.restore();
  });
  return c;
}

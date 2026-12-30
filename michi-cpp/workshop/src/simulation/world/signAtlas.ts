import * as THREE from 'three';

/** Words on the signs of bars, restaurants and shops: one picture holds them all, so a whole nightlife street is one draw call. */
const JP = '"Hiragino Sans", "Hiragino Kaku Gothic ProN", "Yu Gothic", "Noto Sans JP", "Meiryo", sans-serif';
export type Uv = [number, number, number, number]; // u0, v0 (bottom), u1, v1 (top)
const S = 2048;

/** 袖看板: one storey of the signs that stick out of a building with bars. [text, background, letters] */
export const BLADES: [string, string, string][] = [
  ['BAR 月影', '#14102e', '#ffe36e'], ['スナック 茜', '#b3123f', '#ffffff'], ['居酒屋 大漁', '#0d3b66', '#ffffff'], ['カラオケ', '#ffd400', '#d1002a'],
  ['焼鳥 とり信', '#7a1010', '#ffe9b0'], ['CLUB NAGARE', '#0a0a0a', '#ff3ea5'], ['ダーツ', '#0b6e4f', '#ffffff'], ['ワイン酒場', '#5b0f2d', '#ffd9a0'],
  ['すし 海人', '#ffffff', '#1b3a8a'], ['もつ鍋 博多屋', '#c22a12', '#ffffff'], ['BAR LUCE', '#f7f2e6', '#232323'], ['ラウンジ 蘭', '#5c2a86', '#ffffff'],
  ['おでん 福', '#1f1f1f', '#ff9d2e'], ['JAZZ BLUE', '#0c1b4d', '#6fe0ff'], ['麻雀', '#0a7a3b', '#ffffff'], ['ビリヤード', '#103a2a', '#a9ffcf'],
  ['スナック 雪', '#e6f2ff', '#1d5fbf'], ['鉄板焼 炎', '#2a0d05', '#ff6a2b'], ['Pub 88', '#083b2c', '#ffd24a'], ['個室居酒屋', '#33211a', '#ffd9a0'],
  ['ラーメン 夜光', '#d81e1e', '#ffff66'], ['BAR 青猫', '#04182b', '#4fc3ff'], ['立呑み', '#fffbe8', '#c22a12'], ['ホルモン', '#ff5a1f', '#ffffff'],
  ['クラブ 椿', '#7b0030', '#ffd7e6'], ['喫茶 夜', '#3d2817', '#ffe6c2'], ['DINING 灯', '#1c1c1c', '#ffb84d'], ['焼肉', '#a30b0b', '#ffffff'],
  ['スナック 夢', '#ffc9de', '#b0125b'], ['LIVE HOUSE', '#101010', '#7dff6a'], ['地酒 蔵', '#f3ead7', '#3a2b1a'], ['SAUNA', '#ffffff', '#e0560b'],
];
/** Wide signs: [name, small line, background, letters, second colour]. The brands are drawn as plain words and simple marks. */
export const BOARDS: Record<string, [string, string, string, string, string?]> = {
  hama: ['はま寿司', 'HAMA-SUSHI', '#17337a', '#ffffff', '#f0b429'],
  second: ['2nd STREET', 'セカンドストリート  古着・家具・家電', '#111111', '#ffd400'],
  hardoff: ['HARD OFF', 'ハードオフ  オーディオ・楽器・パソコン', '#0a4fa3', '#ffffff', '#ffd400'],
  mcd: ["McDonald's", 'マクドナルド  DRIVE-THRU', '#c8102e', '#ffffff', '#ffc72c'],
  kfc: ['KFC', 'ケンタッキーフライドチキン', '#c4122f', '#ffffff'],
  family: ['FAMILY RESTAURANT みどり', 'ファミリーレストラン', '#2f7d32', '#ffffff', '#ffe066'],
  ramen: ['ラーメン 豚骨一番', 'HAKATA RAMEN', '#b71c1c', '#fff176'],
  udon: ['うどん・そば 山里', 'UDON & SOBA', '#263238', '#ffffff'],
  yakiniku: ['焼肉 牛王', 'YAKINIKU', '#1b1b1b', '#ff5722'],
  cinema: ['MICHI CINEMAS', '映画館  8 SCREENS', '#141432', '#ffffff', '#ff3d71'],
  meiga: ['中間名画座', 'NAKAMA MEIGA-ZA', '#7a1c14', '#ffe9b8'],
  club: ['CLUB NAGARE', 'DANCE & MUSIC', '#08080f', '#ff3ea5', '#38e1ff'],
  club2: ['DISCO GALAXY', 'ディスコ ギャラクシー', '#0d0221', '#38e1ff', '#ffd400'],
  karaoke: ['カラオケ 歌の森', 'KARAOKE 24H', '#ffd400', '#d1002a'],
  izakaya: ['居酒屋 まんぷく', 'IZAKAYA', '#5d1a0c', '#ffe2a8'],
  game: ['GAME CENTER ポップ', 'ゲームセンター', '#1a237e', '#ffeb3b', '#ff4081'],
  station: ['中間駅', 'Nakama Station', '#f4f0e4', '#1d1d1d'],
  pump: ['旧ポンプ室', 'Old pump house', '#efe6d0', '#4a2b1c'],
  adTea: ['お茶の時間', '八女茶  YAME TEA', '#1f6b3a', '#ffffff', '#d4f29b'],
  adBeer: ['生ビール', '飲んだら乗るな  Never drink and drive', '#f5a400', '#ffffff', '#7a3b00'],
  adPhone: ['MICHI MOBILE', 'つながる、道の先まで', '#ffffff', '#d6007f', '#00a0e9'],
  adOnsen: ['天然温泉 湯の里', '日帰り入浴 HOT SPRING ♨', '#0e4a6b', '#ffffff', '#ffb199'],
};
const boardKeys = Object.keys(BOARDS);
/** Glowing tubes and lit windows: plain colours. */
export const TUBES = ['#ff2d95', '#22d3ff', '#ffe14d', '#7dff6a', '#ff5a1f', '#b26bff', '#ffffff', '#ffd9a0'];

export function drawBoard(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, key: string) {
  const [name, small, bg, fg, extra] = BOARDS[key];
  g.fillStyle = bg;
  g.fillRect(x, y, w, h);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  let left = 0;
  if (key === 'mcd') { // the golden arches as two simple curves
    g.strokeStyle = extra!;
    g.lineWidth = h * 0.1;
    left = h * 0.95;
    for (const k of [0, 1]) {
      g.beginPath();
      g.ellipse(x + h * 0.33 + k * h * 0.32, y + h * 0.8, h * 0.16, h * 0.6, 0, Math.PI, 2 * Math.PI);
      g.stroke();
    }
  } else if (key === 'kfc') {
    g.fillStyle = '#ffffff';
    for (const k of [0.04, 0.12, 0.84, 0.92]) g.fillRect(x + w * k, y, w * 0.035, h);
  } else if (extra) {
    g.fillStyle = extra;
    g.fillRect(x, y + h * 0.9, w, h * 0.1);
    if (/^(club|game|cinema)/.test(key)) g.fillRect(x, y, w, h * 0.06);
  }
  const fit = (t: string, size: number, weight: string, cy: number) => {
    let s = size;
    do g.font = `${weight} ${s}px ${JP}`; while (g.measureText(t).width > w - left - h * 0.24 - (key === 'kfc' ? w * 0.3 : 0) && (s -= 2) > 8);
    g.fillText(t, x + left + (w - left) / 2, cy);
  };
  g.fillStyle = fg;
  fit(name, h * 0.5, '900', y + h * 0.4);
  fit(small, h * 0.2, '700', y + h * 0.76);
}

let made: { tex: THREE.Texture; blade: Uv[]; board: Map<string, Uv>; tube: Uv[]; windows: Uv[] } | undefined;
export function signAtlas() {
  if (made) return made;
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d')!;
  g.fillStyle = '#202020';
  g.fillRect(0, 0, S, S);
  const uv = (x: number, y: number, w: number, h: number): Uv => [(x + 2) / S, 1 - (y + h - 2) / S, (x + w - 2) / S, 1 - (y + 2) / S];
  const blade = BLADES.map(([text, bg, fg], i) => {
    const [x, y, w, h] = [(i % 16) * 128, Math.floor(i / 16) * 256, 128, 256];
    g.fillStyle = bg;
    g.fillRect(x, y, w, h);
    g.strokeStyle = fg;
    g.lineWidth = 5;
    g.strokeRect(x + 7, y + 7, w - 14, h - 14);
    g.fillStyle = fg;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    // Japanese runs down the sign; Latin words lie across it.
    const words = text.split(' ');
    const cells = words.flatMap((q) => (/^[\x20-\x7e]+$/.test(q) ? [q] : [...q.replace(/ー/g, '｜')]));
    const step = Math.min(52, (h - 34) / cells.length);
    cells.forEach((q, k) => {
      let s = Math.min(step * 0.92, 46);
      do g.font = `900 ${s}px ${JP}`; while (g.measureText(q).width > w - 26 && (s -= 1) > 8);
      g.fillText(q, x + w / 2, y + h / 2 + (k - (cells.length - 1) / 2) * step);
    });
    return uv(x, y, w, h);
  });
  const board = new Map<string, Uv>();
  boardKeys.forEach((key, i) => {
    const [x, y] = [(i % 4) * 512, 512 + Math.floor(i / 4) * 160];
    drawBoard(g, x, y, 512, 160, key);
    board.set(key, uv(x, y, 512, 160));
  });
  const tube = TUBES.map((k, i) => {
    g.fillStyle = k;
    g.fillRect(i * 64, 1536, 64, 64);
    return uv(i * 64 + 8, 1544, 48, 48);
  });
  // Rows of windows, one storey high: curtains, blinds, dark rooms and coloured light.
  const windows = Array.from({ length: 8 }, (_, i) => {
    const [x, y] = [(i % 4) * 512, 1664 + Math.floor(i / 4) * 192];
    g.fillStyle = ['#2c2a30', '#3a2f2a', '#26303a', '#352a35'][i % 4];
    g.fillRect(x, y, 512, 192);
    for (let k = 0; k < 4; k++) {
      const lit = (i * 5 + k * 3) % 7;
      g.fillStyle = ['#ffd79a', '#ffb86b', '#15181f', '#ff8fb8', '#1a2230', '#ffe9c4', '#8fd6ff'][lit];
      g.fillRect(x + 16 + k * 124, y + 34, 108, 118);
      g.fillStyle = 'rgba(0,0,0,0.35)';
      if (k % 2) for (let q = 0; q < 9; q++) g.fillRect(x + 16 + k * 124, y + 38 + q * 13, 108, 4);
      g.fillStyle = '#6a6a6a';
      g.fillRect(x + 68 + k * 124, y + 34, 4, 118);
    }
    return uv(x, y, 512, 192);
  });
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return (made = { tex, blade, board, tube, windows });
}

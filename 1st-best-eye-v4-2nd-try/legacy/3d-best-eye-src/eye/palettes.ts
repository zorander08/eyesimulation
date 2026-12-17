import { BG_MODES } from './config';
import { bayer4, clamp, lerp } from './math';
import { CellRegion, type BgModeId, type ColorModeId, type MutableRGB, type RGB } from './types';

export interface ColorModeMeta {
  id: ColorModeId;
  label: string;
  en: string;
  desc: string;
  voidBg: RGB;
  stops: string[];
}

export const COLOR_MODES: Record<ColorModeId, ColorModeMeta> = {
  truecolor: {
    id: 'truecolor',
    label: 'TrueColor 24-bit',
    en: 'true color',
    desc: 'Полная палитра, мягкие градиенты и цветовые акценты эмоций',
    voidBg: [6, 7, 9],
    stops: ['#12151b', '#6d707a', '#9c8b4e', '#4688e6', '#f4ede0'],
  },
  ansi256: {
    id: 'ansi256',
    label: '256 цветов',
    en: 'xterm-256',
    desc: 'Куб 6×6×6 + 24 оттенка серого с дизерингом',
    voidBg: [0, 0, 0],
    stops: ['#080808', '#5f5f5f', '#87875f', '#d7875f', '#eeeeee'],
  },
  ansi16: {
    id: 'ansi16',
    label: '16 цветов',
    en: 'ansi-16',
    desc: 'Классический 16-цветный терминал с сеткой Байера',
    voidBg: [0, 0, 0],
    stops: ['#000000', '#555555', '#aa5500', '#ffff55', '#ffffff'],
  },
  mono: {
    id: 'mono',
    label: 'Монохром',
    en: 'monochrome',
    desc: 'Костяной белый и серебряный фосфор на чёрном',
    voidBg: [5, 5, 6],
    stops: ['#0b0c0e', '#3c4045', '#878b90', '#cfd2d4', '#f7f7f5'],
  },
  amber: {
    id: 'amber',
    label: 'Янтарь P3',
    en: 'amber CRT',
    desc: 'Тёплый люминофор научного терминала',
    voidBg: [8, 5, 3],
    stops: ['#1a0e04', '#6b3b0e', '#c97818', '#ffb642', '#fff0be'],
  },
  'cold-organic': {
    id: 'cold-organic',
    label: 'Холодная органика',
    en: 'cold organic',
    desc: 'Глубоководный сланец, сизый хрящ и ледяной блеск',
    voidBg: [5, 8, 11],
    stops: ['#0c151d', '#2b4a59', '#618f96', '#b8d8d6', '#eef9f8'],
  },
  biolum: {
    id: 'biolum',
    label: 'Биолюминесценция',
    en: 'bioluminescent',
    desc: 'Ночной индиго с циановым и серным свечением радужки',
    voidBg: [4, 5, 12],
    stops: ['#0c0e29', '#2b1e66', '#1687a7', '#5fffe0', '#e6fff9'],
  },
  thermal: {
    id: 'thermal',
    label: 'Термограмма',
    en: 'thermal IR',
    desc: 'Инфракрасная сигнатура живого тепла',
    voidBg: [4, 2, 10],
    stops: ['#140836', '#69126e', '#cc2b52', '#ff9a2e', '#fff7cc'],
  },
  sanguine: {
    id: 'sanguine',
    label: 'Сангвина',
    en: 'sanguine ink',
    desc: 'Анатомический рисунок: кость, ржавчина и бычья кровь',
    voidBg: [9, 5, 6],
    stops: ['#1c0b0e', '#5c1a22', '#a83c38', '#d99a7e', '#f5e4d4'],
  },
  mycelium: {
    id: 'mycelium',
    label: 'Мицелий',
    en: 'mycelium spore',
    desc: 'Слоновая кость, мох, лишайник и серные споры',
    voidBg: [6, 8, 5],
    stops: ['#12180e', '#3c4d2d', '#829448', '#d6d47a', '#f7f5d2'],
  },
};

export const COLOR_MODE_LIST = Object.values(COLOR_MODES);

export function resolveVoidBg(colorMode: ColorModeId, bgMode: BgModeId): RGB {
  if (bgMode !== 'auto') {
    const found = BG_MODES.find((b) => b.id === bgMode);
    if (found?.rgb) return found.rgb;
  }
  return COLOR_MODES[colorMode].voidBg;
}

/** Applies contrast & saturation adjustments in-place without allocations. */
export function applyTone(
  r: number,
  g: number,
  b: number,
  contrast: number,
  saturation: number,
  out: MutableRGB,
) {
  let R = r;
  let G = g;
  let B = b;
  if (Math.abs(contrast - 1) > 0.005) {
    R = (R - 120) * contrast + 120;
    G = (G - 120) * contrast + 120;
    B = (B - 120) * contrast + 120;
  }
  if (Math.abs(saturation - 1) > 0.005) {
    const l = 0.299 * R + 0.587 * G + 0.114 * B;
    R = l + (R - l) * saturation;
    G = l + (G - l) * saturation;
    B = l + (B - l) * saturation;
  }
  out[0] = clamp(R, 0, 255);
  out[1] = clamp(G, 0, 255);
  out[2] = clamp(B, 0, 255);
}

const ANSI16_RGB: RGB[] = [
  [0, 0, 0],
  [170, 0, 0],
  [0, 170, 0],
  [170, 85, 0],
  [0, 0, 170],
  [170, 0, 170],
  [0, 170, 170],
  [170, 170, 170],
  [85, 85, 85],
  [255, 85, 85],
  [85, 255, 85],
  [255, 255, 85],
  [85, 85, 255],
  [255, 85, 255],
  [85, 255, 255],
  [255, 255, 255],
];

const CUBE_LEVELS = [0, 95, 135, 175, 215, 255];

function sampleGradient(ramp: RGB[], t: number, out: MutableRGB) {
  const x = clamp(t, 0, 1) * (ramp.length - 1);
  const i = Math.min(ramp.length - 2, Math.floor(x));
  const f = x - i;
  const a = ramp[i];
  const b = ramp[i + 1];
  out[0] = lerp(a[0], b[0], f);
  out[1] = lerp(a[1], b[1], f);
  out[2] = lerp(a[2], b[2], f);
}

const COLD_RAMP: RGB[] = [[10, 18, 26], [38, 68, 84], [92, 138, 146], [178, 212, 212], [238, 250, 248]];
const COLD_IRIS: RGB[] = [[14, 30, 46], [42, 108, 128], [118, 204, 198], [218, 246, 236]];
const BIO_BODY: RGB[] = [[8, 10, 26], [34, 24, 78], [74, 52, 132], [134, 120, 196], [218, 222, 252]];
const BIO_IRIS: RGB[] = [[14, 26, 68], [18, 138, 168], [92, 255, 224], [228, 255, 206]];
const BIO_VEIN: RGB[] = [[36, 12, 52], [176, 48, 152], [255, 126, 214]];
const THERMAL_RAMP: RGB[] = [[12, 6, 38], [88, 14, 112], [194, 34, 72], [255, 126, 28], [255, 244, 188]];
const SANGUINE_RAMP: RGB[] = [[18, 8, 10], [84, 24, 30], [164, 58, 52], [218, 152, 122], [248, 232, 214]];
const MYCELIUM_RAMP: RGB[] = [[14, 19, 12], [58, 74, 44], [128, 146, 72], [214, 212, 122], [248, 246, 214]];

function quantize256(r: number, g: number, b: number, out: MutableRGB): number {
  const nearest = (v: number) => (v < 48 ? 0 : v < 115 ? 1 : Math.min(5, Math.floor((v - 35) / 40)));
  const ri = nearest(r);
  const gi = nearest(g);
  const bi = nearest(b);
  const cr = CUBE_LEVELS[ri];
  const cg = CUBE_LEVELS[gi];
  const cb = CUBE_LEVELS[bi];
  const cDist = (r - cr) * (r - cr) + (g - cg) * (g - cg) + (b - cb) * (b - cb);

  const avg = (r + g + b) / 3;
  const grayIdx = avg < 4 ? 0 : avg > 243 ? 23 : clamp(Math.round((avg - 8) / 10), 0, 23);
  const gv = 8 + grayIdx * 10;
  const gDist = (r - gv) * (r - gv) + (g - gv) * (g - gv) + (b - gv) * (b - gv);

  if (gDist < cDist) {
    out[0] = gv;
    out[1] = gv;
    out[2] = gv;
    return 232 + grayIdx;
  }
  out[0] = cr;
  out[1] = cg;
  out[2] = cb;
  return 16 + 36 * ri + 6 * gi + bi;
}

function quantize16(r: number, g: number, b: number, out: MutableRGB): number {
  let best = 0;
  let bestD = 1e9;
  for (let i = 0; i < 16; i++) {
    const p = ANSI16_RGB[i];
    const dr = r - p[0];
    const dg = g - p[1];
    const db = b - p[2];
    const d = dr * dr * 0.3 + dg * dg * 0.59 + db * db * 0.11;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  }
  const hit = ANSI16_RGB[best];
  out[0] = hit[0];
  out[1] = hit[1];
  out[2] = hit[2];
  return best;
}

/**
 * Maps a raw organic RGB color through the chosen ColorModeId, writing into `out`.
 */
export function transformColor(
  r: number,
  g: number,
  b: number,
  mode: ColorModeId,
  region: CellRegion,
  col: number,
  row: number,
  isBg: boolean,
  out: MutableRGB,
): number {
  const lum = clamp((0.299 * r + 0.587 * g + 0.114 * b) / 255, 0, 1);
  if (mode === 'truecolor') {
    out[0] = clamp(r, 0, 255);
    out[1] = clamp(g, 0, 255);
    out[2] = clamp(b, 0, 255);
    return -1;
  }
  if (mode === 'ansi256') {
    const d = (bayer4(col, row) - 0.5) * 18;
    return quantize256(clamp(r + d, 0, 255), clamp(g + d, 0, 255), clamp(b + d, 0, 255), out);
  }
  if (mode === 'ansi16') {
    if (isBg) {
      return quantize16(clamp(r * 0.68, 0, 255), clamp(g * 0.68, 0, 255), clamp(b * 0.68, 0, 255), out);
    }
    const d = (bayer4(col, row) - 0.5) * 46;
    return quantize16(clamp(r * 1.08 + d, 0, 255), clamp(g * 1.08 + d, 0, 255), clamp(b * 1.08 + d, 0, 255), out);
  }
  if (mode === 'mono') {
    const s = isBg ? lum * 0.9 : Math.pow(lum, 0.92);
    out[0] = 242 * s;
    out[1] = 240 * s;
    out[2] = 234 * s;
    return -1;
  }
  if (mode === 'amber') {
    const s = Math.pow(lum, 0.94);
    out[0] = 255 * Math.min(1, s * 1.08);
    out[1] = 178 * Math.pow(s, 1.08);
    out[2] = 64 * Math.pow(s, 1.55);
    return -1;
  }
  if (mode === 'cold-organic') {
    const isIris =
      region === CellRegion.Iris ||
      region === CellRegion.Collarette ||
      region === CellRegion.Fleck ||
      region === CellRegion.Pupil ||
      region === CellRegion.Tear;
    sampleGradient(isIris ? COLD_IRIS : COLD_RAMP, Math.pow(lum, 0.94), out);
    if (region === CellRegion.Vein || region === CellRegion.Caruncle) {
      out[0] = lerp(out[0], 122, 0.5);
      out[1] = lerp(out[1], 74, 0.42);
      out[2] = lerp(out[2], 148, 0.6);
    }
    if (isBg) {
      out[0] *= 0.88;
      out[1] *= 0.88;
      out[2] *= 0.9;
    }
    return -1;
  }
  if (mode === 'biolum') {
    if (region === CellRegion.Iris || region === CellRegion.Collarette || region === CellRegion.Fleck || region === CellRegion.Tear) {
      sampleGradient(BIO_IRIS, Math.pow(clamp(lum * 1.18, 0, 1), 0.85), out);
    } else if (region === CellRegion.Vein || region === CellRegion.Filament || region === CellRegion.Cilia || region === CellRegion.Caruncle) {
      sampleGradient(BIO_VEIN, clamp(lum * 1.15, 0, 1), out);
    } else if (region === CellRegion.Lash || region === CellRegion.LashLine) {
      out[0] = 10;
      out[1] = 8;
      out[2] = 22;
    } else if (!isBg && (region === CellRegion.Catchlight || region === CellRegion.Meniscus)) {
      out[0] = 200 + lum * 55;
      out[1] = 248;
      out[2] = 246;
    } else {
      sampleGradient(BIO_BODY, Math.pow(isBg ? lum * 0.78 : lum, 0.98), out);
    }
    return -1;
  }
  if (mode === 'thermal') {
    let heat = lum * 0.86;
    if (region === CellRegion.Iris || region === CellRegion.Collarette || region === CellRegion.Fleck) heat = clamp(lum * 1.18 + 0.14, 0, 1);
    else if (region === CellRegion.Vein || region === CellRegion.LidMargin || region === CellRegion.Caruncle || region === CellRegion.Waterline) heat = clamp(lum * 0.9 + 0.24, 0, 1);
    else if (region === CellRegion.Pupil || region === CellRegion.Lash || region === CellRegion.LashLine) heat = 0.08 + lum * 0.4;
    else if (region === CellRegion.Catchlight || region === CellRegion.Tear) heat = isBg ? lum * 0.65 : 1.0;
    else if (region === CellRegion.Mantle || region === CellRegion.Filament || region === CellRegion.Skin) heat = lum * 0.74;
    sampleGradient(THERMAL_RAMP, heat, out);
    return -1;
  }
  if (mode === 'sanguine') {
    sampleGradient(SANGUINE_RAMP, Math.pow(lum, 0.95), out);
    return -1;
  }
  // mycelium
  sampleGradient(MYCELIUM_RAMP, Math.pow(lum, 0.94), out);
  if (region === CellRegion.Iris || region === CellRegion.Fleck) {
    out[0] = Math.min(255, out[0] * 1.06 + 8);
    out[1] = Math.min(255, out[1] * 1.08 + 6);
    out[2] *= 0.82;
  }
  return -1;
}

export function ansiCode(rgb: RGB, idx: number, isBg: boolean, mode: ColorModeId): string {
  const r = Math.round(rgb[0]);
  const g = Math.round(rgb[1]);
  const b = Math.round(rgb[2]);
  if (mode === 'ansi16' && idx >= 0) {
    const base = isBg ? (idx < 8 ? 40 + idx : 100 + (idx - 8)) : idx < 8 ? 30 + idx : 90 + (idx - 8);
    return `\x1b[${base}m`;
  }
  if (mode === 'ansi256' && idx >= 0) {
    return `\x1b[${isBg ? 48 : 38};5;${idx}m`;
  }
  return `\x1b[${isBg ? 48 : 38};2;${r};${g};${b}m`;
}

import { bayer4, clamp } from './math';
import { CellRegion, type RenderStyleId } from './types';

export interface RenderStyleMeta {
  id: RenderStyleId;
  label: string;
  shortLabel: string;
  en: string;
  pureAscii: boolean;
  isPixel: boolean;
  desc: string;
  sample: string;
  badge?: string;
}

export const RENDER_STYLES: Record<RenderStyleId, RenderStyleMeta> = {
  ascii: {
    id: 'ascii',
    label: 'Классический ASCII',
    shortLabel: 'ASCII',
    en: 'Classic ASCII',
    pureAscii: true,
    isPixel: false,
    desc: 'Структурные контуры, волокна и чистая светотень',
    sample: '.:-=+*#%@/|\\()',
  },
  dense: {
    id: 'dense',
    label: 'Плотный ASCII',
    shortLabel: 'Dense',
    en: 'Dense ASCII',
    pureAscii: true,
    isPixel: false,
    desc: '70-ступенчатая шкала плотности для плавных градиентов',
    sample: ".:il!><~+rjxnuvX0O#MW&8%B@$",
  },
  punctuation: {
    id: 'punctuation',
    label: 'Пунктуация',
    shortLabel: 'Punct',
    en: 'Punctuation',
    pureAscii: true,
    isPixel: false,
    desc: 'Только знаки препинания и символы без букв и цифр',
    sample: '.,:;~-_!/?|<>=+*&%$#@',
  },
  extended: {
    id: 'extended',
    label: 'Расширенные символы',
    shortLabel: 'Extended',
    en: 'Extended Symbols',
    pureAscii: false,
    isPixel: false,
    desc: 'Органические волны, кристаллы и точные Unicode-глифы',
    sample: '·.:~≈∿/\\|-+*◇◈○●¤✦',
  },
  alphanumeric: {
    id: 'alphanumeric',
    label: 'Буквы и цифры',
    shortLabel: 'AlphaNum',
    en: 'Alphanumeric',
    pureAscii: true,
    isPixel: false,
    desc: 'Выразительный поток латинских букв и цифр по яркости',
    sample: ' .:il1vrxnuvzoaeO0XMWB8',
  },
  etching: {
    id: 'etching',
    label: 'Гравюра / штриховка',
    shortLabel: 'Etching',
    en: 'Etching / Hatching',
    pureAscii: true,
    isPixel: false,
    desc: 'Перекрёстная штриховка как на анатомическом офорте',
    sample: ".,':;-_/\\|=+xX#%",
  },
  custom: {
    id: 'custom',
    label: 'Свой набор глифов',
    shortLabel: 'Custom',
    en: 'Custom Glyphs',
    pureAscii: false,
    isPixel: false,
    desc: 'Задайте собственную последовательность символов',
    sample: '@#$%&*+=-/\\|~^<>',
  },
  'fullcolor-ascii': {
    id: 'fullcolor-ascii',
    label: 'Цветной ASCII',
    shortLabel: 'Color ASCII',
    en: 'Full Color ASCII',
    pureAscii: true,
    isPixel: false,
    desc: 'Насыщенный 24-bit ANSI фон + фактурные символы',
    sample: '.:;~=+*ox#%&@$',
    badge: '24-BIT',
  },
  pixel: {
    id: 'pixel',
    label: 'Pixel RGB',
    shortLabel: 'Pixel RGB',
    en: 'ANSI Half-Block True Color',
    pureAscii: false,
    isPixel: true,
    desc: 'Самостоятельный движок половинных блоков ▀ ▄ с двойной плотностью по вертикали, сглаживанием и ANSI True Color экспортом',
    sample: '▀▄█░▒▓',
    badge: '▀▄ 2×Y',
  },
};

export const RENDER_STYLE_LIST = Object.values(RENDER_STYLES);

/** Backwards-compatible alias exports */
export const GLYPH_STYLES = RENDER_STYLES;
export const GLYPH_STYLE_LIST = RENDER_STYLE_LIST;

// Homogeneous ink-density ramps (brackets & slashes stay reserved for real contours & fibres)
const RAMP_CLASSIC = ' .,:;-~=+*ox#%&@$';
const RAMP_DENSE = " .'`^\",:;Il!i><~+_-?][}{1)(|/tfjrxnuvczXYUJCLQ0OZmwqpdbkhao*#MW&8%B@$";
const RAMP_DENSE_SMOOTH = " .'`\",:;!i~+_-^c*vnuxrjzoae=s#%&MWB8@$";
const RAMP_PUNCT = " .'`^\",:;~-_!+*=^$%&@#";
const RAMP_EXTENDED = ' ·.,:;~-≈=+*o◇◈#%$&@';
const RAMP_ALNUM = ' .:il1tfrxnuvczeoas0O23569XHQMWB8';
const RAMP_SCLERA_ASCII = " .',:;~-=+*o";
const RAMP_SCLERA_DENSE = " .',:;~-_i!+=*cvo";
const RAMP_SKIN_ASCII = " .',:;~-=+x";
const RAMP_SKIN_DENSE = " .',:;~-_i!+c=vo";

function pickDither(ramp: string, t: number, col: number, row: number): string {
  const n = ramp.length;
  if (n <= 1) return ramp[0] || ' ';
  const d = (bayer4(col, row) - 0.5) * (0.92 / n);
  return ramp[Math.floor(clamp(t + d, 0, 0.9999) * n)];
}

/** Parses & caches the user's custom glyph ramp as a Unicode-safe array of glyphs. */
let cachedCustomRaw = '';
let cachedCustomInv = false;
let cachedCustomArr: string[] = [' ', '.', ':', '-', '=', '+', '*', '#', '%', '@'];

export function getCustomRamp(raw: string, invert: boolean): string[] {
  if (raw === cachedCustomRaw && invert === cachedCustomInv && cachedCustomArr.length > 0) {
    return cachedCustomArr;
  }
  const chars = Array.from(raw || ' .:-=+*#%@');
  const clean = chars.length > 0 ? chars : [' ', '.', '*', '#'];
  cachedCustomRaw = raw;
  cachedCustomInv = invert;
  cachedCustomArr = invert ? [...clean].reverse() : clean;
  return cachedCustomArr;
}

function pickCustomDither(arr: string[], t: number, col: number, row: number): string {
  const n = arr.length;
  if (n <= 1) return arr[0] || ' ';
  const d = (bayer4(col, row) - 0.5) * (0.88 / n);
  return arr[Math.floor(clamp(t + d, 0, 0.9999) * n)];
}

function dirAscii(dx: number, dy: number, lum: number, symbolicOnly: boolean): string {
  const ax = Math.abs(dx);
  const ay = Math.abs(dy);
  if (ay > ax * 2.35) {
    if (lum > 0.78) return symbolicOnly ? '#' : 'H';
    if (lum > 0.56) return symbolicOnly ? '!' : 'I';
    if (lum > 0.24) return '|';
    return ':';
  }
  if (ax > ay * 2.35) {
    if (lum > 0.78) return '=';
    if (lum > 0.52) return '~';
    if (lum > 0.22) return '-';
    return '.';
  }
  if (dx * dy > 0) {
    if (lum > 0.8) return symbolicOnly ? '%' : 'X';
    return '\\';
  }
  if (lum > 0.8) return symbolicOnly ? '%' : 'X';
  return '/';
}

function contourGlyph(tx: number, ty: number, nx: number, ny: number, lum: number, style: RenderStyleId): string {
  const ax = Math.abs(tx);
  const ay = Math.abs(ty);
  if (style === 'alphanumeric') {
    if (ay > ax * 2.2) return lum > 0.55 ? 'I' : 'l';
    if (ax > ay * 2.2) return lum > 0.55 ? 'z' : 'r';
    return tx * ty > 0 ? 'v' : 'x';
  }
  if (style === 'extended') {
    if (ay > ax * 2.2) return nx < 0 ? '⟨' : '⟩';
    if (ax > ay * 2.2) return ny < 0 ? '─' : '_';
    return tx * ty > 0 ? '\\' : '/';
  }
  if (ay > ax * 2.15) {
    if (nx < -0.35) return lum > 0.62 ? '{' : lum > 0.34 ? '(' : '<';
    if (nx > 0.35) return lum > 0.62 ? '}' : lum > 0.34 ? ')' : '>';
    return '|';
  }
  if (ax > ay * 2.4) {
    if (ny < -0.35) return lum > 0.66 ? '=' : lum > 0.36 ? '^' : '-';
    if (ny > 0.35) return lum > 0.66 ? '=' : '_';
    return '-';
  }
  if (tx * ty > 0) return '\\';
  return '/';
}

export interface CustomGlyphOpts {
  ramp: string;
  invert: boolean;
  contours: boolean;
}

/**
 * Resolves the single terminal character for a cell from its anatomical region,
 * luminance, orientation, contour strength, and chosen RenderStyleId.
 */
export function pickGlyph(
  style: RenderStyleId,
  region: CellRegion,
  lum: number,
  edgeMag: number,
  dirX: number,
  dirY: number,
  normX: number,
  normY: number,
  col: number,
  row: number,
  hash: number,
  contrast: number,
  custom?: CustomGlyphOpts,
): string {
  const L = clamp(lum, 0, 1);

  if (region === CellRegion.Void) return ' ';

  // Custom user-defined glyph ramp
  if (style === 'custom') {
    const arr = getCustomRamp(custom?.ramp ?? ' .:-=+*#%@', custom?.invert ?? false);
    const keepContours = custom?.contours ?? true;
    if (region === CellRegion.Pupil && L < 0.08) return ' ';
    if (region === CellRegion.Spore) return arr[Math.min(arr.length - 1, L > 0.55 ? Math.max(1, Math.floor(arr.length * 0.25)) : 1)];
    if (keepContours) {
      if (region === CellRegion.Lash || region === CellRegion.Filament || region === CellRegion.Cilia) {
        return dirAscii(dirX, dirY, Math.max(L, 0.35), true);
      }
      if (edgeMag > 0.78 && arr.length > 3) {
        return contourGlyph(-normY, normX, normX, normY, L, 'ascii');
      }
    }
    return pickCustomDither(arr, L, col, row);
  }

  // Full Color ASCII leverages dense clean shading glyphs paired with rich 24-bit bg
  const effStyle: RenderStyleId = style === 'fullcolor-ascii' ? 'dense' : style;

  if (region === CellRegion.Spore) {
    if (effStyle === 'extended') return L > 0.55 ? '✦' : '·';
    if (effStyle === 'alphanumeric') return L > 0.6 ? 'o' : '.';
    return L > 0.68 ? '+' : L > 0.38 ? '*' : hash > 0.5 ? '.' : "'";
  }

  // Crisp bright corneal catchlight
  if (region === CellRegion.Catchlight) {
    if (effStyle === 'extended') return L > 0.84 ? '✦' : L > 0.62 ? '◈' : L > 0.4 ? '¤' : '*';
    if (effStyle === 'etching') return L > 0.78 ? '#' : L > 0.52 ? '%' : L > 0.3 ? 'X' : '+';
    if (effStyle === 'alphanumeric') return L > 0.8 ? 'W' : L > 0.6 ? 'M' : L > 0.4 ? 'O' : 'o';
    if (L > 0.84) return '@';
    if (L > 0.68) return '#';
    if (L > 0.52) return '%';
    if (L > 0.38) return '$';
    return '*';
  }

  // Glistening falling teardrop
  if (region === CellRegion.Tear) {
    if (effStyle === 'extended') return L > 0.72 ? '✦' : L > 0.42 ? '◈' : L > 0.22 ? '·' : "'";
    if (L > 0.76) return '@';
    if (L > 0.52) return 'o';
    if (L > 0.30) return ':';
    return "'";
  }

  // Wet tear meniscus along lower lid margin
  if (region === CellRegion.Meniscus) {
    if (effStyle === 'extended') return L > 0.65 ? '◇' : '≈';
    if (effStyle === 'alphanumeric') return L > 0.65 ? 's' : 'i';
    if (L > 0.78) return '*';
    if (L > 0.54) return '+';
    if (L > 0.32) return '=';
    return '~';
  }

  // Human eyelashes — crisp directional velvet-dark strokes
  if (region === CellRegion.Lash) {
    const ax = Math.abs(dirX);
    const ay = Math.abs(dirY);
    if (effStyle === 'alphanumeric') {
      return ax > ay * 1.8 ? 'z' : ay > ax * 1.8 ? 'I' : dirX * dirY > 0 ? 'y' : 'v';
    }
    if (effStyle === 'extended') {
      if (ax > ay * 2.1) return contrast > 0.65 ? '━' : '─';
      if (ay > ax * 2.1) return '│';
      return dirX * dirY > 0 ? '╲' : '╱';
    }
    if (ax > ay * 2.2) return contrast > 0.68 ? '=' : contrast > 0.38 ? '_' : '-';
    if (ay > ax * 2.2) return contrast > 0.55 ? '|' : '!';
    return dirX * dirY > 0 ? '\\' : '/';
  }

  // Human eyebrow — sleek feathered horizontal/diagonal hatching
  if (region === CellRegion.Brow) {
    if (effStyle === 'alphanumeric') return pickDither(' .,:ilrxnvwM', clamp(contrast, 0, 1), col, row);
    if (effStyle === 'etching') return ((col + row) & 1) === 0 ? '/' : contrast > 0.55 ? 'x' : '-';
    if (contrast > 0.72) return effStyle === 'extended' ? '▓' : '=';
    if (contrast > 0.45) return dirAscii(dirX, dirY, 0.45, true);
    return hash > 0.5 ? '-' : '~';
  }

  // Deep velvety pupil interior
  if (region === CellRegion.Pupil) {
    if (L < 0.065) return ' ';
    if (effStyle === 'extended') return L > 0.22 ? '○' : L > 0.12 ? '·' : ' ';
    if (effStyle === 'alphanumeric') return L > 0.2 ? 'o' : '.';
    if (L > 0.28) return ':';
    if (L > 0.14) return '.';
    return hash > 0.55 ? '`' : ' ';
  }

  // Pupillary ruff rim
  if (region === CellRegion.PupilRim) {
    if (edgeMag > 0.3) return contourGlyph(-normY, normX, normX, normY, L + 0.15, effStyle);
    return effStyle === 'extended' ? '◈' : L > 0.4 ? '!' : ':';
  }

  // Entity trailing bio-filaments & short sensory cilia
  if (region === CellRegion.Filament || region === CellRegion.Cilia) {
    if (L < 0.14) return hash > 0.5 ? '.' : "'";
    const ax = Math.abs(dirX);
    const ay = Math.abs(dirY);
    if (effStyle === 'alphanumeric') return ay > ax * 2 ? 'l' : ax > ay * 2 ? 'r' : 'v';
    if (L < 0.28) return ax > ay * 1.5 ? '~' : hash > 0.5 ? "'" : ',';
    if (ay > ax * 2.2) return L > 0.64 ? '!' : '|';
    if (ax > ay * 2.2) return L > 0.62 ? '~' : '-';
    return dirX * dirY > 0 ? '\\' : '/';
  }

  // Branching scleral capillaries
  if (region === CellRegion.Vein) {
    if (effStyle === 'extended') return contrast > 0.55 ? '∿' : '~';
    const ax = Math.abs(dirX);
    const ay = Math.abs(dirY);
    if (contrast < 0.36) return ax > ay ? '-' : hash > 0.5 ? ',' : ';';
    if (ax > ay * 1.55) return '~';
    if (ay > ax * 2.2) return ':';
    return dirX * dirY > 0 ? '\\' : '/';
  }

  // Inner medial tear duct (caruncle)
  if (region === CellRegion.Caruncle) {
    if (effStyle === 'extended') return L > 0.55 ? '○' : '·';
    return pickDither(" .,:;~+*o", L, col, row);
  }

  // Deep Fuchs crypt in iris
  if (region === CellRegion.Crypt) {
    if (effStyle === 'extended') return L < 0.16 ? '·' : 'o';
    if (L < 0.14) return ' ';
    if (L < 0.28) return '.';
    return effStyle === 'punctuation' ? ':' : hash > 0.5 ? 'o' : ':';
  }

  // Bright iridophore fleck in iris
  if (region === CellRegion.Fleck) {
    if (effStyle === 'extended') return L > 0.72 ? '✦' : L > 0.52 ? '¤' : '*';
    if (effStyle === 'alphanumeric') return L > 0.7 ? 'X' : 'a';
    return L > 0.72 ? '*' : '+';
  }

  // Crisp single-cell anatomical contours
  if (edgeMag > 0.72) {
    if (effStyle === 'etching') return dirAscii(-normY, normX, L + 0.12, true);
    return contourGlyph(-normY, normX, normX, normY, L, effStyle);
  }

  // Raised scalloped iris collarette
  if (region === CellRegion.Collarette) {
    if (effStyle === 'extended') return L > 0.62 ? '¤' : '◇';
    if (effStyle === 'etching') return L > 0.55 ? '#' : 'x';
    if (effStyle === 'alphanumeric') return L > 0.62 ? 'O' : 'e';
    if (L > 0.78) return '#';
    if (L > 0.56) return '*';
    if (L > 0.36) return '+';
    return '=';
  }

  // Radial iris stroma fibres
  if (region === CellRegion.Iris) {
    if (effStyle === 'etching') {
      if (L > 0.74) return '#';
      if (L > 0.56) return 'X';
      if (L > 0.38) return dirAscii(dirX, dirY, L, true);
      return L > 0.18 ? ':' : '.';
    }
    if (effStyle === 'alphanumeric') {
      return pickDither(RAMP_ALNUM, clamp(L * 0.92 + contrast * 0.12, 0, 1), col, row);
    }
    if (effStyle === 'extended') {
      if (L > 0.84) return '¤';
      if (L > 0.66) return contrast > 0.24 ? '◇' : '*';
      if (L > 0.26) return dirAscii(dirX, dirY, L, true);
      return '·';
    }
    if (effStyle === 'punctuation') {
      if (L > 0.84) return '@';
      if (L > 0.7) return contrast > 0.25 ? '$' : '%';
      if (L > 0.54) return contrast > 0.2 ? '*' : '+';
      if (L > 0.24) return dirAscii(dirX, dirY, L, true);
      return L > 0.12 ? ':' : '.';
    }
    if (effStyle === 'dense') {
      if (contrast > 0.36 && L > 0.24 && L < 0.76) return dirAscii(dirX, dirY, L, false);
      return pickDither(RAMP_DENSE, L * 0.9 + 0.08, col, row);
    }
    // classic ascii
    if (L > 0.88) return '#';
    if (L > 0.74) return contrast > 0.18 ? '*' : '%';
    if (L > 0.56) return contrast > 0.3 ? '+' : dirAscii(dirX, dirY, L, true);
    if (L > 0.22) return dirAscii(dirX, dirY, L, true);
    if (L > 0.12) return ';';
    return '.';
  }

  // Dark limbal ring
  if (region === CellRegion.Limbus) {
    return edgeMag > 0.42 ? contourGlyph(-normY, normX, normX, normY, L, effStyle) : L > 0.34 ? '=' : ':';
  }

  // Wet curved ocular globe (sclera) — silky dithered ramp, never saturates into @/#
  if (region === CellRegion.Sclera) {
    const sl = clamp(L * 0.9, 0, 0.92);
    if (effStyle === 'etching') {
      const diag = ((col + row) & 1) === 0 ? '/' : '-';
      if (sl > 0.72) return 'x';
      if (sl > 0.48) return diag;
      if (sl > 0.26) return ':';
      return '.';
    }
    if (effStyle === 'alphanumeric') return pickDither(' .,:il1rvczeo', sl, col, row);
    if (effStyle === 'dense') return pickDither(RAMP_SCLERA_DENSE, sl, col, row);
    if (effStyle === 'extended') return pickDither(' ·.,:;~-=+*o', sl, col, row);
    return pickDither(RAMP_SCLERA_ASCII, sl, col, row);
  }

  // Soft human eyelid/orbital skin — ultra-smooth refined ramp
  if (region === CellRegion.Skin) {
    const sk = clamp(L * 0.88, 0, 0.92);
    if (effStyle === 'etching') {
      if (sk > 0.7) return ((col - row) & 1) === 0 ? '/' : '\\';
      if (sk > 0.42) return '-';
      if (sk > 0.18) return ':';
      return '.';
    }
    if (effStyle === 'alphanumeric') return pickDither(' .,:il1rxnvoa', sk, col, row);
    if (effStyle === 'dense') return pickDither(RAMP_SKIN_DENSE, sk, col, row);
    if (effStyle === 'extended') return pickDither(' ·.,:;~-≈=+o', sk, col, row);
    if (effStyle === 'punctuation') return pickDither(" .,:;~-_!+*", sk, col, row);
    return pickDither(RAMP_SKIN_ASCII, sk, col, row);
  }

  // Muscular mantle wet specular ridges
  if (region === CellRegion.MantleRidge) {
    if (effStyle === 'extended') return L > 0.72 ? '◈' : L > 0.44 ? '◇' : '+';
    if (effStyle === 'punctuation') return L > 0.8 ? '#' : L > 0.58 ? '%' : L > 0.38 ? '*' : '+';
    if (effStyle === 'etching') return L > 0.68 ? '#' : L > 0.44 ? 'X' : '=';
    if (effStyle === 'alphanumeric') return L > 0.75 ? 'W' : L > 0.5 ? 'O' : 'a';
    if (L > 0.84) return '#';
    if (L > 0.64) return '*';
    if (L > 0.44) return '+';
    return '=';
  }

  if (region === CellRegion.Sulcus) {
    return L < 0.1 ? ' ' : L < 0.22 ? '.' : L < 0.38 ? ':' : ';';
  }

  if (region === CellRegion.LidMargin) {
    if (edgeMag > 0.42) return contourGlyph(-normY, normX, normX, normY, L + 0.15, effStyle);
    return L > 0.56 ? '=' : L > 0.3 ? '~' : ':';
  }

  // General muscular mantle / lid surface
  if (effStyle === 'etching') {
    const ld = clamp(L + (bayer4(col, row) - 0.5) * 0.1, 0, 1);
    if (ld > 0.8) return '#';
    if (ld > 0.64) return 'X';
    if (ld > 0.48) return 'x';
    if (ld > 0.34) return ((col - row) & 1) === 0 ? '/' : '\\';
    if (ld > 0.2) return '-';
    if (ld > 0.1) return ':';
    return '.';
  }
  if (effStyle === 'alphanumeric') return pickDither(RAMP_ALNUM, L * 0.84, col, row);
  if (effStyle === 'extended') return pickDither(RAMP_EXTENDED, L * 0.84, col, row);
  if (effStyle === 'punctuation') return pickDither(RAMP_PUNCT, L * 0.82, col, row);
  if (effStyle === 'dense') return pickDither(RAMP_DENSE_SMOOTH, L * 0.84, col, row);
  return pickDither(RAMP_CLASSIC, L * 0.84, col, row);
}

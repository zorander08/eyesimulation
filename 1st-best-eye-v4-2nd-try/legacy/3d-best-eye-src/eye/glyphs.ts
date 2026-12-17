import { bayer4, clamp } from './math';
import { CellRegion, type GlyphStyleId } from './types';

export interface GlyphStyleMeta {
  id: GlyphStyleId;
  label: string;
  en: string;
  pureAscii: boolean;
  desc: string;
  sample: string;
}

export const GLYPH_STYLES: Record<GlyphStyleId, GlyphStyleMeta> = {
  ascii: {
    id: 'ascii',
    label: 'Classic ASCII',
    en: 'classic ASCII',
    pureAscii: true,
    desc: 'Структурные контуры, волокна и светотень из классического 7-bit ASCII',
    sample: '.:-=+*#%@/|\\()',
  },
  dense: {
    id: 'dense',
    label: 'Dense ASCII',
    en: 'dense ASCII',
    pureAscii: true,
    desc: 'Расширенная 70-ступенчатая шкала плотности для плавных градиентов',
    sample: '.:il!><~+rjxnuvX0O#MW&8%B@$',
  },
  punctuation: {
    id: 'punctuation',
    label: 'Punctuation',
    en: 'punctuation',
    pureAscii: true,
    desc: 'Только знаки препинания и спецсимволы без букв и цифр',
    sample: '.,:;~-_!/?|<>=+*&%$#@',
  },
  extended: {
    id: 'extended',
    label: 'Extended Symbols',
    en: 'extended symbols',
    pureAscii: false,
    desc: 'Тонкие Unicode-штрихи, волны, ромбы и звёздные блики',
    sample: '·.:~≈∿○◇◈◆░▒▓✦',
  },
  alphanumeric: {
    id: 'alphanumeric',
    label: 'Alphanumeric',
    en: 'alphanumeric',
    pureAscii: true,
    desc: 'Буквы и цифры, выстроенные по визуальной насыщенности штриха',
    sample: '.:il1tfrxnvczXYU0O8BMW',
  },
  etching: {
    id: 'etching',
    label: 'Etching / Hatching',
    en: 'etching',
    pureAscii: true,
    desc: 'Перекрёстная штриховка как на анатомическом медном офорте',
    sample: ".,':;-_/\\|=+xX#%",
  },
  custom: {
    id: 'custom',
    label: 'Custom Glyphs',
    en: 'custom glyphs',
    pureAscii: false,
    desc: 'Ваш собственный набор символов для текстуры, света и теней',
    sample: '@#$%&*+=-/\\|~^<>',
  },
};

export const GLYPH_STYLE_LIST = Object.values(GLYPH_STYLES);

const RAMP_CLASSIC = ' .,:;-~=+*ox#%&@$';
const RAMP_DENSE = " .'`^\",:;Il!i><~+_-?][}{1)(|/tfjrxnuvczXYUJCLQ0OZmwqpdbkhao*#MW&8%B@$";
const RAMP_DENSE_SMOOTH = " .'`\",:;!i~+_-^c*vnuxrjzoae=s#%&MWB8@$";
const RAMP_PUNCT = " .'`^\",:;~-_!+*=^$%&@#";
const RAMP_EXTENDED = ' ·.,:;~-≈=+*o◦○◇◈◆▒▓';
const RAMP_ALPHANUM = ' .:il1tfrxnvczXYUJC0OQmwqpdbkhao8BMW';
const RAMP_SCLERA_ASCII = " .',:;~-=+*o";
const RAMP_SCLERA_DENSE = " .',:;~-_i!+=*cvo";
const RAMP_SCLERA_ALPHA = ' .,:il1trcnv';

/** Approximate visual ink weight (0..1) for auto-sorting arbitrary custom glyph strings. */
const WEIGHT_ORDER =
  " .'`·,:-~_;^\"!i|/\\()<>[]{}r?1l=+*t7cvjxnuzysoae2354690kfdhbpqSVZCXUYTJLIFPKAHEDGBNRQOWM#%&$@░▒▓█○◎●◇◈◆✦";

export function buildCustomRamp(raw: string, sortByDensity: boolean): string[] {
  const chars = Array.from(raw.replace(/[\r\n\t]/g, ''));
  // Deduplicate while preserving order
  const unique: string[] = [];
  for (const ch of chars) {
    if (!unique.includes(ch)) unique.push(ch);
  }
  if (unique.length === 0) return Array.from(' .:-=+*#%@');
  if (unique.length === 1) return [' ', unique[0]];
  if (!sortByDensity) return unique;
  const weightOf = (ch: string) => {
    const idx = WEIGHT_ORDER.indexOf(ch);
    if (idx >= 0) return idx;
    // Heuristic for extra Unicode chars
    return ch.charCodeAt(0) > 127 ? WEIGHT_ORDER.length * 0.68 : WEIGHT_ORDER.length * 0.5;
  };
  return unique.sort((a, b) => weightOf(a) - weightOf(b));
}

function pickDither(ramp: string, t: number, col: number, row: number): string {
  const n = ramp.length;
  const d = (bayer4(col, row) - 0.5) * (0.92 / n);
  return ramp[Math.floor(clamp(t + d, 0, 0.9999) * n)];
}

function pickDitherArr(ramp: string[], t: number, col: number, row: number): string {
  const n = ramp.length;
  if (n === 0) return ' ';
  const d = (bayer4(col, row) - 0.5) * (0.9 / n);
  return ramp[Math.floor(clamp(t + d, 0, 0.9999) * n)];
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
  if (dx * dy > 0) return lum > 0.8 ? (symbolicOnly ? '%' : 'X') : '\\';
  return lum > 0.8 ? (symbolicOnly ? '%' : 'X') : '/';
}

function contourGlyph(tx: number, ty: number, nx: number, ny: number, lum: number, style: GlyphStyleId): string {
  const ax = Math.abs(tx);
  const ay = Math.abs(ty);
  if (style === 'extended') {
    if (ay > ax * 2.2) return nx < 0 ? '⟨' : '⟩';
    if (ax > ay * 2.2) return ny < 0 ? '─' : '_';
    return tx * ty > 0 ? '\\' : '/';
  }
  if (style === 'alphanumeric') {
    if (ay > ax * 2.15) return lum > 0.5 ? 'I' : 'l';
    if (ax > ay * 2.2) return lum > 0.5 ? 'z' : 'c';
    return tx * ty > 0 ? 'v' : 'r';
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
  return tx * ty > 0 ? '\\' : '/';
}

/**
 * Resolves the single terminal character for a cell from its anatomical region,
 * luminance, orientation, contour strength, and chosen GlyphStyleId.
 */
export function pickGlyph(
  style: GlyphStyleId,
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
  customRamp?: string[],
): string {
  const L = clamp(lum, 0, 1);

  if (region === CellRegion.Void) return ' ';

  // Custom user glyph set — uses luminance ramp cleanly with directional accent when available
  if (style === 'custom' && customRamp && customRamp.length > 0) {
    if (region === CellRegion.Pupil && L < 0.08) return ' ';
    if (region === CellRegion.Spore) return customRamp[Math.min(customRamp.length - 1, Math.max(0, Math.floor(L * 2.2)))];
    if (region === CellRegion.Catchlight) return customRamp[customRamp.length - 1];
    if (region === CellRegion.Lash || region === CellRegion.LashLine) {
      return customRamp[Math.min(customRamp.length - 1, Math.max(1, Math.floor(customRamp.length * 0.72)))];
    }
    const boosted =
      region === CellRegion.Iris || region === CellRegion.Collarette
        ? clamp(L * 0.92 + contrast * 0.14, 0, 1)
        : region === CellRegion.Sclera
          ? clamp(L * 0.76, 0, 0.85)
          : L * 0.88;
    return pickDitherArr(customRamp, boosted, col, row);
  }

  if (region === CellRegion.Spore) {
    if (style === 'extended') return L > 0.58 ? '✦' : '·';
    if (style === 'alphanumeric') return L > 0.6 ? 'o' : '.';
    return L > 0.68 ? '+' : L > 0.38 ? '*' : hash > 0.5 ? '.' : "'";
  }

  // Crisp bright corneal catchlight & glistening teardrop highlight
  if (region === CellRegion.Catchlight) {
    if (style === 'extended') return L > 0.84 ? '✦' : L > 0.62 ? '◈' : L > 0.42 ? '◇' : '·';
    if (style === 'etching') return L > 0.78 ? '#' : L > 0.52 ? '%' : L > 0.3 ? 'X' : '+';
    if (style === 'alphanumeric') return L > 0.8 ? 'W' : L > 0.58 ? 'M' : L > 0.38 ? '0' : 'O';
    if (style === 'punctuation') return L > 0.82 ? '@' : L > 0.62 ? '#' : L > 0.44 ? '%' : '*';
    if (L > 0.84) return '@';
    if (L > 0.68) return '#';
    if (L > 0.52) return '%';
    if (L > 0.38) return '$';
    return '*';
  }

  if (region === CellRegion.Tear) {
    if (style === 'extended') return L > 0.76 ? '✦' : L > 0.5 ? '○' : '·';
    if (L > 0.8) return '@';
    if (L > 0.62) return '*';
    if (L > 0.42) return 'o';
    return L > 0.2 ? ':' : '.';
  }

  if (region === CellRegion.TearTrail) {
    return style === 'extended' ? '·' : hash > 0.5 ? ':' : '.';
  }

  if (region === CellRegion.Meniscus) {
    if (style === 'extended') return L > 0.65 ? '◇' : '≈';
    if (L > 0.78) return '*';
    if (L > 0.54) return '+';
    if (L > 0.32) return '=';
    return '~';
  }

  // Human eyelashes & bold tightline (directional crisp dark strokes)
  if (region === CellRegion.Lash || region === CellRegion.LashLine) {
    if (region === CellRegion.LashLine && edgeMag > 0.38) {
      if (style === 'extended') {
        const ax = Math.abs(dirX);
        const ay = Math.abs(dirY);
        if (ax > ay * 1.9) return '━';
        if (ay > ax * 1.9) return '┃';
        return dirX * dirY > 0 ? '\\' : '/';
      }
      return dirAscii(dirX, dirY, 0.72, style === 'punctuation');
    }
    const ax = Math.abs(dirX);
    const ay = Math.abs(dirY);
    if (ay > ax * 2.1) return '|';
    if (ax > ay * 2.2) return region === CellRegion.LashLine ? '=' : '-';
    return dirX * dirY > 0 ? '\\' : '/';
  }

  // Deep velvety pupil interior
  if (region === CellRegion.Pupil) {
    if (L < 0.065) return ' ';
    if (style === 'extended') return L > 0.22 ? '◦' : L > 0.12 ? '·' : ' ';
    if (style === 'alphanumeric') return L > 0.22 ? 'o' : '.';
    if (L > 0.28) return ':';
    if (L > 0.14) return '.';
    return hash > 0.55 ? '`' : ' ';
  }

  if (region === CellRegion.PupilRim) {
    if (edgeMag > 0.3) return contourGlyph(-normY, normX, normX, normY, L + 0.15, style);
    return style === 'extended' ? '◈' : L > 0.4 ? '!' : ':';
  }

  if (region === CellRegion.Filament || region === CellRegion.Cilia) {
    if (L < 0.14) return hash > 0.5 ? '.' : "'";
    const ax = Math.abs(dirX);
    const ay = Math.abs(dirY);
    if (L < 0.28) return ax > ay * 1.5 ? '~' : hash > 0.5 ? "'" : ',';
    if (ay > ax * 2.2) return L > 0.64 ? '!' : '|';
    if (ax > ay * 2.2) return L > 0.62 ? '~' : '-';
    return dirX * dirY > 0 ? '\\' : '/';
  }

  if (region === CellRegion.Vein) {
    if (style === 'extended') return contrast > 0.55 ? '∿' : '~';
    const ax = Math.abs(dirX);
    const ay = Math.abs(dirY);
    if (contrast < 0.36) return ax > ay ? '-' : hash > 0.5 ? ',' : ';';
    if (ax > ay * 1.55) return '~';
    if (ay > ax * 2.2) return ':';
    return dirX * dirY > 0 ? '\\' : '/';
  }

  if (region === CellRegion.Crypt) {
    if (style === 'extended') return L < 0.16 ? '·' : '◦';
    if (L < 0.14) return ' ';
    if (L < 0.28) return '.';
    return style === 'punctuation' ? ':' : hash > 0.5 ? 'o' : ':';
  }

  if (region === CellRegion.Fleck) {
    if (style === 'extended') return L > 0.72 ? '✦' : '¤';
    if (style === 'alphanumeric') return 'X';
    return L > 0.72 ? '*' : '+';
  }

  if (edgeMag > 0.72) {
    if (style === 'etching') return dirAscii(-normY, normX, L + 0.12, true);
    return contourGlyph(-normY, normX, normX, normY, L, style);
  }

  if (region === CellRegion.Collarette) {
    if (style === 'extended') return L > 0.62 ? '◈' : '◇';
    if (style === 'etching') return L > 0.55 ? '#' : 'x';
    if (style === 'alphanumeric') return L > 0.6 ? 'O' : 'c';
    if (L > 0.78) return '#';
    if (L > 0.56) return '*';
    if (L > 0.36) return '+';
    return '=';
  }

  if (region === CellRegion.Iris) {
    if (style === 'etching') {
      if (L > 0.76) return '#';
      if (L > 0.56) return 'X';
      if (L > 0.34) return dirAscii(dirX, dirY, L, true);
      return L > 0.16 ? ':' : '.';
    }
    if (style === 'alphanumeric') {
      return pickDither(RAMP_ALPHANUM, clamp(L * 0.94 + contrast * 0.12, 0, 1), col, row);
    }
    if (style === 'extended') {
      if (L > 0.82) return '◆';
      if (L > 0.6) return contrast > 0.28 ? '◇' : '○';
      if (L > 0.26) return dirAscii(dirX, dirY, L, true);
      return '·';
    }
    if (style === 'punctuation') {
      if (L > 0.84) return '@';
      if (L > 0.7) return contrast > 0.25 ? '$' : '%';
      if (L > 0.54) return contrast > 0.2 ? '*' : '+';
      if (L > 0.24) return dirAscii(dirX, dirY, L, true);
      return L > 0.12 ? ':' : '.';
    }
    if (style === 'dense') {
      if (contrast > 0.32 && L > 0.22 && L < 0.76) return dirAscii(dirX, dirY, L, false);
      return pickDither(RAMP_DENSE, L * 0.9 + 0.08, col, row);
    }
    if (L > 0.88) return '#';
    if (L > 0.74) return contrast > 0.18 ? '*' : '%';
    if (L > 0.56) return contrast > 0.3 ? '+' : dirAscii(dirX, dirY, L, true);
    if (L > 0.22) return dirAscii(dirX, dirY, L, true);
    if (L > 0.12) return ';';
    return '.';
  }

  if (region === CellRegion.Limbus) {
    return edgeMag > 0.42 ? contourGlyph(-normY, normX, normX, normY, L, style) : L > 0.34 ? '=' : ':';
  }

  if (region === CellRegion.Sclera || region === CellRegion.Waterline) {
    const sl = clamp(L * (region === CellRegion.Waterline ? 0.78 : 0.86), 0, 0.9);
    if (style === 'etching') {
      const diag = ((col + row) & 1) === 0 ? '/' : '-';
      if (sl > 0.74) return 'x';
      if (sl > 0.5) return diag;
      if (sl > 0.26) return ':';
      return '.';
    }
    if (style === 'dense') return pickDither(RAMP_SCLERA_DENSE, sl, col, row);
    if (style === 'alphanumeric') return pickDither(RAMP_SCLERA_ALPHA, sl, col, row);
    if (style === 'extended') return pickDither(' ·.,:;~-=+◦o', sl, col, row);
    return pickDither(RAMP_SCLERA_ASCII, sl, col, row);
  }

  if (region === CellRegion.SkinCrease) {
    if (edgeMag > 0.42) return dirAscii(dirX, dirY, L * 0.8 + 0.2, style === 'punctuation');
    return L < 0.18 ? '.' : L < 0.38 ? '-' : '~';
  }

  if (region === CellRegion.Brow) {
    if (L < 0.12) return '.';
    return dirAscii(dirX, dirY, L + 0.15, style === 'punctuation');
  }

  if (region === CellRegion.Caruncle) {
    return style === 'extended' ? '≈' : L > 0.5 ? '+' : '~';
  }

  if (region === CellRegion.MantleRidge) {
    if (style === 'extended') return L > 0.72 ? '◈' : L > 0.44 ? '◇' : '+';
    if (style === 'punctuation') return L > 0.8 ? '#' : L > 0.58 ? '%' : L > 0.38 ? '*' : '+';
    if (style === 'etching') return L > 0.68 ? '#' : L > 0.44 ? 'X' : '=';
    if (style === 'alphanumeric') return L > 0.72 ? 'M' : L > 0.48 ? 'X' : 'x';
    if (L > 0.84) return '#';
    if (L > 0.64) return '*';
    if (L > 0.44) return '+';
    return '=';
  }

  if (region === CellRegion.Sulcus) {
    return L < 0.1 ? ' ' : L < 0.22 ? '.' : L < 0.38 ? ':' : ';';
  }

  if (region === CellRegion.LidMargin) {
    if (edgeMag > 0.42) return contourGlyph(-normY, normX, normX, normY, L + 0.15, style);
    return L > 0.56 ? '=' : L > 0.3 ? '~' : ':';
  }

  // General skin / mantle / lid surface — silky ordered-dithered shading
  const surfScale = region === CellRegion.Skin ? 0.8 : 0.84;
  if (style === 'etching') {
    const ld = clamp(L + (bayer4(col, row) - 0.5) * 0.1, 0, 1);
    if (ld > 0.8) return '#';
    if (ld > 0.64) return 'X';
    if (ld > 0.48) return 'x';
    if (ld > 0.34) return ((col - row) & 1) === 0 ? '/' : '\\';
    if (ld > 0.2) return '-';
    if (ld > 0.1) return ':';
    return '.';
  }
  if (style === 'alphanumeric') return pickDither(RAMP_ALPHANUM, L * surfScale, col, row);
  if (style === 'extended') return pickDither(RAMP_EXTENDED, L * surfScale, col, row);
  if (style === 'punctuation') return pickDither(RAMP_PUNCT, L * surfScale, col, row);
  if (style === 'dense') return pickDither(RAMP_DENSE_SMOOTH, L * surfScale, col, row);
  return pickDither(RAMP_CLASSIC, L * surfScale, col, row);
}

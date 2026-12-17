import { bayer4, clamp } from './math';
import { CellRegion, type RenderModeId } from './types';

export interface RenderModeMeta {
  id: RenderModeId;
  label: string;
  en: string;
  engine: 'ascii' | 'pixel';
  badge?: string;
  desc: string;
  sample: string;
}

export const RENDER_MODES: Record<RenderModeId, RenderModeMeta> = {
  ascii: {
    id: 'ascii',
    label: 'Classic ASCII',
    en: 'classic ASCII',
    engine: 'ascii',
    desc: 'Структурные контуры, радиальные волокна и чистая светотень',
    sample: '.:-=+*#%@/|\\()',
  },
  dense: {
    id: 'dense',
    label: 'Dense ASCII',
    en: 'dense ASCII',
    engine: 'ascii',
    desc: 'Плотная 68-ступенчатая шкала для мягких переходов и объёма',
    sample: ".'`:;il!~+*cvox#%MW&@$",
  },
  punctuation: {
    id: 'punctuation',
    label: 'Punctuation',
    en: 'punctuation only',
    engine: 'ascii',
    desc: 'Исключительно знаки препинания и символы без букв и цифр',
    sample: ".'`\",:;!~-_?/|()=+*%$#@",
  },
  extended: {
    id: 'extended',
    label: 'Extended Symbols',
    en: 'extended unicode',
    engine: 'ascii',
    desc: 'Волны, грани, полутона и тонкие Unicode-глифы',
    sample: '·.:~≈∿─│◇◈◆○●¤✦░▒▓',
  },
  alphanumeric: {
    id: 'alphanumeric',
    label: 'Alphanumeric',
    en: 'alphanumeric',
    engine: 'ascii',
    desc: 'Оптически выверенная шкала из букв и цифр',
    sample: 'i1lrcvxuoae0248ZKMNBW',
  },
  etching: {
    id: 'etching',
    label: 'Etching / Hatching',
    en: 'copper etching',
    engine: 'ascii',
    desc: 'Направленная и перекрёстная штриховка в духе гравюры',
    sample: ".,':;-_/\\|=+xX#%",
  },
  custom: {
    id: 'custom',
    label: 'Custom Glyphs',
    en: 'custom glyphs',
    engine: 'ascii',
    badge: 'СВОЙ',
    desc: 'Ваш набор символов с автосортировкой по плотности штриха',
    sample: '@#$%&*+=-/\\|~^<>',
  },
  'fullcolor-ascii': {
    id: 'fullcolor-ascii',
    label: 'Full Color ASCII',
    en: 'full color ASCII',
    engine: 'ascii',
    badge: 'RGB',
    desc: 'Двухслойный ANSI: богатый цвет фона и контрастный рельеф глифов',
    sample: '.:;~=+*o#%@ + BG',
  },
  pixel: {
    id: 'pixel',
    label: 'Pixel RGB',
    en: 'ANSI half-block RGB',
    engine: 'pixel',
    badge: '▀▄',
    desc: 'Отдельный полноцветный движок на полублоках ▀/▄ и 24-bit RGB',
    sample: '▀ ▄ █ TrueColor',
  },
};

export const RENDER_MODE_LIST = Object.values(RENDER_MODES);
/** Backwards-compatible aliases */
export const GLYPH_STYLES = RENDER_MODES;
export const GLYPH_STYLE_LIST = RENDER_MODE_LIST;

// Visually calibrated ink-density ramps (dark -> bright)
const RAMP_CLASSIC = ' .,:;-~=+*ox#%&@$';
const RAMP_DENSE = " .'`^\",:;Il!i><~+_-?][}{1)(|/tfjrxnuvczXYUJCLQ0OZmwqpdbkhao*#MW&8%B@$";
const RAMP_PUNCT = " .'`^\",:;~-_!/?|\\()[]{}<>+*=^&%$#@";
const RAMP_PUNCT_SOFT = " .'`\",:;~-_!+=*";
const RAMP_EXTENDED = ' ·.,:;~-≈=+*o◦○◌◎◇◈░▒▓◆●';
const RAMP_EXTENDED_SOFT = ' ·.,:;~-≈=+◦○◇░';
const RAMP_ALPHA = ' .i1ljtfrcvxznuosae23570469hkdbpqyZCXUOJLGQKPDRHEANMWB8';
const RAMP_ALPHA_SOFT = ' .i1ltfrcvxzuoae';
const RAMP_SCLERA_ASCII = " .',:;~-=+*o";
const RAMP_SCLERA_DENSE = " .',:;~-_i!+=*cvuo";
const RAMP_FULLCOLOR = " .'`\",:;~-=+*oxs#%@";

// ---------------------------------------------------------------------------
// Custom glyph ramp compiler with real offscreen-canvas ink-density measurement
// ---------------------------------------------------------------------------

export interface CompiledCustomRamp {
  ramp: string[];
  /** Non-space ordered glyphs from lightest to densest */
  glyphs: string[];
  hasSlash: boolean;
  hasBackslash: boolean;
  hasPipe: boolean;
  hasDash: boolean;
}

const inkCache = new Map<string, number>();
let measureCtx: CanvasRenderingContext2D | null | undefined;

function fallbackInk(ch: string): number {
  const order = " `.'·,^\":;-_~<>!i|l1/\\(){}[]?+r*tfjcxvunzsoae=023456789◇○△▽◈◆●░▒▓#%$&@MWBQ█";
  const idx = order.indexOf(ch);
  return idx >= 0 ? idx / order.length : 0.5;
}

function measureGlyphInk(ch: string): number {
  const cached = inkCache.get(ch);
  if (cached !== undefined) return cached;
  if (measureCtx === undefined) {
    if (typeof document !== 'undefined') {
      const c = document.createElement('canvas');
      c.width = 20;
      c.height = 28;
      measureCtx = c.getContext('2d', { willReadFrequently: true });
    } else {
      measureCtx = null;
    }
  }
  let score: number;
  if (measureCtx) {
    measureCtx.clearRect(0, 0, 20, 28);
    measureCtx.fillStyle = '#fff';
    measureCtx.font = '500 20px "JetBrains Mono", ui-monospace, monospace';
    measureCtx.textAlign = 'center';
    measureCtx.textBaseline = 'middle';
    measureCtx.fillText(ch, 10, 14);
    const data = measureCtx.getImageData(0, 0, 20, 28).data;
    let sum = 0;
    for (let i = 3; i < data.length; i += 4) sum += data[i];
    score = sum / (20 * 28 * 255);
  } else {
    score = fallbackInk(ch);
  }
  inkCache.set(ch, score);
  return score;
}

const rampCache = new Map<string, CompiledCustomRamp>();

export function compileCustomRamp(
  raw: string,
  autoSort: boolean,
  invert: boolean,
): CompiledCustomRamp {
  const key = `${autoSort ? 1 : 0}|${invert ? 1 : 0}|${raw}`;
  const hit = rampCache.get(key);
  if (hit) return hit;

  // Deduplicate printable non-whitespace code points (so "@ # $ %" works cleanly)
  const seen = new Set<string>();
  const chars: string[] = [];
  for (const ch of Array.from(raw)) {
    if (/\s/.test(ch)) continue;
    if (!seen.has(ch)) {
      seen.add(ch);
      chars.push(ch);
    }
  }
  if (chars.length === 0) {
    chars.push('.', ':', '-', '=', '+', '*', '#', '@');
  }

  if (autoSort && chars.length > 1) {
    chars.sort((a, b) => measureGlyphInk(a) - measureGlyphInk(b));
  }
  if (invert) {
    chars.reverse();
  }

  const compiled: CompiledCustomRamp = {
    ramp: [' ', ...chars],
    glyphs: chars,
    hasSlash: seen.has('/'),
    hasBackslash: seen.has('\\'),
    hasPipe: seen.has('|'),
    hasDash: seen.has('-') || seen.has('~') || seen.has('='),
  };
  if (rampCache.size > 48) rampCache.clear();
  rampCache.set(key, compiled);
  return compiled;
}

function pickDither(ramp: string, t: number, col: number, row: number): string {
  const n = ramp.length;
  const d = (bayer4(col, row) - 0.5) * (0.9 / n);
  return ramp[Math.floor(clamp(t + d, 0, 0.9999) * n)];
}

function pickDitherArr(ramp: string[], t: number, col: number, row: number): string {
  const n = ramp.length;
  const d = (bayer4(col, row) - 0.5) * (0.92 / n);
  return ramp[Math.floor(clamp(t + d, 0, 0.9999) * n)];
}

/** Oriented line glyph matching a tangent vector (dx, dy). */
function dirGlyph(dx: number, dy: number, lum: number, style: RenderModeId): string {
  const ax = Math.abs(dx);
  const ay = Math.abs(dy);
  if (style === 'alphanumeric') {
    if (ay > ax * 2.1) return lum > 0.72 ? 'H' : lum > 0.48 ? 'I' : lum > 0.24 ? 'l' : 'i';
    if (ax > ay * 2.1) return lum > 0.7 ? 'z' : lum > 0.4 ? 'c' : 'r';
    if (dx * dy > 0) return lum > 0.65 ? 'N' : lum > 0.35 ? 'v' : 'x';
    return lum > 0.65 ? 'Z' : lum > 0.35 ? 'y' : '7';
  }
  const punct = style === 'punctuation' || style === 'etching';
  if (ay > ax * 2.25) {
    if (style === 'extended') return lum > 0.7 ? '┃' : lum > 0.34 ? '│' : ':';
    if (lum > 0.78) return punct ? '#' : 'H';
    if (lum > 0.54) return punct ? '!' : 'I';
    if (lum > 0.22) return '|';
    return ':';
  }
  if (ax > ay * 2.25) {
    if (style === 'extended') return lum > 0.72 ? '━' : lum > 0.42 ? '─' : '~';
    if (lum > 0.78) return '=';
    if (lum > 0.5) return '~';
    if (lum > 0.2) return '-';
    return '.';
  }
  if (dx * dy > 0) {
    if (lum > 0.82) return punct ? '%' : 'X';
    return '\\';
  }
  if (lum > 0.82) return punct ? '%' : 'X';
  return '/';
}

/** Curved contour glyph along tangent (tx, ty) with outward normal (nx, ny). */
function contourGlyph(
  tx: number,
  ty: number,
  nx: number,
  ny: number,
  lum: number,
  style: RenderModeId,
): string {
  const ax = Math.abs(tx);
  const ay = Math.abs(ty);
  if (style === 'alphanumeric') {
    if (ay > ax * 2.0) return nx < -0.3 ? 'C' : nx > 0.3 ? 'D' : 'I';
    if (ax > ay * 2.2) return lum > 0.55 ? 'm' : 'n';
    return tx * ty > 0 ? 'V' : 'Y';
  }
  if (style === 'extended') {
    if (ay > ax * 2.1) return nx < -0.35 ? '(' : nx > 0.35 ? ')' : '│';
    if (ax > ay * 2.3) return lum > 0.58 ? '━' : '─';
    return tx * ty > 0 ? '\\' : '/';
  }
  if (ay > ax * 2.15) {
    if (nx < -0.35) return lum > 0.62 ? '{' : lum > 0.32 ? '(' : '<';
    if (nx > 0.35) return lum > 0.62 ? '}' : lum > 0.32 ? ')' : '>';
    return '|';
  }
  if (ax > ay * 2.35) {
    if (ny < -0.35) return lum > 0.66 ? '=' : lum > 0.36 ? '^' : '-';
    if (ny > 0.35) return lum > 0.66 ? '=' : '_';
    return '-';
  }
  return tx * ty > 0 ? '\\' : '/';
}

/**
 * Resolves the single terminal glyph for a cell from its anatomical region,
 * luminance, orientation, contour strength, and chosen RenderModeId.
 */
export function pickGlyph(
  style: RenderModeId,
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
  customRamp?: CompiledCustomRamp,
  customContours = true,
): string {
  const L = clamp(lum, 0, 1);
  if (region === CellRegion.Void) return ' ';

  // ---- Custom user-defined glyph set ----
  if (style === 'custom' && customRamp) {
    if (region === CellRegion.Pupil && L < 0.08) return ' ';
    if (region === CellRegion.Spore) return customRamp.glyphs[0];
    if (customContours && (region === CellRegion.Lash || region === CellRegion.Filament || region === CellRegion.Cilia || edgeMag > 0.72)) {
      const tx = region === CellRegion.Lash || region === CellRegion.Filament || region === CellRegion.Cilia ? dirX : -normY;
      const ty = region === CellRegion.Lash || region === CellRegion.Filament || region === CellRegion.Cilia ? dirY : normX;
      const ax = Math.abs(tx);
      const ay = Math.abs(ty);
      if (ay > ax * 2.1 && customRamp.hasPipe) return '|';
      if (ax > ay * 2.1 && customRamp.hasDash) return customRamp.glyphs.includes('-') ? '-' : '~';
      if (tx * ty > 0 && customRamp.hasBackslash) return '\\';
      if (tx * ty < 0 && customRamp.hasSlash) return '/';
    }
    if (customContours && region === CellRegion.Iris && contrast > 0.4 && L > 0.22 && L < 0.78) {
      const ax = Math.abs(dirX);
      const ay = Math.abs(dirY);
      if (ay > ax * 2.1 && customRamp.hasPipe) return '|';
      if (dirX * dirY > 0 && customRamp.hasBackslash) return '\\';
      if (dirX * dirY < 0 && customRamp.hasSlash) return '/';
    }
    const boosted =
      region === CellRegion.Catchlight
        ? clamp(0.75 + L * 0.25, 0, 1)
        : region === CellRegion.Lash
          ? clamp(0.45 + contrast * 0.52, 0.25, 0.98)
          : region === CellRegion.Sclera
            ? clamp(L * 0.84, 0.08, 0.84)
            : clamp(L * 0.94, 0.05, 0.98);
    return pickDitherArr(customRamp.ramp, boosted, col, row);
  }

  if (region === CellRegion.Spore) {
    if (style === 'extended') return L > 0.62 ? '✦' : L > 0.36 ? '·' : '.';
    if (style === 'alphanumeric') return L > 0.55 ? 'o' : 'i';
    return L > 0.68 ? '+' : L > 0.38 ? '*' : hash > 0.5 ? '.' : "'";
  }

  // Crisp bright corneal catchlight
  if (region === CellRegion.Catchlight) {
    if (style === 'extended') return L > 0.86 ? '✦' : L > 0.68 ? '◆' : L > 0.48 ? '◈' : '◇';
    if (style === 'alphanumeric') return L > 0.84 ? 'W' : L > 0.66 ? 'M' : L > 0.48 ? 'O' : 'o';
    if (style === 'etching') return L > 0.78 ? '#' : L > 0.52 ? '%' : L > 0.3 ? 'X' : '+';
    if (L > 0.82) return '@';
    if (L > 0.66) return '#';
    if (L > 0.5) return '%';
    if (L > 0.36) return '$';
    return '*';
  }

  // Glistening tear droplet & wet trail (sadness)
  if (region === CellRegion.Tear) {
    if (L > 0.84) return style === 'extended' ? '✦' : style === 'alphanumeric' ? 'O' : '@';
    if (L > 0.64) return style === 'extended' ? '◈' : style === 'punctuation' ? '*' : 'O';
    if (edgeMag > 0.5) {
      if (style === 'alphanumeric') return 'o';
      return normX < -0.25 ? '(' : normX > 0.25 ? ')' : 'o';
    }
    if (L > 0.42) return style === 'extended' ? '◦' : style === 'punctuation' ? ':' : 'o';
    if (L > 0.24) return style === 'alphanumeric' ? 'i' : '|';
    return hash > 0.5 ? ':' : '.';
  }

  // Wet tear meniscus & glowing lower waterline
  if (region === CellRegion.Meniscus) {
    if (style === 'extended') return L > 0.72 ? '◈' : L > 0.42 ? '≈' : '─';
    if (style === 'alphanumeric') return L > 0.65 ? 'o' : 'c';
    if (L > 0.78) return '*';
    if (L > 0.54) return '+';
    if (L > 0.32) return '=';
    return '~';
  }

  if (region === CellRegion.Waterline) {
    if (style === 'extended') return L > 0.6 ? '─' : '~';
    if (style === 'alphanumeric') return L > 0.6 ? 'e' : 'r';
    return L > 0.68 ? '=' : L > 0.42 ? '~' : '-';
  }

  // Human curved eyelashes (always crisp & oriented along tangent!)
  if (region === CellRegion.Lash) {
    const ax = Math.abs(dirX);
    const ay = Math.abs(dirY);
    if (contrast > 0.78 && style === 'fullcolor-ascii') {
      if (ax > ay * 2.2) return '=';
      if (ay > ax * 2.0) return '|';
      return dirX * dirY > 0 ? '\\' : '/';
    }
    if (style === 'alphanumeric') {
      if (ay > ax * 1.9) return contrast > 0.6 ? 'I' : 'l';
      if (ax > ay * 2.1) return contrast > 0.6 ? 'm' : 'r';
      return dirX * dirY > 0 ? 'V' : 'Y';
    }
    if (style === 'extended') {
      if (contrast < 0.26) return hash > 0.5 ? "'" : '·';
      if (ay > ax * 2.0) return contrast > 0.68 ? '┃' : '│';
      if (ax > ay * 2.2) return contrast > 0.68 ? '━' : '─';
      return dirX * dirY > 0 ? '\\' : '/';
    }
    if (contrast < 0.24) return ay > ax ? "'" : '`';
    if (ay > ax * 2.0) return contrast > 0.72 ? '!' : '|';
    if (ax > ay * 2.2) return contrast > 0.72 ? '=' : '-';
    return dirX * dirY > 0 ? '\\' : '/';
  }

  // Deep velvety pupil interior
  if (region === CellRegion.Pupil) {
    if (L < 0.085) return ' ';
    if (style === 'extended') return L > 0.24 ? '◦' : L > 0.13 ? '·' : ' ';
    if (style === 'alphanumeric') return L > 0.24 ? 'i' : ' ';
    if (L > 0.28) return ':';
    if (L > 0.15) return '.';
    return hash > 0.6 ? '`' : ' ';
  }

  // Pupillary ruff / crisp rim
  if (region === CellRegion.PupilRim) {
    if (edgeMag > 0.3) return contourGlyph(-normY, normX, normX, normY, L + 0.15, style);
    return style === 'extended' ? '◌' : style === 'alphanumeric' ? 'c' : L > 0.4 ? '!' : ':';
  }

  // Entity trailing bio-filaments & short sensory cilia
  if (region === CellRegion.Filament || region === CellRegion.Cilia) {
    if (L < 0.16) return hash > 0.5 ? '.' : "'";
    const ax = Math.abs(dirX);
    const ay = Math.abs(dirY);
    if (style === 'alphanumeric') return dirGlyph(dirX, dirY, L, style);
    if (L < 0.28) return ax > ay * 1.5 ? '~' : hash > 0.5 ? "'" : ',';
    if (ay > ax * 2.2) return style === 'extended' ? '│' : L > 0.64 ? '!' : '|';
    if (ax > ay * 2.2) return style === 'extended' ? '─' : L > 0.62 ? '~' : '-';
    return dirX * dirY > 0 ? '\\' : '/';
  }

  // Delicate branching scleral capillaries
  if (region === CellRegion.Vein) {
    if (style === 'extended') return contrast > 0.5 ? '∿' : '~';
    if (style === 'alphanumeric') return contrast > 0.5 ? 's' : 'r';
    const ax = Math.abs(dirX);
    const ay = Math.abs(dirY);
    if (contrast < 0.36) return ax > ay ? '-' : hash > 0.5 ? ',' : ';';
    if (ax > ay * 1.55) return '~';
    if (ay > ax * 2.2) return ':';
    return dirX * dirY > 0 ? '\\' : '/';
  }

  // Deep Fuchs crypt in iris
  if (region === CellRegion.Crypt) {
    if (style === 'extended') return L > 0.28 ? '◦' : '·';
    if (style === 'punctuation') return L > 0.35 ? ';' : L > 0.18 ? ':' : '.';
    if (style === 'alphanumeric') return L > 0.35 ? 'c' : 'i';
    return L > 0.42 ? 'o' : L > 0.2 ? ':' : '.';
  }

  // Bright iridophore fleck / anime iris micro-sparkle
  if (region === CellRegion.Fleck) {
    if (style === 'extended') return L > 0.72 ? '✦' : '¤';
    if (style === 'alphanumeric') return L > 0.7 ? 'O' : 'o';
    return L > 0.72 ? '*' : '+';
  }

  // Crisp anatomical contours (aperture lip, outer mantle rim, limbal ring, crease)
  if (edgeMag > 0.72) {
    if (style === 'etching') return dirGlyph(-normY, normX, L + 0.14, style);
    return contourGlyph(-normY, normX, normX, normY, L, style);
  }

  // Raised scalloped iris collarette
  if (region === CellRegion.Collarette) {
    if (style === 'extended') return L > 0.62 ? '◈' : '¤';
    if (style === 'etching') return L > 0.55 ? '#' : 'x';
    if (style === 'alphanumeric') return L > 0.65 ? 'X' : 'k';
    if (L > 0.78) return '#';
    if (L > 0.56) return '*';
    if (L > 0.36) return '+';
    return '=';
  }

  // Radial iris stroma fibres
  if (region === CellRegion.Iris) {
    if (style === 'etching') {
      if (L > 0.76) return '#';
      if (L > 0.58) return 'X';
      if (L > 0.34) return dirGlyph(dirX, dirY, L, style);
      return L > 0.16 ? ':' : '.';
    }
    if (style === 'alphanumeric') {
      if (contrast > 0.34 && L > 0.26 && L < 0.72) return dirGlyph(dirX, dirY, L, style);
      return pickDither(RAMP_ALPHA, L * 0.94, col, row);
    }
    if (style === 'extended') {
      if (L > 0.82) return '◆';
      if (L > 0.66) return contrast > 0.28 ? '◈' : '▒';
      if (L > 0.46) return contrast > 0.3 ? '◇' : dirGlyph(dirX, dirY, L, style);
      if (L > 0.22) return dirGlyph(dirX, dirY, L, style);
      return L > 0.1 ? '·' : '.';
    }
    if (style === 'punctuation') {
      if (L > 0.84) return '@';
      if (L > 0.68) return contrast > 0.24 ? '$' : '%';
      if (L > 0.52) return contrast > 0.22 ? '*' : '+';
      if (L > 0.22) return dirGlyph(dirX, dirY, L, style);
      return L > 0.1 ? ':' : '.';
    }
    if (style === 'dense') {
      if (contrast > 0.36 && L > 0.22 && L < 0.74) return dirGlyph(dirX, dirY, L, style);
      return pickDither(RAMP_DENSE, clamp(L * 0.96, 0.04, 0.96), col, row);
    }
    if (style === 'fullcolor-ascii') {
      if (L > 0.86) return '*';
      if (contrast > 0.26 && L > 0.2) return dirGlyph(dirX, dirY, L, 'ascii');
      return pickDither(RAMP_FULLCOLOR, clamp(L * 0.9, 0.06, 0.92), col, row);
    }
    // Classic ASCII
    if (L > 0.86) return '#';
    if (L > 0.72) return contrast > 0.18 ? '*' : '%';
    if (L > 0.54) return contrast > 0.28 ? '+' : dirGlyph(dirX, dirY, L, style);
    if (L > 0.2) return dirGlyph(dirX, dirY, L, style);
    if (L > 0.1) return ';';
    return '.';
  }

  // Dark limbal ring
  if (region === CellRegion.Limbus) {
    return edgeMag > 0.42
      ? contourGlyph(-normY, normX, normX, normY, L, style)
      : style === 'alphanumeric'
        ? 'o'
        : L > 0.34
          ? '='
          : ':';
  }

  // Medial caruncle (tear duct)
  if (region === CellRegion.Caruncle) {
    if (style === 'extended') return L > 0.55 ? '◦' : '·';
    if (style === 'alphanumeric') return L > 0.55 ? 'o' : 'c';
    return L > 0.65 ? '*' : L > 0.4 ? 'o' : ':';
  }

  // Wet curved ocular globe (sclera) — silky dithered, stays below catchlight density
  if (region === CellRegion.Sclera) {
    const sl = clamp(L * 0.9, 0, 0.92);
    if (style === 'etching') {
      const ld = clamp(sl + (bayer4(col, row) - 0.5) * 0.08, 0, 1);
      if (ld > 0.78) return 'x';
      if (ld > 0.56) return ((col + row) & 1) === 0 ? '/' : '-';
      if (ld > 0.34) return '-';
      if (ld > 0.18) return ':';
      return '.';
    }
    if (style === 'punctuation') return pickDither(RAMP_PUNCT_SOFT, sl, col, row);
    if (style === 'dense') return pickDither(RAMP_SCLERA_DENSE, sl, col, row);
    if (style === 'extended') return pickDither(RAMP_EXTENDED_SOFT, sl, col, row);
    if (style === 'alphanumeric') return pickDither(RAMP_ALPHA_SOFT, sl, col, row);
    if (style === 'fullcolor-ascii') return pickDither(" .'`.,:;~-=", sl * 0.85, col, row);
    return pickDither(RAMP_SCLERA_ASCII, sl, col, row);
  }

  // Wet specular mantle ridges / lid highlight
  if (region === CellRegion.MantleRidge) {
    if (style === 'extended') return L > 0.72 ? '◈' : L > 0.44 ? '◇' : '+';
    if (style === 'punctuation') return L > 0.8 ? '#' : L > 0.58 ? '%' : L > 0.38 ? '*' : '+';
    if (style === 'etching') return L > 0.68 ? '#' : L > 0.44 ? 'X' : '=';
    if (style === 'alphanumeric') return pickDither(RAMP_ALPHA, L * 0.9, col, row);
    if (L > 0.84) return '#';
    if (L > 0.64) return '*';
    if (L > 0.44) return '+';
    return '=';
  }

  if (region === CellRegion.Sulcus) {
    if (edgeMag > 0.42) return contourGlyph(-normY, normX, normX, normY, L + 0.1, style);
    if (style === 'etching') return L > 0.3 ? '=' : '-';
    if (style === 'alphanumeric') return L > 0.32 ? 'r' : 'i';
    return L > 0.42 ? '-' : L > 0.2 ? ':' : '.';
  }

  if (region === CellRegion.LidMargin) {
    if (edgeMag > 0.38) return contourGlyph(-normY, normX, normX, normY, L + 0.2, style);
    return style === 'extended' ? '━' : L > 0.52 ? '=' : L > 0.25 ? '~' : '-';
  }

  // General muscular mantle / human eyelid skin — silky ordered-dithered shading
  if (style === 'etching') {
    const ld = clamp(L + (bayer4(col, row) - 0.5) * 0.1, 0, 1);
    if (ld > 0.82) return '#';
    if (ld > 0.66) return 'X';
    if (ld > 0.5) return 'x';
    if (ld > 0.35) return (dirX * dirY >= 0 ? '\\' : '/');
    if (ld > 0.2) return ((col + row) & 1) === 0 ? '-' : '/';
    if (ld > 0.09) return ':';
    return ld > 0.03 ? '.' : ' ';
  }
  if (style === 'alphanumeric') return pickDither(RAMP_ALPHA, L * 0.86, col, row);
  if (style === 'extended') return pickDither(RAMP_EXTENDED, L * 0.82, col, row);
  if (style === 'punctuation') return pickDither(RAMP_PUNCT, L * 0.82, col, row);
  if (style === 'dense') return pickDither(RAMP_DENSE, L * 0.86, col, row);
  if (style === 'fullcolor-ascii') return pickDither(RAMP_FULLCOLOR, L * 0.8, col, row);
  return pickDither(RAMP_CLASSIC, L * 0.84, col, row);
}

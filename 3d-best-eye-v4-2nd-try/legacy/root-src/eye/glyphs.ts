import { bayer4, clamp } from './math';
import { CellRegion, type GlyphStyleId } from './types';

export interface GlyphStyleMeta {
  id: GlyphStyleId;
  label: string;
  en: string;
  pureAscii: boolean;
  desc: string;
  sample: string;
  preview: string[];
}

export const GLYPH_STYLES: Record<GlyphStyleId, GlyphStyleMeta> = {
  ascii: {
    id: 'ascii',
    label: 'классический ASCII',
    en: 'classic ASCII',
    pureAscii: true,
    desc: 'структурные контуры, волокна и светотень из чистого ASCII',
    sample: '.:-=+*#%@/|\\()',
    preview: [
      '  .,--==*==--,.  ',
      ' /:;\\|@#+|/:;\\ ',
      '< :--= ( ) =--: >',
      ' \\:;/|#*=|\\:; / ',
      "  '`--~~:~~--`'  ",
    ],
  },
  dense: {
    id: 'dense',
    label: 'плотный ASCII',
    en: 'dense ASCII',
    pureAscii: true,
    desc: '70-ступенчатая шкала плотности для фотореалистичных переходов',
    sample: '.:il!><~+rjxnuvX0O#MW&8%B@$',
    preview: [
      '  .,:;i!I!i;:,.  ',
      ' /rnv\\|B@M|/vnr\\ ',
      '( xnu={   }=unx )',
      ' \\rnv/|&%#|\\vnr/ ',
      '  `",:;~~~;:",`  ',
    ],
  },
  symbolic: {
    id: 'symbolic',
    label: 'спецсимволы',
    en: 'symbolic',
    pureAscii: true,
    desc: 'только знаки и пунктуация без единой буквы или цифры',
    sample: '.,:;~-_!/?|<>=+*&%$#@',
    preview: [
      '  .,~==+^+=~,.   ',
      ' {;:\\|@$%|/:;}   ',
      '< -=+[   ]+=- >  ',
      ' {;:/|%*#|\\:;}   ',
      "  '`~--:::--~`'  ",
    ],
  },
  geometric: {
    id: 'geometric',
    label: 'геометрический',
    en: 'geometric',
    pureAscii: false,
    desc: 'чёткие геометрические формы, углы и кристаллические грани',
    sample: '·:-=+<>^v/\\|oO◇◈△▽○●',
    preview: [
      '  ·-=△▲◇▲△=-·   ',
      ' /◇\\|◆●◈|/◇\\   ',
      '⟨◈-=[  ○  ]=-◈⟩ ',
      ' \\◇/|◈◇◆|\\◇/   ',
      '  ·-=▽▼◇▼▽=-·   ',
    ],
  },
  hybrid: {
    id: 'hybrid',
    label: 'смешанный',
    en: 'mixed organic',
    pureAscii: false,
    desc: 'ASCII-структура с тонкими органическими штрихами и волнами',
    sample: '·.:;~≈∿/\\|-+*#%@¤✦',
    preview: [
      '  ·.:~≈+≈~:.·   ',
      ' /≈\\|✦¤#¤|/≈\\  ',
      '( ∿-={   }=-∿ ) ',
      ' \\≈/|#*%#|\\≈/  ',
      '  ·.:~-:-~:.·   ',
    ],
  },
  etching: {
    id: 'etching',
    label: 'гравюра',
    en: 'copper etching',
    pureAscii: true,
    desc: 'перекрёстная штриховка как на анатомическом офорте',
    sample: ".,':;-_/\\|=+xX#%",
    preview: [
      '  ..--//\\\\--..  ',
      ' ///\\\\|##|//\\\\\\ ',
      '=///=[   ]=\\\\\\= ',
      ' \\\\\\//|XX|\\\\/// ',
      '  ..--\\\\//--..  ',
    ],
  },
  genome: {
    id: 'genome',
    label: 'геном · ACGT',
    en: 'bio-genome',
    pureAscii: true,
    desc: 'экспериментальный: радужка и ткани из кодонов ACGT и знаков',
    sample: '.:acgtACGT/\\|()#*@',
    preview: [
      '  .a:c-g+t-c:a.  ',
      ' /GT\\|@AC|/TG\\ ',
      '( acg=[ ]=gca ) ',
      ' \\TG/|#GT|\\GT/ ',
      '  .t:g-c:a-g:t.  ',
    ],
  },
  signal: {
    id: 'signal',
    label: 'сигнал · HEX',
    en: 'hex telemetry',
    pureAscii: true,
    desc: 'экспериментальный: шестнадцатеричный поток с живой формой',
    sample: '.:-0123456789ABCDEF#@',
    preview: [
      '  .01-3A+F4-10.  ',
      ' [7C\\|@F8|/C7] ',
      '< 4E9={ }=9E4 > ',
      ' [7C/|#B2|\\C7] ',
      '  .00-12:21-00.  ',
    ],
  },
};

export const GLYPH_STYLE_LIST = Object.values(GLYPH_STYLES);

// Visually homogeneous ink-density ramps (brackets & slashes are reserved for real contours/fibres!)
const RAMP_CLASSIC = " .,:;-~=+*ox#%&@$";
const RAMP_DENSE = " .'`\",:;!i~+_-^c*vnuxrjzoae=s#%&MWB8@$";
const RAMP_SYMBOLIC = " .'`^\",:;~-_!+*=^$%&@#";
// Sclera stays strictly lighter than catchlight density so only specular hits @/#
const RAMP_SCLERA_ASCII = " .',:;~-=+*o";
const RAMP_SCLERA_DENSE = " .',:;~-_i!+=*cvo";
const RAMP_GEOM = ' ·.:-=+*oO◇◈◆△▽○●';
const RAMP_HYBRID = ' ·.,:;~-≈=+*o#%$&@';
const RAMP_GENOME = ' .,:;acgt~-+*ACGT#%@';
const RAMP_SIGNAL = ' .,:;-0123456789=+*ABCDEF#@';

/** Ordered Bayer-dithered ramp lookup to eliminate flat posterized ASCII stripes. */
function pickDither(ramp: string, t: number, col: number, row: number): string {
  const n = ramp.length;
  const d = (bayer4(col, row) - 0.5) * (0.92 / n);
  return ramp[Math.floor(clamp(t + d, 0, 0.9999) * n)];
}

/** Oriented line glyph matching a tangent vector (dx, dy) in screen/world space. */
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

/** Curved contour glyph along tangent (tx, ty) with outward normal hint (nx, ny). */
function contourGlyph(tx: number, ty: number, nx: number, ny: number, lum: number, style: GlyphStyleId): string {
  const ax = Math.abs(tx);
  const ay = Math.abs(ty);
  if (style === 'geometric') {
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

/**
 * Resolves the single terminal character for a cell from its anatomical
 * region, luminance, orientation, contour strength, and chosen GlyphStyleId.
 *
 * Notice this is never random noise: characters carry structural edges,
 * fibre directions, concentric fold ridges, veins, crypts, and specular peaks.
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
): string {
  const L = clamp(lum, 0, 1);

  if (region === CellRegion.Void) return ' ';
  if (region === CellRegion.Spore) {
    if (style === 'geometric') return L > 0.55 ? '+' : '·';
    if (style === 'signal') return L > 0.6 ? '0' : '.';
    if (style === 'genome') return hash > 0.5 ? '.' : ':';
    return L > 0.68 ? '+' : L > 0.38 ? '*' : hash > 0.5 ? '.' : "'";
  }

  // Crisp bright corneal catchlight
  if (region === CellRegion.Catchlight) {
    if (style === 'geometric') return L > 0.84 ? '◆' : L > 0.6 ? '◈' : L > 0.38 ? '+' : '·';
    if (style === 'hybrid') return L > 0.86 ? '✦' : L > 0.66 ? '@' : L > 0.45 ? '#' : '*';
    if (style === 'etching') return L > 0.78 ? '#' : L > 0.52 ? '%' : L > 0.3 ? 'X' : '+';
    if (L > 0.84) return '@';
    if (L > 0.68) return '#';
    if (L > 0.52) return '%';
    if (L > 0.38) return '$';
    return '*';
  }

  // Wet tear meniscus along lower hood margin
  if (region === CellRegion.Meniscus) {
    if (style === 'geometric') return L > 0.65 ? '◇' : '=';
    if (L > 0.78) return '*';
    if (L > 0.54) return '+';
    if (L > 0.32) return '=';
    return '~';
  }

  // Deep velvety pupil interior — keep it quiet so the abyss holds the eye
  if (region === CellRegion.Pupil) {
    if (L < 0.065) return ' ';
    if (style === 'geometric') return L > 0.22 ? '○' : L > 0.12 ? '·' : ' ';
    if (style === 'signal') return L > 0.2 ? '0' : '.';
    if (style === 'genome') return L > 0.2 ? 'a' : '.';
    if (L > 0.28) return ':';
    if (L > 0.14) return '.';
    return hash > 0.55 ? '`' : ' ';
  }

  // Serrated pupillary ruff rim
  if (region === CellRegion.PupilRim) {
    if (edgeMag > 0.3) return contourGlyph(-normY, normX, normX, normY, L + 0.15, style);
    return style === 'geometric' ? '◈' : L > 0.4 ? '!' : ':';
  }

  // Translucent nictitating membrane veil
  if (region === CellRegion.Membrane) {
    if (edgeMag > 0.48) return dirAscii(dirX, dirY, L + 0.2, true);
    if (style === 'geometric') return L > 0.6 ? '◇' : L > 0.35 ? '/' : ':';
    if (style === 'hybrid') return L > 0.58 ? '≈' : L > 0.35 ? '/' : '~';
    if (L > 0.72) return '%';
    if (L > 0.52) return '/';
    if (L > 0.32) return ';';
    if (L > 0.16) return ':';
    return '.';
  }

  // Trailing bio-filaments & short sensory cilia
  if (region === CellRegion.Filament || region === CellRegion.Cilia) {
    if (L < 0.14) return hash > 0.5 ? '.' : "'";
    const ax = Math.abs(dirX);
    const ay = Math.abs(dirY);
    if (style === 'geometric') {
      if (ay > ax * 2.1) return '|';
      if (ax > ay * 2.1) return '-';
      return dirX * dirY > 0 ? '\\' : '/';
    }
    if (L < 0.28) return ax > ay * 1.5 ? '~' : hash > 0.5 ? "'" : ',';
    if (ay > ax * 2.2) return L > 0.64 ? '!' : '|';
    if (ax > ay * 2.2) return L > 0.62 ? '~' : '-';
    return dirX * dirY > 0 ? '\\' : '/';
  }

  // Delicate branching choroidal/scleral capillaries (never blocky letters)
  if (region === CellRegion.Vein) {
    if (style === 'hybrid') return contrast > 0.55 ? '∿' : '~';
    const ax = Math.abs(dirX);
    const ay = Math.abs(dirY);
    if (contrast < 0.36) return ax > ay ? '-' : hash > 0.5 ? ',' : ';';
    if (ax > ay * 1.55) return '~';
    if (ay > ax * 2.2) return ':';
    return dirX * dirY > 0 ? '\\' : '/';
  }

  // Deep cavernous Fuchs crypt in iris
  if (region === CellRegion.Crypt) {
    if (style === 'geometric') return L < 0.16 ? '·' : 'o';
    if (L < 0.14) return ' ';
    if (L < 0.28) return '.';
    return style === 'symbolic' ? ':' : hash > 0.5 ? 'o' : ':';
  }

  // Bright iridophore fleck in iris
  if (region === CellRegion.Fleck) {
    if (style === 'geometric') return L > 0.65 ? '◆' : '◇';
    if (style === 'hybrid') return L > 0.72 ? '¤' : '*';
    if (style === 'genome') return 'G';
    if (style === 'signal') return 'F';
    return L > 0.72 ? '*' : '+';
  }

  // Crisp single-cell anatomical contours (aperture lip, outer mantle rim, limbal ring)
  if (edgeMag > 0.72) {
    if (style === 'etching') return dirAscii(-normY, normX, L + 0.12, true);
    if (style === 'signal' && hash > 0.6) return L > 0.5 ? '#' : '0';
    return contourGlyph(-normY, normX, normX, normY, L, style);
  }

  // Raised scalloped iris collarette
  if (region === CellRegion.Collarette) {
    if (style === 'geometric') return L > 0.6 ? '◈' : '◇';
    if (style === 'hybrid') return L > 0.62 ? '¤' : '*';
    if (style === 'etching') return L > 0.55 ? '#' : 'x';
    if (style === 'genome') return 'C';
    if (style === 'signal') return L > 0.6 ? 'E' : 'A';
    if (L > 0.78) return '#';
    if (L > 0.56) return '*';
    if (L > 0.36) return '+';
    return '=';
  }

  // Radial iris stroma fibres
  if (region === CellRegion.Iris) {
    if (style === 'etching') {
      if (L > 0.74) return '#';
      if (L > 0.56) return 'X';
      if (L > 0.38) return dirAscii(dirX, dirY, L, true);
      return L > 0.18 ? ':' : '.';
    }
    if (style === 'genome') {
      const bases = 'ACGT';
      const idx = (Math.abs(col * 3 + row * 5 + Math.floor(contrast * 11)) | 0) & 3;
      if (L > 0.76) return bases[idx];
      if (L > 0.44) return contrast > 0.32 ? bases[idx].toLowerCase() : dirAscii(dirX, dirY, L, true);
      return L > 0.2 ? ':' : '.';
    }
    if (style === 'signal') {
      const hex = '0123456789ABCDEF';
      const idx = Math.floor(clamp(L * 0.8 + contrast * 0.25, 0, 0.99) * 16);
      return L > 0.34 ? hex[idx] : L > 0.16 ? ':' : '.';
    }
    if (style === 'geometric') {
      if (L > 0.78) return '◆';
      if (L > 0.58) return contrast > 0.3 ? '◇' : '+';
      if (L > 0.28) return dirAscii(dirX, dirY, L, true);
      return '·';
    }
    if (style === 'symbolic') {
      if (L > 0.84) return '@';
      if (L > 0.7) return contrast > 0.25 ? '$' : '%';
      if (L > 0.54) return contrast > 0.2 ? '*' : '+';
      if (L > 0.24) return dirAscii(dirX, dirY, L, true);
      return L > 0.12 ? ':' : '.';
    }
    if (style === 'dense') {
      if (contrast > 0.34 && L > 0.24 && L < 0.76) return dirAscii(dirX, dirY, L, false);
      return pickDither(RAMP_DENSE, L * 0.9 + 0.08, col, row);
    }
    // classic ascii & hybrid: purposeful radial directional strokes blended with luminance
    if (L > 0.88) return '#';
    if (L > 0.74) return contrast > 0.18 ? '*' : '%';
    if (L > 0.56) return contrast > 0.3 ? '+' : dirAscii(dirX, dirY, L, true);
    if (L > 0.22) return dirAscii(dirX, dirY, L, true);
    if (L > 0.12) return ';';
    return '.';
  }

  // Dark limbal ring
  if (region === CellRegion.Limbus) {
    return edgeMag > 0.42 ? contourGlyph(-normY, normX, normX, normY, L, style) : L > 0.34 ? '=' : ':';
  }

  // Wet curved ocular globe (sclera) — silky dithered ramp, never saturates into @/#
  if (region === CellRegion.Sclera) {
    const sl = clamp(L * 0.9, 0, 0.92);
    if (style === 'etching') {
      const diag = ((col + row) & 1) === 0 ? '/' : '-';
      if (sl > 0.72) return 'x';
      if (sl > 0.48) return diag;
      if (sl > 0.26) return ':';
      return '.';
    }
    if (style === 'symbolic') return pickDither(RAMP_SCLERA_ASCII, sl, col, row);
    if (style === 'dense') return pickDither(RAMP_SCLERA_DENSE, sl, col, row);
    if (style === 'geometric') return pickDither(' ·.:-=+oO', sl, col, row);
    if (style === 'hybrid') return pickDither(' ·.,:;~-=+*o', sl, col, row);
    if (style === 'genome') return pickDither(' .,:;acgt~=+', sl, col, row);
    if (style === 'signal') return pickDither(' .,:;012468A', sl, col, row);
    return pickDither(RAMP_SCLERA_ASCII, sl, col, row);
  }

  // Muscular mantle wet specular ridges (softly capped so only the cornea hits bright @)
  if (region === CellRegion.MantleRidge) {
    if (style === 'geometric') return L > 0.72 ? '◈' : L > 0.44 ? '◇' : '+';
    if (style === 'symbolic') return L > 0.8 ? '#' : L > 0.58 ? '%' : L > 0.38 ? '*' : '+';
    if (style === 'etching') return L > 0.68 ? '#' : L > 0.44 ? 'X' : '=';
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

  // General muscular mantle / lid surface — silky ordered-dithered ASCII shading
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
  if (style === 'genome') return pickDither(RAMP_GENOME, L * 0.88, col, row);
  if (style === 'signal') return pickDither(RAMP_SIGNAL, L * 0.88, col, row);
  if (style === 'geometric') return pickDither(RAMP_GEOM, L * 0.82, col, row);
  if (style === 'hybrid') return pickDither(RAMP_HYBRID, L * 0.84, col, row);
  if (style === 'symbolic') return pickDither(RAMP_SYMBOLIC, L * 0.82, col, row);
  if (style === 'dense') return pickDither(RAMP_DENSE, L * 0.84, col, row);
  return pickDither(RAMP_CLASSIC, L * 0.84, col, row);
}

import {
  apertureAt,
  CILIA,
  CRYPTS,
  FEMININE_LASHES,
  FILAMENTS,
  FLECKS,
  getBaseIrisRadius,
  getIrisCenterYOffset,
  humanPeriorbitalAlpha,
  IRIS_D,
  JEWEL_SPARKS,
  mantleOuterRadius,
  MASCULINE_LASHES,
  PAPILLAE,
  pupilField,
  SPORES,
  VEINS,
  type ApertureSlice,
} from './anatomy';
import { BACKDROPS, IRISES, LASH_COLORS, ORGANISMS, SKINS } from './config';
import { compileCustomRamp, pickGlyph, type CompiledCustomRamp } from './glyphs';
import { clamp, fbm2, gauss, h2, hash2, lerp, sstep } from './math';
import { ansiCode, applyColorGrade, resolveBackdropRGB, transformColor } from './palettes';
import {
  CellRegion,
  type AnatomyId,
  type AnatomyParams,
  type ColorModeId,
  type EyeConfig,
  type EyePose,
  type IrisPalette,
  type LashColorMeta,
  type MutableRGB,
  type OrganismPalette,
  type RenderView,
  type RGB,
  type SkinPalette,
} from './types';

// Key light (upper-left-front) and subtle cool rim light (lower-right-back)
const LIGHT = (() => {
  const v = [-0.5, -0.58, 0.78];
  const l = Math.hypot(...v);
  return [v[0] / l, v[1] / l, v[2] / l] as const;
})();
const HALF = (() => {
  const v = [LIGHT[0], LIGHT[1], LIGHT[2] + 1];
  const l = Math.hypot(...v);
  return [v[0] / l, v[1] / l, v[2] / l] as const;
})();
const RIM = (() => {
  const v = [0.64, 0.56, 0.24];
  const l = Math.hypot(...v);
  return [v[0] / l, v[1] / l, v[2] / l] as const;
})();

const C_WHITE: RGB = [255, 253, 248];
const C_WARM_HI: RGB = [255, 238, 210];
const C_SKY_VEIL: RGB = [198, 218, 252];
const C_FILL: RGB = [178, 210, 236];
const C_TEAR_TINT: RGB = [208, 232, 252];
const C_PUPIL: RGB = [5, 6, 9];
const C_RUFF: RGB = [34, 26, 28];

const MANTLE_LUT_N = 256;
const TAU = Math.PI * 2;

interface ShadedSample {
  r: number;
  g: number;
  b: number;
  /** Underlying surface RGB & alpha before dark lash overlay (used for crisp ASCII dual-tone) */
  underR: number;
  underG: number;
  underB: number;
  underAlpha: number;
  alpha: number;
  reg: CellRegion;
  lum: number;
  edgeMag: number;
  dirX: number;
  dirY: number;
  normX: number;
  normY: number;
  contrast: number;
  bgFactor: number;
  fgBoost: number;
  isBody: boolean;
  needsAA: boolean;
}

function makeSample(): ShadedSample {
  return {
    r: 0,
    g: 0,
    b: 0,
    underR: 0,
    underG: 0,
    underB: 0,
    underAlpha: 0,
    alpha: 0,
    reg: CellRegion.Void,
    lum: 0,
    edgeMag: 0,
    dirX: 1,
    dirY: 0,
    normX: 0,
    normY: 0,
    contrast: 0,
    bgFactor: 0,
    fgBoost: 1,
    isBody: false,
    needsAA: false,
  };
}

interface ShadeContext {
  pose: EyePose;
  config: EyeConfig;
  anatomy: AnatomyId;
  params: AnatomyParams;
  iris: IrisPalette;
  org: OrganismPalette;
  skin: SkinPalette;
  lash: LashColorMeta;
  voidBg: RGB;
  haloBg: RGB | null;
  f: readonly [number, number, number];
  rAx: readonly [number, number, number];
  dAx: readonly [number, number, number];
  irisR: number;
  irisOval: number;
  irisOffY: number;
  edgeBand: number;
  cellWorldY: number;
  reflections: number;
  detail: number;
  isPixel: boolean;
  hasTears: boolean;
}

export class EyeRenderer {
  cols = 0;
  rows = 0;
  lastIsPixel = false;

  // ASCII engine buffers
  chars: string[] = [];
  region = new Uint8Array(0);
  fg = new Uint8ClampedArray(0);
  bg = new Uint8ClampedArray(0);
  hasBg = new Uint8Array(0);

  // Standalone Pixel RGB engine buffers (pixH = rows * 2 in halfblock mode, or HD square grid)
  pixW = 0;
  pixH = 0;
  pixRGB = new Uint8ClampedArray(0);
  pixAlpha = new Uint8Array(0); // 0 = pure backdrop, 1 = rendered
  pixRegion = new Uint8Array(0);

  // Shared overlay rasterization grid (matches active engine's resolution)
  private ovW = 0;
  private ovH = 0;
  private strandCov = new Float32Array(0);
  private strandDX = new Float32Array(0);
  private strandDY = new Float32Array(0);
  private strandTip = new Float32Array(0); // 0 = root, 1 = tip (for lash sheen)
  private strandKind = new Uint8Array(0); // 1 = cilia, 2 = filament, 3 = lash
  private veinCov = new Float32Array(0);
  private veinDX = new Float32Array(0);
  private veinDY = new Float32Array(0);
  private sporeCov = new Float32Array(0);

  // Static per-cell hash cache (ASCII)
  private cellHash = new Float32Array(0);
  private mantleLut = new Float32Array(MANTLE_LUT_N);
  private papillaX = new Float32Array(PAPILLAE.length);
  private papillaY = new Float32Array(PAPILLAE.length);

  // Reusable offscreen canvases for ultra-fast, seam-free ImageData blits
  private bgCanvas: HTMLCanvasElement | null = null;
  private bgCtx: CanvasRenderingContext2D | null = null;
  private bgImg: ImageData | null = null;

  private pixCanvas: HTMLCanvasElement | null = null;
  private pixCtx: CanvasRenderingContext2D | null = null;
  private pixImg: ImageData | null = null;

  // Previous ANSI frame for diff streaming
  private prevANSI: string[] | null = null;

  // Reusable scratch structs (zero per-pixel GC)
  private sMain = makeSample();
  private sSub = makeSample();
  private tmpFg: MutableRGB = [0, 0, 0];
  private tmpBg: MutableRGB = [0, 0, 0];
  private tmpGrade: MutableRGB = [0, 0, 0];

  private scale = 280;
  private cx = 0;
  private cy = 0;
  private ox = 0;
  private oy = 0;
  private pixStepX = 4;
  private pixStepY = 4;
  private pixOx = 0;
  private pixOy = 0;
  private lastVoidBg: RGB = [6, 7, 9];

  private ensureAscii(cols: number, rows: number) {
    if (cols === this.cols && rows === this.rows && this.chars.length === cols * rows) return;
    this.cols = cols;
    this.rows = rows;
    const n = cols * rows;
    this.chars = new Array<string>(n).fill(' ');
    this.region = new Uint8Array(n);
    this.fg = new Uint8ClampedArray(n * 3);
    this.bg = new Uint8ClampedArray(n * 3);
    this.hasBg = new Uint8Array(n);
    this.cellHash = new Float32Array(n);
    this.prevANSI = null;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        this.cellHash[r * cols + c] = hash2(c * 3 + 11, r * 7 + 5);
      }
    }
    if (typeof document !== 'undefined') {
      if (!this.bgCanvas) {
        this.bgCanvas = document.createElement('canvas');
        this.bgCtx = this.bgCanvas.getContext('2d');
      }
      this.bgCanvas.width = cols;
      this.bgCanvas.height = rows;
      this.bgImg = this.bgCtx ? this.bgCtx.createImageData(cols, rows) : null;
    }
  }

  private ensurePixel(pw: number, ph: number) {
    if (pw === this.pixW && ph === this.pixH && this.pixRGB.length === pw * ph * 3) return;
    this.pixW = pw;
    this.pixH = ph;
    const n = pw * ph;
    this.pixRGB = new Uint8ClampedArray(n * 3);
    this.pixAlpha = new Uint8Array(n);
    this.pixRegion = new Uint8Array(n);
    this.prevANSI = null;
    if (typeof document !== 'undefined') {
      if (!this.pixCanvas) {
        this.pixCanvas = document.createElement('canvas');
        this.pixCtx = this.pixCanvas.getContext('2d');
      }
      this.pixCanvas.width = pw;
      this.pixCanvas.height = ph;
      this.pixImg = this.pixCtx ? this.pixCtx.createImageData(pw, ph) : null;
    }
  }

  private ensureOverlay(w: number, h: number) {
    if (w !== this.ovW || h !== this.ovH) {
      this.ovW = w;
      this.ovH = h;
      const n = w * h;
      this.strandCov = new Float32Array(n);
      this.strandDX = new Float32Array(n);
      this.strandDY = new Float32Array(n);
      this.strandTip = new Float32Array(n);
      this.strandKind = new Uint8Array(n);
      this.veinCov = new Float32Array(n);
      this.veinDX = new Float32Array(n);
      this.veinDY = new Float32Array(n);
      this.sporeCov = new Float32Array(n);
    } else {
      this.strandCov.fill(0);
      this.strandDX.fill(0);
      this.strandDY.fill(0);
      this.strandTip.fill(0);
      this.strandKind.fill(0);
      this.veinCov.fill(0);
      this.veinDX.fill(0);
      this.veinDY.fill(0);
      this.sporeCov.fill(0);
    }
  }

  private sampleMantleR(theta: number): number {
    let t = theta / TAU;
    t -= Math.floor(t);
    const f = t * MANTLE_LUT_N;
    const i0 = Math.floor(f) & (MANTLE_LUT_N - 1);
    const i1 = (i0 + 1) & (MANTLE_LUT_N - 1);
    return lerp(this.mantleLut[i0], this.mantleLut[i1], f - Math.floor(f));
  }

  private backdropAt(x: number, y: number, voidBg: RGB, halo: RGB | null, out: MutableRGB) {
    if (!halo) {
      out[0] = voidBg[0];
      out[1] = voidBg[1];
      out[2] = voidBg[2];
      return;
    }
    const d = h2(x / 2.35, y / 1.48);
    const k = Math.exp(-d * d * 1.15);
    out[0] = lerp(voidBg[0], halo[0], k);
    out[1] = lerp(voidBg[1], halo[1], k);
    out[2] = lerp(voidBg[2], halo[2], k);
  }

  /**
   * Rasterizes 3D scleral veins, Entity cilia/filaments, Human curved tapered
   * eyelashes + outer wing, and ambient spores onto the active grid.
   */
  private rasterise(
    sc: ShadeContext,
    gw: number,
    gh: number,
    ox: number,
    oy: number,
    stepX: number,
    stepY: number,
  ) {
    this.ensureOverlay(gw, gh);
    const { pose, config, anatomy, params, f, rAx, dAx } = sc;
    const isEntity = anatomy === 'entity';
    const isFem = anatomy === 'feminine';
    const scale = this.scale;
    const cx = this.cx;
    const cy = this.cy;
    const invSX = 1 / stepX;
    const invSY = 1 / stepY;

    if (isEntity) {
      for (let i = 0; i < MANTLE_LUT_N; i++) {
        this.mantleLut[i] = mantleOuterRadius((i / MANTLE_LUT_N) * TAU, pose, params);
      }
      for (let i = 0; i < PAPILLAE.length; i++) {
        const pa = PAPILLAE[i];
        const mr = this.sampleMantleR(pa.theta) * pa.u;
        this.papillaX[i] = Math.cos(pa.theta) * mr;
        this.papillaY[i] = Math.sin(pa.theta) * mr;
      }
    }

    // 1. 3D branching scleral capillaries rotated with eyeball
    const veinMul = params.veinAmount * (0.35 + 0.65 * sc.detail);
    const veinBase = isEntity ? 0.2 : isFem ? 0.1 : 0.15;
    // In rage (high veinFlush), capillaries flare even when base veinAmount is modest
    const veinStrength = (veinBase * veinMul + pose.profile.veinFlush * (0.48 + 0.36 * Math.max(0.4, veinMul)));
    if (pose.lid > 0.04 && veinStrength > 0.02) {
      const yOff = sc.irisOffY;
      for (const v of VEINS) {
        let prevX = 0;
        let prevY = 0;
        let hasPrev = false;
        for (const [lx, ly] of v.pts) {
          const z = Math.sqrt(Math.max(0.02, 1.24 * 1.24 - lx * lx - ly * ly));
          const wx = rAx[0] * lx + dAx[0] * ly + f[0] * z;
          const wy = rAx[1] * lx + dAx[1] * ly + f[1] * z + yOff;
          if (hasPrev) {
            const dx = wx - prevX;
            const dy = wy - prevY;
            const steps = sc.isPixel ? 9 : 6;
            for (let s = 0; s <= steps; s++) {
              const t = s / steps;
              const x = lerp(prevX, wx, t);
              const y = lerp(prevY, wy, t);
              const fc = (cx + x * scale - ox) * invSX - 0.5;
              const fr = (cy + y * scale - oy) * invSY - 0.5;
              if (sc.isPixel) {
                const c0 = Math.floor(fc);
                const r0 = Math.floor(fr);
                const fx = fc - c0;
                const fy = fr - r0;
                const val = v.w * veinStrength * 0.34;
                for (let ry = 0; ry <= 1; ry++) {
                  const rr = r0 + ry;
                  if (rr < 0 || rr >= gh) continue;
                  const wy2 = ry === 0 ? 1 - fy : fy;
                  for (let rx = 0; rx <= 1; rx++) {
                    const cc = c0 + rx;
                    if (cc < 0 || cc >= gw) continue;
                    const idx = rr * gw + cc;
                    const w = val * wy2 * (rx === 0 ? 1 - fx : fx);
                    if (w > 0.004) {
                      this.veinCov[idx] = Math.min(1.4, this.veinCov[idx] + w);
                    }
                  }
                }
              } else {
                const c = Math.round(fc);
                const r = Math.round(fr);
                if (c >= 0 && r >= 0 && c < gw && r < gh) {
                  const idx = r * gw + c;
                  this.veinCov[idx] += v.w * veinStrength * 0.38;
                  this.veinDX[idx] += dx * 20;
                  this.veinDY[idx] += dy * 20;
                }
              }
            }
          }
          prevX = wx;
          prevY = wy;
          hasPrev = true;
        }
      }
    }

    const stampSoft = (
      x: number,
      y: number,
      radiusWorld: number,
      a: number,
      dx: number,
      dy: number,
      kind: number,
      tip: number,
    ) => {
      const fc = (cx + x * scale - ox) * invSX - 0.5;
      const fr = (cy + y * scale - oy) * invSY - 0.5;
      if (!sc.isPixel) {
        const c = Math.round(fc);
        const r = Math.round(fr);
        if (c < 0 || r < 0 || c >= gw || r >= gh) return;
        const idx = r * gw + c;
        if (a > this.strandCov[idx]) {
          this.strandCov[idx] = a;
          this.strandDX[idx] = dx * 30;
          this.strandDY[idx] = dy * 30;
          this.strandKind[idx] = kind;
          this.strandTip[idx] = tip;
        }
        return;
      }
      // Smooth anti-aliased disk stamp for silky curved tapered eyelashes & filaments in Pixel RGB
      const rawRadPx = (radiusWorld * scale) * invSX;
      const thinAtten = rawRadPx < 0.42 ? clamp(rawRadPx / 0.42, 0.28, 1) : 1;
      const radPx = Math.max(0.34, rawRadPx);
      const reach = radPx + 0.85;
      const cMin = Math.max(0, Math.floor(fc - reach));
      const cMax = Math.min(gw - 1, Math.ceil(fc + reach));
      const rMin = Math.max(0, Math.floor(fr - reach));
      const rMax = Math.min(gh - 1, Math.ceil(fr + reach));
      const aspect = stepY / stepX;
      for (let r = rMin; r <= rMax; r++) {
        const py = (r - fr) * aspect;
        const rowOff = r * gw;
        for (let c = cMin; c <= cMax; c++) {
          const px = c - fc;
          const dist = Math.sqrt(px * px + py * py);
          if (dist >= reach) continue;
          const cov = clamp(1 - sstep(Math.max(0, radPx - 0.5), radPx + 0.58, dist), 0, 1) * a * thinAtten;
          const idx = rowOff + c;
          if (cov > this.strandCov[idx]) {
            this.strandCov[idx] = cov;
            this.strandDX[idx] = dx * 30;
            this.strandDY[idx] = dy * 30;
            this.strandKind[idx] = kind;
            this.strandTip[idx] = tip;
          }
        }
      }
    };

    const t = pose.time;

    if (isEntity && config.showFilaments) {
      // 2a. Entity radial cilia & trailing bio-filaments
      const flare = clamp(pose.profile.ciliaFlare, 0, 1.35);
      const fLen = clamp(params.filamentLength, 0.25, 1.65);
      const inertX = clamp(-pose.velYaw * 0.04, -0.14, 0.14);
      const inertY = clamp(-pose.velPitch * 0.04, -0.12, 0.12);

      for (const ci of CILIA) {
        const mr = this.sampleMantleR(ci.theta);
        const ca = Math.cos(ci.theta);
        const sa = Math.sin(ci.theta);
        const rx = ca * mr * 0.97;
        const ry = sa * mr * 0.97;
        const L = ci.len * (0.72 + flare * 0.68) * fLen;
        const sway = Math.sin(t * (1.2 + flare * 1.4) + ci.theta * 7) * 0.14;
        const dirA = ci.theta + ci.bend * (1.0 - flare * 0.45) + sway;
        const ux = Math.cos(dirA);
        const uy = Math.sin(dirA);
        const steps = sc.isPixel ? 14 : 10;
        let px = rx;
        let py = ry;
        for (let s = 1; s <= steps; s++) {
          const u = s / steps;
          const bend = u * u * ci.bend * 0.045;
          const x = rx + ux * L * u - sa * bend + inertX * u * 0.28;
          const y = ry + uy * L * u + ca * bend + inertY * u * 0.28;
          const a = ci.weight * (1 - u * 0.78);
          stampSoft(x, y, 0.008 * (1 - u * 0.6), a, x - px, y - py, 1, u);
          px = x;
          py = y;
        }
      }

      for (const fi of FILAMENTS) {
        const mr = this.sampleMantleR(fi.theta) * 0.98;
        const ca = Math.cos(fi.theta);
        const sa = Math.sin(fi.theta);
        const rx = ca * mr;
        const ry = sa * mr;
        const L = fi.len * (0.85 + flare * 0.4 + pose.breath * 0.05) * fLen;
        const steps = sc.isPixel ? 38 : 26;
        let px = rx;
        let py = ry;
        for (let s = 1; s <= steps; s++) {
          const u = s / steps;
          const wave = Math.sin(t * fi.freq + fi.phase - u * 3.6) * (0.04 + u * 0.085);
          const arc = fi.curve * u * u * 0.26;
          const perp = wave + arc;
          const x = rx + ca * L * u - sa * perp + inertX * u * u * 1.05;
          const y = ry + sa * L * u + ca * perp + inertY * u * u * 1.05;
          const a = fi.weight * Math.pow(1 - u * 0.88, 1.05);
          stampSoft(x, y, 0.01 * (1 - u * 0.65), a, x - px, y - py, 2, u);
          px = x;
          py = y;
        }
      }
    } else if (!isEntity) {
      // 2b. Human curved tapered 3D eyelashes + graceful outer-corner lashline wing
      const lashes = isFem ? FEMININE_LASHES : MASCULINE_LASHES;
      const lenMul = clamp(params.lashLength, 0, 1.7);
      const densMul = clamp(params.lashDensity, 0, 1.5) * (0.55 + 0.45 * sc.detail);
      const curlMul = clamp(params.lashCurl, 0.25, 1.7);
      const lowMul = clamp(params.lowerLashes, 0, 1.6);
      const lid = clamp(pose.lid, 0, 1);

      const refAp = apertureAt(0, pose, anatomy, params);
      const span = refAp.rightX - refAp.leftX;

      // Sleek tapered outer-corner wing continuing seamlessly from upper lashline
      const wing = clamp(params.wingLength, 0, 1.6) * (isFem ? 1.0 : 0.45);
      if (wing > 0.04 && params.lashLine > 0.05) {
        const startX = refAp.leftX + span * 0.84;
        const startAp = apertureAt(startX, pose, anatomy, params);
        const endCornerX = refAp.rightX;
        const endCornerAp = apertureAt(endCornerX - 0.008, pose, anatomy, params);
        const wLen = (isFem ? 0.29 : 0.12) * wing;
        // Pivots gracefully with the closed eyelid (seamless crescent when asleep!)
        const liftY = lerp(0.015, isFem ? -0.155 : -0.04, Math.pow(lid, 0.78)) * wing;
        const p0x = startX;
        const p0y = startAp.upper - startAp.lashLineW * 0.42;
        const p1x = endCornerX + wLen * 0.18;
        const p1y = endCornerAp.upper - endCornerAp.lashLineW * 0.32;
        const p2x = endCornerX + wLen;
        const p2y = endCornerAp.upper + liftY;
        const wSteps = sc.isPixel ? 40 : 20;
        let px = p0x;
        let py = p0y;
        const rootThick = (isFem ? 0.028 : 0.017) * clamp(params.lashLine, 0.3, 1.5);
        for (let s = 1; s <= wSteps; s++) {
          const u = s / wSteps;
          const iu = 1 - u;
          const x = iu * iu * p0x + 2 * iu * u * p1x + u * u * p2x;
          const y = iu * iu * p0y + 2 * iu * u * p1y + u * u * p2y;
          const th = rootThick * Math.pow(1 - u, 1.25);
          const a = clamp((1 - Math.pow(u, 2.1)) * 0.96, 0, 1);
          stampSoft(x, y, th, a, x - px, y - py, 3, u * 0.85);
          px = x;
          py = y;
        }
      }

      if (lenMul > 0.02 && densMul > 0.02) {
        const densThreshold = clamp(densMul / 1.15, 0, 1.2);
        const extraScale = densMul > 1.05 ? 1 + (densMul - 1.05) * 0.35 : 1;
        // Subtle open-eye lift during shock/fear
        const alertLift = clamp((pose.profile.apertureOpen - 1) * 0.25, -0.08, 0.12);

        for (let i = 0; i < lashes.length; i++) {
          const ls = lashes[i];
          if (ls.priority > densThreshold) continue;
          if (ls.lower && lowMul <= 0.02) continue;

          const rx = refAp.leftX + span * ls.t;
          const ap = apertureAt(rx, pose, anatomy, params);
          const ry = ls.lower
            ? ap.lower + (isFem ? 0.038 : 0.028) // rooted cleanly just beneath the wet waterline!
            : ap.upper - ap.lashLineW * 0.28;

          let L = ls.len * lenMul * (ls.lower ? lowMul : 1);
          if (!ls.lower) {
            // Slight foreshortening mid-blink, graceful downward fan when fully closed
            const midDip = 1 - 0.32 * Math.sin(Math.PI * lid);
            L *= midDip * (0.86 + 0.14 * lid);
          } else {
            L *= 0.65 + 0.35 * lid;
          }
          if (L < 0.015) continue;

          let ang = ls.angle;
          let curl = ls.curl * curlMul;

          if (!ls.lower) {
            // Smooth 3D blink pivot: open = sweeping upward (-y), closed = serene crescent fanning downward (+y)
            const closedAng = lerp(2.02, 0.42, Math.pow(ls.t, 0.85));
            const closedCurl = ls.t < 0.4 ? 0.18 : lerp(0.05, -0.32, (ls.t - 0.4) / 0.6);
            const openK = Math.pow(lid, 0.72);
            // Interpolate via unit vector so angles never flip the wrong way around PI
            const oxv = Math.cos(ang);
            const oyv = Math.sin(ang) - alertLift;
            const cxv = Math.cos(closedAng);
            const cyv = Math.sin(closedAng);
            ang = Math.atan2(lerp(cyv, oyv, openK), lerp(cxv, oxv, openK));
            curl = lerp(closedCurl, curl, openK);
          }

          const steps = sc.isPixel ? Math.max(12, Math.ceil((L * scale) * invSX * 1.45)) : Math.max(8, Math.ceil(L * 42));
          const ds = L / steps;
          let x = rx;
          let y = ry;
          const rootTh = ls.thick * extraScale * (sc.isPixel ? 1.0 : 1.15);

          for (let s = 1; s <= steps; s++) {
            const u = s / steps;
            // Subtle graceful initial sweep, stronger curl toward the delicate tip
            const curAng = ang + curl * Math.pow(u, 1.28);
            const dx = Math.cos(curAng) * ds;
            const dy = Math.sin(curAng) * ds;
            x += dx;
            y += dy;
            // Crisp calligraphic taper to a silky needle-fine point
            const th = rootTh * Math.pow(1 - u, isFem ? 1.22 : 1.12);
            const a = ls.weight * (1 - Math.pow(u, 1.95) * 0.92);
            stampSoft(x, y, th, a, dx, dy, 3, u);
          }
        }
      }
    }

    // 3. Subtle drifting ambient spores in the surrounding void
    if (config.showSpores) {
      for (const sp of SPORES) {
        const sx = sp.x + Math.sin(t * 0.28 + sp.phase) * 0.24 + sp.vx * Math.sin(t * 0.13);
        const sy = sp.y + Math.cos(t * 0.23 + sp.phase * 1.3) * 0.18 + sp.vy * Math.cos(t * 0.11);
        const c = Math.floor((cx + sx * scale - ox) * invSX);
        const r = Math.floor((cy + sy * scale - oy) * invSY);
        if (c >= 0 && r >= 0 && c < gw && r < gh) {
          const twinkle = 0.45 + 0.55 * Math.sin(t * 1.1 + sp.phase * 2.1);
          this.sporeCov[r * gw + c] = Math.max(this.sporeCov[r * gw + c], sp.size * twinkle);
        }
      }
    }
  }

  /**
   * Evaluates the shared 3D optical & anatomical surface shader at world (x, y).
   * Writes into `out` with zero heap allocations.
   */
  private samplePoint(
    x: number,
    y: number,
    ap: ApertureSlice,
    ovIdx: number,
    sc: ShadeContext,
    out: ShadedSample,
  ) {
    const scov = ovIdx >= 0 ? this.strandCov[ovIdx] : 0;
    const spCov = ovIdx >= 0 ? this.sporeCov[ovIdx] : 0;
    // Ultra-fast early exit for empty outer void pixels
    if (
      scov <= 0.04 &&
      spCov <= 0.16 &&
      !sc.hasTears &&
      (x < -2.35 || x > 2.35 || y < -1.42 || y > 1.38)
    ) {
      out.alpha = 0;
      out.underAlpha = 0;
      out.reg = CellRegion.Void;
      out.isBody = false;
      out.needsAA = false;
      return;
    }

    const { pose, anatomy, params, iris, org, skin, lash, f, rAx, dAx } = sc;
    const prof = pose.profile;
    const isEntity = anatomy === 'entity';
    const isFem = anatomy === 'feminine';
    const isMasc = anatomy === 'masculine';
    const flush = prof.flushColor;
    const flushAmp = prof.flushAmp;
    const warmGlow = prof.warmGlow;
    const detail = sc.detail;
    const refl = sc.reflections;

    let R = 0;
    let G = 0;
    let B = 0;
    let underR = 0;
    let underG = 0;
    let underB = 0;
    let underAlpha = 0;
    let alpha = 0;
    let reg: CellRegion = CellRegion.Void;
    let lum = 0;
    let edgeMag = 0;
    let dirX = 1;
    let dirY = 0;
    let normX = 0;
    let normY = 0;
    let contrast = 0;
    let bgFactor = 0;
    let fgBoost = 1.0;
    let isBody = false;
    let needsAA = false;

    const mixC = (src: RGB, t: number) => {
      if (t <= 0.002) return;
      const k = t >= 1 ? 1 : t;
      R += (src[0] - R) * k;
      G += (src[1] - G) * k;
      B += (src[2] - B) * k;
    };
    const scaleC = (s: number) => {
      R *= s;
      G *= s;
      B *= s;
    };

    const inEye = ap.inRange && pose.lid > 0.025 && y > ap.upper && y < ap.lower;

    // Fast outer-bound check
    let rad = 0;
    let theta = 0;
    let outerR = 1;
    let uBody = 2;
    let skinAlpha = 0;

    if (isEntity) {
      rad = h2(x, y);
      if (rad < 2.35) {
        theta = Math.atan2(y, x);
        outerR = this.sampleMantleR(theta);
        uBody = rad / outerR;
      }
    } else if (!inEye) {
      if (Math.abs(x) < 2.15 * params.eyeWidth && Math.abs(y) < 1.35) {
        skinAlpha = humanPeriorbitalAlpha(x, y, anatomy, params, ap);
      }
    }

    const skind = ovIdx >= 0 ? this.strandKind[ovIdx] : 0;

    if (inEye) {
      // =====================================================================
      // EXPOSED OCULAR GLOBE (Sclera, Caruncle, Veins, Iris, Pupil, Cornea)
      // =====================================================================
      isBody = true;
      alpha = 1;
      const dUp = y - ap.upper;
      const dLow = ap.lower - y;
      const dEdge = Math.min(dUp, dLow);
      if (dEdge < sc.edgeBand * 0.9) needsAA = true;

      // Subtle watery shimmer & refraction near pooled tears (sadness)
      let ey = y;
      let ex = x;
      const pool = pose.tearPool;
      const poolH = pool > 0.02 ? (0.045 + pool * (isFem ? 0.11 : 0.085)) * (0.35 + 0.65 * Math.sin(Math.PI * clamp(ap.t, 0, 1))) : 0;
      if (pool > 0.05 && dLow < poolH * 1.35) {
        const pk = (1 - dLow / (poolH * 1.35)) * pool;
        ey -= 0.024 * pk * (0.7 + 0.3 * Math.sin(x * 11 + pose.time * 2.6));
        ex += 0.008 * pk * Math.cos(x * 14 - pose.time * 2.1);
      }

      // Sclera sphere normal
      const nx = clamp(ex / (isEntity ? 1.18 : 1.34), -0.98, 0.98);
      const ny = clamp((ey - sc.irisOffY) / (isEntity ? 1.02 : 1.06), -0.98, 0.98);
      const nz = Math.sqrt(Math.max(0.06, 1 - nx * nx * 0.68 - ny * ny * 0.58));
      const diff = Math.max(0, nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]);

      const scleraCol = isEntity ? org.sclera : skin.sclera;
      const scleraShCol = isEntity ? org.scleraShadow : skin.scleraShadow;
      const veinCol = isEntity ? org.vein : skin.vein;

      if (isEntity) {
        let sh = 0.56 + 0.38 * diff;
        sh -= 0.58 * Math.exp(-dUp / 0.18);
        sh -= 0.28 * Math.exp(-dLow / 0.11);
        sh -= 0.36 * sstep(0.58, 1.16, Math.abs(x));
        sh += 0.06 * gauss(y - 0.18, 0.28);

        R = scleraCol[0];
        G = scleraCol[1];
        B = scleraCol[2];
        scaleC(clamp(sh, 0.14, 0.95));
        mixC(scleraShCol, clamp((0.85 - sh) * 0.68, 0, 0.72));

        const cornerT = sstep(0.62, 1.14, Math.abs(x)) * (0.28 + prof.veinFlush * 0.38);
        mixC(org.sulcus, clamp(cornerT * 0.55, 0, 0.62));
        mixC(veinCol, clamp(cornerT * 0.26 * clamp(prof.veinFlush * 2.5, 0.2, 1.2) + prof.veinFlush * 0.14 * prof.scleraFlush, 0, 0.55));
        // Only tint sclera when scleraFlush > 0 (keeps Love pristine & clean, Rage fiercely flushed!)
        mixC(flush, flushAmp * prof.scleraFlush * (0.22 + cornerT * 0.32));
        if (warmGlow > 0.02) {
          mixC(C_WARM_HI, warmGlow * 0.08);
        }
      } else {
        // Idealized, luminous, semi-realistic human sclera (cool-tinted upper lid cast shadow!)
        const upShadowDepth = isMasc ? 0.52 : 0.44;
        const upShadowSpan = isMasc ? 0.175 : 0.205;
        // Soft curved anime-realism upper-lid shadow + whisper-fine eyelash-shadow fringe
        const lashFringe =
          dUp < 0.22
            ? (0.5 + 0.5 * Math.sin(x * (isFem ? 36 : 44) + dUp * 12)) *
              Math.exp(-dUp / (isFem ? 0.11 : 0.075)) *
              (isFem ? 0.11 : 0.08) *
              clamp(params.lashDensity, 0, 1.2)
            : 0;
        const upAO = upShadowDepth * Math.exp(-dUp / upShadowSpan) + lashFringe;
        const lowAO = (isMasc ? 0.19 : 0.14) * Math.exp(-dLow / 0.085);
        const cornerDist = Math.max(1 - sstep(0.0, 0.24, ap.t), sstep(0.76, 1.0, ap.t));
        const sh = clamp(0.68 + 0.3 * diff - upAO * 0.72 - lowAO - cornerDist * 0.22 + 0.04 * gauss(y - 0.15, 0.25), 0.24, 1.0);

        R = scleraCol[0];
        G = scleraCol[1];
        B = scleraCol[2];
        // Tint the upper-lid shadow gracefully cool slate-lavender (never dirty muddy brown!)
        mixC(scleraShCol, clamp(upAO * 1.15 + cornerDist * 0.35 + (0.9 - sh) * 0.45, 0, 0.82));
        scaleC(clamp(0.45 + sh * 0.57, 0.32, 1.02));

        // Delicate healthy rose-warmth strictly at the very far outer/inner corner
        const outerWarm = sstep(0.84, 1.0, ap.t) * (0.16 + prof.veinFlush * 0.28);
        const innerWarm = (1 - sstep(0.06, 0.2, ap.t)) * (0.22 + prof.veinFlush * 0.24);
        mixC(skin.caruncle, clamp((outerWarm + innerWarm) * 0.55, 0, 0.5));

        // Scleral emotional flush (zero in Love, vivid crimson in Rage!)
        if (prof.scleraFlush > 0.01) {
          mixC(veinCol, clamp(prof.veinFlush * prof.scleraFlush * 0.26, 0, 0.48));
          mixC(flush, clamp(flushAmp * prof.scleraFlush * (0.28 + cornerDist * 0.32), 0, 0.58));
        }
        // Subtle luminous warm-ivory lift in Love (clear, bright, healthy!)
        if (warmGlow > 0.02) {
          mixC(C_WARM_HI, warmGlow * 0.09);
        }
        // Subtle glossy wet sclera highlight
        const sSpec = Math.pow(Math.max(0, nx * HALF[0] + ny * HALF[1] + nz * HALF[2]), 48) * 0.14 * refl;
        if (sSpec > 0.01) mixC(C_WHITE, clamp(sSpec, 0, 0.22));
      }

      reg = CellRegion.Sclera;
      lum = clamp((0.299 * R + 0.587 * G + 0.114 * B) / 255, 0, 1);
      bgFactor = isEntity ? 0.24 : 0.3;
      fgBoost = 1.08;

      if (dEdge < sc.edgeBand * 0.9) {
        edgeMag = 1 - dEdge / (sc.edgeBand * 0.9);
        const slope = dUp < dLow ? ap.upperSlope : ap.lowerSlope;
        const nl = Math.hypot(slope, 1);
        normX = (dUp < dLow ? slope : -slope) / nl;
        normY = (dUp < dLow ? -1 : 1) / nl;
      }

      // Delicate branching 3D scleral capillaries
      const vcov = ovIdx >= 0 ? this.veinCov[ovIdx] : 0;
      if (vcov > 0.1) {
        const vThresh = isEntity ? 0.12 : 0.1;
        const vGain = isEntity
          ? 0.22 + prof.veinFlush * 0.72
          : (isFem ? 0.12 : 0.2) * params.veinAmount + prof.veinFlush * 0.68;
        const va = clamp((vcov - vThresh) * vGain, 0, 0.92);
        if (va > 0.02) {
          mixC(veinCol, va * (isEntity ? 0.58 : 0.46));
          if (prof.scleraFlush > 0.05) {
            mixC(flush, flushAmp * prof.scleraFlush * va * 0.34);
          }
          if (va > (isEntity ? 0.28 : 0.34)) {
            reg = CellRegion.Vein;
            dirX = this.veinDX[ovIdx];
            dirY = this.veinDY[ovIdx];
            contrast = va;
            lum = clamp(lum * 0.72 + 0.14, 0.18, 0.8);
            fgBoost = 1.12;
          }
        }
      }

      // ----------------------------------- Recessed 3D Iris & Pupil
      const fz = Math.max(0.24, f[2]);
      const gy = ey - sc.irisOffY;
      const z = (IRIS_D - f[0] * ex - f[1] * gy) / fz;
      const px = ex - f[0] * IRIS_D;
      const py = gy - f[1] * IRIS_D;
      const pz = z - f[2] * IRIS_D;
      const ia = px * rAx[0] + py * rAx[1] + pz * rAx[2];
      const ib = (px * dAx[0] + py * dAx[1] + pz * dAx[2]) / sc.irisOval;
      const rr = h2(ia, ib);
      const rn = rr / sc.irisR;

      // Soft limbal contact shadow cast onto sclera
      if (rn >= 0.97 && rn < 1.16) {
        const sAmt = isEntity ? 0.32 : isFem ? 0.18 : 0.24;
        scaleC(1 - sAmt * gauss(rn - 1.03, 0.055));
      }

      if (rn < 1.045) {
        if (rn > 0.92) needsAA = true;
        const sR = R;
        const sG = G;
        const sB = B;
        const iTheta = Math.atan2(ib, ia);
        const un = ia / sc.irisR;
        const vn = ib / sc.irisR;
        const pf = pupilField(
          un,
          vn,
          iTheta,
          pose.pupil,
          prof,
          pose.time,
          anatomy,
          params.pupilShape,
        );
        if (Math.abs(pf - 1.0) < 0.14) needsAA = true;

        const lidSh = isEntity
          ? clamp(1 - 0.56 * Math.exp(-dUp / 0.18) - 0.16 * Math.exp(-dLow / 0.08), 0.22, 1)
          : isMasc
            ? clamp(1 - 0.62 * Math.exp(-dUp / 0.19) - 0.1 * Math.exp(-dLow / 0.065), 0.2, 1)
            : clamp(1 - 0.54 * Math.exp(-dUp / 0.23) - 0.06 * Math.exp(-dLow / 0.06), 0.24, 1);

        if (pf < 1.0) {
          // ------------------------------- PUPIL
          if (isEntity) {
            R = C_PUPIL[0];
            G = C_PUPIL[1];
            B = C_PUPIL[2];
            const tdx = un - (0.06 - pose.yaw * 0.25);
            const tdy = vn - (0.14 - pose.pitch * 0.25);
            const tap = gauss(h2(tdx, tdy), 0.36) * prof.tapetumAmp * lidSh;
            const tapRim = gauss(pf - 0.82, 0.16) * prof.tapetumAmp * 0.42 * lidSh;
            mixC(prof.tapetumColor, clamp((tap + tapRim) * 0.62, 0, 0.72));
            if (pf > 0.86) {
              const rk = (pf - 0.86) / 0.14;
              mixC(C_RUFF, rk * 0.55);
              mixC(iris.centre, rk * 0.22 * lidSh);
              reg = CellRegion.PupilRim;
              edgeMag = Math.max(edgeMag, rk * 0.78);
              normX = -Math.cos(iTheta);
              normY = -Math.sin(iTheta);
              lum = clamp(0.14 + rk * 0.34 * lidSh, 0.08, 0.56);
            } else {
              reg = CellRegion.Pupil;
              lum = clamp((tap + tapRim) * 0.58, 0, 0.45);
            }
            bgFactor = 0.0;
            fgBoost = 1.15;
          } else {
            // Deep, layered, velvety human/anime-inspired pupil
            R = lerp(4, iris.limbus[0] * 0.42, isFem ? 0.65 : 0.35);
            G = lerp(4, iris.limbus[1] * 0.42, isFem ? 0.65 : 0.35);
            B = lerp(7, iris.limbus[2] * 0.48, isFem ? 0.65 : 0.35);

            // Subtle internal recessed depth halo (richer & jewel-layered on Feminine!)
            const lowerIn = clamp(vn / Math.max(0.08, pose.pupil), -1, 1);
            if (isFem) {
              // Delicate translucent crescent glow tucked inside the lower pupil bowl
              const innerArc =
                gauss(pf - 0.78, 0.14) * clamp(lowerIn * 0.85 + 0.15, 0, 1) * 0.44 * lidSh;
              mixC(iris.base, innerArc);
              mixC(iris.centre, gauss(pf - 0.62, 0.18) * clamp(lowerIn, 0, 1) * 0.22 * lidSh);
              // Velvety deep-indigo upper core for hypnotic depth
              const coreDark = 1 - sstep(0.25, 0.78, pf);
              scaleC(1 - coreDark * 0.45);
            } else {
              // Masculine: razor-sharp obsidian-deep pupil with subtle lower-edge optical depth
              const subtleArc = gauss(pf - 0.84, 0.1) * clamp(lowerIn, 0, 1) * 0.22 * lidSh;
              mixC(iris.deep, subtleArc);
            }
            if (warmGlow > 0.05) {
              const wg = gauss(pf - 0.76, 0.18) * clamp(lowerIn + 0.2, 0, 1) * warmGlow * 0.2;
              mixC(C_WARM_HI, wg);
            }

            // Crisp soft-AA pupillary margin
            if (pf > 0.88) {
              const rk = (pf - 0.88) / 0.12;
              mixC(iris.deep, rk * 0.42 * lidSh);
              if (isFem) mixC(iris.centre, rk * rk * 0.24 * lidSh);
              reg = CellRegion.PupilRim;
              edgeMag = Math.max(edgeMag, rk * 0.82);
              normX = -Math.cos(iTheta);
              normY = -Math.sin(iTheta);
              lum = clamp(0.1 + rk * 0.28 * lidSh, 0.06, 0.46);
            } else {
              reg = CellRegion.Pupil;
              lum = clamp((0.299 * R + 0.587 * G + 0.114 * B) / 255, 0, 0.32);
            }
            bgFactor = 0.0;
            fgBoost = 1.1;
          }
        } else {
          // ------------------------------- IRIS STROMA (3 tailored shaders!)
          const dIn = pf - 1.0;
          const dOut = Math.max(0.001, 1.0 - rn);
          const tr = clamp(dIn / (dIn + dOut * 0.85), 0, 1);
          const ca = rr > 1e-5 ? ia / rr : 1;
          const sa = rr > 1e-5 ? ib / rr : 0;
          const rt = lerp(0.28, 1.0, tr);
          const tx = ca * rt;
          const ty = sa * rt;
          const glowMul = clamp(params.irisGlow, 0, 1.85);
          const limMul = clamp(params.limbalStrength, 0.2, 1.8);

          if (isEntity) {
            // ---- ENTITY IRIS (preserved & refined organic-metallic stroma) ----
            const twist = prof.irisTwist * (1 - tr * 0.65);
            const wob =
              0.055 * Math.sin(iTheta * 5 + tr * 5.2 + twist * 2) +
              0.032 * Math.sin(iTheta * 11 - tr * 7.8) +
              0.016 * Math.sin(iTheta * 21 + tr * 11.0);
            const th = iTheta + twist + wob * (1 - tr * 0.4);

            R = iris.centre[0];
            G = iris.centre[1];
            B = iris.centre[2];
            mixC(iris.base, sstep(0.08, 0.56, tr));
            mixC(iris.deep, sstep(0.68, 1.0, tr) * 0.58);

            const f1 = Math.sin(th * 64 + 3.2 * Math.sin(iTheta * 9 + tr * 8.5));
            const f2 = Math.sin(th * 30 - 2.6 * Math.sin(iTheta * 7 - tr * 6.4) + 1.4 * Math.sin(tr * 22));
            const f3 = Math.sin(th * 13 + 2.9 * Math.sin(iTheta * 5 + 1.2) - tr * 5.2);
            const fibre = (f1 * 0.36 + f2 * 0.4 + f3 * 0.24) * (0.45 + 0.55 * detail);

            const pulse =
              prof.irisPulseAmp > 0.01
                ? Math.sin(pose.pulsePhase - tr * 14.0 + Math.sin(iTheta * 4) * 0.9) * prof.irisPulseAmp
                : 0;

            if (fibre + pulse * 0.45 > 0) {
              mixC(iris.light, clamp((fibre + pulse * 0.45) * (0.48 + 0.42 * tr), 0, 0.92));
            } else {
              mixC(iris.deep, clamp(-(fibre + pulse * 0.45) * 0.72, 0, 0.85));
            }

            const spoke = Math.sin(iTheta * 8 + 2.0 * Math.sin(iTheta * 3 + 0.9) + twist);
            if (spoke > 0.42) mixC(iris.light, (spoke - 0.42) * 0.62 * tr);

            const colR =
              0.38 +
              0.048 * Math.sin(iTheta * 19 + 1.7 * Math.sin(iTheta * 6)) +
              0.02 * Math.sin(iTheta * 43);
            const dCol = tr - colR;
            const colBump = gauss(dCol, 0.042);
            const litSide = 0.58 + 0.42 * clamp(-(ca + sa) * 0.72, -1, 1);
            mixC(iris.light, colBump * 0.52 * litSide);
            mixC(iris.deep, gauss(dCol - 0.072, 0.046) * 0.56);
            if (tr < colR) mixC(iris.centre, 0.38 * (1 - tr / Math.max(0.06, colR)));
            mixC(iris.deep, gauss(tr, 0.065) * 0.68);

            if (detail > 0.4) {
              let furrow = 0;
              for (const ring of [0.64, 0.77, 0.88]) {
                furrow +=
                  gauss(tr - ring - 0.014 * Math.sin(iTheta * 11 + ring * 19), 0.015) *
                  (0.32 + 0.68 * Math.max(0, Math.sin(iTheta * 5 + ring * 9)));
              }
              mixC(iris.deep, clamp(furrow, 0, 1) * 0.48 * detail);
            }

            let cryptA = 0;
            let fleckA = 0;
            if (detail > 0.32) {
              for (let k = 0; k < CRYPTS.length; k++) {
                const fe = CRYPTS[k];
                const dx = tx - fe.x;
                const dy = ty - fe.y;
                if (dx > 0.24 || dx < -0.24 || dy > 0.24 || dy < -0.24) continue;
                const dist = h2((dx * fe.ca + dy * fe.sa) / (fe.r * 1.9), (-dx * fe.sa + dy * fe.ca) / fe.r);
                if (dist < 1) cryptA = Math.max(cryptA, (1 - dist) * fe.s);
              }
              for (let k = 0; k < FLECKS.length; k++) {
                const fe = FLECKS[k];
                const dx = tx - fe.x;
                const dy = ty - fe.y;
                if (dx > 0.11 || dx < -0.11 || dy > 0.11 || dy < -0.11) continue;
                const dist = h2(dx, dy) / fe.r;
                if (dist < 1) {
                  if (fe.bright) fleckA = Math.max(fleckA, (1 - dist) * fe.s);
                  else cryptA = Math.max(cryptA, (1 - dist) * fe.s * 0.8);
                }
              }
              mixC(iris.crypt, cryptA * 0.9 * clamp(detail, 0.3, 1.2));
              mixC(iris.fleck, fleckA * 0.88 * clamp(detail, 0.3, 1.2));
            }

            mixC(flush, flushAmp * (0.26 + 0.22 * Math.max(0, fibre) + 0.2 * Math.max(0, pulse)));

            const causticDir = clamp(ca * 0.62 + sa * 0.78, 0, 1);
            const caustic = Math.pow(causticDir, 2.1) * gauss(tr - 0.54, 0.34) * prof.irisCaustic * 0.56 * glowMul;
            if (caustic > 0.01) {
              const gCol = warmGlow > 0.1 ? C_WARM_HI : iris.lowerGlow;
              R += (gCol[0] * 0.72 + flush[0] * 0.28) * caustic;
              G += (gCol[1] * 0.72 + flush[1] * 0.28) * caustic;
              B += (gCol[2] * 0.72 + flush[2] * 0.28) * caustic;
            }

            const limStart = clamp(1 - 0.16 * limMul, 0.7, 0.94);
            const lim = sstep(limStart, 0.995, rn + 0.016 * Math.sin(iTheta * 15 + 2.0));
            mixC(iris.limbus, lim * 0.92);

            const bowl = 0.98 + 0.2 * clamp(-(ca + sa) * 0.65, -1, 1);
            scaleC(bowl * lidSh);

            const radA = ia * Math.cos(twist) - ib * Math.sin(twist);
            const radB = ia * Math.sin(twist) + ib * Math.cos(twist);
            dirX = rAx[0] * radA + dAx[0] * radB;
            dirY = rAx[1] * radA + dAx[1] * radB;
            contrast = Math.abs(fibre) * 0.68 + Math.max(0, pulse) * 0.32;
            lum = clamp((0.299 * R + 0.587 * G + 0.114 * B) / 255, 0, 1);

            if (lim > 0.58) {
              reg = CellRegion.Limbus;
              if (rn > 0.935 && rn < 1.01) edgeMag = Math.max(edgeMag, lim);
              normX = ca;
              normY = sa;
              bgFactor = 0.22;
            } else if (cryptA > 0.46) {
              reg = CellRegion.Crypt;
              bgFactor = 0.14;
            } else if (fleckA > 0.48) {
              reg = CellRegion.Fleck;
              lum = clamp(lum + 0.24, 0, 1);
              bgFactor = 0.28;
            } else if (colBump > 0.66) {
              reg = CellRegion.Collarette;
              lum = clamp(lum + 0.14, 0, 1);
              bgFactor = 0.32;
            } else {
              reg = CellRegion.Iris;
              bgFactor = 0.34;
            }
            fgBoost = 1.28;
          } else if (isMasc) {
            // ---- MASCULINE IRIS: sharp, piercing, crystalline-fibrous Hunter depth ----
            const vGrad = clamp((vn + 0.85) / 1.7, 0, 1); // 0 = top (shadowed), 1 = bottom (lit)
            const twist = prof.irisTwist * 0.22 * (1 - tr * 0.7);
            const wob =
              0.022 * Math.sin(iTheta * 7 + tr * 4.5) +
              0.014 * Math.sin(iTheta * 17 - tr * 6.5);
            const th = iTheta + twist + wob;

            // Rich vertical depth gradient: cool deep upper dome -> crisp base -> glowing lower bowl
            R = iris.upperTint[0];
            G = iris.upperTint[1];
            B = iris.upperTint[2];
            mixC(iris.base, sstep(0.16, 0.68, vGrad) * 0.92);
            mixC(iris.light, sstep(0.56, 0.98, vGrad) * 0.42);
            // Subtle central heterochromia around the pupil
            mixC(iris.centre, (1 - sstep(0.04, 0.4, tr)) * 0.62);
            mixC(iris.deep, sstep(0.72, 1.0, tr) * 0.52);

            // Razor-fine straight/crystalline radial stroma striations
            const f1 = Math.sin(th * 84 + 1.8 * Math.sin(iTheta * 11 + tr * 7.2));
            const f2 = Math.sin(th * 42 - 1.6 * Math.sin(iTheta * 9 - tr * 5.0));
            const f3 = Math.sin(th * 19 + 1.4 * Math.sin(iTheta * 5 + 0.7));
            const fibre = (f1 * 0.38 + f2 * 0.38 + f3 * 0.24) * (0.45 + 0.55 * detail);
            const pulse =
              prof.irisPulseAmp > 0.02
                ? Math.sin(pose.pulsePhase - tr * 12) * prof.irisPulseAmp * 0.4
                : 0;

            const fv = fibre + pulse * 0.3;
            if (fv > 0) {
              mixC(iris.light, clamp(fv * (0.38 + 0.42 * vGrad), 0, 0.85));
            } else {
              mixC(iris.deep, clamp(-fv * 0.68, 0, 0.82));
            }

            // Sharp faceted crystalline collarette starburst
            const colR = 0.34 + 0.055 * Math.sin(iTheta * 16 + 1.2 * Math.sin(iTheta * 5)) + 0.024 * Math.sin(iTheta * 35);
            const dCol = tr - colR;
            const colBump = gauss(dCol, 0.036);
            mixC(iris.light, colBump * (0.32 + 0.38 * vGrad));
            mixC(iris.centre, colBump * 0.28);
            mixC(iris.deep, gauss(dCol - 0.062, 0.04) * 0.52);
            // Crisp dark peripupillary ring defining the sharp pupil
            mixC(iris.limbus, gauss(tr, 0.055) * 0.78);

            // Subtle dark radial shadow spokes & fine crypts
            let cryptA = 0;
            let fleckA = 0;
            if (detail > 0.35) {
              for (let k = 0; k < 32; k++) {
                const fe = CRYPTS[k];
                const dx = tx - fe.x;
                const dy = ty - fe.y;
                if (dx > 0.2 || dx < -0.2 || dy > 0.2 || dy < -0.2) continue;
                const dist = h2((dx * fe.ca + dy * fe.sa) / (fe.r * 2.1), (-dx * fe.sa + dy * fe.ca) / (fe.r * 0.7));
                if (dist < 1) cryptA = Math.max(cryptA, (1 - dist) * fe.s * 0.85);
              }
              for (let k = 0; k < 44; k++) {
                const fe = FLECKS[k];
                if (!fe.bright) continue;
                const dx = tx - fe.x;
                const dy = ty - fe.y;
                if (dx > 0.09 || dx < -0.09 || dy > 0.09 || dy < -0.09) continue;
                const dist = h2(dx, dy) / (fe.r * 0.85);
                if (dist < 1) fleckA = Math.max(fleckA, (1 - dist) * fe.s * 0.75);
              }
              mixC(iris.crypt, cryptA * 0.78);
              mixC(iris.fleck, fleckA * 0.72 * (0.45 + 0.55 * vGrad));
            }

            // Emotional chromatic accent (subtle & tasteful; warm in love, intense in rage)
            mixC(flush, flushAmp * (0.18 + 0.2 * Math.max(0, fv)));

            // Piercing luminous lower-crescent refracted caustic (signature hunter-anime intensity!)
            const cDir = clamp(ca * 0.36 + sa * 0.93, 0, 1);
            const caustic =
              Math.pow(cDir, 1.85) *
              gauss(tr - 0.58, 0.28) *
              (0.45 + prof.irisCaustic * 0.58) *
              glowMul;
            if (caustic > 0.01) {
              const gCol = warmGlow > 0.15 ? C_WARM_HI : iris.lowerGlow;
              R += lerp(iris.lowerGlow[0], gCol[0], warmGlow * 0.65) * caustic * 0.56;
              G += lerp(iris.lowerGlow[1], gCol[1], warmGlow * 0.65) * caustic * 0.56;
              B += lerp(iris.lowerGlow[2], gCol[2], warmGlow * 0.65) * caustic * 0.56;
            }

            // Strong, refined anime-realism upper-iris shadow dome
            const topDome = 1 - sstep(-0.55, 0.22, vn);
            mixC(iris.upperTint, topDome * 0.48);

            // Crisp dark limbal ring (slightly stronger at top)
            const limW = 0.155 * limMul * (1 + 0.22 * topDome);
            const lim = sstep(clamp(1 - limW, 0.72, 0.94), 0.992, rn);
            mixC(iris.limbus, lim * 0.94);

            scaleC(lidSh * 1.04);

            dirX = rAx[0] * ia + dAx[0] * ib;
            dirY = rAx[1] * ia + dAx[1] * ib;
            contrast = Math.abs(fibre) * 0.75;
            lum = clamp((0.299 * R + 0.587 * G + 0.114 * B) / 255, 0, 1);

            if (lim > 0.56) {
              reg = CellRegion.Limbus;
              if (rn > 0.93) edgeMag = Math.max(edgeMag, lim);
              normX = ca;
              normY = sa;
              bgFactor = 0.28;
            } else if (fleckA > 0.48) {
              reg = CellRegion.Fleck;
              lum = clamp(lum + 0.2, 0, 1);
              bgFactor = 0.34;
            } else if (cryptA > 0.48) {
              reg = CellRegion.Crypt;
              bgFactor = 0.18;
            } else if (colBump > 0.65) {
              reg = CellRegion.Collarette;
              lum = clamp(lum + 0.12, 0, 1);
              bgFactor = 0.36;
            } else {
              reg = CellRegion.Iris;
              bgFactor = 0.38;
            }
            fgBoost = 1.24;
          } else {
            // ---- FEMININE IRIS: crown-jewel, luminous, multi-layered anime × realism ----
            const vGrad = clamp((vn + 0.88) / 1.72, 0, 1); // 0 = velvety crown, 1 = glowing radiant bottom
            const twist = prof.irisTwist * 0.16 * (1 - tr * 0.65);
            const wob =
              0.028 * Math.sin(iTheta * 6 + tr * 4.2) +
              0.015 * Math.sin(iTheta * 14 - tr * 6.8);
            const th = iTheta + twist + wob;

            // 1. Rich 4-stop hue-shifted jewel gradient (deep velvet top -> vivid mid -> luminous bottom!)
            R = iris.upperTint[0];
            G = iris.upperTint[1];
            B = iris.upperTint[2];
            mixC(iris.deep, sstep(0.05, 0.38, vGrad) * 0.55);
            mixC(iris.base, sstep(0.24, 0.68, vGrad) * 0.96);
            mixC(iris.light, sstep(0.52, 0.92, vGrad) * 0.72);
            mixC(iris.lowerGlow, Math.pow(sstep(0.62, 0.98, vGrad), 1.3) * 0.48 * clamp(glowMul, 0, 1.5));

            // 2. Luminous contrasting inner-iris chromatic halo (e.g. violet in sapphire, rose in amethyst!)
            const innerHalo = gauss(tr - 0.2, 0.18);
            mixC(iris.centre, innerHalo * 0.56);

            // 3. Silky, ultra-fine multi-octave radial fibres & delicate feathered petals
            const f1 = Math.sin(th * 96 + 2.1 * Math.sin(iTheta * 12 + tr * 8.0));
            const f2 = Math.sin(th * 48 - 1.8 * Math.sin(iTheta * 8 - tr * 5.8));
            const f3 = Math.sin(th * 22 + 1.5 * Math.sin(iTheta * 6 + 0.5) - tr * 3.0);
            const fibre = (f1 * 0.34 + f2 * 0.4 + f3 * 0.26) * (0.45 + 0.55 * detail);
            const pulse =
              prof.irisPulseAmp > 0.02
                ? Math.sin(pose.pulsePhase - tr * 11) * prof.irisPulseAmp * 0.32
                : 0;
            const fv = fibre + pulse * 0.28;

            if (fv > 0) {
              mixC(iris.light, clamp(fv * (0.34 + 0.52 * vGrad), 0, 0.88));
            } else {
              mixC(iris.deep, clamp(-fv * (0.62 - 0.2 * vGrad), 0, 0.76));
            }

            // Delicate radiant silky spokes (faceted gemstone depth)
            const spoke = Math.sin(iTheta * 12 + 1.2 * Math.sin(iTheta * 4 + 0.6));
            if (spoke > 0.32) {
              mixC(iris.lowerGlow, (spoke - 0.32) * 0.44 * sstep(0.2, 0.85, tr) * (0.3 + 0.7 * vGrad));
            }

            // 4. Delicate lacy scalloped collarette + soft recessed inner shadow veil
            const colR =
              0.35 +
              0.042 * Math.sin(iTheta * 16 + 1.3 * Math.sin(iTheta * 5)) +
              0.018 * Math.sin(iTheta * 34);
            const dCol = tr - colR;
            const colBump = gauss(dCol, 0.032) * (0.55 + 0.45 * Math.max(0, fibre));
            mixC(iris.fleck, colBump * (0.18 + 0.34 * vGrad));
            mixC(iris.centre, gauss(dCol + 0.04, 0.055) * 0.24);
            mixC(iris.deep, gauss(dCol - 0.055, 0.045) * 0.34);
            // Soft velvety depth ring right around the pupil (gives recessed 3D glass-marble feel!)
            mixC(iris.upperTint, gauss(tr, 0.09) * 0.76);

            // 5. Delicate concentric shimmering jewel ring in the lower-mid iris (classic KyoAni touch!)
            const jewelRing =
              gauss(rn - 0.73, 0.032) *
              sstep(0.18, 0.82, vGrad) *
              (0.65 + 0.35 * Math.sin(iTheta * 16)) *
              clamp(glowMul, 0, 1.5);
            mixC(iris.lowerGlow, jewelRing * 0.58);
            // Subtle crisp dark mid-shadow ring curving gently beneath the upper dome
            const domeArc = gauss(vn + 0.12 - 0.18 * un * un, 0.16) * (1 - sstep(0.65, 0.96, rn));
            mixC(iris.upperTint, domeArc * 0.28);

            // 6. Deep micro-crypts & suspended sparkling stardust/bokeh flecks
            let cryptA = 0;
            let fleckA = 0;
            if (detail > 0.3) {
              for (let k = 0; k < 28; k++) {
                const fe = CRYPTS[k];
                const dx = tx - fe.x;
                const dy = ty - fe.y;
                if (dx > 0.18 || dx < -0.18 || dy > 0.18 || dy < -0.18) continue;
                const dist = h2((dx * fe.ca + dy * fe.sa) / (fe.r * 1.8), (-dx * fe.sa + dy * fe.ca) / (fe.r * 0.65));
                if (dist < 1) cryptA = Math.max(cryptA, (1 - dist) * fe.s * 0.68);
              }
              for (let k = 0; k < JEWEL_SPARKS.length; k++) {
                const fe = JEWEL_SPARKS[k];
                const dx = un - fe.x;
                const dy = vn - fe.y;
                if (dx > 0.08 || dx < -0.08 || dy > 0.08 || dy < -0.08) continue;
                const dist = h2(dx, dy) / fe.r;
                if (dist < 1) {
                  const tw = 0.78 + 0.22 * Math.sin(pose.time * 1.8 + k * 1.7);
                  fleckA = Math.max(fleckA, Math.pow(1 - dist, 1.35) * fe.s * tw);
                }
              }
              mixC(iris.crypt, cryptA * 0.65);
              mixC(iris.fleck, fleckA * 0.92 * clamp(refl, 0.2, 1.5));
            }

            // Emotional chromatic glow (warm champagne-rose in love, crimson in rage, cool in sadness)
            mixC(flush, flushAmp * (0.2 + 0.18 * Math.max(0, fv)));

            // 7. Radiant refracted lower-crescent caustic (soft screen-blend preserves silky fibres — zero flat clipping!)
            const cDir = clamp(ca * 0.16 + sa * 0.98, 0, 1);
            const caustic =
              Math.pow(cDir, 1.75) *
              gauss(rn - 0.67, 0.21) *
              (0.36 + prof.irisCaustic * 0.44) *
              (0.76 + 0.28 * fibre) *
              glowMul;
            if (caustic > 0.005) {
              const ck = clamp(caustic * 0.54, 0, 0.82);
              const gR = lerp(iris.lowerGlow[0], C_WARM_HI[0], warmGlow * 0.52) * ck;
              const gG = lerp(iris.lowerGlow[1], C_WARM_HI[1], warmGlow * 0.52) * ck;
              const gB = lerp(iris.lowerGlow[2], C_WARM_HI[2], warmGlow * 0.52) * ck;
              // Optical screen blend keeps dark radial threads & jewel hue richly sculpted!
              R = 255 - ((255 - clamp(R, 0, 255)) * (255 - clamp(gR, 0, 255))) / 255;
              G = 255 - ((255 - clamp(G, 0, 255)) * (255 - clamp(gG, 0, 255))) / 255;
              B = 255 - ((255 - clamp(B, 0, 255)) * (255 - clamp(gB, 0, 255))) / 255;
            }
            // Delicate glowing pearl crescent hugging the inside of the lower limbal ring
            const innerRimGlow = gauss(rn - 0.84, 0.028) * Math.pow(clamp(sa, 0, 1), 2.5) * 0.42 * glowMul;
            if (innerRimGlow > 0.005) {
              mixC(warmGlow > 0.2 ? C_WARM_HI : iris.fleck, clamp(innerRimGlow, 0, 0.58));
            }

            // 8. Velvety upper-dome shadow (creates dramatic dark-top vs glowing-bottom hierarchy!)
            const topVelvet = 1 - sstep(-0.62, 0.14, vn);
            mixC(iris.upperTint, topVelvet * 0.56);

            // 9. Softly-graded velvety limbal ring (richer at top, refined & crisp at bottom)
            const limW = (0.14 + 0.055 * topVelvet) * limMul;
            const lim = sstep(clamp(1 - limW, 0.7, 0.94), 0.992, rn);
            mixC(iris.limbus, lim * (0.94 - 0.12 * clamp(sa, 0, 1)));

            scaleC(lidSh * 1.06);

            dirX = rAx[0] * ia + dAx[0] * ib;
            dirY = rAx[1] * ia + dAx[1] * ib;
            contrast = Math.abs(fibre) * 0.72 + jewelRing * 0.35;
            lum = clamp((0.299 * R + 0.587 * G + 0.114 * B) / 255, 0, 1);

            if (lim > 0.56) {
              reg = CellRegion.Limbus;
              if (rn > 0.93) edgeMag = Math.max(edgeMag, lim);
              normX = ca;
              normY = sa;
              bgFactor = 0.28;
            } else if (fleckA > 0.42) {
              reg = CellRegion.Fleck;
              lum = clamp(lum + 0.26, 0, 1);
              bgFactor = 0.36;
            } else if (cryptA > 0.48) {
              reg = CellRegion.Crypt;
              bgFactor = 0.18;
            } else if (colBump > 0.62) {
              reg = CellRegion.Collarette;
              lum = clamp(lum + 0.16, 0, 1);
              bgFactor = 0.38;
            } else {
              reg = CellRegion.Iris;
              bgFactor = 0.4;
            }
            fgBoost = 1.26;
          }
        }

        // Soft anti-aliased limbal blend into sclera
        if (rn > 0.975) {
          const edge = 1 - sstep(0.975, 1.04, rn);
          R = lerp(sR, R, edge);
          G = lerp(sG, G, edge);
          B = lerp(sB, B, edge);
          if (edge < 0.42) {
            reg = CellRegion.Limbus;
            bgFactor = 0.26;
          }
        }
      }

      // ----------------------------------- Human Medial Caruncle (tear duct)
      if (!isEntity && ap.t < 0.135) {
        const carEnd = isMasc ? 0.115 : 0.105;
        const cMask = 1 - sstep(carEnd * 0.55, carEnd, ap.t);
        if (cMask > 0.01) {
          // Delicate recessed lacrimal caruncle + soft plica semilunaris curve
          const plica = gauss(ap.t - carEnd * 0.78, 0.016);
          const cyMid = (ap.upper + ap.lower) * 0.5;
          const mound = gauss((y - cyMid) / Math.max(0.03, (ap.lower - ap.upper) * 0.5), 0.72);
          mixC(skin.caruncle, clamp(cMask * (0.68 + 0.26 * mound), 0, 0.92));
          mixC(skin.crease, clamp((1 - mound) * cMask * 0.38 + plica * 0.28, 0, 0.6));
          // Crisp dainty glistening wet pearl glint inside the tear duct
          const glint =
            gauss(h2((ap.t - carEnd * 0.46) / 0.022, (y - (cyMid - 0.008)) / 0.024), 1) *
            clamp(refl, 0, 1.5) *
            (0.65 + 0.35 * pose.moisture);
          if (glint > 0.12) {
            mixC(C_WHITE, clamp(glint * 0.85, 0, 0.92));
          }
          if (cMask > 0.42) {
            reg = glint > 0.55 ? CellRegion.Catchlight : CellRegion.Caruncle;
            lum = clamp((0.299 * R + 0.587 * G + 0.114 * B) / 255, 0, 1);
            bgFactor = 0.32;
          }
        }
      }

      // ----------------------------------- Protruding Cornea & Multi-Layered Reflections
      if (refl > 0.01) {
        const ccx = f[0] * 0.46;
        const ccy = f[1] * 0.46 + sc.irisOffY;
        const Rc = isEntity ? 0.64 : isMasc ? sc.irisR * 1.12 : sc.irisR * 1.14;
        const cdx = x - ccx;
        const cdy = y - ccy;
        const cd = h2(cdx, cdy);
        if (cd < Rc) {
          const cz = Math.sqrt(Rc * Rc - cd * cd);
          const w = 1 - sstep(0.76, 0.98, cd / Rc);
          const Nx = cdx / Rc;
          const Ny = cdy / Rc;
          const Nz = cz / Rc;
          const moist = (0.78 + pose.moisture * 0.28) * refl;
          const hiCol: RGB = warmGlow > 0.05
            ? [
                lerp(C_WHITE[0], C_WARM_HI[0], warmGlow * 0.55),
                lerp(C_WHITE[1], C_WARM_HI[1], warmGlow * 0.55),
                lerp(C_WHITE[2], C_WARM_HI[2], warmGlow * 0.55),
              ]
            : C_WHITE;

          if (isEntity) {
            const specDot = Math.max(0, Nx * HALF[0] + Ny * HALF[1] + Nz * HALF[2]);
            const core = Math.pow(specDot, 280) * 1.45 * w;
            const halo = Math.pow(specDot, 36) * 0.14 * w;
            const rxr = 2 * Nz * Nx;
            const ryr = 2 * Nz * Ny;
            const wx = 1 - sstep(0.08, 0.145, Math.abs(rxr + 0.54));
            const wy = 1 - sstep(0.13, 0.21, Math.abs(ryr + 0.46));
            const mullion = Math.abs(rxr + 0.54) < 0.015 || Math.abs(ryr + 0.46) < 0.013 ? 0.35 : 1.0;
            const win = wx * wy * mullion * 0.62 * w;
            const pin = Math.pow(Math.max(0, Nx * 0.56 + Ny * 0.52 + Nz * 0.64), 210) * 0.9 * w;
            if (pin > 0.004) mixC(warmGlow > 0.2 ? C_WARM_HI : C_FILL, clamp(pin * 0.72 * refl, 0, 0.72));
            const hi = (core + halo * 0.8 + win + pin * 0.72) * moist;
            if (hi > 0.002) {
              mixC(hiCol, clamp(hi, 0, 0.98));
              if (hi > 0.32) {
                reg = CellRegion.Catchlight;
                lum = clamp(0.38 + hi * 0.7, 0, 1);
                bgFactor = 0.22;
                fgBoost = 1.18;
                needsAA = true;
              }
            }
          } else if (isMasc) {
            // Masculine: sleek, sharp, confident multi-layered studio-window + sky-arc reflections
            const rxr = 2 * Nz * Nx;
            const ryr = 2 * Nz * Ny;
            // Smooth, subtle glassy cool sky-horizon sheen across the upper cornea (above pupil center)
            const skyArc =
              gauss(ryr + 0.44 + rxr * rxr * 0.14, 0.16) *
              (1 - sstep(0.48, 0.98, Math.abs(rxr))) *
              0.11 *
              w *
              clamp(refl, 0, 1.4);
            if (skyArc > 0.002) mixC(C_SKY_VEIL, skyArc);

            // Crisp slightly-angled rectangular/curved studio-window catchlight straddling upper-left pupil/iris
            const u = (rxr + 0.46) * 0.92 - (ryr + 0.32) * 0.39;
            const v = (rxr + 0.46) * 0.39 + (ryr + 0.32) * 0.92;
            const wx = 1 - sstep(0.145, 0.205, Math.abs(u));
            const wy = 1 - sstep(0.105, 0.16, Math.abs(v));
            const mullion = Math.abs(u - 0.015) < 0.016 ? 0.38 : 1.0;
            const win = wx * wy * mullion * 0.98 * w;

            const specDot = Math.max(0, Nx * HALF[0] + Ny * HALF[1] + Nz * HALF[2]);
            const halo = Math.pow(specDot, 48) * 0.1 * w;
            // Crisp opposite pinpoint secondary catchlight (lower-right)
            const pin = (1 - sstep(0.048, 0.088, h2(rxr - 0.48, ryr - 0.34))) * 0.9 * w;
            // Subtle sleek thin rim reflection on upper-right edge
            const rimGlint = gauss(h2((rxr - 0.6) / 0.12, (ryr + 0.22) / 0.055), 1) * 0.28 * w;

            if (pin > 0.004) mixC(warmGlow > 0.2 ? C_WARM_HI : C_FILL, clamp(pin * 0.42 * refl, 0, 0.58));
            const hi = (win + halo + pin * 0.85 + rimGlint) * moist;
            if (hi > 0.002) {
              mixC(hiCol, clamp(hi, 0, 0.99));
              if (hi > 0.3) {
                reg = CellRegion.Catchlight;
                lum = clamp(0.42 + hi * 0.68, 0, 1);
                bgFactor = 0.28;
                fgBoost = 1.22;
                needsAA = true;
              }
            }
          } else {
            // Feminine: luminous, breathtaking, multi-layered anime-realism corneal reflections!
            const rxr = 2 * Nz * Nx;
            const ryr = 2 * Nz * Ny;

            // 1. Silky, continuous translucent glassy sky-veil arc sweeping across the shadowed upper iris
            const skyRibbon =
              gauss(ryr + 0.52 + rxr * rxr * 0.22, 0.14) *
              (1 - sstep(0.55, 1.05, Math.abs(rxr))) *
              0.14 *
              w *
              clamp(refl, 0, 1.4);
            if (skyRibbon > 0.002) mixC(warmGlow > 0.2 ? C_WARM_HI : C_SKY_VEIL, skyRibbon);

            // 2. Primary luminous curved oval catchlight (upper-left, straddling dark iris & pupil rim!)
            const pu = (rxr + 0.46) * 0.82 - (ryr + 0.38) * 0.57;
            const pv = (rxr + 0.46) * 0.57 + (ryr + 0.38) * 0.82;
            const pDist = h2(pu / 0.245, pv / 0.155);
            const primary = (1 - sstep(0.7, 1.02, pDist)) * 1.18 * w;
            const primaryBloom = Math.exp(-pDist * pDist * 0.95) * 0.15 * w;

            // 3. Dainty crisp satellite pearl dot tucked gracefully beside the primary highlight
            const sat = (1 - sstep(0.036, 0.068, h2(rxr + 0.16, ryr + 0.5))) * 0.94 * w;

            // 4. Crisp sparkling secondary catchlight on the opposite lower-right (plus tiny micro-dot!)
            const sec = (1 - sstep(0.068, 0.112, h2(rxr - 0.5, ryr - 0.34))) * 0.98 * w;
            const secMicro = (1 - sstep(0.028, 0.052, h2(rxr - 0.35, ryr - 0.52))) * 0.72 * w;

            // 5. Delicate luminous curved liquid-light arc hugging the lower cornea
            const lowArc =
              gauss(h2(rxr, ryr) - 0.68, 0.05) *
              Math.pow(clamp(ryr * 0.95 - rxr * 0.12, 0, 1), 2.2) *
              0.26 *
              w;

            // 6. Extra gentle warm twinkle in Love / watery shimmer in Sadness
            const extraSpark =
              (warmGlow * 0.72 + pose.tearPool * 0.55) *
              (1 - sstep(0.032, 0.06, h2(rxr - 0.56, ryr + 0.24))) *
              w;

            if (lowArc > 0.003) mixC(warmGlow > 0.2 ? C_WARM_HI : iris.fleck, clamp(lowArc * moist, 0, 0.45));
            const hi = (primary + primaryBloom + sat + sec + secMicro + extraSpark) * moist;
            if (hi > 0.002) {
              mixC(hiCol, clamp(hi, 0, 1.0));
              if (hi > 0.28) {
                reg = CellRegion.Catchlight;
                lum = clamp(0.45 + hi * 0.68, 0, 1);
                bgFactor = 0.34;
                fgBoost = 1.24;
                needsAA = true;
              }
            }
          }
        }
      }

      // ----------------------------------- Wet Tear Meniscus & Pooled Sadness Tears
      const menReach = 0.045 + poolH;
      if (dLow < menReach) {
        const env = 0.22 + 0.78 * gauss(x + 0.02, isEntity ? 0.72 : 0.88);
        const baseTear = gauss(dLow - 0.012, isFem ? 0.013 : 0.01) * env * pose.moisture * (0.55 + 0.45 * refl);
        if (pool > 0.03 && dLow < poolH) {
          // Shimmering brimming tear reservoir clinging along the lower eyelid!
          const ripple = 0.01 * Math.sin(x * 13 + pose.time * 2.4) * pool;
          const topEdge = poolH + ripple;
          const inside = 1 - sstep(topEdge - 0.024, topEdge + 0.008, dLow);
          const rimLine = gauss(dLow - (topEdge - 0.014), 0.012) * pool;
          const shimmer = 0.55 + 0.45 * Math.sin(x * 7.5 - pose.time * 1.4);
          mixC(C_TEAR_TINT, clamp(inside * pool * 0.34, 0, 0.46));
          mixC(C_WHITE, clamp((rimLine * 0.78 * shimmer + gauss(dLow - 0.016, 0.015) * pool * 0.72) * clamp(refl, 0.35, 1.5), 0, 0.94));
          if (rimLine > 0.35 || (inside > 0.5 && dLow < 0.032)) {
            reg = rimLine > 0.62 ? CellRegion.Tear : CellRegion.Meniscus;
            lum = clamp(0.45 + rimLine * 0.52 + pool * 0.25, 0.3, 0.98);
            bgFactor = 0.36;
            needsAA = true;
          }
        } else if (reg !== CellRegion.Catchlight && baseTear > (isFem ? 0.34 : 0.42)) {
          mixC(C_WHITE, clamp((baseTear - 0.3) * 0.88, 0, 0.76));
          reg = CellRegion.Meniscus;
          lum = clamp(baseTear * 0.66, 0.24, 0.88);
          bgFactor = 0.24;
        }
      }

      // Soft dark tightline shadow right along the very top edge of the human aperture
      if (!isEntity && dUp < 0.026) {
        const tl = (1 - dUp / 0.026) * (isFem ? 0.72 : 0.65);
        mixC(lash.core, tl * 0.72);
      }
    } else if (isEntity && uBody <= 1.02) {
      // =====================================================================
      // ENTITY — FLOATING SCULPTED MUSCULAR MANTLE & HOODS
      // =====================================================================
      const edgeAlpha = 1 - sstep(0.93, 1.02, uBody);
      if (edgeAlpha > 0.01) {
        isBody = true;
        alpha = edgeAlpha;
        if (uBody > 0.91) needsAA = true;

        const inApX = ap.inRange;
        const isUpperHood = inApX && y <= ap.upper && y >= ap.upperCrease;
        const isLowerHood = inApX && y >= ap.lower && y <= ap.lowerCrease;
        const ca = Math.cos(theta);
        const sa = Math.sin(theta);
        const dUp = ap.upper - y;
        const dLow = y - ap.lower;
        const tension = clamp(prof.hoodTension, 0, 1.3);

        const dome = clamp(uBody, 0, 1);
        let nx = ca * dome * 0.88;
        let ny = sa * dome * 0.88;
        let nz = Math.sqrt(Math.max(0.08, 1 - nx * nx - ny * ny));

        const pleatCount = 30;
        const pleatWarp = fbm2(x * 2.6 + 5.1, y * 2.6 + 11.3) * 1.4;
        const pleat = Math.sin(theta * pleatCount + pleatWarp);
        const pleat2 = Math.sin(theta * 15 - pleatWarp * 0.7 + 1.4);
        const pleatMask = sstep(0.42, 0.74, uBody) * (1 - sstep(0.88, 1.0, uBody));
        const pleatAmp = (0.14 + tension * 0.24) * pleatMask * clamp(params.mantlePleats, 0.15, 1.7) * (0.45 + 0.55 * detail);

        const outerCrest = gauss(uBody - 0.84, 0.075);
        const midSulcus = gauss(uBody - 0.71, 0.055);
        const innerCrest = inApX
          ? gauss(y - ap.upperCrease, 0.048) * ap.su + gauss(y - ap.lowerCrease, 0.048) * ap.sl
          : 0;
        const creaseGroove = inApX
          ? gauss(y - ap.upperCrease, 0.022) * clamp(ap.su * 1.5, 0, 1) * (0.45 + 0.55 * pose.lid) +
            gauss(y - ap.lowerCrease, 0.024) * clamp(ap.sl * 1.5, 0, 1) * (0.45 + 0.55 * pose.lid)
          : 0;

        const dPleat = Math.cos(theta * pleatCount + pleatWarp) * pleatAmp * 1.1;
        nx += -sa * dPleat + ca * (outerCrest * 0.28 - midSulcus * 0.26);
        ny += ca * dPleat + sa * (outerCrest * 0.28 - midSulcus * 0.26);
        const nl = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
        nx /= nl;
        ny /= nl;
        nz /= nl;

        const key = Math.max(0, nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]);
        const rim =
          Math.pow(Math.max(0, 1 - nz), 1.8) *
          (0.38 + 0.62 * Math.max(0, nx * RIM[0] + ny * RIM[1] + nz * RIM[2]));
        const specDotM = Math.max(0, nx * HALF[0] + ny * HALF[1] + nz * HALF[2]);
        const s2 = specDotM * specDotM;
        const s4 = s2 * s2;
        const spec = s4 * s4 * s4 * (0.24 + pose.moisture * 0.14) * clamp(refl, 0.2, 1.5);

        let sh = 0.26 + 0.62 * key + rim * 0.56;
        sh += (pleat * 0.65 + pleat2 * 0.35) * pleatAmp * 0.72;
        sh += outerCrest * 0.16 - midSulcus * 0.2 - innerCrest * 0.09 - creaseGroove * 0.3;

        let hoodMask = 0;
        if (isUpperHood) {
          const p = clamp((y - ap.upperCrease) / Math.max(0.03, ap.upper - ap.upperCrease), 0, 1);
          hoodMask = clamp(ap.su * 1.9, 0, 1);
          const bulge = gauss(h2((x - f[0] * 0.46) / 0.62, (p - 0.52 - f[1] * 0.3) / 0.62), 1);
          sh += hoodMask * (-0.08 + 0.18 * Math.sin(Math.PI * p) - 0.2 * p * p * p + 0.14 * bulge);
          if (pose.lid < 0.35) {
            sh -= (1 - pose.lid / 0.35) * 0.06 * Math.abs(Math.sin(x * 16 + pleatWarp * 0.6)) * p;
          }
        } else if (isLowerHood) {
          const p = clamp((y - ap.lower) / Math.max(0.03, ap.lowerCrease - ap.lower), 0, 1);
          hoodMask = clamp(ap.sl * 1.9, 0, 1);
          sh += hoodMask * (0.14 * Math.sin(Math.PI * clamp(p * 1.12, 0, 1)) - 0.12 * p);
        }

        const cleftL = gauss(h2((x - ap.leftX + 0.1) / 0.24, (y - ap.midline) / 0.065), 1);
        const cleftR = gauss(h2((x - ap.rightX - 0.1) / 0.24, (y - ap.midline) / 0.065), 1);
        const cleft = Math.max(cleftL, cleftR);
        sh -= cleft * 0.42;
        sh *= 0.42 + 0.58 * (1 - sstep(0.84, 1.01, uBody));

        if (detail > 0.3) {
          const grain = fbm2(x * 4.2 + 19.3, y * 4.2 + 7.7);
          sh += (grain - 0.5) * 0.14 * detail;
        }

        sh = clamp(sh, 0, 1.25);
        if (sh < 0.42) {
          R = org.deep[0];
          G = org.deep[1];
          B = org.deep[2];
          mixC(org.shadow, sh / 0.42);
        } else if (sh < 0.78) {
          R = org.shadow[0];
          G = org.shadow[1];
          B = org.shadow[2];
          mixC(org.base, (sh - 0.42) / 0.36);
        } else {
          R = org.base[0];
          G = org.base[1];
          B = org.base[2];
          mixC(org.light, clamp((sh - 0.78) / 0.36, 0, 1));
        }

        const chromaWave = fbm2(x * 3.1 - pose.time * 0.12, y * 3.1 + pose.time * 0.08);
        if (chromaWave > 0.48) {
          const cm = (chromaWave - 0.48) * 1.65;
          mixC(org.chroma, clamp(cm * 0.48, 0, 0.55));
          mixC(flush, clamp(cm * flushAmp * 0.58, 0, 0.65));
        }
        mixC(flush, flushAmp * (0.12 + outerCrest * 0.16 + hoodMask * 0.1));
        mixC(org.sulcus, clamp(midSulcus * 0.48 + creaseGroove * 0.62 + cleft * 0.72, 0, 0.85));

        let papHit = 0;
        if (detail > 0.35 && uBody > 0.6 && uBody < 0.96) {
          for (let k = 0; k < PAPILLAE.length; k++) {
            const dx = x - this.papillaX[k];
            const dy = y - this.papillaY[k];
            const pr = PAPILLAE[k].r;
            if (dx > pr * 1.4 || dx < -pr * 1.4 || dy > pr * 1.4 || dy < -pr * 1.4) continue;
            const pd = h2(dx, dy) / pr;
            if (pd < 1.2) {
              papHit = Math.max(papHit, (1 - sstep(0.2, 1.15, pd)) * PAPILLAE[k].bright);
            }
          }
        }
        if (papHit > 0.08) {
          mixC(org.ridge, papHit * 0.62);
          mixC(flush, papHit * flushAmp * 0.38);
        }
        if (spec > 0.05) {
          mixC(org.ridge, clamp(spec * (0.65 + outerCrest * 0.6 + hoodMask * 0.45), 0, 0.92));
        }
        if (rim > 0.18) {
          mixC(org.ridge, clamp((rim - 0.18) * 0.55, 0, 0.5));
        }

        let isMargin = false;
        if (inApX) {
          const onUp = dUp >= -0.008 && dUp < sc.edgeBand * 1.45;
          const onLow = dLow >= -0.008 && dLow < sc.edgeBand * 1.45;
          if (onUp || onLow) {
            const d = onUp ? Math.max(0, dUp) : Math.max(0, dLow);
            const lip = gauss(d - 0.008, 0.024) * clamp((onUp ? ap.su : ap.sl) * 2.6, 0.22, 1);
            mixC(org.deep, lip * 0.78);
            const lipShine = gauss(d - 0.038, 0.018) * (onUp ? ap.su : ap.sl);
            mixC(org.ridge, lipShine * 0.45);
            if (d < sc.edgeBand * 0.95) {
              isMargin = true;
              needsAA = true;
              edgeMag = Math.max(edgeMag, 1 - d / (sc.edgeBand * 0.95));
              const slope = onUp ? ap.upperSlope : ap.lowerSlope;
              const slLen = Math.hypot(slope, 1);
              normX = (onUp ? slope : -slope) / slLen;
              normY = (onUp ? -1 : 1) / slLen;
            }
          }
        }

        const rimBand = Math.max(0.024, sc.cellWorldY * 0.85);
        const dOutRim = Math.abs(outerR - rad);
        if (dOutRim < rimBand) {
          edgeMag = Math.max(edgeMag, clamp(1 - dOutRim / rimBand, 0, 1));
          normX = ca;
          normY = sa;
        }

        if (!sc.isPixel) scaleC(0.55 + 0.45 * edgeAlpha);

        lum = clamp((0.299 * R + 0.587 * G + 0.114 * B) / 255, 0, 1);
        contrast = Math.abs(pleat) * pleatMask * 0.85;
        dirX = ca;
        dirY = sa;
        bgFactor = 0.2 * edgeAlpha;
        fgBoost = 1.12;

        if (isMargin) {
          reg = CellRegion.LidMargin;
        } else if (papHit > 0.68 || spec > 0.42) {
          reg = CellRegion.MantleRidge;
          lum = clamp(lum + 0.08, 0, 0.9);
          bgFactor = 0.24 * edgeAlpha;
        } else if (creaseGroove > 0.42 || cleft > 0.52 || midSulcus > 0.72) {
          reg = CellRegion.Sulcus;
          dirX = -sa;
          dirY = ca;
          bgFactor = 0.14 * edgeAlpha;
        } else if (hoodMask > 0.2) {
          reg = CellRegion.Lid;
          dirX = -sa;
          dirY = ca;
        } else {
          reg = CellRegion.Mantle;
        }

        if (scov > 0.24 && uBody > 0.72) {
          const k = clamp((scov - 0.24) * 1.1, 0, 1);
          mixC(org.cilia, k * 0.78);
          mixC(org.ridge, k * 0.2);
          if (scov > 0.38) {
            reg = CellRegion.Cilia;
            dirX = this.strandDX[ovIdx];
            dirY = this.strandDY[ovIdx];
            lum = clamp(lum + 0.22 * k, 0.25, 0.96);
          }
        }
      }
    } else if (!isEntity && skinAlpha > 0.008) {
      // =====================================================================
      // HUMAN (MASCULINE & FEMININE) — SCULPTED EYE-ONLY PERIORBITAL STUDY
      // =====================================================================
      isBody = true;
      alpha = skinAlpha;

      const inApX = ap.inRange;
      const tc = clamp(ap.t, 0, 1);
      const dUp = ap.upper - y; // >0 above upper lid margin
      const dLow = y - ap.lower; // >0 below lower lid margin
      const hood = clamp(params.hooding, 0, 1.25);

      // Gentle 3D orbital dome normal (sculpted strictly around the eyeball & lids)
      const nx = clamp(x / 1.85, -0.9, 0.9);
      const ny = clamp((y + 0.04) / 1.25, -0.9, 0.9);
      const nz = Math.sqrt(Math.max(0.15, 1 - nx * nx * 0.55 - ny * ny * 0.55));
      const key = Math.max(0, nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2]);

      let sh = (isMasc ? 0.54 : 0.64) + (isMasc ? 0.38 : 0.34) * key;

      // Mobile upper eyelid (between upper lashline and supratarsal crease)
      const isMobileLid = ap.t > -0.02 && ap.t < 1.03 && y <= ap.upper + 0.01 && y >= ap.upperCrease;
      let lidSatin = 0;
      if (isMobileLid) {
        const lidSpan = Math.max(0.03, ap.upper - ap.upperCrease);
        const p = clamp((y - ap.upperCrease) / lidSpan, 0, 1); // 0 = crease, 1 = lashline
        const env = sstep(-0.02, 0.14, ap.t) * (1 - sstep(0.86, 1.03, ap.t));
        // Subtle 3D eyeball bulge moving underneath the eyelid (shows alive REM movement when closed!)
        const bulge = gauss(h2((x - f[0] * 0.42) / 0.64, (p - 0.5 - f[1] * 0.25) / 0.55), 1);
        if (isMasc) {
          // Recessed, sculpted, slightly shaded under the overhanging hunter hood
          sh += env * (-0.18 * (1 - p) * (0.5 + 0.6 * hood) + 0.1 * Math.sin(Math.PI * p) + 0.12 * bulge - 0.1 * p * p);
        } else {
          // Luminous, smoothly rounded, satin-lit open double eyelid!
          sh += env * (-0.1 * (1 - p) + 0.18 * Math.sin(Math.PI * p) + 0.14 * bulge);
          lidSatin = env * Math.sin(Math.PI * p) * gauss(tc - 0.44, 0.26) * 0.55;
        }
      }

      // Supratarsal eyelid crease (sharp, deep & hooded on Masculine; clean, graceful & open on Feminine)
      const dCrease = y - ap.upperCrease;
      const creaseW = isMasc ? 0.024 + 0.01 * hood : 0.019;
      const creaseLine = gauss(dCrease, creaseW) * ap.creaseMask;
      // Soft overhang shadow cast just below the crease by the hooded fold
      const hoodShadow =
        dCrease > 0
          ? Math.exp(-dCrease / (isMasc ? 0.055 + 0.035 * hood : 0.04)) *
            ap.creaseMask *
            (isMasc ? 0.34 + 0.22 * hood : 0.12 + 0.18 * hood)
          : 0;
      sh -= creaseLine * (isMasc ? 0.48 : 0.36) + hoodShadow;

      // Upper orbital fold & smooth continuous socket depth (zero hard t/y cutoffs!)
      const foldEnv = sstep(-0.22, 0.14, ap.t) * (1 - sstep(0.86, 1.22, ap.t));
      const aboveCrease = sstep(0.02, -0.05, dCrease);
      if (isMasc) {
        // Iconic sculpted Hunter Eye hooded fold: subtle firm lit cushion right above crease,
        // receding cleanly into a deep, low, straight-angled brow-ridge shadow!
        const cushion = gauss(dCrease + 0.075, 0.065) * aboveCrease * foldEnv * (0.1 + 0.07 * hood);
        const medialHollow = gauss(h2((x - ap.leftX - 0.08) / 0.52, (y - ap.innerY + 0.24) / 0.3), 1);
        const browShade =
          sstep(ap.browFold + 0.22, ap.browFold - 0.08, y) *
          foldEnv *
          (0.32 + 0.26 * hood + prof.hoodTension * 0.12);
        sh += cushion - medialHollow * 0.26 - browShade;
      } else {
        // Feminine: soft, airy, gently illuminated brow-bone transition with subtle inner-socket depth
        const softLift = gauss(dCrease + 0.13, 0.12) * aboveCrease * foldEnv * 0.09;
        const innerSoft = gauss(h2((x - ap.leftX - 0.04) / 0.44, (y - ap.innerY + 0.22) / 0.28), 1);
        sh += softLift - innerSoft * 0.14;
      }

      // Lower eyelid roll & subtle tear-trough / aegyo-sal
      let lowerRollHi = 0;
      if (ap.t > -0.02 && ap.t < 1.02 && dLow > 0) {
        const env = sstep(-0.02, 0.16, ap.t) * (1 - sstep(0.84, 1.02, ap.t));
        const rollSpan = Math.max(0.06, ap.lowerCrease - ap.lower);
        const p = dLow / rollSpan;
        if (isMasc) {
          // Lean, sharp, sculpted lower lid plane (zero puffy bags!)
          const rimLit = gauss(p - 0.38, 0.22) * 0.09 * env;
          const groove = gauss(p - 1.0, 0.2) * (0.18 + prof.lowerLift * 0.12) * env;
          sh += rimLit - groove;
        } else {
          // Delicate, youthful, softly-lit lower-lid cushion (subtle aegyo-sal)
          const cushion = gauss(p - 0.48, 0.28) * (0.12 + prof.lowerLift * 0.06) * env;
          const groove = gauss(p - 1.02, 0.18) * (0.15 + prof.lowerLift * 0.1) * env;
          sh += cushion - groove;
          lowerRollHi = cushion * 2.2 * gauss(tc - 0.48, 0.3);
        }
      }

      // Subtle inner-corner & outer-corner anatomical shading
      const innerCornerD = h2((x - ap.leftX + 0.04) / 0.18, (y - ap.innerY) / 0.09);
      const outerCornerD = h2((x - ap.rightX - 0.04) / 0.22, (y - ap.outerY) / 0.09);
      const cornerShade = gauss(innerCornerD, 1) * 0.22 + gauss(outerCornerD, 1) * (isMasc ? 0.22 : 0.14);
      sh -= cornerShade;

      // Chiaroscuro portrait roll-off: darken softly through warm shadow tones toward the vignette edge
      // so the eye emerges organically out of darkness instead of reading as a bright cutout oval!
      const edgeFalloff = 0.28 + 0.72 * Math.pow(clamp(skinAlpha, 0, 1), isMasc ? 0.72 : 0.58);
      sh *= edgeFalloff;
      if (isMasc) sh *= 0.92;
      // Slightly calmer, softer illumination on a peacefully closed sleeping eyelid
      if (pose.lid < 0.35) {
        sh *= lerp(0.84, 1.0, pose.lid / 0.35);
      }

      // Delicate, ultra-fine painterly skin grain (keeps skin alive without looking gritty/medical!)
      if (detail > 0.4) {
        const g = fbm2(x * 7.5 + 11.2, y * 7.5 + 4.8);
        sh += (g - 0.5) * (isMasc ? 0.05 : 0.028) * detail;
      }

      // Map shade smoothly through the idealized skin palette
      sh = clamp(sh, 0.02, 1.18);
      if (sh < 0.36) {
        R = skin.deep[0];
        G = skin.deep[1];
        B = skin.deep[2];
        mixC(skin.shadow, sh / 0.36);
      } else if (sh < 0.72) {
        R = skin.shadow[0];
        G = skin.shadow[1];
        B = skin.shadow[2];
        mixC(skin.base, (sh - 0.36) / 0.36);
      } else {
        R = skin.base[0];
        G = skin.base[1];
        B = skin.base[2];
        mixC(skin.light, clamp((sh - 0.72) / 0.36, 0, 1));
      }

      // Warm subsurface-scattering tint along the crease, outer lid, and lower rim
      if (isFem) {
        const outerLidBlush =
          gauss(h2((ap.t - 0.76) / 0.34, (y - ap.upper + 0.12) / 0.18), 1) * 0.28 +
          gauss(h2((ap.t - 0.68) / 0.32, (y - ap.lower - 0.12) / 0.16), 1) * 0.18;
        mixC(skin.blush, clamp(outerLidBlush + warmGlow * 0.12, 0, 0.42));
        // Soft pearl-champagne highlight on center mobile lid, inner corner, and lower cushion
        const innerPearl = gauss(h2((x - ap.leftX + 0.03) / 0.12, (y - ap.innerY + 0.02) / 0.08), 1) * 0.32;
        mixC(skin.highlight, clamp((lidSatin + lowerRollHi + innerPearl) * clamp(refl, 0.4, 1.3), 0, 0.68));
      } else {
        const subtleWarm = gauss(dCrease, 0.09) * ap.creaseMask * 0.14;
        mixC(skin.blush, subtleWarm);
      }

      // Rich warm-tinted crease groove (never harsh gray!)
      if (creaseLine > 0.05) {
        mixC(skin.crease, clamp(creaseLine * (isMasc ? 0.85 : 0.78), 0, 0.92));
      }
      if (isMasc && y < ap.browFold + 0.2) {
        // Smooth, seamless low-set brow-ridge shadow framing the Hunter Eye (zero edge seam!)
        const bEdge = sstep(ap.browFold + 0.18, ap.browFold - 0.1, y) * foldEnv * (0.34 + 0.26 * hood);
        mixC(skin.deep, clamp(bEdge, 0, 0.68));
      }

      // Subtle emotional warmth/tension on eyelids (gentle in love, slight crimson tension in rage)
      if (prof.scleraFlush > 0.2) {
        mixC(flush, flushAmp * prof.scleraFlush * 0.16);
      } else if (warmGlow > 0.1) {
        mixC(C_WARM_HI, warmGlow * 0.08);
      }

      reg = CellRegion.Lid;
      dirX = 1;
      dirY = ap.upperSlope * 0.35;
      bgFactor = 0.28 * skinAlpha;
      fgBoost = 1.06;

      if (creaseLine > 0.42) {
        reg = CellRegion.Sulcus;
        edgeMag = Math.max(edgeMag, creaseLine * 0.85);
        const slLen = Math.hypot(ap.upperSlope, 1);
        normX = ap.upperSlope / slLen;
        normY = -1 / slLen;
        bgFactor = 0.22 * skinAlpha;
        needsAA = true;
      }

      // Dewy lower waterline (just below ap.lower) + delicate lower lash-root line
      if (inApX && dLow >= -0.004 && dLow < (isFem ? 0.068 : 0.052)) {
        const wlW = isFem ? 0.032 : 0.025;
        const wlEnv = sstep(0.03, 0.14, tc) * (1 - sstep(0.88, 0.99, tc));
        if (dLow < wlW * 1.15) {
          const wl = (1 - sstep(wlW * 0.55, wlW * 1.15, dLow)) * wlEnv;
          mixC(skin.waterline, wl * (isFem ? 0.82 : 0.68));
          // Delicate glistening wet highlight ribbon along the waterline
          const shine = gauss(dLow - wlW * 0.38, wlW * 0.24) * wlEnv * (0.45 + 0.45 * pose.moisture) * clamp(refl, 0.3, 1.4);
          mixC(C_WHITE, clamp(shine * (isFem ? 0.56 : 0.38), 0, 0.72));
          if (wl > 0.45) {
            reg = CellRegion.Waterline;
            edgeMag = Math.max(edgeMag, 0.45);
            needsAA = true;
          }
        }
        // Soft delicate lower lashline shadow tucked right under the waterline (outer two-thirds)
        const llCenter = wlW + (isFem ? 0.014 : 0.011);
        const llEnv = sstep(0.18, 0.48, tc) * (1 - sstep(0.88, 0.98, tc));
        const ll = gauss(dLow - llCenter, isFem ? 0.013 : 0.01) * llEnv * (isFem ? 0.58 : 0.46) * clamp(params.lashLine, 0.2, 1.4);
        if (ll > 0.04) {
          mixC(lash.core, clamp(ll, 0, 0.72));
        }
      }

      // Save illuminated skin color & alpha before upper lashline / lashes (for crisp ASCII contrast)
      underR = R;
      underG = G;
      underB = B;
      underAlpha = skinAlpha;

      // Sculpted dark upper lashline (and serene closed-eye seam!)
      if (inApX && dUp >= -0.008 && dUp < ap.lashLineW + 0.024) {
        const lw = Math.max(0.014, ap.lashLineW);
        const env = sstep(0.0, 0.06, tc) * (1 - 0.1 * sstep(0.95, 1.0, tc));
        const k = (1 - sstep(lw * 0.62, lw + 0.016, Math.max(0, dUp))) * env;
        if (k > 0.03) {
          mixC(lash.core, clamp(k * 0.96, 0, 0.98));
          // Subtle silky sheen streak inside the thick center of the feminine upper lashline
          if (isFem && dUp > lw * 0.28 && dUp < lw * 0.72) {
            const shn = gauss(tc - 0.46, 0.22) * 0.24 * k * clamp(refl, 0.2, 1.3);
            mixC(lash.sheen, shn);
          }
          if (k > 0.42) {
            reg = CellRegion.LidMargin;
            edgeMag = Math.max(edgeMag, k * 0.92);
            const slLen = Math.hypot(ap.upperSlope, 1);
            normX = ap.upperSlope / slLen;
            normY = -1 / slLen;
            dirX = 1 / slLen;
            dirY = ap.upperSlope / slLen;
            contrast = k;
            needsAA = true;
          }
        }
      }

      // Smooth fade of luminance toward outer feathered edge (keeps sclera/iris/catchlights visually dominant in ASCII)
      const rawLum = (0.299 * R + 0.587 * G + 0.114 * B) / 255;
      lum = clamp(rawLum * (sc.isPixel ? 1 : 0.76 * Math.pow(skinAlpha, 0.82)), 0, 1);
    } else {
      // =====================================================================
      // VOID + ENTITY FILAMENTS / SPORES
      // =====================================================================
      if (isEntity && scov > 0.08 && (skind === 1 || skind === 2)) {
        const isCilium = skind === 1;
        const a = clamp(scov, 0, 1);
        const fade = clamp(1 - Math.max(0, uBody - 1.0) * 1.15, 0.22, 1);
        R = org.cilia[0];
        G = org.cilia[1];
        B = org.cilia[2];
        mixC(org.ridge, 0.26);
        mixC(flush, flushAmp * (isCilium ? 0.42 : 0.3));
        const vis = (0.48 + 0.78 * a) * fade * (isCilium ? 1.02 : 0.92);
        scaleC(vis);
        alpha = clamp(a * fade, 0, 1);
        reg = isCilium ? CellRegion.Cilia : CellRegion.Filament;
        lum = clamp(a * fade * (isCilium ? 0.78 : 0.62), 0.12, 0.92);
        dirX = this.strandDX[ovIdx];
        dirY = this.strandDY[ovIdx];
        fgBoost = 1.05;
      } else if (ovIdx >= 0 && this.sporeCov[ovIdx] > 0.16) {
        const sp = this.sporeCov[ovIdx];
        const sv = 0.42 + sp * 0.58;
        const baseC = isEntity ? org.cilia : iris.light;
        R = lerp(baseC[0], flush[0], flushAmp * 0.35 + 0.1) * sv * 0.72;
        G = lerp(baseC[1], flush[1], flushAmp * 0.35 + 0.1) * sv * 0.72;
        B = lerp(baseC[2], flush[2], flushAmp * 0.35 + 0.1) * sv * 0.72;
        alpha = clamp(sp * 0.85, 0, 1);
        reg = CellRegion.Spore;
        lum = sp * 0.62;
      }
    }

    // =======================================================================
    // HUMAN EYELASH OVERLAY (works over skin, closed lid, and dark void tips!)
    // =======================================================================
    if (!isEntity && skind === 3 && scov > 0.04) {
      // Do not draw upper lashes across the open eyeball except slight natural root/closed sweep
      const allowOverEye = !inEye || pose.lid < 0.45 || y - ap.upper < 0.035;
      if (allowOverEye) {
        const a = clamp(scov, 0, 1);
        const tip = this.strandTip[ovIdx];
        if (underAlpha === 0 && isBody) {
          underR = R;
          underG = G;
          underB = B;
          underAlpha = alpha;
        }
        // Keep lashes rich velvety dark over illuminated skin; only add a delicate silky
        // studio rim-light sheen where the finest outer tips soar into the dark void!
        const voidFactor = clamp(1 - alpha * 1.65, 0, 1);
        const sheenMax = sc.isPixel ? 0.38 : 0.72;
        const sheenAmt = clamp(voidFactor * (0.22 + 0.28 * tip) + gauss(tip - 0.55, 0.22) * 0.08 * refl, 0, sheenMax);
        const lr = lerp(lash.core[0], lash.sheen[0], sheenAmt);
        const lg = lerp(lash.core[1], lash.sheen[1], sheenAmt);
        const lb = lerp(lash.core[2], lash.sheen[2], sheenAmt);

        if (alpha > 0.02) {
          // Composite lash smoothly over feathered skin (in Pixel RGB, blend against backdrop-composited alpha)
          const outA = a + alpha * (1 - a);
          const skinW = alpha * (1 - a);
          R = (lr * a + R * skinW) / Math.max(0.001, outA);
          G = (lg * a + G * skinW) / Math.max(0.001, outA);
          B = (lb * a + B * skinW) / Math.max(0.001, outA);
          alpha = outA;
        } else {
          R = lr;
          G = lg;
          B = lb;
          alpha = a * 0.92;
        }

        if (a > (sc.isPixel ? 0.2 : 0.22)) {
          reg = CellRegion.Lash;
          dirX = this.strandDX[ovIdx];
          dirY = this.strandDY[ovIdx];
          contrast = a;
          lum = clamp((0.299 * R + 0.587 * G + 0.114 * B) / 255, 0.08, 0.95);
          isBody = true;
          // Keep background subtly showing the underlying lit skin in ASCII so dark lashes read sharply!
          bgFactor = Math.max(bgFactor, 0.28 * skinAlpha);
        }
      }
    }

    // =======================================================================
    // OPTICAL TEARDROPS & GLISTENING WET TRAILS (Sadness / triggerTear)
    // =======================================================================
    if (sc.hasTears) {
      const tears = pose.tears;
      for (let ti = 0; ti < tears.length; ti++) {
        const d = tears[ti];
        const dropCenterY = d.originY + d.dropY;
        const rBase = d.radius * (d.detached ? 1.0 : 0.45 + 0.55 * d.cling);
        // Quick bounding check
        if (Math.abs(x - d.originX) > 0.28 || y < d.originY - 0.06 || y > dropCenterY + rBase * 2.1) {
          continue;
        }

        // 1. Delicate glistening wet streak left behind the sliding drop
        if (d.dropY > 0.04 && y >= d.originY - 0.01 && y <= dropCenterY && d.trailAlpha > 0.02) {
          const ty = y - d.originY;
          const sideSign = d.anchorT < 0.45 ? -1 : 1;
          const trailX =
            d.originX +
            sideSign * 0.065 * Math.sin(clamp(ty * 1.4, 0, Math.PI * 0.65)) +
            Math.sin(ty * 6.5 + d.phase) * 0.016;
          const progress = clamp(ty / Math.max(0.04, d.dropY), 0, 1);
          const tw = rBase * lerp(0.22, 0.42, progress);
          const dx = x - trailX;
          if (Math.abs(dx) < tw * 1.8) {
            // Wet streak glistens cleanly on skin/mantle and softly fades to a whisper in the dark void
            const surfVis = clamp(alpha * 0.9 + 0.14 * Math.pow(progress, 2.2), 0, 1);
            const tk = gauss(dx, tw) * d.trailAlpha * (0.38 + 0.62 * progress) * surfVis;
            const edgeShine = gauss(dx + tw * 0.32, tw * 0.28) * d.trailAlpha * 0.68 * surfVis;
            mixC(C_TEAR_TINT, clamp(tk * 0.32, 0, 0.42));
            mixC(C_WHITE, clamp(edgeShine * (0.5 + 0.5 * clamp(refl, 0.4, 1.4)), 0, 0.74));
            alpha = Math.max(alpha, clamp(tk * 0.52 + edgeShine * 0.68, 0, 0.88));
            if (edgeShine > 0.32 || tk > 0.45) {
              reg = CellRegion.Tear;
              lum = clamp(0.26 + edgeShine * 0.62, 0.22, 0.88);
              isBody = true;
            }
          }
        }

        // 2. Soft 3D contact shadow just beneath the rounded teardrop
        const sdx = (x - (d.x + rBase * 0.14)) / (rBase * 0.92);
        const sdy = (y - (dropCenterY + rBase * 0.52)) / (rBase * 0.62);
        const shD = h2(sdx, sdy);
        if (shD < 1.25 && alpha > 0.1 && d.alpha > 0.05) {
          scaleC(1 - 0.36 * (1 - sstep(0.2, 1.2, shD)) * d.alpha);
        }

        // 3. Sculpted pear-shaped teardrop lens (full round bottom, slender tapered upper neck)
        const stretch = d.detached ? 1.38 + clamp(d.vy * 0.45, 0, 0.42) : 1.05 + d.cling * 0.35;
        const ldy = (y - dropCenterY) / (rBase * stretch);
        const taper = ldy < 0 ? clamp(1 + ldy * 0.68, 0.22, 1.0) : 1 + 0.12 * Math.sin(clamp(ldy, 0, 1) * Math.PI);
        const ldx = (x - d.x) / Math.max(0.012, rBase * 0.86 * taper);
        const td = h2(ldx, ldy);
        if (td < 1.08 && d.alpha > 0.02) {
          const mask = (1 - sstep(0.84, 1.06, td)) * d.alpha;
          const rim = gauss(td - 0.82, 0.14);
          // Refractive crystal-clear interior (slightly darkened upper rim, bright glowing lower caustic!)
          const caust = gauss(h2(ldx - 0.24, ldy - 0.42), 0.38) * 0.92;
          const spec = gauss(h2(ldx + 0.3, ldy + 0.24), 0.22) * 1.45;
          const baseR = alpha > 0.08 ? R * 1.12 + 26 : 92;
          const baseG = alpha > 0.08 ? G * 1.16 + 38 : 128;
          const baseB = alpha > 0.08 ? B * 1.22 + 52 : 162;
          let tr = lerp(baseR, C_TEAR_TINT[0], 0.32 + rim * 0.45);
          let tg = lerp(baseG, C_TEAR_TINT[1], 0.32 + rim * 0.45);
          let tb = lerp(baseB, C_TEAR_TINT[2], 0.32 + rim * 0.45);
          // Subtle cool refractive edge contrast
          const darkRim = gauss(td - 0.92, 0.09) * (ldy < 0.2 ? 0.32 : 0.18);
          tr *= 1 - darkRim;
          tg *= 1 - darkRim * 0.9;
          tb *= 1 - darkRim * 0.7;
          // Bright lower caustic & crisp white upper-left specular glint
          const hi = clamp((caust * 0.55 + spec) * clamp(refl, 0.45, 1.5), 0, 1.0);
          tr = lerp(tr, C_WHITE[0], hi);
          tg = lerp(tg, C_WHITE[1], hi);
          tb = lerp(tb, C_WHITE[2], hi);

          R = lerp(R, tr, mask);
          G = lerp(G, tg, mask);
          B = lerp(B, tb, mask);
          alpha = Math.max(alpha, clamp(mask * (0.72 + rim * 0.28 + hi * 0.3), 0, 1));
          if (mask > 0.35) {
            reg = CellRegion.Tear;
            edgeMag = Math.max(edgeMag, rim * 0.9);
            normX = ldx;
            normY = ldy;
            lum = clamp(0.36 + caust * 0.32 + spec * 0.65 + rim * 0.22, 0.22, 1.0);
            bgFactor = Math.max(bgFactor, 0.35 * mask);
            fgBoost = 1.2;
            isBody = true;
            needsAA = true;
          }
        }
      }
    }

    // Apply ambient light exposure to body
    if (isBody) {
      R *= pose.exposure;
      G *= pose.exposure;
      B *= pose.exposure;
      underR *= pose.exposure;
      underG *= pose.exposure;
      underB *= pose.exposure;
      lum = clamp(lum * pose.exposure, 0, 1);
    }

    out.r = R;
    out.g = G;
    out.b = B;
    out.underR = underR;
    out.underG = underG;
    out.underB = underB;
    out.underAlpha = underAlpha;
    out.alpha = alpha;
    out.reg = reg;
    out.lum = lum;
    out.edgeMag = edgeMag;
    out.dirX = dirX;
    out.dirY = dirY;
    out.normX = normX;
    out.normY = normY;
    out.contrast = contrast;
    out.bgFactor = bgFactor;
    out.fgBoost = fgBoost;
    out.isBody = isBody;
    out.needsAA = needsAA;
  }

  private buildContext(
    view: RenderView,
    pose: EyePose,
    config: EyeConfig,
    isPixel: boolean,
    cellWorldX: number,
    cellWorldY: number,
  ): ShadeContext {
    const anatomy = config.anatomy;
    const params = config.anatomyParams[anatomy];
    const { yaw, pitch } = pose;
    const f = [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)] as const;
    const rAx = [Math.cos(yaw), 0, -Math.sin(yaw)] as const;
    const dAx = [
      f[1] * rAx[2] - f[2] * rAx[1],
      f[2] * rAx[0] - f[0] * rAx[2],
      f[0] * rAx[1] - f[1] * rAx[0],
    ] as const;

    const voidBg = resolveBackdropRGB(config.colorMode, config.backdrop);
    const haloBg = BACKDROPS[config.backdrop]?.halo ?? null;
    this.lastVoidBg = voidBg;

    // Comfortable framing: Entity leaves room for drifting filaments; Human eyes command the stage gracefully
    const frameW = anatomy === 'entity' ? 4.2 : 4.02;
    const frameH = anatomy === 'entity' ? 2.65 : 2.52;
    this.scale = Math.min(view.w / frameW, view.h / frameH) * view.zoom;
    const floatAmp = anatomy === 'entity' ? 1.0 : 0.45;
    this.cx = view.w * 0.5 + pose.tremorX * this.scale * 0.45 + Math.sin(pose.time * 0.37) * 2.2 * floatAmp;
    this.cy = view.h * 0.5 + pose.tremorY * this.scale * 0.45 + pose.breath * 3.6 * floatAmp;

    return {
      pose,
      config,
      anatomy,
      params,
      iris: IRISES[config.iris] ?? IRISES.ochre,
      org: ORGANISMS[config.organism] ?? ORGANISMS.abyssal,
      skin: SKINS[config.skin] ?? SKINS.ivory,
      lash: LASH_COLORS[config.lashColor] ?? LASH_COLORS.obsidian,
      voidBg,
      haloBg,
      f,
      rAx,
      dAx,
      irisR: getBaseIrisRadius(anatomy, params),
      irisOval: anatomy === 'entity' ? 1.0 : clamp(params.irisOval, 0.9, 1.16),
      irisOffY: getIrisCenterYOffset(anatomy),
      edgeBand: Math.max(0.022, Math.max(cellWorldX, cellWorldY) * 1.15),
      cellWorldY,
      reflections: clamp(config.reflections, 0, 1.8),
      detail: clamp(config.detail, 0.2, 1.5),
      isPixel,
      hasTears: pose.tears.length > 0,
    };
  }

  /** Main shade entry point dispatching to either the Symbolic ASCII or Pixel RGB engine. */
  shade(cols: number, rows: number, view: RenderView, pose: EyePose, config: EyeConfig) {
    if (config.renderMode === 'pixel') {
      this.lastIsPixel = true;
      this.shadePixel(cols, rows, view, pose, config);
    } else {
      this.lastIsPixel = false;
      this.shadeAscii(cols, rows, view, pose, config);
    }
  }

  // -------------------------------------------------------------------------
  // ENGINE A: Advanced Symbolic / ASCII Engine (incl. Full Color ASCII)
  // -------------------------------------------------------------------------

  private shadeAscii(cols: number, rows: number, view: RenderView, pose: EyePose, config: EyeConfig) {
    this.ensureAscii(cols, rows);
    this.ox = (view.w - cols * view.cellW) * 0.5;
    this.oy = (view.h - rows * view.cellH) * 0.5;

    const approxScale = Math.min(view.w / 3.9, view.h / 2.4) * view.zoom;
    const sc = this.buildContext(
      view,
      pose,
      config,
      false,
      view.cellW / Math.max(1, approxScale),
      view.cellH / Math.max(1, approxScale),
    );
    const invScale = 1 / Math.max(1, this.scale);
    sc.cellWorldY = view.cellH * invScale;
    sc.edgeBand = Math.max(0.03, Math.max(view.cellW * invScale, sc.cellWorldY) * 1.15);

    this.rasterise(sc, cols, rows, this.ox, this.oy, view.cellW, view.cellH);

    const colX = new Float32Array(cols);
    const colAp: ApertureSlice[] = new Array(cols);
    for (let c = 0; c < cols; c++) {
      const x = (this.ox + (c + 0.5) * view.cellW - this.cx) * invScale;
      colX[c] = x;
      colAp[c] = apertureAt(x, pose, sc.anatomy, sc.params);
    }

    const mode = config.renderMode;
    const isFullColor = mode === 'fullcolor-ascii';
    const fillMode = isFullColor ? 'solid' : config.cellFill;
    const colorMode = config.colorMode;
    const { brightness, contrast: uContrast, saturation } = config;
    const needsGrade = brightness !== 1 || uContrast !== 1 || saturation !== 1;
    const isFrostLash = config.lashColor === 'frost';

    let customRamp: CompiledCustomRamp | undefined;
    if (mode === 'custom') {
      customRamp = compileCustomRamp(
        config.customGlyphs,
        config.customGlyphsAutoSort,
        config.customGlyphsInvert,
      );
    }

    const s = this.sMain;
    const tmpFg = this.tmpFg;
    const tmpBg = this.tmpBg;
    const tmpG = this.tmpGrade;
    const bgBase: MutableRGB = [0, 0, 0];

    for (let row = 0; row < rows; row++) {
      const y = (this.oy + (row + 0.5) * view.cellH - this.cy) * invScale;
      const rowOff = row * cols;

      for (let c = 0; c < cols; c++) {
        const i = rowOff + c;
        const x = colX[c];
        this.samplePoint(x, y, colAp[c], i, sc, s);

        if (s.reg === CellRegion.Void || s.alpha < 0.015) {
          this.chars[i] = ' ';
          this.region[i] = CellRegion.Void;
          this.hasBg[i] = 0;
          continue;
        }

        // Apply user appearance grading
        let R = s.r;
        let G = s.g;
        let B = s.b;
        let lum = s.lum;
        if (needsGrade) {
          tmpG[0] = R;
          tmpG[1] = G;
          tmpG[2] = B;
          applyColorGrade(tmpG, brightness, uContrast, saturation);
          R = tmpG[0];
          G = tmpG[1];
          B = tmpG[2];
          lum = clamp(((lum - 0.45) * uContrast + 0.45) * brightness, 0, 1);
        }

        const glyph = pickGlyph(
          mode,
          s.reg,
          lum,
          s.edgeMag,
          s.dirX,
          s.dirY,
          s.normX,
          s.normY,
          c,
          row,
          this.cellHash[i],
          s.contrast,
          customRamp,
          config.customGlyphsContours,
        );

        this.chars[i] = glyph;
        this.region[i] = s.reg;

        const isDarkLash =
          !isFrostLash && (s.reg === CellRegion.Lash || (sc.anatomy !== 'entity' && s.reg === CellRegion.LidMargin));

        // Compute foreground and background colors
        this.backdropAt(x, y, sc.voidBg, sc.haloBg, bgBase);
        let fr: number;
        let fg: number;
        let fb: number;
        let bgMix = 0;
        let brSrc = R;
        let bgSrc = G;
        let bbSrc = B;

        if (isFullColor) {
          // True dual-layer painterly Full Color ASCII:
          // Smooth rich ANSI background + crisp micro-contrast foreground glyph!
          if (s.reg === CellRegion.Pupil) {
            bgMix = 0.92;
            fr = R * 1.35 + 6;
            fg = G * 1.35 + 6;
            fb = B * 1.35 + 8;
          } else if (isDarkLash) {
            // Use underlying skin alpha (underAlpha) so lash tips in the void NEVER stamp blocky bg boxes!
            const ua = s.underAlpha;
            if (ua > 0.08 && s.reg === CellRegion.Lash) {
              brSrc = lerp(s.underR, sc.lash.core[0], clamp(s.contrast * 0.42, 0, 0.55));
              bgSrc = lerp(s.underG, sc.lash.core[1], clamp(s.contrast * 0.42, 0, 0.55));
              bbSrc = lerp(s.underB, sc.lash.core[2], clamp(s.contrast * 0.42, 0, 0.55));
              bgMix = clamp(ua * 0.82, 0, 0.9);
              const tipSheen = clamp((1 - ua * 1.6) * 0.65, 0, 0.65);
              fr = lerp(sc.lash.core[0] * 0.85, sc.lash.sheen[0], tipSheen);
              fg = lerp(sc.lash.core[1] * 0.85, sc.lash.sheen[1], tipSheen);
              fb = lerp(sc.lash.core[2] * 0.85, sc.lash.sheen[2], tipSheen);
            } else if (ua > 0.08) {
              // Upper lashline sits seamlessly dark against the lid
              bgMix = clamp(ua * 0.88, 0, 0.94);
              fr = lerp(R, sc.lash.sheen[0], 0.16);
              fg = lerp(G, sc.lash.sheen[1], 0.16);
              fb = lerp(B, sc.lash.sheen[2], 0.16);
            } else {
              bgMix = 0;
              const vis = clamp(s.contrast * 0.95, 0.25, 0.95);
              fr = lerp(bgBase[0], sc.lash.sheen[0] * 0.92, vis);
              fg = lerp(bgBase[1], sc.lash.sheen[1] * 0.92, vis);
              fb = lerp(bgBase[2], sc.lash.sheen[2] * 0.92, vis);
            }
          } else if (s.reg === CellRegion.Catchlight || s.reg === CellRegion.Tear || s.reg === CellRegion.Meniscus) {
            bgMix = clamp(s.alpha * 0.76, 0, 0.92);
            fr = Math.min(255, R * 1.18 + 20);
            fg = Math.min(255, G * 1.18 + 20);
            fb = Math.min(255, B * 1.18 + 20);
          } else if (s.reg === CellRegion.Iris || s.reg === CellRegion.Collarette || s.reg === CellRegion.Fleck) {
            bgMix = clamp(s.alpha * 0.8, 0, 0.92);
            fr = R * 1.24 + 10;
            fg = G * 1.24 + 10;
            fb = B * 1.24 + 10;
          } else if (s.reg === CellRegion.Sclera || s.reg === CellRegion.Lid || s.reg === CellRegion.Mantle) {
            bgMix = clamp(s.alpha * 0.84, 0, 0.92);
            const fade = Math.pow(clamp(s.alpha, 0, 1), 0.92);
            fr = lerp(bgBase[0], R * 0.9 + 6, fade);
            fg = lerp(bgBase[1], G * 0.9 + 6, fade);
            fb = lerp(bgBase[2], B * 0.9 + 6, fade);
          } else if (s.reg === CellRegion.Filament || s.reg === CellRegion.Cilia || s.reg === CellRegion.Spore) {
            bgMix = 0;
            fr = R * 1.25 + 10;
            fg = G * 1.25 + 10;
            fb = B * 1.25 + 10;
          } else {
            bgMix = clamp(s.alpha * 0.78, 0, 0.9);
            const fade = Math.pow(clamp(s.alpha, 0, 1), 0.9);
            fr = lerp(bgBase[0], R * 1.1 + 6, fade);
            fg = lerp(bgBase[1], G * 1.1 + 6, fade);
            fb = lerp(bgBase[2], B * 1.1 + 6, fade);
          }
        } else {
          // Standard ASCII / Dense / Punctuation / Extended / Alphanumeric / Etching / Custom
          const fgScale =
            fillMode === 'void'
              ? s.fgBoost * 1.22
              : fillMode === 'veil'
                ? s.fgBoost * 1.16
                : s.reg === CellRegion.Sclera || s.reg === CellRegion.Mantle || s.reg === CellRegion.Lid
                  ? 0.8
                  : 1.28;
          const fgAdd = fillMode === 'void' ? 12 : fillMode === 'veil' ? 8 : 6;
          bgMix = fillMode === 'void' ? 0 : fillMode === 'veil' ? s.bgFactor : clamp(s.bgFactor * 2.55, 0, 0.9);

          if (isDarkLash) {
            const ua = s.underAlpha;
            if (fillMode === 'void' || ua < 0.14) {
              // Crisp oriented lash stroke with ZERO blocky background cell over the void!
              bgMix = 0;
              const vis = clamp(s.contrast * 0.95, 0.25, 1);
              const boost = ua > 0.25 ? 0.36 : 0.78;
              fr = lerp(bgBase[0], lerp(R, sc.lash.sheen[0], boost) * 1.08, vis);
              fg = lerp(bgBase[1], lerp(G, sc.lash.sheen[1], boost) * 1.08, vis);
              fb = lerp(bgBase[2], lerp(B, sc.lash.sheen[2], boost) * 1.08, vis);
            } else if (s.reg === CellRegion.Lash) {
              // Smoothly preserve the exact underlying skin veil/solid fill while drawing a crisp lash stroke
              brSrc = lerp(s.underR, sc.lash.core[0], s.contrast * 0.35);
              bgSrc = lerp(s.underG, sc.lash.core[1], s.contrast * 0.35);
              bbSrc = lerp(s.underB, sc.lash.core[2], s.contrast * 0.35);
              bgMix = fillMode === 'solid' ? clamp(ua * 0.74, 0, 0.86) : clamp(ua * 0.24, 0, 0.28);
              const shn = fillMode === 'veil' ? lerp(0.62, 0.26, ua) : lerp(0.45, 0.08, ua);
              fr = lerp(sc.lash.core[0], sc.lash.sheen[0], shn);
              fg = lerp(sc.lash.core[1], sc.lash.sheen[1], shn);
              fb = lerp(sc.lash.core[2], sc.lash.sheen[2], shn);
            } else {
              bgMix = fillMode === 'solid' ? clamp(ua * 0.78, 0, 0.88) : clamp(ua * 0.14, 0, 0.2);
              fr = lerp(R, sc.lash.sheen[0], 0.42);
              fg = lerp(G, sc.lash.sheen[1], 0.42);
              fb = lerp(B, sc.lash.sheen[2], 0.42);
            }
          } else {
            // Feather human skin foreground softly into the backdrop near the study's outer edge
            const fade =
              sc.anatomy !== 'entity' && (s.reg === CellRegion.Lid || s.reg === CellRegion.Sulcus)
                ? Math.pow(s.alpha, 0.82)
                : 1;
            fr = lerp(bgBase[0], R * fgScale + fgAdd, fade);
            fg = lerp(bgBase[1], G * fgScale + fgAdd, fade);
            fb = lerp(bgBase[2], B * fgScale + fgAdd, fade);
          }
        }

        if (glyph === ' ' && bgMix < 0.02) {
          this.hasBg[i] = 0;
          continue;
        }

        const o = i * 3;
        transformColor(fr, fg, fb, colorMode, s.reg, c, row, false, tmpFg);
        this.fg[o] = tmpFg[0];
        this.fg[o + 1] = tmpFg[1];
        this.fg[o + 2] = tmpFg[2];

        if (bgMix > 0.02 && s.isBody) {
          const br = lerp(bgBase[0], brSrc, clamp(bgMix, 0, 0.94));
          const bg = lerp(bgBase[1], bgSrc, clamp(bgMix, 0, 0.94));
          const bb = lerp(bgBase[2], bbSrc, clamp(bgMix, 0, 0.94));
          transformColor(br, bg, bb, colorMode, s.reg, c, row, true, tmpBg);
          this.bg[o] = tmpBg[0];
          this.bg[o + 1] = tmpBg[1];
          this.bg[o + 2] = tmpBg[2];
          this.hasBg[i] = 1;
        } else {
          this.hasBg[i] = 0;
        }
      }
    }
  }

  // -------------------------------------------------------------------------
  // ENGINE B: Standalone Full-Color Pixel RGB Engine (ANSI ▀/▄ & HD Smooth)
  // -------------------------------------------------------------------------

  private shadePixel(cols: number, rows: number, view: RenderView, pose: EyePose, config: EyeConfig) {
    const isHD = config.pixelMode === 'hd';
    let pw: number;
    let ph: number;
    let stepX: number;
    let stepY: number;

    if (isHD) {
      // High-density crisp square RGB pixels (capped comfortably for smooth interactive FPS)
      const targetPx = clamp(view.cellW * 0.36, 1.8, 4.8);
      pw = clamp(Math.floor(view.w / targetPx), 48, 540);
      ph = clamp(Math.floor(view.h / targetPx), 28, 340);
      stepX = view.w / pw;
      stepY = view.h / ph;
      // Keep ph even so ANSI half-block export always pairs cleanly
      if (ph & 1) ph--;
      stepY = view.h / Math.max(1, ph);
      this.pixOx = 0;
      this.pixOy = 0;
      this.cols = pw;
      this.rows = ph >> 1;
    } else {
      // Authentic ANSI TrueColor half-block (▀ / ▄): 2 vertical pixels per monospace terminal cell!
      pw = cols;
      ph = rows * 2;
      stepX = view.cellW;
      stepY = view.cellH * 0.5;
      this.pixOx = (view.w - pw * stepX) * 0.5;
      this.pixOy = (view.h - ph * stepY) * 0.5;
      this.cols = cols;
      this.rows = rows;
    }

    this.pixStepX = stepX;
    this.pixStepY = stepY;
    this.ensurePixel(pw, ph);

    const approxScale = Math.min(view.w / 3.9, view.h / 2.4) * view.zoom;
    const sc = this.buildContext(
      view,
      pose,
      config,
      true,
      stepX / Math.max(1, approxScale),
      stepY / Math.max(1, approxScale),
    );
    const invScale = 1 / Math.max(1, this.scale);
    const wxStep = stepX * invScale;
    const wyStep = stepY * invScale;
    sc.cellWorldY = wyStep;
    sc.edgeBand = Math.max(0.016, Math.max(wxStep, wyStep) * 1.25);

    this.rasterise(sc, pw, ph, this.pixOx, this.pixOy, stepX, stepY);

    const colX = new Float32Array(pw);
    const colAp: ApertureSlice[] = new Array(pw);
    for (let c = 0; c < pw; c++) {
      const x = (this.pixOx + (c + 0.5) * stepX - this.cx) * invScale;
      colX[c] = x;
      colAp[c] = apertureAt(x, pose, sc.anatomy, sc.params);
    }

    const smooth = config.pixelSmoothing;
    const colorMode = config.colorMode;
    const { brightness, contrast: uContrast, saturation } = config;
    const needsGrade = brightness !== 1 || uContrast !== 1 || saturation !== 1;
    const s = this.sMain;
    const sub = this.sSub;
    const tmp = this.tmpFg;
    const tmpG = this.tmpGrade;
    const bgBase: MutableRGB = [0, 0, 0];

    // Rotated-grid 4-tap offsets for silky adaptive edge anti-aliasing
    const aaX = [-0.25 * wxStep, 0.25 * wxStep, -0.25 * wxStep, 0.25 * wxStep];
    const aaY = [-0.25 * wyStep, -0.25 * wyStep, 0.25 * wyStep, 0.25 * wyStep];

    for (let r = 0; r < ph; r++) {
      const y = (this.pixOy + (r + 0.5) * stepY - this.cy) * invScale;
      const rowOff = r * pw;

      for (let c = 0; c < pw; c++) {
        const i = rowOff + c;
        const x = colX[c];
        const ap = colAp[c];
        this.samplePoint(x, y, ap, i, sc, s);

        let R = s.r;
        let G = s.g;
        let B = s.b;
        let a = s.alpha;

        // Adaptive supersampling right along crisp anatomical edges (lids, pupil, limbus, catchlights, tears)
        if (smooth && s.needsAA && s.reg !== CellRegion.Lash) {
          let accR = R * a;
          let accG = G * a;
          let accB = B * a;
          let accA = a;
          for (let k = 0; k < 4; k++) {
            const sx = x + aaX[k];
            const sy = y + aaY[k];
            const sap = k < 2 ? apertureAt(sx, pose, sc.anatomy, sc.params) : ap;
            this.samplePoint(sx, sy, sap, i, sc, sub);
            accR += sub.r * sub.alpha;
            accG += sub.g * sub.alpha;
            accB += sub.b * sub.alpha;
            accA += sub.alpha;
          }
          a = accA * 0.2;
          if (accA > 0.001) {
            R = accR / accA;
            G = accG / accA;
            B = accB / accA;
          }
        }

        const o = i * 3;
        this.backdropAt(x, y, sc.voidBg, sc.haloBg, bgBase);

        if (a <= 0.004) {
          this.pixRGB[o] = bgBase[0];
          this.pixRGB[o + 1] = bgBase[1];
          this.pixRGB[o + 2] = bgBase[2];
          this.pixAlpha[i] = 0;
          this.pixRegion[i] = CellRegion.Void;
          continue;
        }

        if (needsGrade) {
          tmpG[0] = R;
          tmpG[1] = G;
          tmpG[2] = B;
          applyColorGrade(tmpG, brightness, uContrast, saturation);
          R = tmpG[0];
          G = tmpG[1];
          B = tmpG[2];
        }

        // Transform through active color palette, then composite smoothly over backdrop
        transformColor(R, G, B, colorMode, s.reg, c, r, false, tmp);
        const ca = clamp(a, 0, 1);
        this.pixRGB[o] = lerp(bgBase[0], tmp[0], ca);
        this.pixRGB[o + 1] = lerp(bgBase[1], tmp[1], ca);
        this.pixRGB[o + 2] = lerp(bgBase[2], tmp[2], ca);
        this.pixAlpha[i] = 1;
        this.pixRegion[i] = s.reg;
      }
    }
  }

  // -------------------------------------------------------------------------
  // CANVAS 2D DRAW
  // -------------------------------------------------------------------------

  draw(ctx: CanvasRenderingContext2D, view: RenderView, config: EyeConfig) {
    const vbg = resolveBackdropRGB(config.colorMode, config.backdrop);
    const halo = BACKDROPS[config.backdrop]?.halo ?? null;

    ctx.fillStyle = `rgb(${vbg[0]},${vbg[1]},${vbg[2]})`;
    ctx.fillRect(0, 0, view.w, view.h);

    if (halo) {
      const rad = Math.max(view.w, view.h) * 0.56;
      const grad = ctx.createRadialGradient(this.cx, this.cy, rad * 0.04, this.cx, this.cy, rad);
      grad.addColorStop(0, `rgba(${halo[0]},${halo[1]},${halo[2]},0.92)`);
      grad.addColorStop(0.55, `rgba(${halo[0]},${halo[1]},${halo[2]},0.22)`);
      grad.addColorStop(1, `rgba(${vbg[0]},${vbg[1]},${vbg[2]},0)`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, view.w, view.h);
    }

    if (this.lastIsPixel) {
      this.drawPixel(ctx, config);
    } else {
      this.drawAscii(ctx, view, config);
    }
  }

  private drawPixel(ctx: CanvasRenderingContext2D, config: EyeConfig) {
    if (!this.pixCanvas || !this.pixCtx || !this.pixImg) return;
    const { pixW, pixH, pixRGB } = this;
    const data = this.pixImg.data;
    const n = pixW * pixH;
    for (let i = 0; i < n; i++) {
      const o3 = i * 3;
      const o4 = i * 4;
      data[o4] = pixRGB[o3];
      data[o4 + 1] = pixRGB[o3 + 1];
      data[o4 + 2] = pixRGB[o3 + 2];
      data[o4 + 3] = 255;
    }
    this.pixCtx.putImageData(this.pixImg, 0, 0);

    const dw = pixW * this.pixStepX;
    const dh = pixH * this.pixStepY;
    ctx.save();
    // In HD + smoothing, blend smoothly; in ANSI halfblock mode keep crisp authentic ▀/▄ pixel edges!
    ctx.imageSmoothingEnabled = config.pixelMode === 'hd' && config.pixelSmoothing;
    if (ctx.imageSmoothingEnabled) ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(this.pixCanvas, this.pixOx, this.pixOy, dw, dh);

    // Optional delicate terminal half-block cell grid overlay
    if (config.pixelGrid && this.pixStepX >= 3.2) {
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.22)';
      ctx.lineWidth = 0.6;
      ctx.beginPath();
      for (let c = 0; c <= pixW; c++) {
        const x = Math.round(this.pixOx + c * this.pixStepX) + 0.5;
        ctx.moveTo(x, this.pixOy);
        ctx.lineTo(x, this.pixOy + dh);
      }
      for (let r = 0; r <= pixH; r++) {
        const y = Math.round(this.pixOy + r * this.pixStepY) + 0.5;
        ctx.moveTo(this.pixOx, y);
        ctx.lineTo(this.pixOx + dw, y);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawAscii(ctx: CanvasRenderingContext2D, view: RenderView, config: EyeConfig) {
    const { cols, rows } = this;
    const showBg = config.renderMode === 'fullcolor-ascii' || config.cellFill !== 'void';

    // Seam-free, fast ImageData background pass
    if (showBg && this.bgCanvas && this.bgCtx && this.bgImg) {
      const data = this.bgImg.data;
      const n = cols * rows;
      for (let i = 0; i < n; i++) {
        const o4 = i * 4;
        if (this.hasBg[i]) {
          const o3 = i * 3;
          data[o4] = this.bg[o3];
          data[o4 + 1] = this.bg[o3 + 1];
          data[o4 + 2] = this.bg[o3 + 2];
          data[o4 + 3] = 255;
        } else {
          data[o4 + 3] = 0;
        }
      }
      this.bgCtx.putImageData(this.bgImg, 0, 0);
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(this.bgCanvas, this.ox, this.oy, cols * view.cellW, rows * view.cellH);
      ctx.restore();
    }

    // Crisp monospace glyph foreground pass
    const fontSize = Math.max(5.5, view.cellH * 0.98);
    ctx.font = `500 ${fontSize.toFixed(1)}px "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    let lastKey = -1;
    for (let row = 0; row < rows; row++) {
      const cy = this.oy + (row + 0.54) * view.cellH;
      const rowOff = row * cols;
      for (let c = 0; c < cols; c++) {
        const i = rowOff + c;
        const ch = this.chars[i];
        if (ch === ' ') continue;
        const o = i * 3;
        const r = this.fg[o];
        const g = this.fg[o + 1];
        const b = this.fg[o + 2];
        const key = (r << 16) | (g << 8) | b;
        if (key !== lastKey) {
          ctx.fillStyle = `rgb(${r},${g},${b})`;
          lastKey = key;
        }
        ctx.fillText(ch, this.ox + (c + 0.5) * view.cellW, cy);
      }
    }
  }

  // -------------------------------------------------------------------------
  // TERMINAL EXPORTS (Plain Text, Full ANSI incl. ▀/▄ Pixel RGB, Diff ANSI)
  // -------------------------------------------------------------------------

  toText(): string {
    if (this.lastIsPixel) {
      const lines: string[] = [];
      const rowPairs = this.pixH >> 1;
      for (let r = 0; r < rowPairs; r++) {
        let line = '';
        const topOff = r * 2 * this.pixW;
        const botOff = (r * 2 + 1) * this.pixW;
        for (let c = 0; c < this.pixW; c++) {
          const ti = topOff + c;
          const bi = botOff + c;
          const tOn = this.pixAlpha[ti] && (this.pixRGB[ti * 3] + this.pixRGB[ti * 3 + 1] + this.pixRGB[ti * 3 + 2]) > 140;
          const bOn = this.pixAlpha[bi] && (this.pixRGB[bi * 3] + this.pixRGB[bi * 3 + 1] + this.pixRGB[bi * 3 + 2]) > 140;
          line += tOn && bOn ? '█' : tOn ? '▀' : bOn ? '▄' : ' ';
        }
        lines.push(line);
      }
      return lines.join('\n');
    }
    const lines: string[] = [];
    for (let r = 0; r < this.rows; r++) {
      lines.push(this.chars.slice(r * this.cols, (r + 1) * this.cols).join(''));
    }
    return lines.join('\n');
  }

  /**
   * Full ANSI frame export.
   * In Pixel RGB mode, emits authentic paired fg/bg half-block characters (▀, ▄, █).
   */
  toANSI(mode: ColorModeId = 'truecolor'): string {
    const tmpT: MutableRGB = [0, 0, 0];
    const tmpB: MutableRGB = [0, 0, 0];

    if (this.lastIsPixel) {
      const lines: string[] = [];
      const rowPairs = this.pixH >> 1;
      for (let r = 0; r < rowPairs; r++) {
        let line = '';
        let lastCode = '';
        const topOff = r * 2 * this.pixW;
        const botOff = (r * 2 + 1) * this.pixW;
        for (let c = 0; c < this.pixW; c++) {
          const ti = topOff + c;
          const bi = botOff + c;
          const ta = this.pixAlpha[ti];
          const ba = this.pixAlpha[bi];
          if (!ta && !ba) {
            if (lastCode !== '') {
              line += '\x1b[0m';
              lastCode = '';
            }
            line += ' ';
            continue;
          }
          const to = ti * 3;
          const bo = bi * 3;
          const tIdx = transformColor(this.pixRGB[to], this.pixRGB[to + 1], this.pixRGB[to + 2], mode, this.pixRegion[ti], c, r * 2, false, tmpT);
          const bIdx = transformColor(this.pixRGB[bo], this.pixRGB[bo + 1], this.pixRGB[bo + 2], mode, this.pixRegion[bi], c, r * 2 + 1, true, tmpB);

          let code: string;
          let ch: string;
          if (ta && !ba) {
            code = '\x1b[49m' + ansiCode(tmpT, tIdx, false, mode);
            ch = '▀';
          } else if (!ta && ba) {
            const bFgIdx = transformColor(this.pixRGB[bo], this.pixRGB[bo + 1], this.pixRGB[bo + 2], mode, this.pixRegion[bi], c, r * 2 + 1, false, tmpB);
            code = '\x1b[49m' + ansiCode(tmpB, bFgIdx, false, mode);
            ch = '▄';
          } else if (
            Math.abs(tmpT[0] - tmpB[0]) < 2 &&
            Math.abs(tmpT[1] - tmpB[1]) < 2 &&
            Math.abs(tmpT[2] - tmpB[2]) < 2
          ) {
            code = ansiCode(tmpT, tIdx, false, mode);
            ch = '█';
          } else {
            code = ansiCode(tmpB, bIdx, true, mode) + ansiCode(tmpT, tIdx, false, mode);
            ch = '▀';
          }
          if (code !== lastCode) {
            line += code;
            lastCode = code;
          }
          line += ch;
        }
        lines.push(line + '\x1b[0m');
      }
      return lines.join('\n');
    }

    const lines: string[] = [];
    for (let r = 0; r < this.rows; r++) {
      let line = '';
      let lastCode = '';
      for (let c = 0; c < this.cols; c++) {
        const i = r * this.cols + c;
        const ch = this.chars[i];
        if (ch === ' ' && !this.hasBg[i]) {
          if (lastCode !== '') {
            line += '\x1b[0m';
            lastCode = '';
          }
          line += ' ';
          continue;
        }
        const o = i * 3;
        const fi = transformColor(this.fg[o], this.fg[o + 1], this.fg[o + 2], mode, this.region[i], c, r, false, tmpT);
        let code = ansiCode(tmpT, fi, false, mode);
        if (this.hasBg[i]) {
          const bi = transformColor(this.bg[o], this.bg[o + 1], this.bg[o + 2], mode, this.region[i], c, r, true, tmpB);
          code = ansiCode(tmpB, bi, true, mode) + code;
        } else {
          code = '\x1b[49m' + code;
        }
        if (code !== lastCode) {
          line += code;
          lastCode = code;
        }
        line += ch;
      }
      lines.push(line + '\x1b[0m');
    }
    return lines.join('\n');
  }

  /** Diff-based ANSI update string emitting only changed cells (supports both ASCII & ▀/▄ Pixel RGB). */
  toDiffANSI(): string {
    const isPix = this.lastIsPixel;
    const cols = isPix ? this.pixW : this.cols;
    const rows = isPix ? this.pixH >> 1 : this.rows;
    const n = cols * rows;
    if (!this.prevANSI || this.prevANSI.length !== n) {
      this.prevANSI = new Array<string>(n).fill('');
    }
    const parts: string[] = [];
    let lastCode = '';
    let curR = -1;
    let curC = -1;
    const vbg = this.lastVoidBg;
    void vbg;

    for (let i = 0; i < n; i++) {
      const r = Math.floor(i / cols);
      const c = i - r * cols;
      let ch: string;
      let code: string;
      if (isPix) {
        const ti = (r * 2) * cols + c;
        const bi = (r * 2 + 1) * cols + c;
        if (!this.pixAlpha[ti] && !this.pixAlpha[bi]) {
          ch = ' ';
          code = '\x1b[0m';
        } else {
          const to = ti * 3;
          const bo = bi * 3;
          ch = '▀';
          code = `\x1b[48;2;${this.pixRGB[bo]};${this.pixRGB[bo + 1]};${this.pixRGB[bo + 2]};38;2;${this.pixRGB[to]};${this.pixRGB[to + 1]};${this.pixRGB[to + 2]}m`;
        }
      } else {
        ch = this.chars[i];
        const o = i * 3;
        code =
          ch === ' ' && !this.hasBg[i]
            ? '\x1b[0m'
            : (this.hasBg[i] ? `\x1b[48;2;${this.bg[o]};${this.bg[o + 1]};${this.bg[o + 2]}m` : '\x1b[49m') +
              `\x1b[38;2;${this.fg[o]};${this.fg[o + 1]};${this.fg[o + 2]}m`;
      }
      const token = code + ch;
      if (this.prevANSI[i] === token) continue;
      this.prevANSI[i] = token;
      if (r !== curR || c !== curC) {
        parts.push(`\x1b[${r + 1};${c + 1}H`);
      }
      if (code !== lastCode) {
        parts.push(code);
        lastCode = code;
      }
      parts.push(ch);
      curR = r;
      curC = c + 1;
    }
    return parts.length ? parts.join('') + '\x1b[0m' : '';
  }
}
